-- ==============================================================================
-- SCRIPT CẬP NHẬT THÔNG TIN CHO USER vongoccuong (Mã NV: NV000025)
-- 1. Đặt hideJobInfo = true
-- 2. Tắt chế độ miễn chấm công (attendanceMode = 'NORMAL', attendanceExemptNote = NULL)
--    Xóa ngày nghỉ linh hoạt trong bảng "ExemptDayOff" nếu có
-- 3. Cập nhật mã nhân viên employeeCode thành 'NV000025' (chữ hoa)
-- ==============================================================================

-- BƯỚC 1: KIỂM TRA TRẠNG THÁI HIỆN TẠI (TRƯỚC KHI CẬP NHẬT)
SELECT 
    "id", 
    "username", 
    "fullName", 
    "employeeCode", 
    "role", 
    "position", 
    "department", 
    "departmentId", 
    "teamId", 
    "attendanceMode", 
    "attendanceExemptNote",
    "hideJobInfo"
FROM "User"
WHERE "username" = 'vongoccuong';

-- Kiểm tra ngày nghỉ linh hoạt liên quan (nếu có)
SELECT * FROM "ExemptDayOff"
WHERE "userId" IN (SELECT "id" FROM "User" WHERE "username" = 'vongoccuong');

-- BƯỚC 2: CẬP NHẬT DỮ LIỆU
-- Đảm bảo cột hideJobInfo đã tồn tại (phòng trường hợp chạy SQL trước khi Render deploy migrate)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "hideJobInfo" BOOLEAN NOT NULL DEFAULT false;

-- Cập nhật User vongoccuong
UPDATE "User"
SET 
    "hideJobInfo" = true,
    "attendanceMode" = 'NORMAL',
    "attendanceExemptNote" = NULL,
    "employeeCode" = 'NV000025'
WHERE "username" = 'vongoccuong';

-- Xóa các bản ghi ngày nghỉ linh hoạt cũ của user (nếu có)
DELETE FROM "ExemptDayOff"
WHERE "userId" IN (SELECT "id" FROM "User" WHERE "username" = 'vongoccuong');

-- BƯỚC 3: KIỂM TRA LẠI DỮ LIỆU (SAU KHI CẬP NHẬT)
SELECT 
    "id", 
    "username", 
    "fullName", 
    "employeeCode", 
    "role", 
    "position", 
    "department", 
    "departmentId", 
    "teamId", 
    "attendanceMode", 
    "attendanceExemptNote",
    "hideJobInfo"
FROM "User"
WHERE "username" = 'vongoccuong';
