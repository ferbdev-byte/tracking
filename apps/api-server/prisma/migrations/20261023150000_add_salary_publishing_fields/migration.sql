-- AlterTable PayrollPeriod
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "salaryStatus" "PayrollStatus" NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "salaryPublishedAt" TIMESTAMP(3);
ALTER TABLE "PayrollPeriod" ADD COLUMN IF NOT EXISTS "salaryPublishedById" TEXT;

-- AlterTable PayrollSlip
ALTER TABLE "PayrollSlip" ADD COLUMN IF NOT EXISTS "salaryStatus" "PayrollStatus" NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "PayrollSlip" ADD COLUMN IF NOT EXISTS "salaryPublishedAt" TIMESTAMP(3);
ALTER TABLE "PayrollSlip" ADD COLUMN IF NOT EXISTS "salaryPublishedById" TEXT;

-- Foreign Keys
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'PayrollPeriod_salaryPublishedById_fkey'
  ) THEN
    ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_salaryPublishedById_fkey" FOREIGN KEY ("salaryPublishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'PayrollSlip_salaryPublishedById_fkey'
  ) THEN
    ALTER TABLE "PayrollSlip" ADD CONSTRAINT "PayrollSlip_salaryPublishedById_fkey" FOREIGN KEY ("salaryPublishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS "PayrollPeriod_organizationId_salaryStatus_idx" ON "PayrollPeriod"("organizationId", "salaryStatus");
CREATE INDEX IF NOT EXISTS "PayrollSlip_organizationId_userId_salaryStatus_idx" ON "PayrollSlip"("organizationId", "userId", "salaryStatus");
CREATE INDEX IF NOT EXISTS "PayrollSlip_periodId_salaryStatus_idx" ON "PayrollSlip"("periodId", "salaryStatus");
