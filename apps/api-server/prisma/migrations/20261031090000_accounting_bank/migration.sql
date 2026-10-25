CREATE TABLE "AccountingBankTransaction" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "account" TEXT NOT NULL, "reference" TEXT NOT NULL, "date" DATE NOT NULL,
 "direction" TEXT NOT NULL CHECK ("direction" IN ('IN','OUT')), "amount" BIGINT NOT NULL CHECK ("amount">0 AND "amount"<=999999999999),
 "description" TEXT NOT NULL, "importedBy" TEXT NOT NULL REFERENCES "User"("id"), "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 "movementId" TEXT UNIQUE REFERENCES "AccountingMovement"("id"), "matchedBy" TEXT REFERENCES "User"("id"), "matchedAt" TIMESTAMPTZ,
 UNIQUE("organizationId","account","reference"), UNIQUE("id","organizationId")
);
CREATE INDEX "AccountingBankTransaction_org_date" ON "AccountingBankTransaction"("organizationId","date");
ALTER TABLE "AccountingBankTransaction" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "AccountingBankHistory" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "transactionId" TEXT NOT NULL, "actorId" TEXT NOT NULL REFERENCES "User"("id"), "action" TEXT NOT NULL, "detail" JSONB NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY("transactionId","organizationId") REFERENCES "AccountingBankTransaction"("id","organizationId")
);
ALTER TABLE "AccountingBankHistory" ENABLE ROW LEVEL SECURITY;
