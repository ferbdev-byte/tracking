-- Sổ quỹ ACB: số dư ngân hàng theo tin nhắn biến động trên từng dòng tiền chuyển khoản. Additive only.
ALTER TABLE "AccountingMovement" ADD COLUMN "bankBalanceAfter" BIGINT CHECK ("bankBalanceAfter" IS NULL OR ("bankBalanceAfter">=-999999999999 AND "bankBalanceAfter"<=999999999999));
CREATE TABLE "AccountingCashbook" (
 "organizationId" TEXT PRIMARY KEY REFERENCES "Organization"("id"),
 "account" TEXT NOT NULL, "openingBalance" BIGINT NOT NULL CHECK ("openingBalance">=-999999999999 AND "openingBalance"<=999999999999),
 "openingDate" DATE NOT NULL, "updatedBy" TEXT NOT NULL REFERENCES "User"("id"),
 "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE "AccountingCashbookHistory" (
 "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "actorId" TEXT NOT NULL REFERENCES "User"("id"), "detail" JSONB NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "AccountingCashbookHistory_org" ON "AccountingCashbookHistory"("organizationId","createdAt");
CREATE INDEX "AccountingMovement_org_bank" ON "AccountingMovement"("organizationId","method","date");
ALTER TABLE "AccountingCashbook" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingCashbookHistory" ENABLE ROW LEVEL SECURITY;
