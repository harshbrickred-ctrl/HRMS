import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { resolvePolicy } from './leave-accrual';
import { LeaveEntitlementService } from './leave-entitlement.service';
import { LeaveLedgerService } from './leave-ledger.service';
import { leaveTypeView } from './leave.service';
import type {
  LeaveSettingsDto,
  SaveLeaveTypeDto,
  SavePolicyDto,
  SavePolicyRulesDto,
} from './dto/leave-admin.dto';

const POLICY_INCLUDE = {
  rules: { include: { leaveType: { select: { code: true, name: true } } } },
} as const;

type PolicyRow = Prisma.LeavePolicyGetPayload<{ include: typeof POLICY_INCLUDE }>;

/** Leave types, policies and tenant settings. */
@Injectable()
export class LeaveConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LeaveLedgerService,
    private readonly entitlement: LeaveEntitlementService,
  ) {}

  private async audit(
    tenantId: string,
    actorUserId: string,
    action: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
  ) {
    await this.prisma.auditEvent.create({
      data: { tenantId, actorUserId, action, entityType: 'leave', entityId, metadata: metadata as object },
    });
  }

  // ---- Leave types ----------------------------------------------------------

  async listTypes(tenantId: string) {
    const [types, counts] = await Promise.all([
      this.prisma.leaveType.findMany({
        where: { tenantId },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.leaveRequest.groupBy({
        by: ['leaveTypeId'],
        where: { tenantId },
        _count: { _all: true },
      }),
    ]);
    const used = new Map(counts.map((row) => [row.leaveTypeId, row._count._all]));
    return types.map((type) => ({ ...leaveTypeView(type), requestCount: used.get(type.id) ?? 0 }));
  }

  private typeData(dto: SaveLeaveTypeDto): Prisma.LeaveTypeUncheckedUpdateInput {
    const data: Prisma.LeaveTypeUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = dto.description.trim();
    if (dto.active !== undefined) data.active = dto.active;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.isPaid !== undefined) data.isPaid = dto.isPaid;
    if (dto.usesBalance !== undefined) data.usesBalance = dto.usesBalance;
    if (dto.allowHalfDay !== undefined) data.allowHalfDay = dto.allowHalfDay;
    if (dto.pastDays !== undefined) data.pastDays = dto.pastDays;
    if (dto.futureDays !== undefined) data.futureDays = dto.futureDays;
    if (dto.sandwichRule !== undefined) data.sandwichRule = dto.sandwichRule;
    if (dto.minNoticeDays !== undefined) data.minNoticeDays = dto.minNoticeDays;
    if (dto.maxConsecutiveDays !== undefined) data.maxConsecutiveDays = dto.maxConsecutiveDays;
    if (dto.requiresReason !== undefined) data.requiresReason = dto.requiresReason;
    return data;
  }

  async createType(tenantId: string, actorUserId: string, dto: SaveLeaveTypeDto) {
    const code = dto.code?.trim().toUpperCase();
    const name = dto.name?.trim();
    if (!code) throw new BadRequestException('Enter a leave type code.');
    if (!name) throw new BadRequestException('Enter a leave type name.');
    const clash = await this.prisma.leaveType.findFirst({ where: { tenantId, code } });
    if (clash) throw new ConflictException(`A leave type with code ${code} already exists.`);
    const last = await this.prisma.leaveType.aggregate({ where: { tenantId }, _max: { sortOrder: true } });
    const created = await this.prisma.leaveType.create({
      data: {
        sortOrder: (last._max.sortOrder ?? 0) + 1,
        ...(this.typeData({ ...dto, name: undefined }) as Partial<Prisma.LeaveTypeUncheckedCreateInput>),
        tenantId,
        code,
        name,
      },
    });
    await this.audit(tenantId, actorUserId, 'leave.type.create', created.id, { code });
    return leaveTypeView(created);
  }

  async updateType(tenantId: string, actorUserId: string, id: string, dto: SaveLeaveTypeDto) {
    const type = await this.prisma.leaveType.findFirst({ where: { id, tenantId } });
    if (!type) throw new NotFoundException('Leave type not found.');
    if (dto.code && dto.code.trim().toUpperCase() !== type.code) {
      throw new BadRequestException('A leave type code cannot be changed. Create a new type instead.');
    }
    const saved = await this.prisma.leaveType.update({
      where: { id },
      data: this.typeData(dto),
    });
    // Keep the name on cached balances and request snapshots in step.
    if (dto.name !== undefined && saved.name !== type.name) {
      await this.prisma.leaveBalance.updateMany({ where: { leaveTypeId: id }, data: { type: saved.name } });
      await this.prisma.leaveRequest.updateMany({ where: { leaveTypeId: id }, data: { type: saved.name } });
    }
    await this.audit(tenantId, actorUserId, 'leave.type.update', id, { code: type.code });
    return leaveTypeView(saved);
  }

  async deleteType(tenantId: string, actorUserId: string, id: string) {
    const type = await this.prisma.leaveType.findFirst({ where: { id, tenantId } });
    if (!type) throw new NotFoundException('Leave type not found.');
    const [requests, ledger] = await Promise.all([
      this.prisma.leaveRequest.count({ where: { leaveTypeId: id } }),
      this.prisma.leaveLedger.count({ where: { leaveTypeId: id } }),
    ]);
    if (requests > 0 || ledger > 0) {
      throw new ConflictException(
        'This leave type has history. Deactivate it instead so past records stay intact.',
      );
    }
    await this.prisma.leaveType.delete({ where: { id } });
    await this.audit(tenantId, actorUserId, 'leave.type.delete', id, { code: type.code });
    return { ok: true };
  }

  // ---- Policies --------------------------------------------------------------

  private policyView(policy: PolicyRow, employees: number) {
    return {
      id: policy.id,
      name: policy.name,
      description: policy.description,
      active: policy.active,
      isDefault: policy.isDefault,
      gradeId: policy.gradeId,
      levelId: policy.levelId,
      employmentTypeId: policy.employmentTypeId,
      locationId: policy.locationId,
      departmentId: policy.departmentId,
      employees,
      rules: policy.rules.map((rule) => ({
        id: rule.id,
        leaveTypeId: rule.leaveTypeId,
        code: rule.leaveType.code,
        type: rule.leaveType.name,
        annualDays: rule.annualDays,
        accrual: rule.accrual,
        prorateJoiners: rule.prorateJoiners,
        carryForwardCap: rule.carryForwardCap,
        maxBalance: rule.maxBalance,
      })),
    };
  }

  async listPolicies(tenantId: string) {
    const [policies, employees] = await Promise.all([
      this.prisma.leavePolicy.findMany({
        where: { tenantId },
        include: POLICY_INCLUDE,
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      }),
      this.prisma.employee.findMany({
        where: { tenantId, user: { status: 'ACTIVE' } },
        select: {
          gradeId: true,
          levelId: true,
          employmentTypeId: true,
          locationId: true,
          departmentId: true,
        },
      }),
    ]);
    const counts = new Map<string, number>();
    for (const employee of employees) {
      const match = resolvePolicy(policies, employee);
      if (match) counts.set(match.id, (counts.get(match.id) ?? 0) + 1);
    }
    return policies.map((policy) => this.policyView(policy, counts.get(policy.id) ?? 0));
  }

  private async assertFilters(tenantId: string, dto: SavePolicyDto) {
    const checks: Array<[string | null | undefined, () => Promise<unknown>, string]> = [
      [dto.gradeId, () => this.prisma.jobGrade.findFirst({ where: { id: dto.gradeId!, tenantId } }), 'Grade'],
      [dto.levelId, () => this.prisma.jobLevel.findFirst({ where: { id: dto.levelId!, tenantId } }), 'Level'],
      [
        dto.employmentTypeId,
        () => this.prisma.employmentTypeMaster.findFirst({ where: { id: dto.employmentTypeId!, tenantId } }),
        'Employment type',
      ],
      [
        dto.locationId,
        () => this.prisma.location.findFirst({ where: { id: dto.locationId!, tenantId } }),
        'Location',
      ],
      [
        dto.departmentId,
        () => this.prisma.department.findFirst({ where: { id: dto.departmentId!, tenantId } }),
        'Department',
      ],
    ];
    for (const [value, find, label] of checks) {
      if (value && !(await find())) throw new BadRequestException(`${label} not found.`);
    }
  }

  private filterData(dto: SavePolicyDto) {
    const blank = (value: string | null | undefined) => (value ? value : null);
    const data: Prisma.LeavePolicyUncheckedUpdateInput = {};
    if (dto.gradeId !== undefined) data.gradeId = blank(dto.gradeId);
    if (dto.levelId !== undefined) data.levelId = blank(dto.levelId);
    if (dto.employmentTypeId !== undefined) data.employmentTypeId = blank(dto.employmentTypeId);
    if (dto.locationId !== undefined) data.locationId = blank(dto.locationId);
    if (dto.departmentId !== undefined) data.departmentId = blank(dto.departmentId);
    return data;
  }

  async createPolicy(tenantId: string, actorUserId: string, dto: SavePolicyDto) {
    const name = dto.name?.trim();
    if (!name) throw new BadRequestException('Enter a policy name.');
    await this.assertFilters(tenantId, dto);
    const filters = this.filterData(dto);
    const hasFilter = Object.values(filters).some((value) => value);
    if (!dto.isDefault && !hasFilter) {
      throw new BadRequestException('Choose at least one filter (grade, level, type, location or department).');
    }
    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.leavePolicy.updateMany({ where: { tenantId, isDefault: true }, data: { isDefault: false } });
      }
      return tx.leavePolicy.create({
        data: {
          ...(filters as Partial<Prisma.LeavePolicyUncheckedCreateInput>),
          tenantId,
          name,
          description: dto.description?.trim() ?? '',
          active: dto.active ?? true,
          isDefault: Boolean(dto.isDefault),
        },
        include: POLICY_INCLUDE,
      });
    });
    await this.audit(tenantId, actorUserId, 'leave.policy.create', created.id, { name });
    return this.policyView(created, 0);
  }

  async updatePolicy(tenantId: string, actorUserId: string, id: string, dto: SavePolicyDto) {
    const policy = await this.prisma.leavePolicy.findFirst({ where: { id, tenantId } });
    if (!policy) throw new NotFoundException('Policy not found.');
    await this.assertFilters(tenantId, dto);
    const filters = this.filterData(dto);
    const merged = { ...policy, ...filters } as typeof policy;
    const willBeDefault = dto.isDefault ?? policy.isDefault;
    const hasFilter = Boolean(
      merged.gradeId || merged.levelId || merged.employmentTypeId || merged.locationId || merged.departmentId,
    );
    if (!willBeDefault && !hasFilter) {
      throw new BadRequestException('Choose at least one filter, or make this the default policy.');
    }
    if (policy.isDefault && dto.isDefault === false) {
      throw new BadRequestException('Make another policy the default instead of unsetting this one.');
    }
    const saved = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.leavePolicy.updateMany({
          where: { tenantId, isDefault: true, NOT: { id } },
          data: { isDefault: false },
        });
      }
      return tx.leavePolicy.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
          ...filters,
        },
        include: POLICY_INCLUDE,
      });
    });
    await this.audit(tenantId, actorUserId, 'leave.policy.update', id, { name: saved.name });
    await this.entitlement.runAccrual(tenantId);
    return (await this.listPolicies(tenantId)).find((item) => item.id === id);
  }

  async deletePolicy(tenantId: string, actorUserId: string, id: string) {
    const policy = await this.prisma.leavePolicy.findFirst({ where: { id, tenantId } });
    if (!policy) throw new NotFoundException('Policy not found.');
    if (policy.isDefault) throw new BadRequestException('The default policy cannot be deleted.');
    await this.prisma.leavePolicy.delete({ where: { id } });
    await this.audit(tenantId, actorUserId, 'leave.policy.delete', id, { name: policy.name });
    await this.entitlement.runAccrual(tenantId);
    return { ok: true };
  }

  async saveRules(tenantId: string, actorUserId: string, id: string, dto: SavePolicyRulesDto) {
    const policy = await this.prisma.leavePolicy.findFirst({ where: { id, tenantId } });
    if (!policy) throw new NotFoundException('Policy not found.');
    const ids = dto.rules.map((rule) => rule.leaveTypeId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Each leave type can appear only once in a policy.');
    }
    const types = await this.prisma.leaveType.findMany({ where: { tenantId, id: { in: ids } } });
    if (types.length !== ids.length) throw new BadRequestException('One of the leave types was not found.');
    await this.prisma.$transaction(async (tx) => {
      await tx.leavePolicyRule.deleteMany({ where: { policyId: id } });
      if (dto.rules.length) {
        await tx.leavePolicyRule.createMany({
          data: dto.rules.map((rule) => ({
            policyId: id,
            leaveTypeId: rule.leaveTypeId,
            annualDays: rule.annualDays,
            accrual: rule.accrual,
            prorateJoiners: rule.prorateJoiners ?? true,
            carryForwardCap: rule.carryForwardCap === undefined ? 0 : rule.carryForwardCap,
            maxBalance: rule.maxBalance ?? null,
          })),
        });
      }
    });
    await this.audit(tenantId, actorUserId, 'leave.policy.rules', id, { rules: dto.rules.length });
    // New or changed rules apply straight away; credits already given are never doubled.
    await this.entitlement.runAccrual(tenantId);
    return (await this.listPolicies(tenantId)).find((item) => item.id === id);
  }

  // ---- Settings --------------------------------------------------------------

  async settings(tenantId: string) {
    const [startMonth, cycle, setting] = await Promise.all([
      this.ledger.startMonth(tenantId),
      this.ledger.currentCycle(tenantId),
      this.prisma.leaveSetting.findUnique({ where: { tenantId } }),
    ]);
    return {
      leaveYearStartMonth: startMonth,
      cycle,
      lastAccrualAt: setting?.lastAccrualAt?.toISOString() ?? null,
    };
  }

  async updateSettings(tenantId: string, actorUserId: string, dto: LeaveSettingsDto) {
    const current = await this.ledger.startMonth(tenantId);
    if (current !== dto.leaveYearStartMonth) {
      const entries = await this.prisma.leaveLedger.count({ where: { tenantId } });
      if (entries > 0) {
        throw new ConflictException(
          'The leave year cannot change once balances exist, because it would reshuffle past years.',
        );
      }
    }
    await this.prisma.leaveSetting.upsert({
      where: { tenantId },
      update: { leaveYearStartMonth: dto.leaveYearStartMonth },
      create: { tenantId, leaveYearStartMonth: dto.leaveYearStartMonth },
    });
    await this.audit(tenantId, actorUserId, 'leave.settings.update', tenantId, {
      leaveYearStartMonth: dto.leaveYearStartMonth,
    });
    return this.settings(tenantId);
  }
}
