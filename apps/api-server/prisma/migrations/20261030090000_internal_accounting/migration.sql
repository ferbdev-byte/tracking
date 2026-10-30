CREATE TABLE "AccountingEntry" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
 "kind" TEXT NOT NULL CHECK ("kind" IN ('INCOME','EXPENSE','ADVANCE')),
 "title" TEXT NOT NULL,
 "party" TEXT NOT NULL,
 "category" TEXT NOT NULL,
 "workplace" TEXT NOT NULL DEFAULT '',
 "amount" BIGINT NOT NULL CHECK ("amount" > 0 AND "amount" <= 999999999999),
 "method" TEXT NOT NULL CHECK ("method" IN ('CASH','BANK')),
 "date" DATE NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT','RECORDED','CANCELLED')),
 "note" TEXT NOT NULL DEFAULT '',
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE ("id","organizationId")
);
CREATE INDEX "AccountingEntry_org_date" ON "AccountingEntry"("organizationId","date");
CREATE TABLE "AccountingSettlement" (
 "id" TEXT PRIMARY KEY,
 "entryId" TEXT NOT NULL,
 "organizationId" TEXT NOT NULL,
 "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
 "amount" BIGINT NOT NULL CHECK ("amount" > 0),
 "note" TEXT NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId")
);
CREATE TABLE "AccountingDocument" (
 "id" TEXT PRIMARY KEY,
 "entryId" TEXT NOT NULL,
 "organizationId" TEXT NOT NULL,
 "name" TEXT NOT NULL,
 "mime" TEXT NOT NULL CHECK ("mime" IN ('image/jpeg','image/png','application/pdf')),
 "content" BYTEA NOT NULL CHECK (octet_length("content") <= 2097152),
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId")
);
CREATE INDEX "AccountingSettlement_entry" ON "AccountingSettlement"("entryId","organizationId");
CREATE INDEX "AccountingDocument_entry" ON "AccountingDocument"("entryId","organizationId");
-- Browser/anon Supabase access stays denied; authenticated application API owns access checks.
ALTER TABLE "AccountingEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingSettlement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingDocument" ENABLE ROW LEVEL SECURITY;
