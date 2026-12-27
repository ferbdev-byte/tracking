-- B252b, Chụp giấy tờ: the machine reads a paper of one or more pages and suggests its kind and fields. ADDITIVE, idempotent.
--
-- Each page is an ordinary AccountingFile in the document inbox (stored once per organisation), so the old inbox, Kho tài liệu
-- and "Gắn vào hồ sơ" keep working. AccountingPaper only remembers which pages make one paper, what the machine read
-- ("máy đã đọc", READ) and who confirmed it (SAVED). Confirming describes the page files and may pair the paper with an ACB line
-- the way Chụp hóa đơn does; no money is recorded from here. Nothing existing is modified.

CREATE TABLE IF NOT EXISTS "AccountingPaper" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "status"         TEXT NOT NULL DEFAULT 'READ',
  "kind"           TEXT NOT NULL DEFAULT 'OTHER',
  "direction"      TEXT,
  "fields"         JSONB NOT NULL DEFAULT '{}'::jsonb,
  "unsure"         JSONB NOT NULL DEFAULT '[]'::jsonb,
  "fileIds"        JSONB NOT NULL,
  "sentBy"         TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "confirmedBy"    TEXT REFERENCES "User"("id"),
  "confirmedAt"    TIMESTAMPTZ,
  CONSTRAINT "AccountingPaper_status_check" CHECK ("status" IN ('READ', 'SAVED')),
  CONSTRAINT "AccountingPaper_kind_check" CHECK ("kind" IN ('INVOICE', 'RECEIPT', 'PAYMENT', 'BANK_SLIP', 'CONTRACT', 'MINUTES', 'OTHER')),
  CONSTRAINT "AccountingPaper_direction_check" CHECK ("direction" IS NULL OR "direction" IN ('IN', 'OUT')),
  CONSTRAINT "AccountingPaper_fields_check" CHECK (jsonb_typeof("fields") = 'object' AND jsonb_typeof("unsure") = 'array'),
  CONSTRAINT "AccountingPaper_pages_check" CHECK (jsonb_typeof("fileIds") = 'array' AND jsonb_array_length("fileIds") BETWEEN 1 AND 10),
  CONSTRAINT "AccountingPaper_saved_check" CHECK (("status" = 'SAVED') = ("confirmedBy" IS NOT NULL AND "confirmedAt" IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS "AccountingPaper_org_status_created" ON "AccountingPaper"("organizationId", "status", "createdAt");
ALTER TABLE "AccountingPaper" ENABLE ROW LEVEL SECURITY;
