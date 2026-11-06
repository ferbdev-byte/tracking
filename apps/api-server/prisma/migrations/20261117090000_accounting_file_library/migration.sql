-- Kho tài liệu (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 1): a stored file says what kind of paper it is, which
-- partner (UBND xã, nơi xử lý…) it belongs to, the date written on it and a short note, so it can be found again without a
-- money record. ADDITIVE and idempotent: existing files get kind 'OTHER', no partner, no date, an empty note; nothing is
-- rewritten or removed. The table already has RLS (20261115090000_accounting_file_inbox).

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'OTHER';
ALTER TABLE "AccountingFile" DROP CONSTRAINT IF EXISTS "AccountingFile_kind_check";
ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_kind_check" CHECK ("kind" IN (
  'CONTRACT','ACCEPTANCE','HAZARD_MANIFEST','WEIGH_TICKET','HANDOVER','INVOICE','PERMIT','GUARANTEE','BANK_RECEIPT','OTHER'));

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "partyId" TEXT;
-- the partner must belong to the same organisation as the file: enforced by the database, not only by the API
CREATE UNIQUE INDEX IF NOT EXISTS "AccountingParty_id_org_key" ON "AccountingParty"("id", "organizationId");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingFile_party_fkey') THEN
    ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_party_fkey"
      FOREIGN KEY ("partyId", "organizationId") REFERENCES "AccountingParty"("id", "organizationId");
  END IF;
END $$;

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "docDate" DATE;
ALTER TABLE "AccountingFile" DROP CONSTRAINT IF EXISTS "AccountingFile_docDate_check";
ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_docDate_check" CHECK ("docDate" IS NULL OR "docDate" BETWEEN DATE '2000-01-01' AND DATE '2100-12-31');

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "note" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AccountingFile" DROP CONSTRAINT IF EXISTS "AccountingFile_note_check";
ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_note_check" CHECK (char_length("note") <= 500);

CREATE INDEX IF NOT EXISTS "AccountingFile_org_kind" ON "AccountingFile"("organizationId", "kind");
CREATE INDEX IF NOT EXISTS "AccountingFile_org_party" ON "AccountingFile"("organizationId", "partyId");
