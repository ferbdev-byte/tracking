-- B116 GĐ2 việc 2 (ca làm cấu hình được): the admin defines shift plans (start, end, break, grace before "late",
-- the days the plan applies) and assigns one to a person, a team or a department.
-- Additive only: two new tables, no existing row or column is changed. Nobody has a plan until the admin makes one,
-- so every timesheet keeps the built-in 08:00-17:30 day (break 11:30-13:00, late after 08:15, Sunday off).
-- Team, department and user ids are checked by the service against the same organisation (no FK: the accounting
-- test fixture replays this file on a schema without those tables).
CREATE TABLE IF NOT EXISTS "ShiftPlan" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  "breakStartMinute" INTEGER,
  "breakEndMinute" INTEGER,
  "lateGraceMinutes" INTEGER NOT NULL DEFAULT 15,
  "days" INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6],
  "isDefault" BOOLEAN NOT NULL DEFAULT FALSE,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShiftPlan_times" CHECK (
    "startMinute" >= 0 AND "startMinute" < "endMinute" AND "endMinute" <= 1440
    AND ("breakStartMinute" IS NULL) = ("breakEndMinute" IS NULL)
    AND ("breakStartMinute" IS NULL OR ("startMinute" < "breakStartMinute" AND "breakStartMinute" < "breakEndMinute" AND "breakEndMinute" < "endMinute"))
    AND "lateGraceMinutes" BETWEEN 0 AND 240
    AND cardinality("days") BETWEEN 1 AND 7 AND "days" <@ ARRAY[1,2,3,4,5,6,7]
  )
);
CREATE INDEX IF NOT EXISTS "ShiftPlan_org" ON "ShiftPlan"("organizationId");
-- one default plan per organisation at most
CREATE UNIQUE INDEX IF NOT EXISTS "ShiftPlan_org_default" ON "ShiftPlan"("organizationId") WHERE "isDefault" AND "isActive";

CREATE TABLE IF NOT EXISTS "ShiftPlanAssignment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "shiftPlanId" TEXT NOT NULL REFERENCES "ShiftPlan"("id") ON DELETE CASCADE,
  "userId" TEXT,
  "teamId" TEXT,
  "departmentId" TEXT,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShiftPlanAssignment_one_target" CHECK (num_nonnulls("userId","teamId","departmentId") = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS "ShiftPlanAssignment_user" ON "ShiftPlanAssignment"("organizationId","userId") WHERE "userId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "ShiftPlanAssignment_team" ON "ShiftPlanAssignment"("organizationId","teamId") WHERE "teamId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "ShiftPlanAssignment_department" ON "ShiftPlanAssignment"("organizationId","departmentId") WHERE "departmentId" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "ShiftPlanAssignment_plan" ON "ShiftPlanAssignment"("shiftPlanId");

ALTER TABLE "ShiftPlan" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ShiftPlanAssignment" ENABLE ROW LEVEL SECURITY;
