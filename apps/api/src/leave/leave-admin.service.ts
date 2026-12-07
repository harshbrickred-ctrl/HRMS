import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { LeaveRequestStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from '../attendance/attendance.service';
import { dateOnlyUtc } from '../attendance/clock';
import type { HolidayDto } from '../attendance/dto/attendance.dto';
import { LeaveEntitlementService } from './leave-entitlement.service';
import { LeaveLedgerService } from './leave-ledger.service';
import { LeaveService } from './leave.service';

const STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'];

export type AdminRequestQuery = {
  status?: string;
  employeeId?: string;
  leaveTypeId?: string;
  departmentId?: string;
  from?: string;
  to?: string;
  q?: string;
  limit?: string;
};

function validDate(value: string | undefined, label: string) {
  if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`${label} must be YYYY-MM-DD.`);
  }
  return value;
}

function fullName(person: { firstName: string; lastName: string }) {
  return `${person.firstName} ${person.lastName}`.trim();
}

/** Requests, balances and holidays for the Leave Admin screen. */
@Injectable()
export class LeaveAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leave: LeaveService,
    private readonly ledger: LeaveLedgerService,
    private readonly entitlement: LeaveEntitlementService,
    private readonly attendance: AttendanceService,
  ) {}

  async overview(tenantId: string) {
    const today = this.ledger.today();
    const [pending, onLeaveToday, cycle, setting] = await Promise.all([
      this.prisma.leaveRequest.count({ where: { tenantId, status: 'Pending' } }),
      this.prisma.leaveRequest.count({
        where: {
          tenantId,
          status: 'Approved',
          fromDate: { lte: dateOnlyUtc(today) },
          toDate: { gte: dateOnlyUtc(today) },
        },
      }),
      this.ledger.currentCycle(tenantId),
      this.prisma.leaveSetting.findUnique({ where: { tenantId } }),
    ]);
    return {
      pending,
      onLeaveToday,
      cycle,
      lastAccrualAt: setting?.lastAccrualAt?.toISOString() ?? null,
    };
  }

  // ---- Requests --------------------------------------------------------------

  async requests(tenantId: string, query: AdminRequestQuery) {
    const from = validDate(query.from, 'From');
    const to = validDate(query.to, 'To');
    const statuses = (query.status ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    for (const status of statuses) {
      if (!STATUSES.includes(status)) throw new BadRequestException(`Unknown status: ${status}.`);
    }
    const needle = query.q?.trim();
    const where: Prisma.LeaveRequestWhereInput = {
      tenantId,
      ...(statuses.length ? { status: { in: statuses as LeaveRequestStatus[] } } : {}),
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.leaveTypeId ? { leaveTypeId: query.leaveTypeId } : {}),
      ...(from ? { toDate: { gte: dateOnlyUtc(from) } } : {}),
      ...(to ? { fromDate: { lte: dateOnlyUtc(to) } } : {}),
      employee: {
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(needle
          ? {
              OR: [
                { firstName: { contains: needle, mode: 'insensitive' } },
                { lastName: { contains: needle, mode: 'insensitive' } },
                { employeeCode: { contains: needle, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
    };
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 200));
    const rows = await this.prisma.leaveRequest.findMany({
      where,
      include: {
        leaveType: { select: { name: true } },
        employee: { include: { department: { select: { name: true } } } },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: limit,
    });
    return {
      requests: rows.map((row) => ({
        ...this.leave.view(row),
        person: this.leave.person(row.employee),
        department: row.employee.department?.name ?? '',
        canCancel: row.status === 'Approved',
      })),
    };
  }

  // ---- Balances --------------------------------------------------------------

  async balances(tenantId: string, query: { q?: string; departmentId?: string }) {
    const cycle = await this.ledger.currentCycle(tenantId);
    const needle = query.q?.trim();
    const [types, employees, figures] = await Promise.all([
      this.prisma.leaveType.findMany({
        where: { tenantId, active: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.employee.findMany({
        where: {
          tenantId,
          user: { status: 'ACTIVE' },
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
          ...(needle
            ? {
                OR: [
                  { firstName: { contains: needle, mode: 'insensitive' } },
                  { lastName: { contains: needle, mode: 'insensitive' } },
                  { employeeCode: { contains: needle, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: { department: { select: { name: true } } },
        orderBy: { employeeCode: 'asc' },
      }),
      this.ledger.computeMany(tenantId, cycle.start),
    ]);
    return {
      cycle,
      types: types.map((type) => ({
        id: type.id,
        code: type.code,
        name: type.name,
        usesBalance: type.usesBalance,
      })),
      rows: employees.map((employee) => ({
        employee: {
          id: employee.id,
          employeeCode: employee.employeeCode,
          name: fullName(employee),
          photo: employee.photo,
          department: employee.department?.name ?? '',
        },
        balances: Object.fromEntries(
          types.map((type) => {
            const figure = figures.get(`${employee.id}:${type.id}`) ?? {
              entitled: 0,
              used: 0,
              pending: 0,
              available: 0,
            };
            return [type.id, figure];
          }),
        ),
      })),
    };
  }

  async employeeBalances(tenantId: string, employeeId: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, tenantId },
      include: { department: { select: { name: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found.');
    const [balances, history] = await Promise.all([
      this.ledger.balancesFor(tenantId, employeeId),
      this.ledger.ledger(tenantId, employeeId),
    ]);
    return {
      employee: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        name: fullName(employee),
        photo: employee.photo,
        department: employee.department?.name ?? '',
        designation: employee.designation,
      },
      ...balances,
      entries: history.entries,
    };
  }

  /** Recomputes this person's credits from the matching policy. Idempotent. */
  async reprovision(tenantId: string, employeeId: string) {
    const employee = await this.prisma.employee.findFirst({ where: { id: employeeId, tenantId } });
    if (!employee) throw new NotFoundException('Employee not found.');
    await this.entitlement.provisionEmployee(tenantId, employeeId);
    return this.employeeBalances(tenantId, employeeId);
  }

  // ---- Holidays --------------------------------------------------------------

  async holidays(tenantId: string, year?: string) {
    const rows = await this.attendance.listHolidays(tenantId);
    const filtered = year && /^\d{4}$/.test(year) ? rows.filter((row) => row.date.startsWith(year)) : rows;
    const years = [...new Set(rows.map((row) => row.date.slice(0, 4)))].sort();
    return { holidays: filtered, years };
  }

  createHoliday(tenantId: string, actorUserId: string, dto: HolidayDto) {
    return this.attendance.createHoliday(tenantId, actorUserId, dto);
  }

  updateHoliday(tenantId: string, actorUserId: string, id: string, dto: HolidayDto) {
    return this.attendance.updateHoliday(tenantId, actorUserId, id, dto);
  }

  deleteHoliday(tenantId: string, actorUserId: string, id: string) {
    return this.attendance.deleteHoliday(tenantId, actorUserId, id);
  }

  /** Bulk import. Existing dates are skipped so the same list can be pasted twice. */
  async importHolidays(
    tenantId: string,
    actorUserId: string,
    items: Array<{ date: string; name: string; locationId?: string }>,
  ) {
    let created = 0;
    const skipped: Array<{ date: string; reason: string }> = [];
    for (const item of items.slice(0, 200)) {
      try {
        await this.attendance.createHoliday(tenantId, actorUserId, {
          date: item.date,
          name: item.name,
          locationId: item.locationId,
        });
        created += 1;
      } catch (error) {
        skipped.push({
          date: item.date,
          reason: error instanceof Error ? error.message : 'Could not add this holiday.',
        });
      }
    }
    return { created, skipped };
  }
}