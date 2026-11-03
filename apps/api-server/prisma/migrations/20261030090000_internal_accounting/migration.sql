-- UNAPPLIED migration: complete internal-accounting workflow. Additive only.
CREATE TABLE "AccountingEntry" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
 "kind" TEXT NOT NULL CHECK ("kind" IN ('INCOME','EXPENSE','ADVANCE','RECEIVABLE','PAYABLE','PAYROLL')),
 "title" TEXT NOT NULL, "party" TEXT NOT NULL, "category" TEXT NOT NULL,
 "workplace" TEXT NOT NULL DEFAULT '', "amount" BIGINT NOT NULL CHECK ("amount">0 AND "amount"<=999999999999),
 "date" DATE NOT NULL, "dueDate" DATE,
 "status" TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT','SUBMITTED','APPROVED','REJECTED','CANCELLED')),
 "note" TEXT NOT NULL DEFAULT '', "missingDocumentReason" TEXT NOT NULL DEFAULT '',
 "payrollSlipId" TEXT UNIQUE REFERENCES "PayrollSlip"("id") ON DELETE RESTRICT,
 "approvedBy" TEXT REFERENCES "User"("id"), "approvedAt" TIMESTAMPTZ,
 "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">0), "reconciledVersion" INTEGER,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(), "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 UNIQUE ("id","organizationId"), CHECK ("approvedBy" IS NULL OR "approvedBy"<>"createdBy"),
 CHECK ("kind" NOT IN ('RECEIVABLE','PAYABLE') OR "dueDate" IS NOT NULL),
 CHECK (("kind"='PAYROLL') = ("payrollSlipId" IS NOT NULL))
);
CREATE INDEX "AccountingEntry_org_date" ON "AccountingEntry"("organizationId","date");
CREATE INDEX "AccountingEntry_org_state" ON "AccountingEntry"("organizationId","status");
CREATE TABLE "AccountingSettlement" (
 "id" TEXT PRIMARY KEY, "entryId" TEXT NOT NULL, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
 "kind" TEXT NOT NULL CHECK ("kind" IN ('EXPENSE','CASH_RETURN')),
 "amount" BIGINT NOT NULL CHECK ("amount">0), "date" DATE NOT NULL,
 "note" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'RECORDED' CHECK ("status" IN ('RECORDED','VOIDED')),
 "requestHash" TEXT NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId"),
 UNIQUE ("id","organizationId")
);
CREATE INDEX "AccountingSettlement_entry" ON "AccountingSettlement"("entryId","organizationId");
CREATE TABLE "AccountingMovement" (
 "id" TEXT PRIMARY KEY, "entryId" TEXT NOT NULL, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
 "kind" TEXT NOT NULL CHECK ("kind" IN ('PAYMENT','ADVANCE_RETURN','REVERSAL')),
 "direction" TEXT NOT NULL CHECK ("direction" IN ('IN','OUT')),
 "amount" BIGINT NOT NULL CHECK ("amount">0 AND "amount"<=999999999999),
 "method" TEXT NOT NULL CHECK ("method" IN ('CASH','BANK')), "reference" TEXT NOT NULL,
 "date" DATE NOT NULL, "note" TEXT NOT NULL,
 "originalMovementId" TEXT UNIQUE, "settlementId" TEXT UNIQUE,
 "requestHash" TEXT NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId"),
 UNIQUE ("id","organizationId"), UNIQUE ("organizationId","method","reference"),
 FOREIGN KEY ("originalMovementId","organizationId") REFERENCES "AccountingMovement"("id","organizationId"),
 FOREIGN KEY ("settlementId","organizationId") REFERENCES "AccountingSettlement"("id","organizationId"),
 CHECK (("kind"='REVERSAL') = ("originalMovementId" IS NOT NULL))
);
CREATE INDEX "AccountingMovement_entry" ON "AccountingMovement"("entryId","organizationId");
CREATE INDEX "AccountingMovement_org_date" ON "AccountingMovement"("organizationId","date");
CREATE TABLE "AccountingDocument" (
 "id" TEXT PRIMARY KEY, "entryId" TEXT NOT NULL, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "name" TEXT NOT NULL, "mime" TEXT NOT NULL CHECK ("mime" IN ('image/jpeg','image/png','application/pdf')),
 "content" BYTEA NOT NULL CHECK (octet_length("content")<=2097152), "sha256" TEXT NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId"),
 UNIQUE ("entryId","sha256")
);
CREATE INDEX "AccountingDocument_entry" ON "AccountingDocument"("entryId","organizationId");
CREATE TABLE "AccountingHistory" (
 "id" TEXT PRIMARY KEY, "entryId" TEXT NOT NULL, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "actorId" TEXT NOT NULL REFERENCES "User"("id"), "action" TEXT NOT NULL, "detail" JSONB NOT NULL,
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId")
);
CREATE INDEX "AccountingHistory_entry" ON "AccountingHistory"("entryId","organizationId","createdAt");
CREATE TABLE "AccountingAdjustment" (
 "id" TEXT PRIMARY KEY, "entryId" TEXT NOT NULL, "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
 "requestedBy" TEXT NOT NULL REFERENCES "User"("id"), "targetType" TEXT NOT NULL CHECK ("targetType" IN ('MOVEMENT','SETTLEMENT')),
 "targetId" TEXT NOT NULL, "reason" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK ("status" IN ('SUBMITTED','APPROVED','REJECTED')),
 "decidedBy" TEXT REFERENCES "User"("id"), "decisionNote" TEXT, "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 "decidedAt" TIMESTAMPTZ,
 FOREIGN KEY ("entryId","organizationId") REFERENCES "AccountingEntry"("id","organizationId"),
 CHECK ("decidedBy" IS NULL OR "decidedBy"<>"requestedBy")
);
CREATE INDEX "AccountingAdjustment_entry" ON "AccountingAdjustment"("entryId","organizationId");
CREATE UNIQUE INDEX "AccountingAdjustment_pending_target" ON "AccountingAdjustment"("organizationId","targetType","targetId") WHERE "status"='SUBMITTED';
ALTER TABLE "AccountingEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingSettlement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingAdjustment" ENABLE ROW LEVEL SECURITY;
