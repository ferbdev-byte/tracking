-- M2 direct posting: the maker records an ordinary (non-payroll) entry without a separate approver,
-- so approvedBy = createdBy is allowed only when postedDirectly is set and the entry is not payroll.
-- Every other entry still needs a different approver. See docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md.

-- The original CHECK from 20261030090000_internal_accounting is unnamed (Postgres auto-names it), so find it by definition.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = '"AccountingEntry"'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%"approvedBy" <> "createdBy"%'
      AND conname <> 'AccountingEntry_self_approve_chk'
  LOOP
    EXECUTE format('ALTER TABLE "AccountingEntry" DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE "AccountingEntry" DROP CONSTRAINT IF EXISTS "AccountingEntry_self_approve_chk";
ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_self_approve_chk"
  CHECK ("approvedBy" IS NULL OR "approvedBy" <> "createdBy" OR ("postedDirectly" AND "kind" <> 'PAYROLL'));
