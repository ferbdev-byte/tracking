-- B254: the company's Wi-Fi access points. When a phone starts a shift while connected to one of them, the shift counts as
-- "at the company" even if the GPS inside the building is weak.
-- Only adds a table: no column or row of an existing table changes. The Wi-Fi password and the phone's IP are never stored.
-- The access point is matched by BSSID (the router's hardware address); the name is only for people to read. Safe to run twice.
CREATE TABLE IF NOT EXISTS "CompanyWifi" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "ssid" TEXT NOT NULL,
  "bssid" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "forRole" TEXT NOT NULL DEFAULT 'ALL' CHECK ("forRole" IN ('ALL','OFFICE','ACCOUNTANT')),
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "CompanyWifi_org_bssid" ON "CompanyWifi"("organizationId","bssid");
ALTER TABLE "CompanyWifi" ENABLE ROW LEVEL SECURITY;
