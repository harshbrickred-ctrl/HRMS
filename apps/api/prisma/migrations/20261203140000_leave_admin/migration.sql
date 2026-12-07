-- Leave Admin overhaul: dynamic leave types, policies, ledger, derived balances.

-- CreateEnum
CREATE TYPE "LeaveAccrualMode" AS ENUM ('UPFRONT', 'MONTHLY', 'QUARTERLY');
CREATE TYPE "LeaveLedgerKind" AS ENUM ('OPENING', 'ACCRUAL', 'CARRY_FORWARD', 'LAPSE', 'ADJUSTMENT', 'ENCASH');

-- AlterEnum
ALTER TYPE "LeaveRequestStatus" ADD VALUE IF NOT EXISTS 'Cancelled';

-- CreateTable
CREATE TABLE "LeaveType" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "usesBalance" BOOLEAN NOT NULL DEFAULT true,
    "allowHalfDay" BOOLEAN NOT NULL DEFAULT true,
    "pastDays" INTEGER DEFAULT 0,
    "futureDays" INTEGER,
    "sandwichRule" BOOLEAN NOT NULL DEFAULT false,
    "minNoticeDays" INTEGER NOT NULL DEFAULT 0,
    "maxConsecutiveDays" DOUBLE PRECISION,
    "requiresReason" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeavePolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "gradeId" TEXT,
    "levelId" TEXT,
    "employmentTypeId" TEXT,
    "locationId" TEXT,
    "departmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeavePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeavePolicyRule" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "annualDays" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "accrual" "LeaveAccrualMode" NOT NULL DEFAULT 'UPFRONT',
    "prorateJoiners" BOOLEAN NOT NULL DEFAULT true,
    "carryForwardCap" DOUBLE PRECISION DEFAULT 0,
    "maxBalance" DOUBLE PRECISION,

    CONSTRAINT "LeavePolicyRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaveSetting" (
    "tenantId" TEXT NOT NULL,
    "leaveYearStartMonth" INTEGER NOT NULL DEFAULT 4,
    "lastAccrualAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeaveSetting_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "LeaveLedger" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "cycleStart" DATE NOT NULL,
    "kind" "LeaveLedgerKind" NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,
    "periodKey" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "actorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeaveLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LeaveType_tenantId_code_key" ON "LeaveType"("tenantId", "code");
CREATE INDEX "LeaveType_tenantId_idx" ON "LeaveType"("tenantId");
CREATE INDEX "LeavePolicy_tenantId_idx" ON "LeavePolicy"("tenantId");
CREATE UNIQUE INDEX "LeavePolicyRule_policyId_leaveTypeId_key" ON "LeavePolicyRule"("policyId", "leaveTypeId");
CREATE UNIQUE INDEX "LeaveLedger_employeeId_leaveTypeId_kind_periodKey_key" ON "LeaveLedger"("employeeId", "leaveTypeId", "kind", "periodKey");
CREATE INDEX "LeaveLedger_tenantId_employeeId_cycleStart_idx" ON "LeaveLedger"("tenantId", "employeeId", "cycleStart");
CREATE INDEX "LeaveLedger_tenantId_cycleStart_idx" ON "LeaveLedger"("tenantId", "cycleStart");

-- AddForeignKey
ALTER TABLE "LeaveType" ADD CONSTRAINT "LeaveType_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeavePolicy" ADD CONSTRAINT "LeavePolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeavePolicyRule" ADD CONSTRAINT "LeavePolicyRule_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "LeavePolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeavePolicyRule" ADD CONSTRAINT "LeavePolicyRule_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveSetting" ADD CONSTRAINT "LeaveSetting_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveLedger" ADD CONSTRAINT "LeaveLedger_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveLedger" ADD CONSTRAINT "LeaveLedger_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveLedger" ADD CONSTRAINT "LeaveLedger_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant leave settings (leave year starts 1 April)
INSERT INTO "LeaveSetting" ("tenantId", "leaveYearStartMonth")
SELECT "id", 4 FROM "Tenant";

-- Default leave types for every tenant (same seven types the app used to hard-code)
INSERT INTO "LeaveType" ("id", "tenantId", "code", "name", "description", "isPaid", "usesBalance", "pastDays", "futureDays", "sandwichRule", "sortOrder", "updatedAt")
SELECT
    'lt_' || md5(random()::text || clock_timestamp()::text || t."id" || d."code"),
    t."id", d."code", d."name", d."description", d."isPaid", d."usesBalance", d."pastDays", d."futureDays", d."sandwichRule", d."sortOrder", CURRENT_TIMESTAMP
FROM "Tenant" t
CROSS JOIN (VALUES
    ('CL',  'Casual Leave',                   'Short-notice personal leave.',                  true,  true,  0,    NULL::int, false, 1),
    ('SL',  'Sick Leave',                     'Leave taken for illness.',                      true,  true,  NULL::int, 0,    false, 2),
    ('EL',  'Earned Leave or Planned Leave',  'Planned leave earned through the year.',        true,  true,  0,    NULL::int, true,  3),
    ('CO',  'Comp-off',                       'Time off earned from extra work.',              true,  true,  0,    NULL::int, false, 4),
    ('WFH', 'Work From Home',                 'Remote days counted on this balance.',          true,  true,  0,    NULL::int, false, 5),
    ('OBH', 'Optional - Birthday Holiday',    'Optional - Birthday Holiday.',                  true,  true,  0,    NULL::int, false, 6),
    ('LOP', 'Loss of Pay',                    'Unpaid. It does not reduce another balance.',   false, false, 0,    NULL::int, false, 7)
) AS d("code", "name", "description", "isPaid", "usesBalance", "pastDays", "futureDays", "sandwichRule", "sortOrder")
ON CONFLICT ("tenantId", "code") DO NOTHING;

-- Any other leave code already used by a request gets a type too, so no request is orphaned
INSERT INTO "LeaveType" ("id", "tenantId", "code", "name", "updatedAt")
SELECT DISTINCT ON (r."tenantId", r."code")
    'lt_' || md5(random()::text || clock_timestamp()::text || r."tenantId" || r."code"),
    r."tenantId", r."code", r."type", CURRENT_TIMESTAMP
FROM "LeaveRequest" r
WHERE NOT EXISTS (
    SELECT 1 FROM "LeaveType" lt WHERE lt."tenantId" = r."tenantId" AND lt."code" = r."code"
)
ON CONFLICT ("tenantId", "code") DO NOTHING;

-- LeaveRequest: type link, cancellation audit
ALTER TABLE "LeaveRequest" ADD COLUMN "leaveTypeId" TEXT;
ALTER TABLE "LeaveRequest" ADD COLUMN "cancelledAt" TIMESTAMP(3);
ALTER TABLE "LeaveRequest" ADD COLUMN "cancelledById" TEXT;
ALTER TABLE "LeaveRequest" ADD COLUMN "cancelReason" TEXT NOT NULL DEFAULT '';

UPDATE "LeaveRequest" r
SET "leaveTypeId" = lt."id"
FROM "LeaveType" lt
WHERE lt."tenantId" = r."tenantId" AND lt."code" = r."code";

ALTER TABLE "LeaveRequest" ALTER COLUMN "leaveTypeId" SET NOT NULL;
CREATE INDEX "LeaveRequest_leaveTypeId_idx" ON "LeaveRequest"("leaveTypeId");
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- LeaveBalance becomes a recalculated cache. Old hand-typed balances are reset;
-- they are re-provisioned from the default policy the first time accrual runs.
DELETE FROM "LeaveBalance";
DROP INDEX IF EXISTS "LeaveBalance_employeeId_code_key";
ALTER TABLE "LeaveBalance" ADD COLUMN "leaveTypeId" TEXT NOT NULL;
ALTER TABLE "LeaveBalance" ADD COLUMN "cycleStart" DATE NOT NULL;
CREATE UNIQUE INDEX "LeaveBalance_employeeId_leaveTypeId_key" ON "LeaveBalance"("employeeId", "leaveTypeId");
CREATE INDEX "LeaveBalance_employeeId_idx" ON "LeaveBalance"("employeeId");
ALTER TABLE "LeaveBalance" ADD CONSTRAINT "LeaveBalance_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Default policy per tenant with the entitlements the app used to hard-code
INSERT INTO "LeavePolicy" ("id", "tenantId", "name", "description", "isDefault", "updatedAt")
SELECT
    'lp_' || md5(random()::text || clock_timestamp()::text || t."id"),
    t."id", 'Default policy', 'Applies to everyone without a more specific policy.', true, CURRENT_TIMESTAMP
FROM "Tenant" t;

INSERT INTO "LeavePolicyRule" ("id", "policyId", "leaveTypeId", "annualDays", "accrual", "prorateJoiners", "carryForwardCap")
SELECT
    'lr_' || md5(random()::text || clock_timestamp()::text || p."id" || lt."id"),
    p."id", lt."id", d."annualDays", d."accrual"::"LeaveAccrualMode", true, d."carry"
FROM "LeavePolicy" p
JOIN "LeaveType" lt ON lt."tenantId" = p."tenantId"
JOIN (VALUES
    ('CL',  12::float, 'UPFRONT', 0::float),
    ('SL',  10::float, 'UPFRONT', 0::float),
    ('EL',  18::float, 'MONTHLY', 10::float),
    ('CO',  0::float,  'UPFRONT', 0::float),
    ('WFH', 12::float, 'UPFRONT', 0::float),
    ('OBH', 1::float,  'UPFRONT', 0::float)
) AS d("code", "annualDays", "accrual", "carry") ON d."code" = lt."code"
WHERE p."isDefault" = true;
