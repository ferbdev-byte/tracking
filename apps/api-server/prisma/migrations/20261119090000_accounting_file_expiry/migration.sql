-- Nhắc giấy tờ sắp hết hạn (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 5): a stored paper (permit, guarantee,
-- contract…) may say when it stops being valid. ADDITIVE and idempotent: one nullable column; existing files have none.

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "expiresAt" DATE;
ALTER TABLE "AccountingFile" DROP CONSTRAINT IF EXISTS "AccountingFile_expiresAt_check";
ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_expiresAt_check" CHECK ("expiresAt" IS NULL OR "expiresAt" BETWEEN DATE '2000-01-01' AND DATE '2100-12-31');
CREATE INDEX IF NOT EXISTS "AccountingFile_org_expires" ON "AccountingFile"("organizationId", "expiresAt") WHERE "expiresAt" IS NOT NULL;
