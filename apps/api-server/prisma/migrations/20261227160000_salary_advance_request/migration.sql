-- B259, xin ứng lương trên app. ADDITIVE ONLY: no existing row is changed or deleted. Idempotent (safe to run twice).
--
-- A request is only the employee's ask: it records no money, never reaches payroll and moves nothing. It cannot live in
-- "SalaryAdvance": every row there is a confirmed advance with its expense record, and payroll deducts every row there.
-- The accountant still confirms the advance the usual way (SalaryAdvance + its AccountingEntry), which marks the ask DONE,
-- or refuses it (REFUSED). Nothing existing is modified.

CREATE TABLE IF NOT EXISTS "SalaryAdvanceRequest" (
  -- made once on the phone: the same id sent again answers the first request, never a second one
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "userId"         TEXT NOT NULL REFERENCES "User"("id"),
  "amount"         BIGINT NOT NULL CHECK ("amount" > 0 AND "amount" <= 999999999999),
  "status"         TEXT NOT NULL DEFAULT 'WAITING' CHECK ("status" IN ('WAITING','DONE','REFUSED')),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- who handled it and when; a DONE ask points at the advance the accountant confirmed for it
  "decidedAt"      TIMESTAMPTZ,
  "decidedBy"      TEXT REFERENCES "User"("id"),
  "advanceId"      TEXT REFERENCES "SalaryAdvance"("id"),
  CONSTRAINT "SalaryAdvanceRequest_decided_chk" CHECK (("status" = 'WAITING') = ("decidedAt" IS NULL AND "decidedBy" IS NULL)),
  CONSTRAINT "SalaryAdvanceRequest_done_chk" CHECK (("status" = 'DONE') = ("advanceId" IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS "SalaryAdvanceRequest_org_status" ON "SalaryAdvanceRequest"("organizationId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "SalaryAdvanceRequest_org_user" ON "SalaryAdvanceRequest"("organizationId", "userId", "status");
ALTER TABLE "SalaryAdvanceRequest" ENABLE ROW LEVEL SECURITY;
