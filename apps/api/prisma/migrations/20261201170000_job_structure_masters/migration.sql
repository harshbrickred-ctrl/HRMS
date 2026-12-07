-- CreateTable
CREATE TABLE "JobGrade" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobGrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobLevel" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobLevel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesignationMaster" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DesignationMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmploymentTypeMaster" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmploymentTypeMaster_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN "gradeId" TEXT;
ALTER TABLE "Employee" ADD COLUMN "levelId" TEXT;
ALTER TABLE "Employee" ADD COLUMN "designationId" TEXT;
ALTER TABLE "Employee" ADD COLUMN "employmentTypeId" TEXT;

-- CreateIndex
CREATE INDEX "JobGrade_tenantId_idx" ON "JobGrade"("tenantId");
CREATE UNIQUE INDEX "JobGrade_tenantId_name_key" ON "JobGrade"("tenantId", "name");
CREATE INDEX "JobLevel_tenantId_idx" ON "JobLevel"("tenantId");
CREATE UNIQUE INDEX "JobLevel_tenantId_name_key" ON "JobLevel"("tenantId", "name");
CREATE INDEX "DesignationMaster_tenantId_idx" ON "DesignationMaster"("tenantId");
CREATE UNIQUE INDEX "DesignationMaster_tenantId_name_key" ON "DesignationMaster"("tenantId", "name");
CREATE INDEX "EmploymentTypeMaster_tenantId_idx" ON "EmploymentTypeMaster"("tenantId");
CREATE UNIQUE INDEX "EmploymentTypeMaster_tenantId_name_key" ON "EmploymentTypeMaster"("tenantId", "name");
CREATE INDEX "Employee_gradeId_idx" ON "Employee"("gradeId");
CREATE INDEX "Employee_levelId_idx" ON "Employee"("levelId");
CREATE INDEX "Employee_designationId_idx" ON "Employee"("designationId");
CREATE INDEX "Employee_employmentTypeId_idx" ON "Employee"("employmentTypeId");

-- AddForeignKey
ALTER TABLE "JobGrade" ADD CONSTRAINT "JobGrade_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobLevel" ADD CONSTRAINT "JobLevel_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DesignationMaster" ADD CONSTRAINT "DesignationMaster_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmploymentTypeMaster" ADD CONSTRAINT "EmploymentTypeMaster_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_gradeId_fkey" FOREIGN KEY ("gradeId") REFERENCES "JobGrade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "JobLevel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "DesignationMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_employmentTypeId_fkey" FOREIGN KEY ("employmentTypeId") REFERENCES "EmploymentTypeMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
