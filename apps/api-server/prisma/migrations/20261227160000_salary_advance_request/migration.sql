-- B259, đề nghị ứng lương trên app (the owner's rules, 27/12 16:05). ADDITIVE ONLY: no existing row is changed or deleted.
-- Idempotent (safe to run twice).
--
-- A request is only the employee's ask: it records no money, never reaches payroll and moves nothing. It cannot live in
-- "SalaryAdvance": every row there is a confirmed advance with its expense record, and payroll deducts every row there.
-- Duyệt confirms the usual advance (SalaryAdvance + its AccountingEntry, waiting for the transfer) and marks the request
-- APPROVED; Từ chối keeps the reason the employee sees (REFUSED); the employee may cancel a request still waiting (CANCELLED).

CREATE TABLE IF NOT EXISTS "SalaryAdvanceRequest" (
  -- made once on the phone: the same id sent again answers the first request, never a second one
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "userId"         TEXT NOT NULL REFERENCES "User"("id"),
  "amount"         BIGINT NOT NULL CHECK ("amount" > 0 AND "amount" <= 999999999999),
  -- the employee's own note (optional)
  "note"           TEXT CHECK ("note" IS NULL OR length("note") <= 500),
  "status"         TEXT NOT NULL DEFAULT 'WAITING' CHECK ("status" IN ('WAITING','APPROVED','REFUSED','CANCELLED')),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- who closed it and when (the accountant, or the employee who cancelled); an approved one points at its advance
  "decidedAt"      TIMESTAMPTZ,
  "decidedBy"      TEXT REFERENCES "User"("id"),
  "refuseReason"   TEXT CHECK ("refuseReason" IS NULL OR length(btrim("refuseReason")) BETWEEN 1 AND 500),
  "advanceId"      TEXT REFERENCES "SalaryAdvance"("id"),
  CONSTRAINT "SalaryAdvanceRequest_decided_chk" CHECK (("status" = 'WAITING') = ("decidedAt" IS NULL AND "decidedBy" IS NULL)),
  CONSTRAINT "SalaryAdvanceRequest_approved_chk" CHECK (("status" = 'APPROVED') = ("advanceId" IS NOT NULL)),
  CONSTRAINT "SalaryAdvanceRequest_refused_chk" CHECK (("status" = 'REFUSED') = ("refuseReason" IS NOT NULL))
);
-- one request waiting per person at a time: to change the amount the employee cancels the old one first
CREATE UNIQUE INDEX IF NOT EXISTS "SalaryAdvanceRequest_one_waiting" ON "SalaryAdvanceRequest"("organizationId", "userId") WHERE "status" = 'WAITING';
CREATE INDEX IF NOT EXISTS "SalaryAdvanceRequest_org_status" ON "SalaryAdvanceRequest"("organizationId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "SalaryAdvanceRequest_org_user" ON "SalaryAdvanceRequest"("organizationId", "userId", "createdAt");
ALTER TABLE "SalaryAdvanceRequest" ENABLE ROW LEVEL SECURITY;
