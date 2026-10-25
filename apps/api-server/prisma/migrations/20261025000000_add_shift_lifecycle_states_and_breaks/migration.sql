-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('ACTIVE', 'ON_BREAK', 'OVERTIME', 'ENDED');

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN "status" "AttendanceStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Attendance" ADD COLUMN "overtimeStart" TIMESTAMP(3);

-- Backfill legacy records:
-- 1. All records with an existing endTime are marked as ENDED
UPDATE "Attendance" SET "status" = 'ENDED' WHERE "endTime" IS NOT NULL;
-- 2. All records with null endTime are marked as ACTIVE
UPDATE "Attendance" SET "status" = 'ACTIVE' WHERE "endTime" IS NULL;

-- CreateTable
CREATE TABLE "AttendanceBreak" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3),
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceBreak_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Attendance_userId_status_idx" ON "Attendance"("userId", "status");
CREATE INDEX "Attendance_organizationId_status_idx" ON "Attendance"("organizationId", "status");
CREATE INDEX "AttendanceBreak_attendanceId_startTime_idx" ON "AttendanceBreak"("attendanceId", "startTime");

-- AddForeignKey
ALTER TABLE "AttendanceBreak" ADD CONSTRAINT "AttendanceBreak_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "Attendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Break records are accessed only through the authorized server API.
ALTER TABLE "AttendanceBreak" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "AttendanceBreak" FROM anon, authenticated;
