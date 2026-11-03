-- M0: catalogue of physical money holders. Additive only: no existing row, column or behaviour changes,
-- no account is created and no opening balance is set by this migration.

-- CreateTable
CREATE TABLE "AccountingAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'BANK',
    "bankName" TEXT,
    "accountLast4" TEXT,
    "statementKey" TEXT,
    "holderType" TEXT NOT NULL DEFAULT 'UNSPECIFIED',
    "holderNote" TEXT NOT NULL DEFAULT '',
    "bookTreatment" TEXT NOT NULL DEFAULT 'UNDECIDED',
    "openingBalance" BIGINT,
    "openingDate" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountingAccount_org_active" ON "AccountingAccount"("organizationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingAccount_org_name" ON "AccountingAccount"("organizationId", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingAccount_org_statement" ON "AccountingAccount"("organizationId", "statementKey");

-- AddForeignKey
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Defensive checks that the application also enforces
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_type_chk" CHECK ("type" IN ('BANK','CASH'));
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_holder_chk" CHECK ("holderType" IN ('UNSPECIFIED','COMPANY','PERSONAL'));
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_treatment_chk" CHECK ("bookTreatment" IN ('UNDECIDED','COMPANY','FUNDING_SOURCE','OUTSIDE_BOOKS'));
ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_opening_pair_chk" CHECK (("openingBalance" IS NULL) = ("openingDate" IS NULL));

-- Same protection as the other accounting tables.
ALTER TABLE "AccountingAccount" ENABLE ROW LEVEL SECURITY;
