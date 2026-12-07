-- AlterTable
ALTER TABLE "public"."Employee" ADD COLUMN     "bankAccountNumber" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "bankName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "ifscCode" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "public"."BankApiLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankApiLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."BankConnection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "bankCode" TEXT NOT NULL,
    "corporateId" TEXT NOT NULL,
    "corporateUserCipher" TEXT NOT NULL,
    "accountCipher" TEXT NOT NULL,
    "accountLast4" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'mock',
    "status" TEXT NOT NULL DEFAULT 'mock_connected',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PayrollMonth" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollMonth_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RazorpayFundAccount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "fundAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RazorpayFundAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalaryLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "monthDays" INTEGER NOT NULL,
    "paidDays" INTEGER NOT NULL,
    "lopDays" INTEGER NOT NULL DEFAULT 0,
    "basic" INTEGER NOT NULL,
    "hra" INTEGER NOT NULL,
    "da" INTEGER NOT NULL,
    "special" INTEGER NOT NULL,
    "otherAllowances" INTEGER NOT NULL,
    "bonus" INTEGER NOT NULL DEFAULT 0,
    "statutoryBonus" INTEGER NOT NULL DEFAULT 0,
    "dailyAllowance" INTEGER NOT NULL DEFAULT 0,
    "overtime" INTEGER NOT NULL DEFAULT 0,
    "incentive" INTEGER NOT NULL DEFAULT 0,
    "arrears" INTEGER NOT NULL DEFAULT 0,
    "leaveEncashment" INTEGER NOT NULL DEFAULT 0,
    "fixedGross" INTEGER NOT NULL,
    "gross" INTEGER NOT NULL,
    "pfWages" INTEGER NOT NULL,
    "eePf" INTEGER NOT NULL,
    "erPf" INTEGER NOT NULL,
    "erEps" INTEGER NOT NULL,
    "erEpf" INTEGER NOT NULL,
    "erEdli" INTEGER NOT NULL,
    "erAdmin" INTEGER NOT NULL,
    "eeEsi" INTEGER NOT NULL,
    "erEsi" INTEGER NOT NULL,
    "pt" INTEGER NOT NULL,
    "tds" INTEGER NOT NULL,
    "tdsRegular" INTEGER NOT NULL,
    "tdsExtra" INTEGER NOT NULL,
    "loanRecovery" INTEGER NOT NULL DEFAULT 0,
    "advanceRecovery" INTEGER NOT NULL DEFAULT 0,
    "otherDeduction" INTEGER NOT NULL DEFAULT 0,
    "netPay" INTEGER NOT NULL,
    "gratuityAccrual" INTEGER NOT NULL,
    "employerCost" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "submittedToFinance" BOOLEAN NOT NULL DEFAULT false,
    "payoutGenerated" BOOLEAN NOT NULL DEFAULT false,
    "paymentStatus" TEXT NOT NULL DEFAULT 'pending',
    "utr" TEXT NOT NULL DEFAULT '',
    "warning" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalaryStructure" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "monthlyGross" INTEGER NOT NULL,
    "basic" INTEGER NOT NULL,
    "hra" INTEGER NOT NULL,
    "da" INTEGER NOT NULL DEFAULT 0,
    "otherAllowances" INTEGER NOT NULL DEFAULT 0,
    "statutoryBonus" INTEGER NOT NULL DEFAULT 0,
    "dailyAllowance" INTEGER NOT NULL DEFAULT 0,
    "gratuityMonthly" INTEGER NOT NULL DEFAULT 0,
    "leaveEncashment" INTEGER NOT NULL DEFAULT 0,
    "pfOnActual" BOOLEAN NOT NULL DEFAULT false,
    "taxRegime" TEXT NOT NULL DEFAULT 'new',
    "ptMonthly" INTEGER NOT NULL DEFAULT 0,
    "annualDeductions" INTEGER NOT NULL DEFAULT 0,
    "ytdTaxable" INTEGER NOT NULL DEFAULT 0,
    "ytdTds" INTEGER NOT NULL DEFAULT 0,
    "ytdPt" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "statutoryInGross" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "SalaryStructure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalaryTransferBatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdById" TEXT NOT NULL,
    "initiatedAt" TIMESTAMP(3),
    "authorisedById" TEXT,
    "authorisedAt" TIMESTAMP(3),
    "providerRef" TEXT NOT NULL DEFAULT '',
    "otpHash" TEXT NOT NULL DEFAULT '',
    "otpExpiresAt" TIMESTAMP(3),
    "willPayCount" INTEGER NOT NULL,
    "skippedCount" INTEGER NOT NULL,
    "totalAmount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryTransferBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalaryTransferTransaction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "skipReason" TEXT NOT NULL DEFAULT '',
    "utr" TEXT NOT NULL DEFAULT '',
    "providerPayoutId" TEXT NOT NULL DEFAULT '',
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryTransferTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BankApiLog_tenantId_createdAt_idx" ON "public"."BankApiLog"("tenantId" ASC, "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "BankConnection_tenantId_key" ON "public"."BankConnection"("tenantId" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "PayrollMonth_tenantId_month_key" ON "public"."PayrollMonth"("tenantId" ASC, "month" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "RazorpayFundAccount_lookup" ON "public"."RazorpayFundAccount"("tenantId" ASC, "employeeId" ASC, "fingerprint" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SalaryLine_tenantId_employeeId_month_key" ON "public"."SalaryLine"("tenantId" ASC, "employeeId" ASC, "month" ASC);

-- CreateIndex
CREATE INDEX "SalaryLine_tenantId_month_idx" ON "public"."SalaryLine"("tenantId" ASC, "month" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SalaryStructure_employeeId_key" ON "public"."SalaryStructure"("employeeId" ASC);

-- CreateIndex
CREATE INDEX "SalaryStructure_tenantId_idx" ON "public"."SalaryStructure"("tenantId" ASC);

-- CreateIndex
CREATE INDEX "SalaryTransferBatch_tenantId_month_idx" ON "public"."SalaryTransferBatch"("tenantId" ASC, "month" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SalaryTransferBatch_tenantId_reference_key" ON "public"."SalaryTransferBatch"("tenantId" ASC, "reference" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "SalaryTransferTransaction_idempotencyKey_key" ON "public"."SalaryTransferTransaction"("idempotencyKey" ASC);

-- CreateIndex
CREATE INDEX "SalaryTransferTransaction_tenantId_month_idx" ON "public"."SalaryTransferTransaction"("tenantId" ASC, "month" ASC);

-- AddForeignKey
ALTER TABLE "public"."BankApiLog" ADD CONSTRAINT "BankApiLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BankConnection" ADD CONSTRAINT "BankConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PayrollMonth" ADD CONSTRAINT "PayrollMonth_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalaryLine" ADD CONSTRAINT "SalaryLine_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalaryLine" ADD CONSTRAINT "SalaryLine_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalaryStructure" ADD CONSTRAINT "SalaryStructure_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "public"."Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalaryStructure" ADD CONSTRAINT "SalaryStructure_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalaryTransferBatch" ADD CONSTRAINT "SalaryTransferBatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalaryTransferTransaction" ADD CONSTRAINT "SalaryTransferTransaction_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."SalaryTransferBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
