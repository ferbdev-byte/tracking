-- Giai đoạn 4 (master plan) › Chứng từ: hộp chứng từ chờ gắn, one stored file linked to many records. ADDITIVE, idempotent.
--
-- AccountingFile holds each uploaded file ONCE per organisation (same SHA-256 = same file, never stored twice). A file nobody
-- linked yet is "chờ gắn" (the inbox). Linking a file to a record adds an ordinary AccountingDocument row that points to the
-- file (fileId) instead of carrying its own copy of the bytes, so every existing count, list, rule ("chứng từ hoặc lý do") and
-- download keeps working unchanged. Nothing existing is modified: old documents keep their content; checks are only widened.

CREATE TABLE IF NOT EXISTS "AccountingFile" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "name"           TEXT NOT NULL CHECK (char_length("name") BETWEEN 1 AND 200),
  "mime"           TEXT NOT NULL CHECK ("mime" IN ('image/jpeg','image/png','application/pdf',
                     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                     'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  "content"        BYTEA NOT NULL CHECK (octet_length("content") BETWEEN 1 AND 5242880),
  "sha256"         TEXT NOT NULL CHECK ("sha256" ~ '^[a-f0-9]{64}$'),
  "source"         TEXT NOT NULL DEFAULT 'WEB' CHECK ("source" IN ('WEB','MOBILE')),
  "uploadedBy"     TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "AccountingFile_org_sha_key" UNIQUE ("organizationId", "sha256"),
  CONSTRAINT "AccountingFile_id_org_key" UNIQUE ("id", "organizationId")
);
CREATE INDEX IF NOT EXISTS "AccountingFile_org_created" ON "AccountingFile"("organizationId", "createdAt");
ALTER TABLE "AccountingFile" ENABLE ROW LEVEL SECURITY;

-- A record's document may point to a stored file of the SAME organisation instead of holding the bytes itself.
ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "fileId" TEXT;
ALTER TABLE "AccountingDocument" ALTER COLUMN "content" DROP NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AccountingDocument_file_fkey') THEN
    ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_file_fkey"
      FOREIGN KEY ("fileId", "organizationId") REFERENCES "AccountingFile"("id", "organizationId");
  END IF;
END $$;
ALTER TABLE "AccountingDocument" DROP CONSTRAINT IF EXISTS "AccountingDocument_content_or_file_check";
ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_content_or_file_check" CHECK ("content" IS NOT NULL OR "fileId" IS NOT NULL);
-- widened (old values unchanged): a linked Excel or Word file is a document too
ALTER TABLE "AccountingDocument" DROP CONSTRAINT IF EXISTS "AccountingDocument_mime_check";
ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_mime_check" CHECK ("mime" IN ('image/jpeg','image/png','application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
CREATE INDEX IF NOT EXISTS "AccountingDocument_file" ON "AccountingDocument"("fileId");
