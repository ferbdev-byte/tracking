-- Website admin, phase 1: requests for advice sent from the public site (baolongscrap.vn) land here.
-- ADDITIVE ONLY: three new tables, nothing existing is changed or deleted. Safe to run twice. RLS is on (no policies):
-- the API reaches them as the table owner, anon/authenticated roles reach nothing.

-- A website that may send requests. The key is shown once when it is created or rotated; only its SHA-256 is stored.
CREATE TABLE IF NOT EXISTS "WebsiteSite" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "name"           TEXT NOT NULL CHECK (length("name") BETWEEN 1 AND 80),
  "keyHash"        TEXT NOT NULL CHECK (length("keyHash") = 64),
  "keyPrefix"      TEXT NOT NULL CHECK (length("keyPrefix") BETWEEN 4 AND 16),
  "isActive"       BOOLEAN NOT NULL DEFAULT TRUE,
  "createdBy"      TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "rotatedAt"      TIMESTAMPTZ,
  "lastUsedAt"     TIMESTAMPTZ,
  UNIQUE ("keyHash"),
  UNIQUE ("organizationId", "name"),
  UNIQUE ("id", "organizationId")
);

-- One request for advice. The id is made once by the site, so a resend never creates a second row.
CREATE TABLE IF NOT EXISTS "WebsiteLead" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "siteId"         TEXT NOT NULL,
  "name"           TEXT NOT NULL CHECK (length("name") BETWEEN 1 AND 120),
  "phone"          TEXT NOT NULL CHECK (length("phone") BETWEEN 8 AND 20),
  "email"          TEXT CHECK ("email" IS NULL OR length("email") <= 160),
  "company"        TEXT CHECK ("company" IS NULL OR length("company") <= 160),
  "service"        TEXT CHECK ("service" IS NULL OR length("service") <= 80),
  "message"        TEXT NOT NULL DEFAULT '' CHECK (length("message") <= 1000),
  "source"         TEXT NOT NULL DEFAULT 'FORM' CHECK ("source" IN ('FORM', 'ZALO', 'OTHER')),
  "status"         TEXT NOT NULL DEFAULT 'NEW' CHECK ("status" IN ('NEW', 'CONTACTED', 'QUOTED', 'WON', 'LOST', 'SPAM')),
  "assignedTo"     TEXT REFERENCES "User"("id"),
  "note"           TEXT NOT NULL DEFAULT '' CHECK (length("note") <= 2000),
  "requestHash"    TEXT NOT NULL CHECK (length("requestHash") = 64),
  "ipHash"         TEXT,
  "consentAt"      TIMESTAMPTZ NOT NULL,
  "version"        INTEGER NOT NULL DEFAULT 1,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("id", "organizationId"),
  FOREIGN KEY ("siteId", "organizationId") REFERENCES "WebsiteSite"("id", "organizationId")
);
CREATE INDEX IF NOT EXISTS "WebsiteLead_org_status_created" ON "WebsiteLead" ("organizationId", "status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "WebsiteLead_org_phone_created" ON "WebsiteLead" ("organizationId", "phone", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "WebsiteLead_org_ip_created" ON "WebsiteLead" ("organizationId", "ipHash", "createdAt" DESC) WHERE "ipHash" IS NOT NULL;

-- Who did what to a request. "actorId" is NULL when the public site itself created it.
CREATE TABLE IF NOT EXISTS "WebsiteLeadHistory" (
  "id"             TEXT PRIMARY KEY,
  "leadId"         TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "actorId"        TEXT REFERENCES "User"("id"),
  "action"         TEXT NOT NULL CHECK ("action" IN ('CREATED', 'STATUS', 'ASSIGN', 'NOTE')),
  "detail"         JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY ("leadId", "organizationId") REFERENCES "WebsiteLead"("id", "organizationId")
);
CREATE INDEX IF NOT EXISTS "WebsiteLeadHistory_lead_created" ON "WebsiteLeadHistory" ("leadId", "createdAt");

ALTER TABLE "WebsiteSite" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebsiteLead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebsiteLeadHistory" ENABLE ROW LEVEL SECURITY;
