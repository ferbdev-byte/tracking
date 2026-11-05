-- Đợt 1 (spec 34): company money in the accountant's PERSONAL ACB account. Approved by the owner 2026-11-05.
-- ADDITIVE ONLY: no existing row is changed or deleted. The account's holderType stays PERSONAL.

-- 1) Two more labels for a bank line (the existing seven stay allowed):
--    PERSONAL        either direction: the account holder's own money, never company income/expense
--    ADVANCE_RETURN  money in only:    an employee pays back an advance (matched to the recorded refund; never revenue)
ALTER TABLE "AccountingBankTransaction" DROP CONSTRAINT IF EXISTS "AccountingBankTransaction_class_chk";
ALTER TABLE "AccountingBankTransaction" ADD CONSTRAINT "AccountingBankTransaction_class_chk"
  CHECK ("classification" IN ('UNCLASSIFIED','FUNDING','REVENUE','EXPENSE','PURCHASE','ADVANCE','INTERNAL_TRANSFER','PERSONAL','ADVANCE_RETURN'));

-- 2) Of the bank balance at the start of day D (the existing openingBalance), how much is company money.
--    NULL = not declared: company money is then not computed for a personal account (never guessed from the bank balance).
ALTER TABLE "AccountingAccount" ADD COLUMN IF NOT EXISTS "companyOpeningBalance" BIGINT;
DO $$ BEGIN
  ALTER TABLE "AccountingAccount" ADD CONSTRAINT "AccountingAccount_company_opening_chk"
    CHECK ("companyOpeningBalance" IS NULL OR ("openingBalance" IS NOT NULL AND "companyOpeningBalance" >= 0 AND "companyOpeningBalance" <= GREATEST("openingBalance", 0)));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
