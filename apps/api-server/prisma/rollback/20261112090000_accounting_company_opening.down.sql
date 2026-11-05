-- ROLLBACK of migration 20261112090000_accounting_company_opening. NOT a Prisma migration: run by hand, only with the owner's approval.
-- Safe only while no bank line uses the new labels. If any does, this script STOPS and changes nothing:
-- those lines must first be re-labelled by a person (with history), never silently.
DO $$
DECLARE n integer;
BEGIN
  SELECT COUNT(*) INTO n FROM "AccountingBankTransaction" WHERE "classification" IN ('PERSONAL','ADVANCE_RETURN');
  IF n > 0 THEN
    RAISE EXCEPTION 'Rollback refused: % bank line(s) use PERSONAL or ADVANCE_RETURN. Re-label them first (with history).', n;
  END IF;
END $$;
ALTER TABLE "AccountingBankTransaction" DROP CONSTRAINT IF EXISTS "AccountingBankTransaction_class_chk";
ALTER TABLE "AccountingBankTransaction" ADD CONSTRAINT "AccountingBankTransaction_class_chk"
  CHECK ("classification" IN ('UNCLASSIFIED','FUNDING','REVENUE','EXPENSE','PURCHASE','ADVANCE','INTERNAL_TRANSFER'));
ALTER TABLE "AccountingAccount" DROP CONSTRAINT IF EXISTS "AccountingAccount_company_opening_chk";
ALTER TABLE "AccountingAccount" DROP COLUMN IF EXISTS "companyOpeningBalance";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261112090000_accounting_company_opening';
