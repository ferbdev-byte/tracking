-- M1: bank statements per physical account, balance after transaction, classification, import log.
-- Additive: existing statement rows keep working (accountId stays NULL until a person assigns them).
-- Nothing here creates a ledger entry, changes a balance or marks anything reconciled.

ALTER TABLE "AccountingBankTransaction"
  ADD COLUMN "accountId" TEXT REFERENCES "AccountingAccount"("id"),
  ADD COLUMN "balanceAfter" BIGINT,
  ADD COLUMN "referenceSource" TEXT NOT NULL DEFAULT 'STATEMENT',
  ADD COLUMN "classification" TEXT NOT NULL DEFAULT 'UNCLASSIFIED',
  ADD COLUMN "classifiedBy" TEXT REFERENCES "User"("id"),
  ADD COLUMN "classifiedAt" TIMESTAMPTZ,
  ADD COLUMN "importId" TEXT;

ALTER TABLE "AccountingBankTransaction"
  ADD CONSTRAINT "AccountingBankTransaction_refsrc_chk" CHECK ("referenceSource" IN ('STATEMENT','GENERATED')),
  ADD CONSTRAINT "AccountingBankTransaction_class_chk" CHECK ("classification" IN ('UNCLASSIFIED','FUNDING','REVENUE','EXPENSE','INTERNAL_TRANSFER')),
  ADD CONSTRAINT "AccountingBankTransaction_balance_chk" CHECK ("balanceAfter" IS NULL OR ("balanceAfter" BETWEEN -999999999999 AND 999999999999));

-- The same statement line can never exist twice for one physical account, whatever the free-text `account` says.
CREATE UNIQUE INDEX "AccountingBankTransaction_org_account_ref" ON "AccountingBankTransaction"("organizationId","accountId","reference") WHERE "accountId" IS NOT NULL;
CREATE INDEX "AccountingBankTransaction_org_account_date" ON "AccountingBankTransaction"("organizationId","accountId","date");
CREATE INDEX "AccountingBankTransaction_org_class" ON "AccountingBankTransaction"("organizationId","classification");

CREATE TABLE "AccountingBankImport" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "accountId" TEXT NOT NULL REFERENCES "AccountingAccount"("id"),
  "fileName" TEXT NOT NULL DEFAULT '',
  "fileHash" TEXT,
  "rowCount" INTEGER NOT NULL,
  "imported" INTEGER NOT NULL,
  "duplicate" INTEGER NOT NULL,
  "importedBy" TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "AccountingBankImport_org_account" ON "AccountingBankImport"("organizationId","accountId","createdAt");
CREATE INDEX "AccountingBankImport_org_hash" ON "AccountingBankImport"("organizationId","accountId","fileHash");
ALTER TABLE "AccountingBankImport" ENABLE ROW LEVEL SECURITY;
