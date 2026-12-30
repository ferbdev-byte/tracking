-- B266 phase 2, Hồ sơ và hợp đồng: contracts uploaded on the admin or sent to the assistant on Zalo, read by the machine and
-- saved by a person, with the expiry reminders the assistant sends. ADDITIVE, idempotent; nothing existing is modified.
-- (The collection contracts of Kế toán stay in their own tables; this section does not touch them.)
--
-- ContractRecord: one uploaded file. DRAFT = read, waiting for a person to check it on the admin (no record code yet);
-- SAVED = a contract with its record code HS-YYYY-NNNN. The file itself is in the private Supabase bucket "contracts".
-- ContractRecordEvent: the history of one contract (uploaded, saved, corrected, renewed, ended, reminded).

CREATE TABLE IF NOT EXISTS "ContractRecord" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "status"         TEXT NOT NULL DEFAULT 'DRAFT',
  "code"           TEXT,
  "title"          TEXT NOT NULL DEFAULT '',
  "number"         TEXT NOT NULL DEFAULT '',
  "party"          TEXT NOT NULL DEFAULT '',
  "signedDate"     DATE,
  "startDate"      DATE,
  "term"           TEXT NOT NULL DEFAULT '',
  "endDate"        DATE,
  "value"          BIGINT,
  "endComputed"    BOOLEAN NOT NULL DEFAULT FALSE,
  "unsure"         JSONB NOT NULL DEFAULT '[]'::jsonb,
  "quotes"         JSONB NOT NULL DEFAULT '{}'::jsonb,
  "reading"        JSONB NOT NULL DEFAULT '{}'::jsonb,
  "readState"      TEXT NOT NULL DEFAULT 'READING',
  "checkState"     TEXT NOT NULL DEFAULT 'OFF',
  "confirmed"      BOOLEAN NOT NULL DEFAULT FALSE,
  "ended"          BOOLEAN NOT NULL DEFAULT FALSE,
  "reminded"       INTEGER NOT NULL DEFAULT 0,
  "source"         TEXT NOT NULL,
  "uploadedBy"     TEXT REFERENCES "User"("id"),
  "uploadedByName" TEXT NOT NULL DEFAULT '',
  "fileKey"        TEXT NOT NULL,
  "fileName"       TEXT NOT NULL,
  "fileMime"       TEXT NOT NULL,
  "fileSize"       INTEGER NOT NULL,
  "sha256"         TEXT NOT NULL,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "savedAt"        TIMESTAMPTZ,
  CONSTRAINT "ContractRecord_status_check" CHECK ("status" IN ('DRAFT', 'SAVED')),
  CONSTRAINT "ContractRecord_saved_code_check" CHECK (("status" = 'SAVED') = ("code" IS NOT NULL AND "savedAt" IS NOT NULL)),
  CONSTRAINT "ContractRecord_code_check" CHECK ("code" IS NULL OR "code" ~ '^HS-[0-9]{4}-[0-9]{4,}$'),
  CONSTRAINT "ContractRecord_source_check" CHECK ("source" IN ('ADMIN', 'ZALO')),
  CONSTRAINT "ContractRecord_read_check" CHECK ("readState" IN ('READING', 'READ', 'FAILED', 'OFF')),
  CONSTRAINT "ContractRecord_check_check" CHECK ("checkState" IN ('PENDING', 'DONE', 'FAILED', 'OFF')),
  CONSTRAINT "ContractRecord_value_check" CHECK ("value" IS NULL OR "value" > 0),
  CONSTRAINT "ContractRecord_reminded_check" CHECK ("reminded" BETWEEN 0 AND 3),
  CONSTRAINT "ContractRecord_dates_check" CHECK ("endDate" IS NULL OR "startDate" IS NULL OR "endDate" >= "startDate"),
  CONSTRAINT "ContractRecord_json_check" CHECK (jsonb_typeof("unsure") = 'array' AND jsonb_typeof("quotes") = 'object' AND jsonb_typeof("reading") = 'object')
);
-- the same bytes are one record per organisation: a file dropped or sent twice finds the first one
CREATE UNIQUE INDEX IF NOT EXISTS "ContractRecord_org_sha256" ON "ContractRecord"("organizationId", "sha256");
CREATE UNIQUE INDEX IF NOT EXISTS "ContractRecord_org_code" ON "ContractRecord"("organizationId", "code") WHERE "code" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ContractRecord_org_status_end" ON "ContractRecord"("organizationId", "status", "endDate");
ALTER TABLE "ContractRecord" ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS "ContractRecordEvent" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "contractId"     TEXT NOT NULL REFERENCES "ContractRecord"("id") ON DELETE CASCADE,
  "at"             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "actorId"        TEXT REFERENCES "User"("id"),
  "actorName"      TEXT NOT NULL DEFAULT '',
  "kind"           TEXT NOT NULL,
  "text"           TEXT NOT NULL,
  -- a reminder is recorded once per contract, end date and morning: the assistant may report the same send twice
  "remindKey"      TEXT,
  CONSTRAINT "ContractRecordEvent_kind_check" CHECK ("kind" IN ('UPLOAD', 'SAVE', 'FIX', 'CONFIRM', 'RENEW', 'END', 'REMIND', 'CHECK'))
);
CREATE INDEX IF NOT EXISTS "ContractRecordEvent_contract_at" ON "ContractRecordEvent"("contractId", "at");
CREATE UNIQUE INDEX IF NOT EXISTS "ContractRecordEvent_remind_once" ON "ContractRecordEvent"("contractId", "remindKey") WHERE "remindKey" IS NOT NULL;
ALTER TABLE "ContractRecordEvent" ENABLE ROW LEVEL SECURITY;
