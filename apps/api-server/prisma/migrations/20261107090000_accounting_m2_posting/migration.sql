-- M2: record income/expense from a verified bank line WITHOUT a separate approver (ordinary entries only), classify purchases/advances,
-- and tie money movements to a physical account (book balance). Additive; idempotent (columns may already exist after `prisma db push`).
-- Nothing here changes payroll, and nothing creates a ledger row by itself.

-- 1) Two more labels a person can put on a bank line: purchase and advance (both money out)
ALTER TABLE "AccountingBankTransaction" DROP CONSTRAINT IF EXISTS "AccountingBankTransaction_class_chk";
ALTER TABLE "AccountingBankTransaction" ADD CONSTRAINT "AccountingBankTransaction_class_chk"
  CHECK ("classification" IN ('UNCLASSIFIED','FUNDING','REVENUE','EXPENSE','PURCHASE','ADVANCE','INTERNAL_TRANSFER'));
ALTER TABLE "AccountingBankTransaction" ADD COLUMN IF NOT EXISTS "classificationNote" TEXT
  CHECK ("classificationNote" IS NULL OR length("classificationNote") <= 500);

-- 2) A money movement knows the physical account it went through
ALTER TABLE "AccountingMovement" ADD COLUMN IF NOT EXISTS "accountId" TEXT;
DO $$ BEGIN
  ALTER TABLE "AccountingMovement" ADD CONSTRAINT "AccountingMovement_account_fk" FOREIGN KEY ("accountId") REFERENCES "AccountingAccount"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "AccountingMovement_org_account" ON "AccountingMovement" ("organizationId","accountId");

-- 3) One bank line can create at most ONE record (no duplicate entries), and ordinary entries can be recorded directly
ALTER TABLE "AccountingEntry" ADD COLUMN IF NOT EXISTS "createdFromBankTxId" TEXT;
ALTER TABLE "AccountingEntry" ADD COLUMN IF NOT EXISTS "postedDirectly" BOOLEAN NOT NULL DEFAULT FALSE;
DO $$ BEGIN
  ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_from_bank_fk" FOREIGN KEY ("createdFromBankTxId") REFERENCES "AccountingBankTransaction"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "AccountingEntry_createdFromBankTxId_key" ON "AccountingEntry" ("createdFromBankTxId");
-- Payroll is never recorded without its approver
ALTER TABLE "AccountingEntry" DROP CONSTRAINT IF EXISTS "AccountingEntry_direct_not_payroll_chk";
ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_direct_not_payroll_chk" CHECK (NOT ("postedDirectly" AND "kind"='PAYROLL'));
