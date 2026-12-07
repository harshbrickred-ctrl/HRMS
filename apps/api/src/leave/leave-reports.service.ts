import { BadRequestException, Injectable } from '@nestjs/common';
import type { LeaveLedgerKind, LeaveRequestStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from '../attendance/attendance.service';
import { dateOnlyUtc, isoFromDateOnly } from '../attendance/clock';
import { cycleEndFor } from './leave-cycle';
import { roundHalf } from './leave-accrual';
import { LeaveLedgerService } from './leave-ledger.service';

export type ReportColumn = { key: string; label: string };
export type ReportRow = Record<string, string | number | null>;
export type ReportResult = {
  kind: string;
  title: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  summary: Array<{ label: string; value: string | number }>;
  fileName: string;
};

export type ReportQuery = {
  from?: string;
  to?: string;
  month?: string;
  cycleStart?: string;
  status?: string;
  leaveTypeId?: string;
  departmentId?: string;
  employeeId?: string;
  kind?: string;
  all?: string;
};

export const REPORT_KINDS = ['register', 'balances', 'utilisation', 'lop', 'ledger'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

const STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'];
const LEDGER_KINDS = ['OPENING', 'ACCRUAL', 'CARRY_FORWARD', 'LAPSE', 'ADJUSTMENT', 'ENCASH'];
const ROW_LIMIT = 5000;

function csvCell(value: string | number | null | undefined) {
  if (value == null) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function reportToCsv(report: Pick<ReportResult, 'columns' | 'rows'>) {
  const lines = [report.columns.map((column) => csvCell(column.label)).join(',')];
  for (const row of report.rows) {
    lines.push(report.columns.map((column) => csvCell(row[column.key])).join(','));
  }
  return lines.join('\n');
}

function assertDate(value: string | undefined, label: string) {
  if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`${label} must be YYYY-MM-DD.`);
  }
  return value;
}

function fullName(person: { firstName: string; lastName: string }) {
  return `${person.firstName} ${person.lastName}`.trim();
}

@Injectable()
export class LeaveReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LeaveLedgerService,
    private readonly attendance: AttendanceService,
  ) {}

  async build(tenantId: string, kind: string, query: ReportQuery): Promise<ReportResult> {
    switch (kind as ReportKind) {
      case 'register':
        return this.register(tenantId, query);
      case 'balances':
        return this.balances(tenantId, query);
      case 'utilisation':
        return this.utilisation(tenantId, query);
      case 'lop':
        return this.lop(tenantId, query);
      case 'ledger':
        return this.ledgerReport(tenantId, query);
      default:
        throw new BadRequestException(`Unknown report. Use one of: ${REPORT_KINDS.join(', ')}.`);
    }
  }

  private async register(tenantId: string, query: ReportQuery): Promise<ReportResult> {
    const from = assertDate(query.from, 'From');
    const to = assertDate(query.to, 'To');
    if (query.status && !STATUSES.includes(query.status)) {
      throw new BadRequestException('Unknown status.');
    }
    const where: Prisma.LeaveRequestWhereInput = { tenantId };
    if (query.status) where.status = query.status as LeaveRequestStatus;
    if (query.leaveTypeId) where.leaveTypeId = query.leaveTypeId;
    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.departmentId) where.employee = { departmentId: query.departmentId };
    if (from) where.toDate = { gte: dateOnlyUtc(from) };
    if (to) where.fromDate = { lte: dateOnlyUtc(to) };
    const requests = await this.prisma.leaveRequest.findMany({
      where,
      include: {
        leaveType: { select: { name: true } },
        employee: { include: { department: { select: { name: true } } } },
      },
      orderBy: [{ fromDate: 'desc' }, { createdAt: 'desc' }],
      take: ROW_LIMIT,
    });
    const rows: ReportRow[] = requests.map((row) => ({
      employeeCode: row.employee.employeeCode,
      name: fullName(row.employee),
      department: row.employee.department?.name ?? '',
      type: row.leaveType.name,
      from: isoFromDateOnly(row.fromDate),
      to: isoFromDateOnly(row.toDate),
      days: row.days,
      status: row.status,
      applied: row.createdAt.toISOString().slice(0, 10),
      decided: row.decidedAt?.toISOString().slice(0, 10) ?? '',
      reason: row.reason,
      note: row.cancelReason || row.decisionNote,
    }));
    const approvedDays = roundHalf(
      requests.filter((row) => row.status === 'Approved').reduce((sum, row) => sum + row.days, 0),
    );
    return {
      kind: 'register',
      title: 'Leave register',
      columns: [
        { key: 'employeeCode', label: 'Employee code' },
        { key: 'name', label: 'Name' },
        { key: 'department', label: 'Department' },
        { key: 'type', label: 'Leave type' },
        { key: 'from', label: 'From' },
        { key: 'to', label: 'To' },
        { key: 'days', label: 'Days' },
        { key: 'status', label: 'Status' },
        { key: 'applied', label: 'Applied on' },
        { key: 'decided', label: 'Decided on' },
        { key: 'reason', label: 'Reason' },
        { key: 'note', label: 'Decision or cancel note' },
      ],
      rows,
      summary: [
        { label: 'Requests', value: rows.length },
        { label: 'Approved days', value: approvedDays },
      ],
      fileName: `leave-register${from ? `-${from}` : ''}${to ? `-to-${to}` : ''}.csv`,
    };
  }

  private async balances(tenantId: string, query: ReportQuery): Promise<ReportResult> {
    const startIso = assertDate(query.cycleStart, 'Leave year');
    const cycle = await this.ledger.cycleFor(tenantId, startIso ?? this.ledger.today());
    const [employees, types, figures] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          tenantId,
          user: { status: 'ACTIVE' },
          ...(query.departmentId ? { departmentId: query.departmentId } : {}),
          ...(query.employeeId ? { id: query.employeeId } : {}),
        },
        include: { department: { select: { name: true } } },
        orderBy: { employeeCode: 'asc' },
      }),
      this.prisma.leaveType.findMany({
        where: {
          tenantId,
          usesBalance: true,
          ...(query.leaveTypeId ? { id: query.leaveTypeId } : {}),
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.ledger.computeMany(tenantId, cycle.start),
    ]);
    const rows: ReportRow[] = [];
    for (const employee of employees) {
      for (const type of types) {
        const figure = figures.get(`${employee.id}:${type.id}`);
        if (!figure || (figure.entitled === 0 && figure.used === 0 && figure.pending === 0)) continue;
        rows.push({
          employeeCode: employee.employeeCode,
          name: fullName(employee),
          department: employee.department?.name ?? '',
          type: type.name,
          entitled: figure.entitled,
          used: figure.used,
          pending: figure.pending,
          available: figure.available,
        });
      }
    }
    return {
      kind: 'balances',
      title: `Leave balances, ${cycle.label}`,
      columns: [
        { key: 'employeeCode', label: 'Employee code' },
        { key: 'name', label: 'Name' },
        { key: 'department', label: 'Department' },
        { key: 'type', label: 'Leave type' },
        { key: 'entitled', label: 'Entitled' },
        { key: 'used', label: 'Used' },
        { key: 'pending', label: 'Pending' },
        { key: 'available', label: 'Available' },
      ],
      rows,
      summary: [
        { label: 'Leave year', value: cycle.label },
        { label: 'Rows', value: rows.length },
      ],
      fileName: `leave-balances-${cycle.start}.csv`,
    };
  }

  private async utilisation(tenantId: string, query: ReportQuery): Promise<ReportResult> {
    const cycle = await this.ledger.currentCycle(tenantId);
    const from = assertDate(query.from, 'From') ?? cycle.start;
    const to = assertDate(query.to, 'To') ?? cycleEndFor(cycle.start);
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        tenantId,
        status: 'Approved',
        fromDate: { gte: dateOnlyUtc(from), lte: dateOnlyUtc(to) },
        ...(query.leaveTypeId ? { leaveTypeId: query.leaveTypeId } : {}),
        ...(query.departmentId ? { employee: { departmentId: query.departmentId } } : {}),
      },
      include: {
        leaveType: { select: { name: true } },
        employee: { select: { id: true, department: { select: { name: true } } } },
      },
    });
    const groups = new Map<
      string,
      { department: string; type: string; requests: number; days: number; people: Set<string> }
    >();
    for (const row of requests) {
      const department = row.employee.department?.name ?? 'No department';
      const key = `${department}|${row.leaveTypeId}`;
      let group = groups.get(key);
      if (!group) {
        group = { department, type: row.leaveType.name, requests: 0, days: 0, people: new Set() };
        groups.set(key, group);
      }
      group.requests += 1;
      group.days += row.days;
      group.people.add(row.employee.id);
    }
    const rows: ReportRow[] = [...groups.values()]
      .sort((a, b) => a.department.localeCompare(b.department) || a.type.localeCompare(b.type))
      .map((group) => ({
        department: group.department,
        type: group.type,
        requests: group.requests,
        employees: group.people.size,
        days: roundHalf(group.days),
      }));
    return {
      kind: 'utilisation',
      title: 'Leave utilisation',
      columns: [
        { key: 'department', label: 'Department' },
        { key: 'type', label: 'Leave type' },
        { key: 'requests', label: 'Requests' },
        { key: 'employees', label: 'Employees' },
        { key: 'days', label: 'Days taken' },
      ],
      rows,
      summary: [
        { label: 'Period', value: `${from} to ${to}` },
        { label: 'Days taken', value: roundHalf(requests.reduce((sum, row) => sum + row.days, 0)) },
      ],
      fileName: `leave-utilisation-${from}-to-${to}.csv`,
    };
  }

  /**
   * Loss-of-pay days per person for a month. This reuses the attendance pay summary, the same
   * source salary calculation reads, so the export always matches payroll.
   */
  private async lop(tenantId: string, query: ReportQuery): Promise<ReportResult> {
    const today = this.ledger.today();
    const month = query.month ?? today.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new BadRequestException('Month must be YYYY-MM.');
    }
    const [year, mon] = month.split('-').map(Number);
    const summary = await this.attendance.paySummary(tenantId, year, mon);
    const includeAll = query.all === 'true' || query.all === '1';
    const rows: ReportRow[] = summary.rows
      .filter((row) => includeAll || row.unpaidLeave > 0)
      .map((row) => ({
        employeeCode: row.employeeCode,
        name: row.name,
        workingDays: row.workingDays,
        present: row.present,
        paidLeave: row.paidLeave,
        lopDays: row.unpaidLeave,
        fromUnpaidLeave: row.approvedUnpaidLeave,
        fromAbsence: roundHalf(row.unpaidLeave - row.approvedUnpaidLeave),
        payableDays: row.payableDays,
        note: row.note,
      }));
    const total = roundHalf(summary.rows.reduce((sum, row) => sum + row.unpaidLeave, 0));
    return {
      kind: 'lop',
      title: `Loss of pay days, ${month}`,
      columns: [
        { key: 'employeeCode', label: 'Employee code' },
        { key: 'name', label: 'Name' },
        { key: 'workingDays', label: 'Working days' },
        { key: 'present', label: 'Present' },
        { key: 'paidLeave', label: 'Paid leave' },
        { key: 'lopDays', label: 'LOP days (payroll)' },
        { key: 'fromUnpaidLeave', label: 'Of which approved unpaid leave' },
        { key: 'fromAbsence', label: 'Of which absence or missing punch' },
        { key: 'payableDays', label: 'Payable days' },
        { key: 'note', label: 'Note' },
      ],
      rows,
      summary: [
        { label: 'Month', value: month },
        { label: 'Total LOP days', value: total },
        { label: 'Employees with LOP', value: summary.rows.filter((row) => row.unpaidLeave > 0).length },
      ],
      fileName: `lop-days-${month}.csv`,
    };
  }

  private async ledgerReport(tenantId: string, query: ReportQuery): Promise<ReportResult> {
    const from = assertDate(query.from, 'From');
    const to = assertDate(query.to, 'To');
    if (query.kind && !LEDGER_KINDS.includes(query.kind)) {
      throw new BadRequestException('Unknown ledger entry kind.');
    }
    const where: Prisma.LeaveLedgerWhereInput = { tenantId };
    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.leaveTypeId) where.leaveTypeId = query.leaveTypeId;
    if (query.kind) where.kind = query.kind as LeaveLedgerKind;
    if (query.departmentId) where.employee = { departmentId: query.departmentId };
    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
      };
    }
    const entries = await this.prisma.leaveLedger.findMany({
      where,
      include: {
        leaveType: { select: { name: true } },
        employee: { select: { employeeCode: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: ROW_LIMIT,
    });
    const rows: ReportRow[] = entries.map((row) => ({
      date: row.createdAt.toISOString().slice(0, 10),
      employeeCode: row.employee.employeeCode,
      name: fullName(row.employee),
      type: row.leaveType.name,
      kind: row.kind,
      days: row.days,
      leaveYear: isoFromDateOnly(row.cycleStart),
      reason: row.reason,
    }));
    return {
      kind: 'ledger',
      title: 'Leave ledger',
      columns: [
        { key: 'date', label: 'Date' },
        { key: 'employeeCode', label: 'Employee code' },
        { key: 'name', label: 'Name' },
        { key: 'type', label: 'Leave type' },
        { key: 'kind', label: 'Entry' },
        { key: 'days', label: 'Days' },
        { key: 'leaveYear', label: 'Leave year start' },
        { key: 'reason', label: 'Reason' },
      ],
      rows,
      summary: [{ label: 'Entries', value: rows.length }],
      fileName: 'leave-ledger.csv',
    };
  }
}
