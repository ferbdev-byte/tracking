-- "Chứng từ & dữ liệu" › Nhập Excel (master plan, Giai đoạn 2). ADDITIVE ONLY, idempotent.
-- An import is a log of WHERE data came from (file name + SHA-256, source, who, when) and WHAT each row became. The records
-- themselves are ordinary AccountingEntry rows (thu, chi, phải thu, phải trả) written by the normal workflow: there is no second
-- operational database. A row already imported (same content, any file) is never imported again.

CREATE TABLE IF NOT EXISTS "AccountingImport" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "kind"           TEXT NOT NULL DEFAULT 'ENTRIES' CHECK ("kind" IN ('ENTRIES')),
  "fileName"       TEXT NOT NULL,
  "fileHash"       TEXT NOT NULL CHECK ("fileHash" ~ '^[a-f0-9]{64}$'),
  "source"         TEXT NOT NULL DEFAULT 'EXCEL' CHECK ("source" IN ('EXCEL','GOOGLE_SHEETS_EXPORT','CSV')),
  "rowCount"       INTEGER NOT NULL CHECK ("rowCount" >= 0),
  "created"        INTEGER NOT NULL DEFAULT 0,
  "duplicates"     INTEGER NOT NULL DEFAULT 0,
  "failed"         INTEGER NOT NULL DEFAULT 0,
  "mapping"        JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdBy"      TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "AccountingImport_org_created" ON "AccountingImport"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "AccountingImport_org_hash" ON "AccountingImport"("organizationId", "fileHash");

CREATE TABLE IF NOT EXISTS "AccountingImportRow" (
  "id"             TEXT PRIMARY KEY,
  "importId"       TEXT NOT NULL REFERENCES "AccountingImport"("id"),
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "rowNumber"      INTEGER NOT NULL CHECK ("rowNumber" > 0),
  -- SHA-256 of the row's business content (kind, date, amount, person, content, reference): the duplicate key across files
  "rowHash"        TEXT NOT NULL CHECK ("rowHash" ~ '^[a-f0-9]{64}$'),
  "outcome"        TEXT NOT NULL CHECK ("outcome" IN ('CREATED','DUPLICATE','ERROR')),
  "message"        TEXT NOT NULL DEFAULT '',
  "entryId"        TEXT REFERENCES "AccountingEntry"("id"),
  CONSTRAINT "AccountingImportRow_import_row_key" UNIQUE ("importId", "rowNumber"),
  CONSTRAINT "AccountingImportRow_created_chk" CHECK (("outcome" = 'CREATED') = ("entryId" IS NOT NULL))
);
-- the same row content can be CREATED once per organisation, whichever file brings it again
CREATE UNIQUE INDEX IF NOT EXISTS "AccountingImportRow_org_hash_created" ON "AccountingImportRow"("organizationId", "rowHash") WHERE "outcome" = 'CREATED';
CREATE INDEX IF NOT EXISTS "AccountingImportRow_entry" ON "AccountingImportRow"("entryId");
ALTER TABLE "AccountingImport" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AccountingImportRow" ENABLE ROW LEVEL SECURITY;
