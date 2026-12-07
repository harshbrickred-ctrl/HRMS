import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { LeaveType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from '../attendance/attendance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { addDays, dateOnlyUtc, isoFromDateOnly } from '../attendance/clock';
import { LEAVE_OFFICER_CODES } from '../rbac/role-matrix';
import { eachWorkingDate, workingDaysBetween } from './leave-days';
import { LeaveEntitlementService } from './leave-entitlement.service';
import { LeaveLedgerService } from './leave-ledger.service';
import type { ApplyLeaveDto, ApplyLeaveForEmployeeDto, LeaveDecisionDto } from './dto/leave.dto';

function assertDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('Date must be YYYY-MM-DD.');
  }
  return value;
}

function resolveLeaveHalves(dto: ApplyLeaveDto, fromDate: string, toDate: string) {
  const explicit =
    dto.fromHalfStart !== undefined ||
    dto.fromHalfEnd !== undefined ||
    dto.toHalfStart !== undefined ||
    dto.toHalfEnd !== undefined;
  if (explicit) {
    return {
      fromHalfStart: Boolean(dto.fromHalfStart),
      fromHalfEnd: Boolean(dto.fromHalfEnd),
      toHalfStart: Boolean(dto.toHalfStart),
      toHalfEnd: Boolean(dto.toHalfEnd),
    };
  }
  if (fromDate === toDate) {
    return {
      fromHalfStart: Boolean(dto.halfDayStart) && !dto.halfDayEnd,
      fromHalfEnd: Boolean(dto.halfDayEnd) && !dto.halfDayStart,
      toHalfStart: false,
      toHalfEnd: false,
    };
  }
  return {
    fromHalfStart: false,
    fromHalfEnd: Boolean(dto.halfDayStart),
    toHalfStart: Boolean(dto.halfDayEnd),
    toHalfEnd: false,
  };
}

const LEAVE_OFFICERS = new Set<string>(LEAVE_OFFICER_CODES);

const REQUEST_INCLUDE = { leaveType: { select: { name: true } } } as const;

type RequestRow = Prisma.LeaveRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

/** What clients need to show and validate a leave type. */
export function leaveTypeView(type: LeaveType) {
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    description: type.description,
    active: type.active,
    sortOrder: type.sortOrder,
    isPaid: type.isPaid,
    usesBalance: type.usesBalance,
    allowHalfDay: type.allowHalfDay,
    pastDays: type.pastDays,
    futureDays: type.futureDays,
    sandwichRule: type.sandwichRule,
    minNoticeDays: type.minNoticeDays,
    maxConsecutiveDays: type.maxConsecutiveDays,
    requiresReason: type.requiresReason,
  };
}

@Injectable()
export class LeaveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
    private readonly notifications: NotificationsService,
    private readonly ledger: LeaveLedgerService,
    private readonly entitlement: LeaveEntitlementService,
  ) {}

  async myLeave(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('No employee profile for this login.');
    await this.entitlement.catchUp(user.tenantId);
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    const [types, cycle] = await Promise.all([
      this.prisma.leaveType.findMany({
        where: { tenantId: user.tenantId, active: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.ledger.currentCycle(user.tenantId),
    ]);
    if (!employee) {
      return {
        balances: types.map((type) => this.balanceRow(type, null)),
        requests: [],
        holidays: await this.holidayDates(user.tenantId, null),
        types: types.map(leaveTypeView),
        cycle,
      };
    }
    const [figures, requests, holidays] = await Promise.all([
      this.ledger.computeMany(user.tenantId, cycle.start),
      this.prisma.leaveRequest.findMany({
        where: { employeeId: employee.id },
        include: REQUEST_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.holidayDates(employee.tenantId, employee.locationId),
    ]);
    return {
      balances: types.map((type) =>
        this.balanceRow(type, figures.get(`${employee.id}:${type.id}`) ?? null),
      ),
      requests: requests.map((row) => this.view(row)),
      holidays,
      types: types.map(leaveTypeView),
      cycle,
    };
  }

  async apply(userId: string, dto: ApplyLeaveDto) {
    const employee = await this.employeeByUser(userId);
    return this.createRequest(employee, dto, false);
  }

  async applyForEmployee(actorUserId: string, dto: ApplyLeaveForEmployeeDto) {
    const actor = await this.actor(actorUserId);
    if (!actor.officer) {
      throw new ForbiddenException('Only HR or an admin can apply leave for an employee.');
    }
    const employee = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, tenantId: actor.tenantId },
    });
    if (!employee) throw new NotFoundException('Employee not found.');
    return this.createRequest(employee, dto, true);
  }

  private async createRequest(
    employee: {
      id: string;
      tenantId: string;
      userId: string | null;
      managerId: string | null;
      locationId: string | null;
      firstName: string;
      lastName: string;
    },
    dto: ApplyLeaveDto,
    onBehalf: boolean,
  ) {
    const fromDate = assertDate(dto.fromDate);
    const toDate = assertDate(dto.toDate || dto.fromDate);
    if (toDate < fromDate) throw new BadRequestException('End date cannot be before start date.');

    const type = await this.prisma.leaveType.findFirst({
      where: { tenantId: employee.tenantId, code: dto.code, active: true },
    });
    if (!type) throw new BadRequestException('Unknown leave type.');

    const halves = resolveLeaveHalves(dto, fromDate, toDate);
    const anyHalf =
      halves.fromHalfStart || halves.fromHalfEnd || halves.toHalfStart || halves.toHalfEnd;
    if (anyHalf && !type.allowHalfDay) {
      throw new BadRequestException(`${type.name} cannot be taken as a half day.`);
    }
    if (fromDate === toDate && ((halves.fromHalfStart && halves.fromHalfEnd) || halves.toHalfStart || halves.toHalfEnd)) {
      throw new BadRequestException('On a single day, choose either Half Day Start or Half Day End.');
    }
    if (fromDate !== toDate && halves.fromHalfStart && halves.fromHalfEnd) {
      throw new BadRequestException('On the From date, choose either Half Day Start or Half Day End.');
    }
    if (fromDate !== toDate && halves.toHalfStart && halves.toHalfEnd) {
      throw new BadRequestException('On the To date, choose either Half Day Start or Half Day End.');
    }
    const reason = dto.reason?.trim() ?? '';
    if (type.requiresReason && !reason) {
      throw new BadRequestException(`A reason is required for ${type.name}.`);
    }

    const today = this.ledger.today();
    if (!onBehalf) {
      if (type.pastDays != null && fromDate < addDays(today, -type.pastDays)) {
        throw new BadRequestException(
          type.pastDays === 0
            ? 'Leave cannot be applied for a past date.'
            : `${type.name} can be applied up to ${type.pastDays} day(s) back.`,
        );
      }
      if (type.futureDays != null && toDate > addDays(today, type.futureDays)) {
        throw new BadRequestException(
          type.futureDays === 0
            ? `${type.name} cannot be applied for a future date.`
            : `${type.name} can be applied up to ${type.futureDays} day(s) ahead.`,
        );
      }
      if (type.minNoticeDays > 0 && fromDate < addDays(today, type.minNoticeDays)) {
        throw new BadRequestException(
          `${type.name} needs at least ${type.minNoticeDays} day(s) notice.`,
        );
      }
      if (!employee.managerId) {
        throw new BadRequestException('No manager is assigned for this leave request.');
      }
    }

    const holidays = await this.holidayIsoList(employee.tenantId, employee.locationId);
    const fromIsHalf = halves.fromHalfStart !== halves.fromHalfEnd;
    const toIsHalf = fromDate !== toDate && halves.toHalfStart !== halves.toHalfEnd;
    const days = workingDaysBetween(
      fromDate,
      toDate,
      holidays,
      fromIsHalf,
      toIsHalf,
      type.sandwichRule,
    );
    if (days <= 0) throw new BadRequestException('Selected range has no working days.');
    if (!onBehalf && type.maxConsecutiveDays != null && days > type.maxConsecutiveDays) {
      throw new BadRequestException(
        `${type.name} is limited to ${type.maxConsecutiveDays} day(s) at a time.`,
      );
    }

    if (type.usesBalance) {
      const cycle = await this.ledger.cycleFor(employee.tenantId, fromDate);
      const figures = await this.ledger.compute(this.prisma, employee.id, type.id, cycle.start);
      const left = Math.max(0, figures.available);
      if (days > left) {
        throw new BadRequestException(`Only ${left} day(s) available for ${type.name}.`);
      }
    }

    const overlap = await this.prisma.leaveRequest.findFirst({
      where: {
        employeeId: employee.id,
        status: { in: ['Pending', 'Approved'] },
        fromDate: { lte: dateOnlyUtc(toDate) },
        toDate: { gte: dateOnlyUtc(fromDate) },
      },
    });
    if (overlap) {
      throw new ConflictException('Another leave request already covers part of that range.');
    }

    const request = await this.prisma.$transaction(async (tx) => {
      const created = await tx.leaveRequest.create({
        data: {
          tenantId: employee.tenantId,
          employeeId: employee.id,
          leaveTypeId: type.id,
          code: type.code,
          type: type.name,
          fromDate: dateOnlyUtc(fromDate),
          toDate: dateOnlyUtc(toDate),
          days,
          halfDayStart: fromIsHalf,
          halfDayEnd: toIsHalf,
          fromHalfStart: halves.fromHalfStart,
          fromHalfEnd: halves.fromHalfEnd,
          toHalfStart: fromDate === toDate ? false : halves.toHalfStart,
          toHalfEnd: fromDate === toDate ? false : halves.toHalfEnd,
          reason,
          approverEmployeeId: employee.managerId,
        },
        include: REQUEST_INCLUDE,
      });
      await this.ledger.refresh(tx, employee.tenantId, employee.id, type.id);
      return created;
    });

    const manager = employee.managerId
      ? await this.prisma.employee.findUnique({ where: { id: employee.managerId } })
      : null;
    if (manager?.userId) {
      await this.notifications.notify({
        tenantId: employee.tenantId,
        userId: manager.userId,
        title: 'Leave request pending',
        body: `${employee.firstName} ${employee.lastName} · ${type.name} · ${fromDate}`,
        href: '/manager/inbox',
        kind: 'leave',
      });
    }
    await this.audit(employee.tenantId, employee.userId, 'leave.request.create', request.id, {
      code: type.code,
      days,
      onBehalf,
    });
    return this.view(request);
  }

  async withdraw(userId: string, id: string) {
    const employee = await this.employeeByUser(userId);
    const request = await this.prisma.leaveRequest.findFirst({
      where: { id, employeeId: employee.id },
    });
    if (!request) throw new NotFoundException('Leave request not found.');
    if (request.status !== 'Pending') {
      throw new ConflictException('Only pending leave can be withdrawn.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.leaveRequest.update({
        where: { id: request.id },
        data: { status: 'Withdrawn', decidedAt: new Date() },
      });
      await this.ledger.refresh(tx, employee.tenantId, employee.id, request.leaveTypeId);
    });
    await this.audit(employee.tenantId, employee.userId, 'leave.request.withdraw', request.id, {});
    return this.myLeave(userId);
  }

  async teamLeave(userId: string) {
    const manager = await this.employeeByUser(userId);
    const reports = await this.prisma.employee.findMany({
      where: { tenantId: manager.tenantId, managerId: manager.id },
    });
    const ids = reports.map((row) => row.id);
    const people = new Map(reports.map((row) => [row.id, row]));
    const requests = await this.prisma.leaveRequest.findMany({
      where: { tenantId: manager.tenantId, employeeId: { in: ids } },
      include: REQUEST_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return {
      requests: requests.map((row) => ({
        ...this.view(row),
        person: this.person(people.get(row.employeeId)),
      })),
    };
  }

  async companyLeave(userId: string) {
    const actor = await this.actor(userId);
    if (!actor.officer) {
      throw new ForbiddenException('Only HR or an admin can review company leave.');
    }
    const requests = await this.prisma.leaveRequest.findMany({
      where: { tenantId: actor.tenantId, status: 'Pending' },
      include: { ...REQUEST_INCLUDE, employee: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      requests: requests.map((row) => ({
        ...this.view(row),
        person: this.person(row.employee),
      })),
    };
  }

  async decide(userId: string, id: string, dto: LeaveDecisionDto) {
    const actor = await this.actor(userId);
    const request = await this.prisma.leaveRequest.findFirst({
      where: { id, tenantId: actor.tenantId },
      include: { employee: true, leaveType: true },
    });
    if (!request) throw new NotFoundException('Leave request not found.');
    const isManager = actor.employee != null && request.employee.managerId === actor.employee.id;
    if (!isManager && !actor.officer) {
      throw new ForbiddenException('Only the manager, HR, or an admin can decide this leave.');
    }
    if (request.status !== 'Pending') {
      throw new ConflictException('This leave request is already decided.');
    }
    if (dto.status === 'Rejected' && !dto.note?.trim()) {
      throw new BadRequestException('A comment is required to reject leave.');
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.status === 'Approved' && request.leaveType.usesBalance) {
        const cycle = await this.ledger.cycleFor(request.tenantId, isoFromDateOnly(request.fromDate), tx);
        // The request already counts as pending, so approving it does not change what is available.
        const figures = await this.ledger.compute(tx, request.employeeId, request.leaveTypeId, cycle.start);
        if (figures.available < 0) {
          const left = Math.max(0, figures.available + request.days);
          throw new BadRequestException(`Only ${left} day(s) left for ${request.leaveType.name}.`);
        }
      }
      await tx.leaveRequest.update({
        where: { id: request.id },
        data: {
          status: dto.status,
          decisionNote: dto.note?.trim() ?? '',
          decidedAt: new Date(),
        },
      });
      await this.ledger.refresh(tx, request.tenantId, request.employeeId, request.leaveTypeId);
    });

    if (dto.status === 'Approved') {
      const holidays = await this.holidayIsoList(
        request.tenantId,
        request.employee.locationId,
      );
      const dates = eachWorkingDate(
        isoFromDateOnly(request.fromDate),
        isoFromDateOnly(request.toDate),
        holidays,
      );
      await this.attendance.markLeaveDays(
        request.employeeId,
        dates,
        `Approved leave: ${request.reason}`,
      );
    }

    if (request.employee.userId) {
      await this.notifications.notify({
        tenantId: request.tenantId,
        userId: request.employee.userId,
        title: dto.status === 'Approved' ? 'Leave approved' : 'Leave rejected',
        body: `${request.leaveType.name} · ${isoFromDateOnly(request.fromDate)}`,
        href: '/ess/leave',
        kind: 'leave',
      });
    }
    await this.audit(actor.tenantId, actor.userId, 'leave.request.decide', request.id, {
      status: dto.status,
    });
    return this.view(
      await this.prisma.leaveRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: REQUEST_INCLUDE,
      }),
    );
  }

  /**
   * Admin correction: reverse an approved leave. The balance returns because used is derived
   * from approved requests, and the leave marks on attendance are cleared.
   */
  async cancel(actorUserId: string, id: string, reason: string) {
    const actor = await this.actor(actorUserId);
    const note = reason?.trim();
    if (!note) throw new BadRequestException('A reason is required to cancel leave.');
    const request = await this.prisma.leaveRequest.findFirst({
      where: { id, tenantId: actor.tenantId },
      include: { employee: true, leaveType: true },
    });
    if (!request) throw new NotFoundException('Leave request not found.');
    if (request.status !== 'Approved') {
      throw new ConflictException(
        'Only approved leave can be cancelled. Reject or withdraw pending leave instead.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.leaveRequest.update({
        where: { id: request.id },
        data: {
          status: 'Cancelled',
          cancelledAt: new Date(),
          cancelledById: actor.userId,
          cancelReason: note,
        },
      });
      await this.ledger.refresh(tx, request.tenantId, request.employeeId, request.leaveTypeId);
    });

    const holidays = await this.holidayIsoList(request.tenantId, request.employee.locationId);
    const dates = eachWorkingDate(
      isoFromDateOnly(request.fromDate),
      isoFromDateOnly(request.toDate),
      holidays,
    );
    await this.attendance.clearLeaveDays(request.employeeId, dates, `Leave cancelled: ${note}`);

    if (request.employee.userId) {
      await this.notifications.notify({
        tenantId: request.tenantId,
        userId: request.employee.userId,
        title: 'Leave cancelled',
        body: `${request.leaveType.name} · ${isoFromDateOnly(request.fromDate)} · ${note}`,
        href: '/ess/leave',
        kind: 'leave',
      });
    }
    await this.audit(actor.tenantId, actor.userId, 'leave.request.cancel', request.id, {
      reason: note,
      days: request.days,
    });
    return this.view(
      await this.prisma.leaveRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: REQUEST_INCLUDE,
      }),
    );
  }

  async pendingCount(tenantId: string) {
    return this.prisma.leaveRequest.count({
      where: { tenantId, status: 'Pending' },
    });
  }

  private async holidayDates(tenantId: string, locationId: string | null) {
    const rows = await this.prisma.holiday.findMany({ where: { tenantId } });
    return rows
      .filter((row) => row.locationId == null || row.locationId === locationId)
      .map((row) => ({ date: isoFromDateOnly(row.holidayDate), name: row.name }));
  }

  private async holidayIsoList(tenantId: string, locationId: string | null) {
    const rows = await this.holidayDates(tenantId, locationId);
    return rows.map((row) => row.date);
  }

  private balanceRow(
    type: LeaveType,
    figures: { entitled: number; used: number; pending: number; available: number } | null,
  ) {
    const row = figures ?? { entitled: 0, used: 0, pending: 0, available: 0 };
    return {
      leaveTypeId: type.id,
      code: type.code,
      type: type.name,
      usesBalance: type.usesBalance,
      isPaid: type.isPaid,
      entitled: row.entitled,
      used: row.used,
      pending: row.pending,
      available: type.usesBalance ? Math.max(0, row.available) : 0,
    };
  }

  private async isLeaveOfficer(userId: string) {
    const rows = await this.prisma.userRole.findMany({
      where: { userId },
      include: { role: { select: { code: true } } },
    });
    return rows.some((row) => LEAVE_OFFICERS.has(row.role.code));
  }

  private async actor(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('No employee profile for this login.');
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    return {
      userId: user.id,
      tenantId: user.tenantId,
      employee,
      officer: await this.isLeaveOfficer(userId),
    };
  }

  private async employeeByUser(userId: string) {
    const employee = await this.prisma.employee.findUnique({ where: { userId } });
    if (!employee) throw new NotFoundException('No employee profile for this login.');
    return employee;
  }

  /** Public so the admin API returns requests in exactly the same shape. */
  view(row: RequestRow) {
    const name = row.leaveType?.name ?? row.type;
    return {
      id: row.id,
      employeeId: row.employeeId,
      leaveTypeId: row.leaveTypeId,
      code: row.code,
      type: name,
      typeCode: row.code,
      startDate: isoFromDateOnly(row.fromDate),
      endDate: isoFromDateOnly(row.toDate),
      days: row.days,
      halfDayStart: row.halfDayStart,
      halfDayEnd: row.halfDayEnd,
      fromHalfStart: row.fromHalfStart,
      fromHalfEnd: row.fromHalfEnd,
      toHalfStart: row.toHalfStart,
      toHalfEnd: row.toHalfEnd,
      reason: row.reason,
      status: row.status,
      decisionNote: row.decisionNote,
      decidedAt: row.decidedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancelReason: row.cancelReason,
      submittedAt: row.createdAt.toISOString(),
    };
  }

  person(employee?: { id: string; firstName: string; lastName: string; photo: string; employeeCode: string } | null) {
    if (!employee) return null;
    return {
      id: employee.id,
      name: `${employee.firstName} ${employee.lastName}`,
      photo: employee.photo,
      employeeCode: employee.employeeCode,
    };
  }

  private async audit(
    tenantId: string,
    actorUserId: string | null,
    action: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ) {
    await this.prisma.auditEvent.create({
      data: {
        tenantId,
        actorUserId,
        action,
        entityType: 'leave',
        entityId,
        metadata: metadata as object,
      },
    });
  }
}
