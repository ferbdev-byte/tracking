-- File: scripts/assign-leave-report-permissions.sql
-- Mục đích: Gán các quyền nghỉ phép (leave) và báo cáo ngày (report) cho các roles
-- Idempotent: Có thể chạy nhiều lần không gây trùng lặp (ON CONFLICT DO NOTHING)

-- 1. Xem danh sách các Role hiện có trong DB (để bạn xác nhận tên Role có đúng không)
SELECT id, name FROM "Role";

-- 2. Đảm bảo 5 permissions mới có trong bảng "Permission"
INSERT INTO "Permission" (id, action, description)
VALUES 
  (gen_random_uuid(), 'leave.create', 'Create leave requests'),
  (gen_random_uuid(), 'leave.view', 'View leave requests in scope'),
  (gen_random_uuid(), 'leave.approve', 'Approve or reject leave requests'),
  (gen_random_uuid(), 'report.create', 'Submit daily reports'),
  (gen_random_uuid(), 'report.view', 'View reports in scope')
ON CONFLICT (action) DO NOTHING;

-- 3. Gán quyền cho role EMPLOYEE (4 quyền: create, view)
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r.name = 'EMPLOYEE'
  AND p.action IN (
    'leave.create', 
    'leave.view', 
    'report.create', 
    'report.view'
  )
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

-- 4. Gán quyền cho các role cấp cao (5 quyền: bao gồm cả approve)
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r.name IN ('SUPER_ADMIN', 'ADMIN', 'MANAGER')
  AND p.action IN (
    'leave.create', 
    'leave.view', 
    'leave.approve', 
    'report.create', 
    'report.view'
  )
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

-- 5. Truy vấn lại kết quả gán quyền để bạn kiểm chứng
SELECT r.name AS "Role", p.action AS "Permission"
FROM "Role" r
JOIN "RolePermission" rp ON r.id = rp."roleId"
JOIN "Permission" p ON rp."permissionId" = p.id
WHERE p.action LIKE 'leave.%' OR p.action LIKE 'report.%'
ORDER BY r.name, p.action;
