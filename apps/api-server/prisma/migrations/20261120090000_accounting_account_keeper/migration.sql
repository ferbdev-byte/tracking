-- Biến động tài khoản kế toán tự về (07/11/2026). Additive only; safe to run twice.
--
-- 1. Người giữ tài khoản: the ACCOUNTANT who keeps a company-book bank account in their own name (the company cannot open a
--    business account). Only that person (and the SUPER_ADMIN) confirms the account's movements. Clearing it ("Thôi giao")
--    removes their access at once and deletes nothing.
ALTER TABLE "AccountingAccount" ADD COLUMN IF NOT EXISTS "keeperUserId" TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingAccount_keeper_fk') THEN
    ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_keeper_fk"
      FOREIGN KEY ("keeperUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
  -- Only a bank account that counts in the company books can have a keeper.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingAccount_keeper_chk') THEN
    ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_keeper_chk"
      CHECK ("keeperUserId" IS NULL OR ("type" = 'BANK' AND "bookTreatment" = 'COMPANY'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "AccountingAccount_org_keeper" ON "AccountingAccount" ("organizationId", "keeperUserId") WHERE "keeperUserId" IS NOT NULL;

-- 2. A rule may also remember the purpose group and the party ("mua hang ben a" -> Mua hàng · Bên A), used as the defaults
--    when a person confirms the line it labelled. It still only labels; nothing is recorded without a person's press.
ALTER TABLE "AccountingBankRule" ADD COLUMN IF NOT EXISTS "category" TEXT;
ALTER TABLE "AccountingBankRule" ADD COLUMN IF NOT EXISTS "partyId" TEXT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingBankRule_category_chk') THEN
    ALTER TABLE "AccountingBankRule" ADD CONSTRAINT "AccountingBankRule_category_chk"
      CHECK ("category" IS NULL OR char_length("category") BETWEEN 1 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingBankRule_party_fk') THEN
    ALTER TABLE "AccountingBankRule" ADD CONSTRAINT "AccountingBankRule_party_fk"
      FOREIGN KEY ("partyId") REFERENCES "AccountingParty"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;
