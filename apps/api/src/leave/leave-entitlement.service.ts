import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { dateOnlyUtc, isoFromDateOnly } from '../attendance/clock';
import {
  carryForward,
  creditWithinMax,
  dueAccruals,
  eligibleStartIndex,
  resolvePolicy,
  roundHalf,
  scheduledAccruals,
  type PolicyFilterFacts,
} from './leave-accrual';
import {
  cycleEndFor,
  cycleLabel,
  monthIndexInCycle,
  nextCycleStart,
  previousCycleStart,
} from './leave-cycle';
import { LeaveLedgerService, type CycleInfo, type Db } from './leave-ledger.service';

type PolicyWithRules = Prisma.LeavePolicyGetPayload<{
  include: { rules: { include: { leaveType: true } } };
}>;

type EmployeeFacts = PolicyFilterFacts & {
  id: string;
  tenantId: string;
  dateOfJoining: Date | null;
};

const EMPLOYEE_FACTS = {
  id: true,
  tenantId: true,
  dateOfJoining: true,
  gradeId: true,
  levelId: true,
  employmentTypeId: true,
  locationId: true,
  departmentId: true,
} as const;

export type AccrualResult = {
  employees: number;
  entries: number;
  days: number;
  asOf: string;
  cycle: CycleInfo;
};

@Injectable()
export class LeaveEntitlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LeaveLedgerService,
  ) {}

  private loadPolicies(tenantId: string, db: Db = this.prisma) {
    return db.leavePolicy.findMany({
      where: { tenantId, active: true },
      include: { rules: { include: { leaveType: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Policy that applies to a person right now, or null when none is configured. */
  policyFor(policies: PolicyWithRules[], employee: PolicyFilterFacts) {
    return resolvePolicy(policies, employee);
  }

  /** Credits everything due so far this leave year for one person. Safe to repeat. */
  async provisionEmployee(tenantId: string, employeeId: string, asOf?: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, tenantId },
      select: EMPLOYEE_FACTS,
    });
    if (!employee) return { entries: 0, days: 0 };
    const policies = await this.loadPolicies(tenantId);
    const cycle = await this.ledger.cycleFor(tenantId, asOf ?? this.ledger.today());
    return this.provision(employee, policies, cycle, asOf ?? this.ledger.today());
  }

  private async provision(
    employee: EmployeeFacts,
    policies: PolicyWithRules[],
    cycle: CycleInfo,
    asOf: string,
  ) {
    const policy = resolvePolicy(policies, employee);
    if (!policy) return { entries: 0, days: 0 };

    const joinIso = employee.dateOfJoining ? isoFromDateOnly(employee.dateOfJoining) : null;
    const monthIndex = monthIndexInCycle(cycle.start, asOf);
    const cycleDate = dateOnlyUtc(cycle.start);
    let entries = 0;
    let days = 0;

    for (const rule of policy.rules) {
      const type = rule.leaveType;
      if (!type.active || !type.usesBalance) continue;

      const eligibleStart = eligibleStartIndex(cycle.start, joinIso, rule.prorateJoiners);
      const due = dueAccruals(scheduledAccruals(rule, cycle.start, eligibleStart), monthIndex);
      const existing = await this.prisma.leaveLedger.findMany({
        where: {
          employeeId: employee.id,
          leaveTypeId: type.id,
          cycleStart: cycleDate,
        },
        select: { kind: true, periodKey: true, days: true },
      });
      const existingKeys = new Set(
        existing.filter((row) => row.kind === 'ACCRUAL').map((row) => row.periodKey),
      );
      let entitled = existing.reduce((sum, row) => sum + row.days, 0);
      const dueKeys = new Set(due.map((item) => item.periodKey));
      const shapeChanged = [...existingKeys].some(
        (key) => key != null && !key.startsWith('P') && !dueKeys.has(key),
      );

      const rows: Prisma.LeaveLedgerCreateManyInput[] = [];
      if (shapeChanged) {
        // The policy changed shape (for example upfront to monthly). Bring the accrued total
        // in line once, instead of crediting the same leave twice.
        const accrued = existing
          .filter((row) => row.kind === 'ACCRUAL')
          .reduce((sum, row) => sum + row.days, 0);
        const target = roundHalf(due.reduce((sum, item) => sum + item.days, 0));
        const delta = roundHalf(target - accrued);
        if (delta !== 0) {
          rows.push({
            tenantId: employee.tenantId,
            employeeId: employee.id,
            leaveTypeId: type.id,
            cycleStart: cycleDate,
            kind: 'ACCRUAL',
            days: delta,
            periodKey: `P${asOf}`,
            reason: 'Policy change reconciliation',
          });
        }
      } else {
        for (const item of due) {
          if (existingKeys.has(item.periodKey)) continue;
          const credit = creditWithinMax(item.days, entitled, rule.maxBalance);
          entitled += credit;
          rows.push({
            tenantId: employee.tenantId,
            employeeId: employee.id,
            leaveTypeId: type.id,
            cycleStart: cycleDate,
            kind: 'ACCRUAL',
            days: credit,
            periodKey: item.periodKey,
            reason: `${policy.name}: ${item.periodKey}`,
          });
        }
      }

      if (rows.length > 0) {
        const created = await this.prisma.leaveLedger.createMany({ data: rows, skipDuplicates: true });
        entries += created.count;
        days += rows.reduce((sum, row) => sum + row.days, 0);
      }
      await this.ledger.refresh(this.prisma, employee.tenantId, employee.id, type.id);
    }
    return { entries, days: roundHalf(days) };
  }

  /** Credits every active person. Idempotent, so it can run daily or on demand. */
  async runAccrual(tenantId: string, asOf?: string): Promise<AccrualResult> {
    const today = asOf ?? this.ledger.today();
    const cycle = await this.ledger.cycleFor(tenantId, today);
    const [policies, employees] = await Promise.all([
      this.loadPolicies(tenantId),
      this.prisma.employee.findMany({
        where: { tenantId, user: { status: 'ACTIVE' } },
        select: EMPLOYEE_FACTS,
      }),
    ]);
    let entries = 0;
    let days = 0;
    for (const employee of employees) {
      const result = await this.provision(employee, policies, cycle, today);
      entries += result.entries;
      days += result.days;
    }
    await this.prisma.leaveSetting.upsert({
      where: { tenantId },
      update: { lastAccrualAt: new Date() },
      create: { tenantId, lastAccrualAt: new Date() },
    });
    return { employees: employees.length, entries, days: roundHalf(days), asOf: today, cycle };
  }

  /** Runs accrual once per day, the first time anyone opens leave. Never throws. */
  async catchUp(tenantId: string) {
    try {
      const setting = await this.prisma.leaveSetting.findUnique({ where: { tenantId } });
      const last = setting?.lastAccrualAt;
      if (last) {
        const lastDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(last);
        if (lastDay === this.ledger.today()) return;
      }
      await this.runAccrual(tenantId);
    } catch {
      // Reading leave must still work if accrual hits a problem; admins can rerun it.
    }
  }

  private async yearEndRows(tenantId: string, closing: string) {
    const startMonth = await this.ledger.startMonth(tenantId);
    const next = nextCycleStart(closing);
    const [policies, employees, types, figures, existing] = await Promise.all([
      this.loadPolicies(tenantId),
      this.prisma.employee.findMany({
        where: { tenantId, user: { status: 'ACTIVE' } },
        select: { ...EMPLOYEE_FACTS, firstName: true, lastName: true, employeeCode: true },
        orderBy: { employeeCode: 'asc' },
      }),
      this.prisma.leaveType.findMany({ where: { tenantId }, orderBy: { sortOrder: 'asc' } }),
      this.ledger.computeMany(tenantId, closing),
      this.prisma.leaveLedger.findMany({
        where: {
          tenantId,
          OR: [
            { cycleStart: dateOnlyUtc(closing), kind: 'LAPSE' },
            { cycleStart: dateOnlyUtc(next), kind: 'CARRY_FORWARD' },
          ],
        },
        select: { employeeId: true, leaveTypeId: true },
      }),
    ]);
    const closed = new Set(existing.map((row) => `${row.employeeId}:${row.leaveTypeId}`));
    const typeMap = new Map(types.map((type) => [type.id, type]));
    const rows = [];
    for (const employee of employees) {
      const policy = resolvePolicy(policies, employee);
      if (!policy) continue;
      for (const rule of policy.rules) {
        const type = typeMap.get(rule.leaveTypeId);
        if (!type || !type.usesBalance) continue;
        const key = `${employee.id}:${type.id}`;
        const figure = figures.get(key) ?? { entitled: 0, used: 0, pending: 0, available: 0 };
        if (figure.entitled === 0 && figure.used === 0 && figure.pending === 0) continue;
        const { carried, lapsed } = carryForward(figure.available, rule.carryForwardCap);
        rows.push({
          employeeId: employee.id,
          employeeCode: employee.employeeCode,
          name: `${employee.firstName} ${employee.lastName}`.trim(),
          leaveTypeId: type.id,
          code: type.code,
          type: type.name,
          entitled: figure.entitled,
          used: figure.used,
          pending: figure.pending,
          closing: figure.available,
          carried,
          lapsed,
          closed: closed.has(key),
        });
      }
    }
    return { startMonth, next, rows };
  }

  private async resolveClosingCycle(tenantId: string, requested?: string) {
    const current = await this.ledger.currentCycle(tenantId);
    const closing = requested
      ? (await this.ledger.cycleFor(tenantId, requested)).start
      : previousCycleStart(current.start);
    if (cycleEndFor(closing) >= this.ledger.today()) {
      throw new BadRequestException('That leave year has not ended yet.');
    }
    return closing;
  }

  async yearEndPreview(tenantId: string, requested?: string) {
    const closing = await this.resolveClosingCycle(tenantId, requested);
    const { rows, next } = await this.yearEndRows(tenantId, closing);
    return {
      closing: {
        start: closing,
        end: cycleEndFor(closing),
        label: cycleLabel(closing),
      },
      next: { start: next, end: cycleEndFor(next), label: cycleLabel(next) },
      rows,
      totals: {
        carried: roundHalf(rows.reduce((sum, row) => sum + row.carried, 0)),
        lapsed: roundHalf(rows.reduce((sum, row) => sum + row.lapsed, 0)),
        open: rows.filter((row) => !row.closed && (row.carried > 0 || row.lapsed > 0)).length,
      },
    };
  }

  async yearEndClose(tenantId: string, actorUserId: string, requested?: string) {
    const closing = await this.resolveClosingCycle(tenantId, requested);
    const { rows, next } = await this.yearEndRows(tenantId, closing);
    const closingDate = dateOnlyUtc(closing);
    const nextDate = dateOnlyUtc(next);
    const lapse: Prisma.LeaveLedgerCreateManyInput[] = [];
    const carry: Prisma.LeaveLedgerCreateManyInput[] = [];
    for (const row of rows) {
      if (row.lapsed > 0) {
        lapse.push({
          tenantId,
          employeeId: row.employeeId,
          leaveTypeId: row.leaveTypeId,
          cycleStart: closingDate,
          kind: 'LAPSE',
          days: -row.lapsed,
          periodKey: `LP${closing.slice(0, 4)}`,
          reason: `Year-end lapse for ${cycleLabel(closing)}`,
          actorUserId,
        });
      }
      if (row.carried > 0) {
        carry.push({
          tenantId,
          employeeId: row.employeeId,
          leaveTypeId: row.leaveTypeId,
          cycleStart: nextDate,
          kind: 'CARRY_FORWARD',
          days: row.carried,
          periodKey: `CF${next.slice(0, 4)}`,
          reason: `Carried forward from ${cycleLabel(closing)}`,
          actorUserId,
        });
      }
    }
    const lapsed = lapse.length
      ? (await this.prisma.leaveLedger.createMany({ data: lapse, skipDuplicates: true })).count
      : 0;
    const carried = carry.length
      ? (await this.prisma.leaveLedger.createMany({ data: carry, skipDuplicates: true })).count
      : 0;
    await this.prisma.auditEvent.create({
      data: {
        tenantId,
        actorUserId,
        action: 'leave.year.close',
        entityType: 'leave',
        entityId: closing,
        metadata: { closing, next, lapsedEntries: lapsed, carriedEntries: carried } as object,
      },
    });
    // Opening the next year credits its own accrual on top of the carried days.
    const accrual = await this.runAccrual(tenantId);
    return { closing, next, lapsedEntries: lapsed, carriedEntries: carried, accrual };
  }
}
