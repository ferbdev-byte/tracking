-- AlterTable
ALTER TABLE "AccountingEntry" ADD COLUMN     "partyId" TEXT;

-- CreateTable
CREATE TABLE "AccountingParty" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "searchName" TEXT NOT NULL DEFAULT '',
    "taxCode" TEXT,
    "phone" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingParty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountingParty_org_active" ON "AccountingParty"("organizationId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingParty_org_name" ON "AccountingParty"("organizationId", "normalizedName");

-- CreateIndex
CREATE INDEX "AccountingEntry_org_party" ON "AccountingEntry"("organizationId", "partyId");

-- AddForeignKey
ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "AccountingParty"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingParty" ADD CONSTRAINT "AccountingParty_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "AccountingParty" ADD CONSTRAINT "AccountingParty_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;


-- Same protection as the other accounting tables: no direct access through the public API layer.
ALTER TABLE "AccountingParty" ENABLE ROW LEVEL SECURITY;
