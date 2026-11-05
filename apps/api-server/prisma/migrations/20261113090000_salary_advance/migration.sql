-- Ứng lương nhân viên (salary advance). ADDITIVE ONLY: no existing row is changed or deleted. Idempotent (safe to run twice).
-- A salary advance is NOT a work advance ("Tạm ứng" = AccountingEntry kind ADVANCE, settled with receipts):
--   * the money side is an ordinary recorded expense (AccountingEntry kind EXPENSE, category "Ứng lương") so it reaches the
--     cash book, the statement match and the money figures exactly like any other payment;
--   * this table ties it to the employee, the confirmation batch (no duplicates on a double click), the transfer and
--     the payroll slip that deducted it (an advance can be deducted by ONE slip only: never twice).

CREATE TABLE IF NOT EXISTS "SalaryAdvance" (
  "id"              TEXT PRIMARY KEY,
  "organizationId"  TEXT NOT NULL REFERENCES "Organization"("id"),
  "userId"          TEXT NOT NULL REFERENCES "User"("id"),
  -- one confirmation = one batch id made by the screen; the same batch + employee can exist once
  "batchId"         TEXT NOT NULL,
  "entryId"         TEXT NOT NULL UNIQUE REFERENCES "AccountingEntry"("id"),
  "amount"          BIGINT NOT NULL CHECK ("amount" > 0 AND "amount" <= 999999999999),
  "advanceDate"     DATE NOT NULL,
  "status"          TEXT NOT NULL DEFAULT 'WAITING_TRANSFER' CHECK ("status" IN ('WAITING_TRANSFER','TRANSFERRED')),
  "createdBy"       TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- set when the accountant marks the manual transfer as done; movementId only when it was recorded in the books
  -- (no company bank account configured yet = transfer marked, book line recorded later)
  "transferredAt"   TIMESTAMPTZ,
  "transferredBy"   TEXT REFERENCES "User"("id"),
  "transferReference" TEXT,
  "movementId"      TEXT REFERENCES "AccountingMovement"("id"),
  -- the payroll slip that deducted this advance (set by the payroll preparation, once)
  "payrollSlipId"   TEXT REFERENCES "PayrollSlip"("id"),
  "payrollLinkedAt" TIMESTAMPTZ,
  CONSTRAINT "SalaryAdvance_batch_user_key" UNIQUE ("organizationId", "batchId", "userId"),
  CONSTRAINT "SalaryAdvance_transfer_chk" CHECK (("status" = 'TRANSFERRED') = ("transferredAt" IS NOT NULL AND "transferredBy" IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS "SalaryAdvance_org_created" ON "SalaryAdvance"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "SalaryAdvance_org_user" ON "SalaryAdvance"("organizationId", "userId", "status");
CREATE INDEX IF NOT EXISTS "SalaryAdvance_slip" ON "SalaryAdvance"("payrollSlipId");
ALTER TABLE "SalaryAdvance" ENABLE ROW LEVEL SECURITY;

-- A notification can point at the record it is about (the salary advance), so the app opens the right thing.
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "resourceType" TEXT;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "resourceId" TEXT;
