-- Website admin, phase 2: the public site's blog posts and its market-price list are edited in tracking and read by the site.
-- ADDITIVE ONLY: three new tables, nothing existing is changed or deleted. Safe to run twice. RLS is on (no policies):
-- the API reaches them as the table owner, anon/authenticated roles reach nothing.

-- A blog post. The site reads only PUBLISHED rows. Posts are never deleted from the screen: ARCHIVED hides them.
CREATE TABLE IF NOT EXISTS "WebsitePost" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "slug"           TEXT NOT NULL CHECK (length("slug") BETWEEN 1 AND 120 AND "slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  "title"          TEXT NOT NULL CHECK (length("title") BETWEEN 1 AND 200),
  "description"    TEXT NOT NULL DEFAULT '' CHECK (length("description") <= 600),
  "content"        TEXT NOT NULL CHECK (length("content") BETWEEN 1 AND 100000),
  "image"          TEXT CHECK ("image" IS NULL OR length("image") <= 1200),
  "author"         TEXT NOT NULL CHECK (length("author") BETWEEN 1 AND 120),
  "tags"           TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality("tags") <= 12),
  "status"         TEXT NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  "publishedAt"    TIMESTAMPTZ,
  "version"        INTEGER NOT NULL DEFAULT 1,
  "createdBy"      TEXT REFERENCES "User"("id"),
  "updatedBy"      TEXT REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("organizationId", "slug"),
  UNIQUE ("id", "organizationId"),
  CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS "WebsitePost_org_status_created" ON "WebsitePost" ("organizationId", "status", "createdAt" DESC);

-- One line of the market list shown on the home page. The public site only ever sees category, material, unit and trend:
-- the numbers stay internal (priceMin/priceMax are returned to the owner's screen only).
CREATE TABLE IF NOT EXISTS "WebsitePrice" (
  "id"             TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "category"       TEXT NOT NULL CHECK (length("category") BETWEEN 1 AND 80),
  "material"       TEXT NOT NULL CHECK (length("material") BETWEEN 1 AND 120),
  "priceMin"       INTEGER NOT NULL CHECK ("priceMin" >= 0),
  "priceMax"       INTEGER NOT NULL CHECK ("priceMax" >= "priceMin"),
  "unit"           TEXT NOT NULL DEFAULT 'vnđ/kg' CHECK (length("unit") BETWEEN 1 AND 20),
  "trend"          TEXT NOT NULL DEFAULT 'stable' CHECK ("trend" IN ('up', 'down', 'stable')),
  "isActive"       BOOLEAN NOT NULL DEFAULT TRUE,
  "version"        INTEGER NOT NULL DEFAULT 1,
  "createdBy"      TEXT REFERENCES "User"("id"),
  "updatedBy"      TEXT REFERENCES "User"("id"),
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("organizationId", "category", "material"),
  UNIQUE ("id", "organizationId")
);

-- Who changed a price, when, from what to what (the price history the owner asked to keep).
CREATE TABLE IF NOT EXISTS "WebsitePriceHistory" (
  "id"             TEXT PRIMARY KEY,
  "priceId"        TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "actorId"        TEXT REFERENCES "User"("id"),
  "action"         TEXT NOT NULL CHECK ("action" IN ('CREATED', 'PRICE', 'TREND', 'ACTIVE', 'TEXT')),
  "detail"         JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY ("priceId", "organizationId") REFERENCES "WebsitePrice"("id", "organizationId")
);
CREATE INDEX IF NOT EXISTS "WebsitePriceHistory_price_created" ON "WebsitePriceHistory" ("priceId", "createdAt");

ALTER TABLE "WebsitePost" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebsitePrice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebsitePriceHistory" ENABLE ROW LEVEL SECURITY;
