-- Lưu chứng từ trên Google Drive của công ty (owner 09/11/2026: "ở super admin phải cho 1 chỗ login bằng google cloud ... add
-- được cloud của cty vào để làm bộ nhớ lưu online"). ADDITIVE and idempotent:
--  * StorageConnection: the organisation's one active Google Drive connection, made by the SUPER_ADMIN (Google sign-in). The
--    refresh token is stored ENCRYPTED (services/bank/secrets.ts, same key as the bank connections), never in plain text.
--  * AccountingFile / AccountingDocument: where each file's bytes live — 'DB' (the bytes in "content", as today) or
--    'GOOGLE_DRIVE' (the Drive file id in "externalId", "content" empty). "byteSize" keeps the size when the bytes are elsewhere.
-- Nothing existing changes: every current row stays 'DB' with its bytes; checks are only widened to allow a Drive file.

CREATE TABLE IF NOT EXISTS "StorageConnection" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "provider"       TEXT NOT NULL CHECK ("provider" IN ('GOOGLE_DRIVE')),
  "status"         TEXT NOT NULL CHECK ("status" IN ('ACTIVE','REVOKED')),
  "accountEmail"   TEXT,
  "rootFolderId"   TEXT,
  "secret"         TEXT,
  "lastError"      TEXT,
  "lastErrorAt"    TIMESTAMPTZ,
  "connectedBy"    TEXT NOT NULL REFERENCES "User"("id"),
  "connectedAt"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "revokedBy"      TEXT REFERENCES "User"("id"),
  "revokedAt"      TIMESTAMPTZ,
  CONSTRAINT "StorageConnection_active_has_secret" CHECK ("status" <> 'ACTIVE' OR ("secret" IS NOT NULL AND "rootFolderId" IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS "StorageConnection_one_active" ON "StorageConnection"("organizationId") WHERE "status"='ACTIVE';
ALTER TABLE "StorageConnection" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "storage" TEXT NOT NULL DEFAULT 'DB';
ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "externalId" TEXT;
ALTER TABLE "AccountingFile" ADD COLUMN IF NOT EXISTS "byteSize" INTEGER;
ALTER TABLE "AccountingFile" ALTER COLUMN "content" DROP NOT NULL;
ALTER TABLE "AccountingFile" DROP CONSTRAINT IF EXISTS "AccountingFile_storage_check";
ALTER TABLE "AccountingFile" ADD CONSTRAINT "AccountingFile_storage_check" CHECK (
  ("storage" = 'DB' AND "content" IS NOT NULL) OR ("storage" = 'GOOGLE_DRIVE' AND "externalId" IS NOT NULL));

ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "storage" TEXT NOT NULL DEFAULT 'DB';
ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "externalId" TEXT;
ALTER TABLE "AccountingDocument" ADD COLUMN IF NOT EXISTS "byteSize" INTEGER;
ALTER TABLE "AccountingDocument" DROP CONSTRAINT IF EXISTS "AccountingDocument_storage_check";
ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_storage_check" CHECK ("storage" IN ('DB','GOOGLE_DRIVE'));
-- widened: a document may now hold its bytes, point to a stored file, or point to a Drive file
ALTER TABLE "AccountingDocument" DROP CONSTRAINT IF EXISTS "AccountingDocument_content_or_file_check";
ALTER TABLE "AccountingDocument" ADD CONSTRAINT "AccountingDocument_content_or_file_check" CHECK (
  "content" IS NOT NULL OR "fileId" IS NOT NULL OR ("storage" = 'GOOGLE_DRIVE' AND "externalId" IS NOT NULL));
