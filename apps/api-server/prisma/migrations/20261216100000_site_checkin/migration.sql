-- B116 GĐ2 việc 3 (chấm công gắn công trình): a work site is an existing Geofence (centre + radius, or polygon).
-- The admin assigns a person to one site; when that person starts a shift, the server records whether the start point
-- was inside the site. Outside is never blocked: the row is flagged for the admin to review.
-- Additive only: two new tables. Attendance, Geofence and every existing row are untouched; people with no site get no row.
-- Geofence, user and attendance ids are checked by the service against the same organisation (no FK: the accounting
-- test fixture replays this file on a schema without those tables).
CREATE TABLE IF NOT EXISTS "SiteAssignment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "geofenceId" TEXT NOT NULL,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "SiteAssignment_user" ON "SiteAssignment"("organizationId","userId");
CREATE INDEX IF NOT EXISTS "SiteAssignment_geofence" ON "SiteAssignment"("organizationId","geofenceId");

CREATE TABLE IF NOT EXISTS "AttendanceSiteCheck" (
  "attendanceId" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "geofenceId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "distanceMeters" INTEGER,
  "reviewedAt" TIMESTAMP(3),
  "reviewedById" TEXT,
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- UNKNOWN: no usable position (hidden outside the privacy window, or no fix)
  CONSTRAINT "AttendanceSiteCheck_status" CHECK ("status" IN ('INSIDE','OUTSIDE','UNKNOWN'))
);
CREATE INDEX IF NOT EXISTS "AttendanceSiteCheck_review" ON "AttendanceSiteCheck"("organizationId","status","reviewedAt");

ALTER TABLE "SiteAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AttendanceSiteCheck" ENABLE ROW LEVEL SECURITY;
