-- Hợp đồng bản nhẹ (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 2): the company's contracts with each partner
-- (UBND xã…), priced per tonne, and a contract label on stored files and on money records. ADDITIVE and idempotent: one
-- new table (RLS on), two new nullable columns; nothing existing is rewritten. The label never moves money: the money
-- functions are unchanged; a record only says which contract it belongs to.

CREATE UNIQUE INDEX IF NOT EXISTS "AccountingParty_id_org_key" ON "AccountingParty"("id", "organizationId");

CREATE TABLE IF NOT EXISTS "AccountingContract" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "partyId"        TEXT NOT NULL,
  "code"           TEXT NOT NULL CHECK (char_length("code") BETWEEN 1 AND 60),
  "title"          TEXT NOT NULL DEFAULT '' CHECK (char_length("title") <= 200),
  "signedDate"     DATE CHECK ("signedDate" IS NULL OR "signedDate" BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
  "endDate"        DATE CHECK ("endDate" IS NULL OR "endDate" BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
  -- đồng per tonne; whether that price already includes VAT is said separately
  "unitPrice"      BIGINT NOT NULL DEFAULT 0 CHECK ("unitPrice" >= 0),
  "vatIncluded"    BOOLEAN NOT NULL DEFAULT FALSE,
  "maxKg"          BIGINT CHECK ("maxKg" IS NULL OR "maxKg" > 0),
  "value"          BIGINT CHECK ("value" IS NULL OR "value" >= 0),
  "note"           TEXT NOT NULL DEFAULT '' CHECK (char_length("note") <= 1000),
  "createdBy"      TEXT NOT NULL REFERENCES "User"("id"),
  "version"        INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "AccountingContract_id_org_key" UNIQUE ("id", "organizationId"),
  -- the same contract number twice for the same partner is refused (two xã may use the same number)
  CONSTRAINT "AccountingContract_party_code_key" UNIQUE ("organizationId", "partyId", "code"),
  CONSTRAINT "AccountingContract_party_fkey" FOREIGN KEY ("partyId", "organizationId") REFERENCES "AccountingParty"("id", "organizationId"),
  CONSTRAINT "AccountingContract_dates_check" CHECK ("endDate" IS NULL OR "signedDate" IS NULL OR "endDate" >= "signedDate")
);
CREATE INDEX IF NOT EXISTS "AccountingContract_org_party" ON "AccountingContract"("organizationId", "partyId");
ALTER TABLE "AccountingContract" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "contractId" TEXT;
ALTER TABLE "AccountingEntry" ADD COLUMN IF NOT EXISTS "contractId" TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingFile_contract_fkey') THEN
    ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_contract_fkey"
      FOREIGN KEY ("contractId", "organizationId") REFERENCES "AccountingContract"("id", "organizationId");
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingEntry_contract_fkey') THEN
    ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_contract_fkey"
      FOREIGN KEY ("contractId", "organizationId") REFERENCES "AccountingContract"("id", "organizationId");
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "AccountingFile_org_contract" ON "AccountingFile"("organizationId", "contractId");
CREATE INDEX IF NOT EXISTS "AccountingEntry_org_contract" ON "AccountingEntry"("organizationId", "contractId");
