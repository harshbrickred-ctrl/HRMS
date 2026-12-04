import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { CreateBulletinDto, UpdateBulletinDto } from './dto/bulletin.dto';

function parseNoticeDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('Date is not valid.');
  }
  return date;
}

function authorName(author: {
  email: string;
  employee: { firstName: string; lastName: string } | null;
}) {
  const name = `${author.employee?.firstName ?? ''} ${author.employee?.lastName ?? ''}`.trim();
  return name || author.email;
}

@Injectable()
export class BulletinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenantId: string) {
    const rows = await this.prisma.bulletin.findMany({
      where: { tenantId },
      orderBy: [{ noticeDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        author: {
          select: {
            email: true,
            employee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    return rows.map((row) => this.view(row));
  }

  async create(tenantId: string, authorId: string, dto: CreateBulletinDto) {
    const row = await this.prisma.bulletin.create({
      data: {
        tenantId,
        authorId,
        title: dto.title.trim(),
        category: dto.category,
        content: dto.content.trim(),
        noticeDate: parseNoticeDate(dto.noticeDate),
      },
      include: {
        author: {
          select: {
            email: true,
            employee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    await this.notifyEveryone(tenantId, row.title, row.content);
    return this.view(row);
  }

  async update(tenantId: string, id: string, dto: UpdateBulletinDto) {
    await this.findOwned(tenantId, id);
    if (!dto.title && !dto.category && !dto.content && !dto.noticeDate) {
      throw new BadRequestException('Nothing to update.');
    }
    const row = await this.prisma.bulletin.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.content ? { content: dto.content.trim() } : {}),
        ...(dto.noticeDate ? { noticeDate: parseNoticeDate(dto.noticeDate) } : {}),
      },
      include: {
        author: {
          select: {
            email: true,
            employee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    return this.view(row);
  }

  async remove(tenantId: string, id: string) {
    await this.findOwned(tenantId, id);
    await this.prisma.bulletin.delete({ where: { id } });
    return { ok: true };
  }

  private async findOwned(tenantId: string, id: string) {
    const row = await this.prisma.bulletin.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Notice not found.');
    return row;
  }

  private async notifyEveryone(tenantId: string, title: string, content: string) {
    const users = await this.prisma.user.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    const body = content.length > 180 ? `${content.slice(0, 177)}...` : content;
    await Promise.all(
      users.map((user) =>
        this.notifications.notify({
          tenantId,
          userId: user.id,
          title,
          body,
          href: '/ess/bulletin',
          kind: 'bulletin',
        }),
      ),
    );
  }

  private view(row: {
    id: string;
    title: string;
    category: string;
    content: string;
    noticeDate: Date;
    createdAt: Date;
    updatedAt: Date;
    author: { email: string; employee: { firstName: string; lastName: string } | null };
  }) {
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      content: row.content,
      noticeDate: row.noticeDate.toISOString().slice(0, 10),
      authorName: authorName(row.author),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
