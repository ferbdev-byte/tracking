-- ==============================================================================
-- SCRIPT: owner-profile-tweaks.sql
-- MỤC ĐÍCH:
--   1. Thêm cột hideAttendanceMode và đặt hideAttendanceMode = true cho user 'vongoccuong'.
--   2. Cập nhật mã nhân viên thành 'NV000025'.
--   3. Dọn dẹp cột hideJobInfo cũ (nếu có).
--   4. Đánh giá Việc 2: Giữ nguyên attendanceMode = 'EXEMPT' trong DB để KHÔNG bị tính
--      đi trễ / thiếu giờ / cảnh báo; giao diện & API tự động ẩn tag "MIỄN CHẤM CÔNG"
--      và dòng "Chế độ chấm công" nhờ cờ hideAttendanceMode = true.
-- ==============================================================================

-- BƯỚC 1: KIỂM TRA TRẠNG THÁI HIỆN TẠI TRƯỚC KHI CẬP NHẬT
SELECT 
    "id", 
    "username", 
    "fullName", 
    "employeeCode", 
    "attendanceMode", 
    "attendanceExemptNote"
FROM "User"
WHERE "username" = 'vongoccuong';

-- BƯỚC 2: ĐẢM BẢO CỘT hideAttendanceMode ĐÃ TỒN TẠI (PHÒNG TRƯỜNG HỢP CHẠY TRƯỚC KHI MIGRATION DEPLOY)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "hideAttendanceMode" BOOLEAN NOT NULL DEFAULT false;

-- (Tùy chọn) Xóa cột hideJobInfo nếu trước đó đã thêm:
ALTER TABLE "User" DROP COLUMN IF EXISTS "hideJobInfo";

-- BƯỚC 3: THỰC HIỆN CẬP NHẬT CHO USER 'vongoccuong'
-- Lưu ý Việc 2: KHÔNG đổi attendanceMode sang 'NORMAL' để bảo toàn tính toán chấm công
-- (tránh bị hệ thống phạt đi trễ sau 08:15 hoặc cảnh báo thiếu giờ).
-- Toàn bộ hiển thị tag "MIỄN CHẤM CÔNG" và mục "Chế độ chấm công" đã được ẩn triệt để
-- thông qua cờ hideAttendanceMode = true ở cả Server API, Mobile app và Web admin.
UPDATE "User"
SET 
    "hideAttendanceMode" = true,
    "employeeCode" = 'NV000025'
    -- NẾU BẠN VẪN MUỐN TẮT HẲN CẢ LOGIC TÍNH MIỄN CHẤM CÔNG THỰC TẾ TRONG HỆ THỐNG:
    -- Bỏ comment dòng dưới (Hệ quả: user sẽ bị áp ca chuẩn 08:00-17:30 và tính đi trễ nếu sau 08:15):
    -- , "attendanceMode" = 'NORMAL', "attendanceExemptNote" = null
WHERE "username" = 'vongoccuong';

-- BƯỚC 4: KIỂM TRA KẾT QUẢ SAU KHI CẬP NHẬT
SELECT 
    "id", 
    "username", 
    "fullName", 
    "employeeCode", 
    "attendanceMode", 
    "attendanceExemptNote",
    "hideAttendanceMode"
FROM "User"
WHERE "username" = 'vongoccuong';
