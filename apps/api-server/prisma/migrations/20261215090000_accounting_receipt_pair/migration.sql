-- B116 GĐ1 (chụp hóa đơn trên app): a receipt photo in the document inbox can be paired with the ACB line it pays for,
-- before that line is recorded. When the line becomes a record, the paired photos are attached to it as ordinary documents.
-- Additive only: NULL for every existing file; no row is changed.
ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "bankTransactionId" TEXT;
ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_bank_line_fkey"
  FOREIGN KEY ("bankTransactionId","organizationId") REFERENCES "AccountingBankTransaction"("id","organizationId");
CREATE INDEX IF NOT EXISTS "AccountingFile_org_bank_line" ON "AccountingFile"("organizationId","bankTransactionId") WHERE "bankTransactionId" IS NOT NULL;
