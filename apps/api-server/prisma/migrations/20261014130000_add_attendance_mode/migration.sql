-- AlterTable
ALTER TABLE "User" ADD COLUMN "attendanceMode" TEXT NOT NULL DEFAULT 'NORMAL';
ALTER TABLE "User" ADD COLUMN "attendanceExemptNote" TEXT;

-- Set EXEMPT for vongoccuong (nv000025, IT)
UPDATE "User"
SET "attendanceMode" = 'EXEMPT',
    "attendanceExemptNote" = 'Founder duyệt - làm việc linh hoạt, không cần chấm công',
    "employeeCode" = CASE WHEN "employeeCode" IS NULL OR "employeeCode" = '1' THEN 'nv000025' ELSE "employeeCode" END
WHERE "username" = 'vongoccuong' OR "employeeCode" = 'nv000025';
