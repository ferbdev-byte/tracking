-- Website admin, phase 3: document-destruction jobs a customer can look up on the public site by a code.
-- ADDITIVE ONLY: one new table, nothing existing is changed or deleted. Safe to run twice. RLS is on (no policies):
-- the API reaches it as the table owner, anon/authenticated roles reach nothing.
--
-- The code is made by the server (unguessable: 10 characters from a 32-letter alphabet), the customer needs it to see anything,
-- and the public answer carries no personal data: the client name stays in tracking.
CREATE TABLE IF NOT EXISTS "DestructionJob" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "code"           TEXT NOT NULL CHECK ("code" ~ '^BL-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$'),
  "clientName"     TEXT NOT NULL CHECK (length("clientName") BETWEEN 1 AND 160),
  "serviceType"    TEXT NOT NULL CHECK (length("serviceType") BETWEEN 1 AND 80),
  "status"         TEXT NOT NULL DEFAULT 'RECEIVED' CHECK ("status" IN ('RECEIVED', 'PROCESSING', 'DESTROYED', 'COMPLETED')),
  "videoUrl"       TEXT CHECK ("videoUrl" IS NULL OR ("videoUrl" ~ '^https://[^[:space:]]+$' AND length("videoUrl") <= 600)),
  "certificateUrl" TEXT CHECK ("certificateUrl" IS NULL OR ("certificateUrl" ~ '^https://[^[:space:]]+$' AND length("certificateUrl") <= 600)),
  "version"        INTEGER NOT NULL DEFAULT 1,
  "createdBy"      TEXT REFERENCES "User"("id"),
  "updatedBy"      TEXT REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("organizationId", "code"),
  UNIQUE ("id", "organizationId"),
  -- "completed" means the certificate has been issued, so it needs the certificate link
  CHECK ("status" <> 'COMPLETED' OR "certificateUrl" IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS "DestructionJob_org_created" ON "DestructionJob" ("organizationId", "createdAt" DESC);

ALTER TABLE "DestructionJob" ENABLE ROW LEVEL SECURITY;
