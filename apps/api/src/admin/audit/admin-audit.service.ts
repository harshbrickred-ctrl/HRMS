import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type AuditQuery = {
  action?: string;
  entityType?: string;
  actor?: string;
  q?: string;
  from?: string;
  to?: string;
  limit?: string;
  cursor?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, query: AuditQuery) {
    const take = Math.min(Math.max(Number(query.limit) || 50, 1), 200);
    const where: Prisma.AuditEventWhereInput = { tenantId };
    if (query.action) where.action = query.action;
    if (query.entityType) where.entityType = query.entityType;
    if (query.actor) {
      where.actor = { email: { contains: query.actor.trim().toLowerCase(), mode: 'insensitive' } };
    }
    if (query.q?.trim()) {
      const term = query.q.trim();
      where.OR = [
        { action: { contains: term, mode: 'insensitive' } },
        { entityType: { contains: term, mode: 'insensitive' } },
        { entityId: { contains: term } },
      ];
    }
    const from = parseDay(query.from);
    const to = parseDay(query.to);
    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lt: new Date(to.getTime() + DAY_MS) } : {}),
      };
    }

    const rows = await this.prisma.auditEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: { actor: { select: { id: true, email: true } } },
    });
    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;

    return {
      events: page.map((row) => ({
        id: row.id,
        at: row.createdAt.toISOString(),
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        actor: row.actor ? { id: row.actor.id, email: row.actor.email } : null,
        metadata: row.metadata ?? null,
      })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }

  /** Distinct actions and entity types, for the filter drop-downs. */
  async facets(tenantId: string) {
    const [actions, entityTypes] = await Promise.all([
      this.prisma.auditEvent.findMany({
        where: { tenantId },
        distinct: ['action'],
        select: { action: true },
        orderBy: { action: 'asc' },
      }),
      this.prisma.auditEvent.findMany({
        where: { tenantId },
        distinct: ['entityType'],
        select: { entityType: true },
        orderBy: { entityType: 'asc' },
      }),
    ]);
    return {
      actions: actions.map((row) => row.action),
      entityTypes: entityTypes.map((row) => row.entityType),
    };
  }
}
