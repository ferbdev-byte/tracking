-- Hàng hóa theo cân và nộp tiền mặt (owner 09/11/2026: "bán 1 tấn sắt giá 15k, mai 14 hay 16k? chuyển khoản hay tiền mặt?
-- tiền mặt thì phải nộp lại tài khoản; chi 20tr mua hàng gì?"). ADDITIVE and idempotent: one new table (RLS on) and one new
-- nullable column; nothing existing is rewritten. Money still moves only through the existing workflow functions.
--
-- 1. AccountingEntryItem: what a sale or purchase was made of — goods, quantity, unit, unit price — each line's amount is
--    the rounded product, checked here so no code path can store a line whose money does not follow from its weight.
--    The record's own amount stays the money that moves; the server requires it to equal the sum of its lines.
-- 2. AccountingEntry.transferGroupId: the two halves of one internal transfer (cash handed in to the bank = a TRANSFER_OUT in
--    cash and a TRANSFER_IN on the bank account) carry the same id, so the pair is one deposit and never income.

CREATE TABLE IF NOT EXISTS "AccountingEntryItem" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "entryId"        TEXT NOT NULL,
  "position"       INTEGER NOT NULL CHECK ("position" BETWEEN 0 AND 19),
  "name"           TEXT NOT NULL CHECK (char_length(btrim("name")) BETWEEN 1 AND 100),
  "unit"           TEXT NOT NULL CHECK ("unit" IN ('kg','cái','lít','bộ','chuyến')),
  "quantity"       NUMERIC(14,3) NOT NULL CHECK ("quantity" > 0),
  "unitPrice"      BIGINT NOT NULL CHECK ("unitPrice" >= 0 AND "unitPrice" <= 999999999999),
  "amount"         BIGINT NOT NULL CHECK ("amount" >= 0),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "AccountingEntryItem_entry_fkey" FOREIGN KEY ("entryId", "organizationId") REFERENCES "AccountingEntry"("id", "organizationId"),
  CONSTRAINT "AccountingEntryItem_entry_position_key" UNIQUE ("entryId", "position"),
  -- the line's money is always quantity × unit price, rounded to the đồng (half away from zero, as ROUND(numeric) does)
  CONSTRAINT "AccountingEntryItem_amount_rounded_check" CHECK ("amount" = ROUND("quantity" * "unitPrice"))
);
CREATE INDEX IF NOT EXISTS "AccountingEntryItem_org_name" ON "AccountingEntryItem"("organizationId", lower("name"));
CREATE INDEX IF NOT EXISTS "AccountingEntryItem_entry" ON "AccountingEntryItem"("entryId", "organizationId");
ALTER TABLE "AccountingEntryItem" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "AccountingEntry" ADD COLUMN IF NOT EXISTS "transferGroupId" TEXT;
CREATE INDEX IF NOT EXISTS "AccountingEntry_org_transfer" ON "AccountingEntry"("organizationId", "transferGroupId");
-- one deposit = exactly one cash half and one bank half
CREATE UNIQUE INDEX IF NOT EXISTS "AccountingEntry_transfer_kind_key" ON "AccountingEntry"("organizationId", "transferGroupId", "kind") WHERE "transferGroupId" IS NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingEntry_transfer_kind_check') THEN
    ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_transfer_kind_check"
      CHECK ("transferGroupId" IS NULL OR "kind" IN ('TRANSFER_OUT','TRANSFER_IN'));
  END IF;
END $$;
