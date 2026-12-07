import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { dateOnlyUtc, isoFromDateOnly, todayIso } from '../attendance/clock';
import {
  cycleEndFor,
  cycleLabel,
  cycleStartFor,
  normalizeStartMonth,
} from './leave-cycle';
import { roundHalf } from './leave-accrual';

export type Db = Prisma.TransactionClient;

export type CycleInfo = {
  start: string;
  end: string;
  label: string;
  startMonth: number;
};

export type BalanceFigures = {
  entitled: number;
  used: number;
  pending: number;
  available: number;
};

const TIME_ZONE = 'Asia/Kolkata';

@Injectable()
export class LeaveLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  today() {
    return todayIso(TIME_ZONE);
  }

  async startMonth(tenantId: string, db: Db = this.prisma) {
    const setting = await db.leaveSetting.findUnique({ where: { tenantId } });
    return normalizeStartMonth(setting?.leaveYearStartMonth);
  }

  async cycleFor(tenantId: string, iso: string, db: Db = this.prisma): Promise<CycleInfo> {
    const startMonth = await this.startMonth(tenantId, db);
    const start = cycleStartFor(iso, startMonth);
    return { start, end: cycleEndFor(start), label: cycleLabel(start), startMonth };
  }

  currentCycle(tenantId: string, db: Db = this.prisma) {
    return this.cycleFor(tenantId, this.today(), db);
  }

  /** Entitled comes from the ledger. Used and pending come from real requests. */
  async compute(
    db: Db,
    employeeId: string,
    leaveTypeId: string,
    cycleStart: string,
  ): Promise<BalanceFigures> {
    const start = dateOnlyUtc(cycleStart);
    const end = dateOnlyUtc(cycleEndFor(cycleStart));
    const [ledger, requests] = await Promise.all([
      db.leaveLedger.aggregate({
        where: { employeeId, leaveTypeId, cycleStart: start },
        _sum: { days: true },
      }),
      db.leaveRequest.groupBy({
        by: ['status'],
        where: {
          employeeId,
          leaveTypeId,
          status: { in: ['Approved', 'Pending'] },
          fromDate: { gte: start, lte: end },
        },
        _sum: { days: true },
      }),
    ]);
    const entitled = roundHalf(ledger._sum.days ?? 0);
    const used = roundHalf(requests.find((row) => row.status === 'Approved')?._sum.days ?? 0);
    const pending = roundHalf(requests.find((row) => row.status === 'Pending')?._sum.days ?? 0);
    return { entitled, used, pending, available: roundHalf(entitled - used - pending) };
  }

  /** Balance figures for everyone in one leave year, keyed by `employeeId:leaveTypeId`. */
  async computeMany(
    tenantId: string,
    cycleStart: string,
    db: Db = this.prisma,
  ): Promise<Map<string, BalanceFigures>> {
    const start = dateOnlyUtc(cycleStart);
    const end = dateOnlyUtc(cycleEndFor(cycleStart));
    const [ledger, requests] = await Promise.all([
      db.leaveLedger.groupBy({
        by: ['employeeId', 'leaveTypeId'],
        where: { tenantId, cycleStart: start },
        _sum: { days: true },
      }),
      db.leaveRequest.groupBy({
        by: ['employeeId', 'leaveTypeId', 'status'],
        where: {
          tenantId,
          status: { in: ['Approved', 'Pending'] },
          fromDate: { gte: start, lte: end },
        },
        _sum: { days: true },
      }),
    ]);
    const map = new Map<string, BalanceFigures>();
    const slot = (employeeId: string, leaveTypeId: string) => {
      const key = `${employeeId}:${leaveTypeId}`;
      let figures = map.get(key);
      if (!figures) {
        figures = { entitled: 0, used: 0, pending: 0, available: 0 };
        map.set(key, figures);
      }
      return figures;
    };
    for (const row of ledger) {
      slot(row.employeeId, row.leaveTypeId).entitled = roundHalf(row._sum.days ?? 0);
    }
    for (const row of requests) {
      const figures = slot(row.employeeId, row.leaveTypeId);
      const days = roundHalf(row._sum.days ?? 0);
      if (row.status === 'Approved') figures.used = days;
      else figures.pending = days;
    }
    for (const figures of map.values()) {
      figures.available = roundHalf(figures.entitled - figures.used - figures.pending);
    }
    return map;
  }

  /** Refreshes the cached balance for the current leave year. */
  async refresh(db: Db, tenantId: string, employeeId: string, leaveTypeId: string) {
    const type = await db.leaveType.findFirst({ where: { id: leaveTypeId, tenantId } });
    if (!type) return null;
    const cycle = await this.currentCycle(tenantId, db);
    const figures = await this.compute(db, employeeId, leaveTypeId, cycle.start);
    const data = {
      cycleStart: dateOnlyUtc(cycle.start),
      code: type.code,
      type: type.name,
      entitled: figures.entitled,
      used: figures.used,
      pending: figures.pending,
    };
    await db.leaveBalance.upsert({
      where: { employeeId_leaveTypeId: { employeeId, leaveTypeId } },
      update: data,
      create: { employeeId, leaveTypeId, ...data },
    });
    return figures;
  }

  async refreshEmployee(db: Db, tenantId: string, employeeId: string) {
    const cycle = await this.currentCycle(tenantId, db);
    const [fromLedger, fromCache] = await Promise.all([
      db.leaveLedger.findMany({
        where: { employeeId, cycleStart: dateOnlyUtc(cycle.start) },
        select: { leaveTypeId: true },
        distinct: ['leaveTypeId'],
      }),
      db.leaveBalance.findMany({ where: { employeeId }, select: { leaveTypeId: true } }),
    ]);
    const ids = new Set([...fromLedger, ...fromCache].map((row) => row.leaveTypeId));
    for (const id of ids) {
      await this.refresh(db, tenantId, employeeId, id);
    }
  }

  /** Balances for the current leave year, one row per active type. */
  async balancesFor(tenantId: string, employeeId: string) {
    const cycle = await this.currentCycle(tenantId);
    const types = await this.prisma.leaveType.findMany({
      where: { tenantId, active: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    const rows = [];
    for (const type of types) {
      const figures = await this.compute(this.prisma, employeeId, type.id, cycle.start);
      rows.push({
        leaveTypeId: type.id,
        code: type.code,
        type: type.name,
        usesBalance: type.usesBalance,
        isPaid: type.isPaid,
        ...figures,
      });
    }
    return { cycle, balances: rows };
  }

  async adjust(
    tenantId: string,
    actorUserId: string,
    employeeId: string,
    input: { leaveTypeId: string; days: number; reason: string; cycleStart?: string },
  ) {
    const reason = input.reason?.trim();
    if (!reason) throw new BadRequestException('A reason is required for an adjustment.');
    const days = roundHalf(Number(input.days));
    if (!Number.isFinite(days) || days === 0) {
      throw new BadRequestException('Enter a non-zero number of days, in steps of 0.5.');
    }
    const employee = await this.prisma.employee.findFirst({ where: { id: employeeId, tenantId } });
    if (!employee) throw new NotFoundException('Employee not found.');
    const type = await this.prisma.leaveType.findFirst({
      where: { id: input.leaveTypeId, tenantId },
    });
    if (!type) throw new NotFoundException('Leave type not found.');
    const cycle = await this.currentCycle(tenantId);
    const cycleStart = input.cycleStart
      ? cycleStartFor(input.cycleStart, cycle.startMonth)
      : cycle.start;

    await this.prisma.$transaction(async (tx) => {
      await tx.leaveLedger.create({
        data: {
          tenantId,
          employeeId,
          leaveTypeId: type.id,
          cycleStart: dateOnlyUtc(cycleStart),
          kind: 'ADJUSTMENT',
          days,
          reason,
          actorUserId,
        },
      });
      await this.refresh(tx, tenantId, employeeId, type.id);
      await tx.auditEvent.create({
        data: {
          tenantId,
          actorUserId,
          action: 'leave.ledger.adjust',
          entityType: 'leave',
          entityId: employeeId,
          metadata: { leaveTypeId: type.id, code: type.code, days, reason, cycleStart } as object,
        },
      });
    });
    return this.balancesFor(tenantId, employeeId);
  }

  async ledger(tenantId: string, employeeId: string, cycleStart?: string) {
    const cycle = cycleStart
      ? await this.cycleFor(tenantId, cycleStart)
      : await this.currentCycle(tenantId);
    const rows = await this.prisma.leaveLedger.findMany({
      where: { tenantId, employeeId, cycleStart: dateOnlyUtc(cycle.start) },
      include: { leaveType: { select: { code: true, name: true } } },
      orderBy: [{ createdAt: 'desc' }],
    });
    return {
      cycle,
      entries: rows.map((row) => ({
        id: row.id,
        leaveTypeId: row.leaveTypeId,
        code: row.leaveType.code,
        type: row.leaveType.name,
        kind: row.kind,
        days: row.days,
        periodKey: row.periodKey,
        reason: row.reason,
        cycleStart: isoFromDateOnly(row.cycleStart),
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }
}
