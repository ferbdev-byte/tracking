-- ============================================================
-- MIGRATION: Sổ quỹ thu chi kế toán (FundCategory + FundTransaction)
-- DATE: 2026-11-02
-- Hạng mục mặc định được server tự tạo theo từng tổ chức khi mở sổ quỹ lần đầu.
-- ============================================================

-- CreateEnum
CREATE TYPE "FundTransactionType" AS ENUM ('IN', 'OUT');

-- CreateTable
CREATE TABLE "FundCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "FundTransactionType" NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FundTransaction" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "FundTransactionType" NOT NULL,
    "categoryId" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "transactionDate" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "recipientUserId" TEXT,
    "recipientName" TEXT,
    "bankBalanceAfter" BIGINT,
    "proofObjectKey" TEXT NOT NULL,
    "proofMimeType" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FundTransaction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FundTransaction_amount_positive" CHECK ("amount" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "FundCategory_organizationId_type_name_key" ON "FundCategory"("organizationId", "type", "name");

-- CreateIndex
CREATE INDEX "FundCategory_organizationId_type_isActive_idx" ON "FundCategory"("organizationId", "type", "isActive");

-- CreateIndex
CREATE INDEX "FundTransaction_organizationId_transactionDate_idx" ON "FundTransaction"("organizationId", "transactionDate");

-- CreateIndex
CREATE INDEX "FundTransaction_categoryId_idx" ON "FundTransaction"("categoryId");

-- AddForeignKey
ALTER TABLE "FundCategory" ADD CONSTRAINT "FundCategory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundTransaction" ADD CONSTRAINT "FundTransaction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundTransaction" ADD CONSTRAINT "FundTransaction_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FundCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundTransaction" ADD CONSTRAINT "FundTransaction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundTransaction" ADD CONSTRAINT "FundTransaction_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FundTransaction" ADD CONSTRAINT "FundTransaction_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
