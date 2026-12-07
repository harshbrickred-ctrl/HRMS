import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaNeon } from '@prisma/adapter-neon';
import { neonConfig } from '@neondatabase/serverless';
import { PrismaClient } from '@prisma/client';
import ws from 'ws';
import {
  LEGACY_ROLE_CODES,
  ROLE_CATALOG,
  ROLE_PERMISSION_MATRIX,
  PERMISSIONS,
} from '../rbac/role-matrix';

function neonConnectionString(raw: string) {
  return raw
    .replace(/([?&])channel_binding=[^&]*/g, '$1')
    .replace(/\?&/, '?')
    .replace(/[?&]$/, '');
}

function clientOptions() {
  const connectionString = process.env.DATABASE_URL ?? '';
  if (!connectionString.includes('neon.tech')) return undefined;
  neonConfig.webSocketConstructor = ws;
  return { adapter: new PrismaNeon({ connectionString: neonConnectionString(connectionString) }) };
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super(clientOptions());
  }

  async onModuleInit() {
    await this.$connect();
    await this.ensureLeaveHalfColumns();
    await this.ensureEmployeeBankColumns();
    await this.ensureDepartmentHeadColumn();
    await this.ensureBulletinTable();
    await this.ensureEmployeeDateColumns();
    await this.ensureEmployeeInsuranceTable();
    await this.ensureRoleCatalog();
  }

  /** Rename legacy role codes and upsert the document role catalogue. */
  private async ensureRoleCatalog() {
    const tenants = await this.tenant.findMany({ select: { id: true } });
    for (const tenant of tenants) {
      for (const [legacy, canon] of Object.entries(LEGACY_ROLE_CODES)) {
        const oldRole = await this.role.findUnique({
          where: { tenantId_code: { tenantId: tenant.id, code: legacy } },
        });
        if (!oldRole) continue;
        const newRole = await this.role.findUnique({
          where: { tenantId_code: { tenantId: tenant.id, code: canon } },
        });
        const catalogName =
          ROLE_CATALOG.find((role) => role.code === canon)?.name ?? canon;
        if (!newRole) {
          await this.role.update({
            where: { id: oldRole.id },
            data: { code: canon, name: catalogName },
          });
          continue;
        }
        const links = await this.userRole.findMany({ where: { roleId: oldRole.id } });
        for (const link of links) {
          const exists = await this.userRole.findUnique({
            where: { userId_roleId: { userId: link.userId, roleId: newRole.id } },
          });
          if (!exists) {
            await this.userRole.create({
              data: { userId: link.userId, roleId: newRole.id },
            });
          }
        }
        await this.userRole.deleteMany({ where: { roleId: oldRole.id } });
        await this.rolePermission.deleteMany({ where: { roleId: oldRole.id } });
        await this.role.delete({ where: { id: oldRole.id } });
      }

      for (const role of ROLE_CATALOG) {
        await this.role.upsert({
          where: { tenantId_code: { tenantId: tenant.id, code: role.code } },
          update: { name: role.name },
          create: { tenantId: tenant.id, code: role.code, name: role.name },
        });
      }
    }

    for (const perm of PERMISSIONS) {
      await this.permission.upsert({
        where: { code: perm.code },
        update: { description: perm.description },
        create: { code: perm.code, description: perm.description },
      });
    }

    const perms = await this.permission.findMany();
    const permId = new Map(perms.map((row) => [row.code, row.id]));
    for (const tenant of tenants) {
      for (const role of ROLE_CATALOG) {
        const row = await this.role.findUnique({
          where: { tenantId_code: { tenantId: tenant.id, code: role.code } },
        });
        if (!row) continue;
        const wanted = new Set(ROLE_PERMISSION_MATRIX[role.code] ?? []);
        const wantedIds = [...wanted]
          .map((code) => permId.get(code))
          .filter((id): id is string => Boolean(id));

        // Drop stale links (e.g. old IT_ADMIN rbac.assign left on ITA).
        await this.rolePermission.deleteMany({
          where: {
            roleId: row.id,
            ...(wantedIds.length
              ? { permissionId: { notIn: wantedIds } }
              : {}),
          },
        });

        for (const permissionId of wantedIds) {
          await this.rolePermission.upsert({
            where: {
              roleId_permissionId: { roleId: row.id, permissionId },
            },
            update: {},
            create: { roleId: row.id, permissionId },
          });
        }
      }
    }
  }

  private async ensureBulletinTable() {
    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Bulletin" (
        "id" TEXT NOT NULL,
        "tenantId" TEXT NOT NULL,
        "authorId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "category" TEXT NOT NULL,
        "content" TEXT NOT NULL,
        "noticeDate" DATE NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "Bulletin_pkey" PRIMARY KEY ("id")
      )
    `);
    await this.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Bulletin_tenantId_noticeDate_idx" ON "Bulletin"("tenantId", "noticeDate")`,
    );
    await this.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TABLE "Bulletin"
          ADD CONSTRAINT "Bulletin_tenantId_fkey"
          FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
    await this.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TABLE "Bulletin"
          ADD CONSTRAINT "Bulletin_authorId_fkey"
          FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
  }

  private async ensureEmployeeDateColumns() {
    await this.$executeRawUnsafe(`ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "dateOfBirth" DATE`);
    await this.$executeRawUnsafe(`ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "joinedOn" DATE`);
    const columns = [
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "gender" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "aadhaarNumber" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "mobileNumber" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "emergencyContactName" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "emergencyContactNumber" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "fatherName" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "spouseName" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "allowSelfFill" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "project" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "level" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "panNumber" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "includePf" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "pfNumber" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "uanNumber" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "pfExcessContribution" INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "includeEsi" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "includeLwf" BOOLEAN NOT NULL DEFAULT false`,
    ];
    for (const sql of columns) await this.$executeRawUnsafe(sql);
  }

  private async ensureEmployeeInsuranceTable() {
    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "EmployeeInsurance" (
        "id" TEXT NOT NULL,
        "tenantId" TEXT NOT NULL,
        "employeeId" TEXT NOT NULL,
        "insuranceType" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "relationship" TEXT NOT NULL,
        "provider" TEXT NOT NULL,
        "policyNo" TEXT NOT NULL,
        "sumAssured" INTEGER NOT NULL,
        "issueDate" DATE NOT NULL,
        "expiryDate" DATE NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "EmployeeInsurance_pkey" PRIMARY KEY ("id")
      )
    `);
    await this.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "EmployeeInsurance_tenantId_idx" ON "EmployeeInsurance"("tenantId")`,
    );
    await this.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "EmployeeInsurance_employeeId_idx" ON "EmployeeInsurance"("employeeId")`,
    );
    await this.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TABLE "EmployeeInsurance"
          ADD CONSTRAINT "EmployeeInsurance_employeeId_fkey"
          FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
  }

  private async ensureDepartmentHeadColumn() {
    await this.$executeRawUnsafe(
      `ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "headId" TEXT`,
    );
  }

  private async ensureEmployeeBankColumns() {
    const statements = [
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "bankName" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "ifscCode" TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "bankAccountNumber" TEXT NOT NULL DEFAULT ''`,
    ];
    for (const sql of statements) {
      await this.$executeRawUnsafe(sql);
    }
  }

  private async ensureLeaveHalfColumns() {
    const statements = [
      `ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "fromHalfStart" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "fromHalfEnd" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "toHalfStart" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "toHalfEnd" BOOLEAN NOT NULL DEFAULT false`,
      `UPDATE "LeaveRequest" SET "fromHalfStart" = true WHERE "halfDayStart" = true AND "fromDate" = "toDate" AND "fromHalfStart" = false AND "fromHalfEnd" = false AND "toHalfStart" = false AND "toHalfEnd" = false`,
      `UPDATE "LeaveRequest" SET "fromHalfEnd" = true WHERE "halfDayStart" = true AND "fromDate" <> "toDate" AND "fromHalfStart" = false AND "fromHalfEnd" = false AND "toHalfStart" = false AND "toHalfEnd" = false`,
      `UPDATE "LeaveRequest" SET "toHalfStart" = true WHERE "halfDayEnd" = true AND "fromDate" <> "toDate" AND "fromHalfStart" = false AND "fromHalfEnd" = false AND "toHalfStart" = false AND "toHalfEnd" = false`,
      `UPDATE "LeaveRequest" SET "fromHalfEnd" = true WHERE "halfDayEnd" = true AND "fromDate" = "toDate" AND "fromHalfStart" = false AND "fromHalfEnd" = false AND "toHalfStart" = false AND "toHalfEnd" = false`,
    ];
    for (const sql of statements) {
      await this.$executeRawUnsafe(sql);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
