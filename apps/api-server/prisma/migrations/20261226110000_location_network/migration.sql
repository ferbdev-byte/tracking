-- B250: the network the phone was on when it sent its last GPS batch (wifi / cellular + 4g/5g + carrier), one row per person.
-- Only adds a table: no column or row of an existing table changes. No IP address is stored. Safe to run twice.
CREATE TABLE IF NOT EXISTS "LocationNetwork" (
  "userId" TEXT NOT NULL PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "netType" TEXT,
  "cellularGeneration" TEXT,
  "carrier" TEXT,
  "isInternetReachable" BOOLEAN,
  "appState" TEXT,
  "lagMs" INTEGER,
  "batchSize" INTEGER NOT NULL DEFAULT 0,
  "deviceTime" TIMESTAMP(3) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "LocationNetwork_org" ON "LocationNetwork"("organizationId");
ALTER TABLE "LocationNetwork" ENABLE ROW LEVEL SECURITY;
