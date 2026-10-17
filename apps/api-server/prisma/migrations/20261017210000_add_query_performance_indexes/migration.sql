-- Note for production deployment on Render/PostgreSQL:
-- If executing on a very large live table under high write traffic,
-- consider executing with 'CREATE INDEX CONCURRENTLY' outside a transaction to avoid exclusive table locks.

-- CreateIndex: User filter by organization, role, and active status
CREATE INDEX IF NOT EXISTS "User_organizationId_role_isActive_idx" ON "User"("organizationId", "role", "isActive");

-- CreateIndex: Task filter by organization, assignee, and status
CREATE INDEX IF NOT EXISTS "Task_organizationId_assignedTo_status_idx" ON "Task"("organizationId", "assignedTo", "status");

-- CreateIndex: Task order by assignee and createdAt
CREATE INDEX IF NOT EXISTS "Task_assignedTo_createdAt_idx" ON "Task"("assignedTo", "createdAt");

-- CreateIndex: Attendance filter active/range shifts per user
CREATE INDEX IF NOT EXISTS "Attendance_userId_endTime_startTime_idx" ON "Attendance"("userId", "endTime", "startTime");

-- CreateIndex: Attendance filter active/range shifts per organization
CREATE INDEX IF NOT EXISTS "Attendance_organizationId_endTime_startTime_idx" ON "Attendance"("organizationId", "endTime", "startTime");

-- CreateIndex: DailyReport list by organization and date desc
CREATE INDEX IF NOT EXISTS "DailyReport_organizationId_date_idx" ON "DailyReport"("organizationId", "date");
