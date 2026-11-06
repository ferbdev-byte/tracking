-- Làm lại Kế toán, đợt 5: quy tắc cho dòng sao kê lặp lại ("dòng như thế này luôn là X"). ADDITIVE, idempotent.
--
-- A rule only CLASSIFIES a statement line (the same label a person picks by hand). It never creates a record, never writes
-- money and never matches a line to a record: matching stays with "Ghép chắc chắn" or a manual match, both confirmed by a person.
-- A rule never says PERSONAL: that label needs the person's explicit confirmation line by line (and a reason when a company
-- payment of the same amount is near), so the database refuses it for rules and for any rule-classified line.
-- Nothing existing is modified: lines get one nullable column (which rule classified them, if any).

CREATE TABLE IF NOT EXISTS "AccountingBankRule" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "accountId"      TEXT NOT NULL REFERENCES "AccountingAccount"("id"),
  "direction"      TEXT NOT NULL CHECK ("direction" IN ('IN','OUT')),
  -- accent-free lower-case words; a line matches when its folded description contains these whole words
  "pattern"        TEXT NOT NULL CHECK (char_length("pattern") BETWEEN 4 AND 120 AND "pattern" ~ '^[a-z0-9]+( [a-z0-9]+)*$'),
  "classification" TEXT NOT NULL CHECK ("classification" IN ('FUNDING','REVENUE','EXPENSE','PURCHASE','ADVANCE','INTERNAL_TRANSFER','ADVANCE_RETURN')),
  "fromLineId"     TEXT,
  "createdBy"      TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "disabledBy"     TEXT REFERENCES "User"("id"),
  "disabledAt"     TIMESTAMPTZ,
  CONSTRAINT "AccountingBankRule_id_org_key" UNIQUE ("id", "organizationId"),
  -- money in can only be funding / revenue / refund; money out only expense / purchase / advance; a transfer fits both
  CONSTRAINT "AccountingBankRule_direction_label_chk" CHECK (
    ("direction" = 'IN' AND "classification" IN ('FUNDING','REVENUE','ADVANCE_RETURN','INTERNAL_TRANSFER')) OR
    ("direction" = 'OUT' AND "classification" IN ('EXPENSE','PURCHASE','ADVANCE','INTERNAL_TRANSFER'))),
  CONSTRAINT "AccountingBankRule_disabled_chk" CHECK (("disabledAt" IS NULL) = ("disabledBy" IS NULL))
);
-- the same rule (account, direction, words) is never saved twice while it is on
CREATE UNIQUE INDEX IF NOT EXISTS "AccountingBankRule_active_key" ON "AccountingBankRule"("organizationId", "accountId", "direction", "pattern") WHERE "disabledAt" IS NULL;
CREATE INDEX IF NOT EXISTS "AccountingBankRule_org_created" ON "AccountingBankRule"("organizationId", "createdAt");
ALTER TABLE "AccountingBankRule" ENABLE ROW LEVEL SECURITY;

-- Which rule classified a line (NULL = a person did, or nobody yet). Cleared in the same statement whenever a person re-labels it.
ALTER TABLE "AccountingBankTransaction" ADD COLUMN IF NOT EXISTS "classifiedByRuleId" TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingBankTransaction_rule_fkey') THEN
    ALTER TABLE "AccountingBankTransaction" ADD CONSTRAINT "AccountingBankTransaction_rule_fkey"
      FOREIGN KEY ("classifiedByRuleId", "organizationId") REFERENCES "AccountingBankRule"("id", "organizationId");
  END IF;
END $$;
-- a rule never leaves a line unclassified or personal (every existing line has no rule, so nothing old can violate this)
ALTER TABLE "AccountingBankTransaction" DROP CONSTRAINT IF EXISTS "AccountingBankTransaction_rule_label_chk";
ALTER TABLE "AccountingBankTransaction" ADD CONSTRAINT "AccountingBankTransaction_rule_label_chk"
  CHECK ("classifiedByRuleId" IS NULL OR "classification" NOT IN ('UNCLASSIFIED','PERSONAL'));
CREATE INDEX IF NOT EXISTS "AccountingBankTransaction_rule" ON "AccountingBankTransaction"("classifiedByRuleId") WHERE "classifiedByRuleId" IS NOT NULL;
