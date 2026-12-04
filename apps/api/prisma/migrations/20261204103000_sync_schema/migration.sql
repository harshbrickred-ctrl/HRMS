-- AlterTable
ALTER TABLE "public"."Bulletin" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "public"."EmployeeInsurance" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "public"."SalaryLine" ADD COLUMN     "insurance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reimbursement" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "public"."SalaryStructure" ADD COLUMN     "ctc" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "insurance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "isMetro" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rentPaidAnnual" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "public"."TaxDeclaration" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "rentPaidAnnual" INTEGER NOT NULL DEFAULT 0,
    "isMetro" BOOLEAN NOT NULL DEFAULT false,
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TaxDeclarationLine" (
    "id" TEXT NOT NULL,
    "declarationId" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TaxDeclarationLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."InvestmentProof" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fy" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "file" BYTEA NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvestmentProof_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TaxRegimeChangeRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fromRegime" TEXT NOT NULL,
    "toRegime" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxRegimeChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ReimbursementClaim" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "expenseDate" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "receiptName" TEXT NOT NULL,
    "receiptType" TEXT NOT NULL,
    "receipt" BYTEA NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "salaryMonth" TEXT NOT NULL DEFAULT '',
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReimbursementClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaxDeclaration_tenantId_status_idx" ON "public"."TaxDeclaration"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TaxDeclaration_employeeId_idx" ON "public"."TaxDeclaration"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxDeclaration_tenantId_employeeId_fy_key" ON "public"."TaxDeclaration"("tenantId", "employeeId", "fy");

-- CreateIndex
CREATE INDEX "TaxDeclarationLine_declarationId_idx" ON "public"."TaxDeclarationLine"("declarationId");

-- CreateIndex
CREATE INDEX "InvestmentProof_tenantId_status_idx" ON "public"."InvestmentProof"("tenantId", "status");

-- CreateIndex
CREATE INDEX "InvestmentProof_tenantId_employeeId_fy_idx" ON "public"."InvestmentProof"("tenantId", "employeeId", "fy");

-- CreateIndex
CREATE INDEX "TaxRegimeChangeRequest_tenantId_status_idx" ON "public"."TaxRegimeChangeRequest"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TaxRegimeChangeRequest_employeeId_idx" ON "public"."TaxRegimeChangeRequest"("employeeId");

-- CreateIndex
CREATE INDEX "ReimbursementClaim_tenantId_status_idx" ON "public"."ReimbursementClaim"("tenantId", "status");

-- CreateIndex
CREATE INDEX "ReimbursementClaim_employeeId_idx" ON "public"."ReimbursementClaim"("employeeId");

-- AddForeignKey
ALTER TABLE "public"."TaxDeclaration" ADD CONSTRAINT "TaxDeclaration_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TaxDeclaration" ADD CONSTRAINT "TaxDeclaration_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TaxDeclarationLine" ADD CONSTRAINT "TaxDeclarationLine_declarationId_fkey" FOREIGN KEY ("declarationId") REFERENCES "public"."TaxDeclaration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InvestmentProof" ADD CONSTRAINT "InvestmentProof_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."InvestmentProof" ADD CONSTRAINT "InvestmentProof_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TaxRegimeChangeRequest" ADD CONSTRAINT "TaxRegimeChangeRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TaxRegimeChangeRequest" ADD CONSTRAINT "TaxRegimeChangeRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReimbursementClaim" ADD CONSTRAINT "ReimbursementClaim_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReimbursementClaim" ADD CONSTRAINT "ReimbursementClaim_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
