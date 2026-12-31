-- B266-3 (owner 31/12/2026 13:54): a change the assistant was asked for on Zalo (renew, correct one field, end) is not made: it
-- waits here, yellow on the contract's line on the admin, until a signed-in person presses Duyệt (the change is made, by them)
-- or Bỏ. ADDITIVE, idempotent; nothing existing is modified.
CREATE TABLE IF NOT EXISTS "ContractChangeRequest" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "contractId"     TEXT NOT NULL REFERENCES "ContractRecord"("id") ON DELETE CASCADE,
  "kind"           TEXT NOT NULL,
  -- FIX: the field and its new value; RENEW: the new end date in "value"; END: neither
  "field"          TEXT,
  "value"          TEXT NOT NULL DEFAULT '',
  "note"           TEXT NOT NULL DEFAULT '',
  "state"          TEXT NOT NULL DEFAULT 'PENDING',
  "askedByName"    TEXT NOT NULL,
  "askedAt"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "decidedBy"      TEXT REFERENCES "User"("id"),
  "decidedByName"  TEXT,
  "decidedAt"      TIMESTAMPTZ,
  CONSTRAINT "ContractChangeRequest_kind_check" CHECK ("kind" IN ('RENEW', 'FIX', 'END')),
  CONSTRAINT "ContractChangeRequest_state_check" CHECK ("state" IN ('PENDING', 'APPROVED', 'DROPPED')),
  CONSTRAINT "ContractChangeRequest_decided_check" CHECK (("state" = 'PENDING') = ("decidedAt" IS NULL)),
  CONSTRAINT "ContractChangeRequest_field_check" CHECK (
    ("kind" = 'FIX' AND "field" IN ('title', 'number', 'party', 'signedDate', 'startDate', 'term', 'endDate', 'value'))
    OR ("kind" = 'RENEW' AND "field" IS NULL AND "value" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
    OR ("kind" = 'END' AND "field" IS NULL AND "value" = ''))
);
-- the same ask sent twice while it waits is one request
CREATE UNIQUE INDEX IF NOT EXISTS "ContractChangeRequest_pending_once" ON "ContractChangeRequest"("contractId", "kind", COALESCE("field", ''), "value") WHERE "state" = 'PENDING';
CREATE INDEX IF NOT EXISTS "ContractChangeRequest_org_state" ON "ContractChangeRequest"("organizationId", "state", "askedAt");
ALTER TABLE "ContractChangeRequest" ENABLE ROW LEVEL SECURITY;
