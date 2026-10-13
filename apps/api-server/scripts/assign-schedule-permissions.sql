-- File: scripts/assign-schedule-permissions.sql
-- Mục đích: Gán quyền quản lý lịch ca và giờ rảnh (schedule.manage) cho SUPER_ADMIN và ADMIN
-- Idempotent: Có thể chạy nhiều lần trên PostgreSQL mà không gây trùng lặp (ON CONFLICT DO NOTHING)

-- 1. Thêm permission 'schedule.manage' vào bảng "Permission"
INSERT INTO "Permission" (id, action, description)
VALUES 
  (gen_random_uuid(), 'schedule.manage', 'Quản lý lịch ca làm việc và giờ sẵn sàng theo tuần (109 & 110)')
ON CONFLICT (action) DO NOTHING;

-- 2. Gán quyền 'schedule.manage' cho các role quản trị cấp cao (SUPER_ADMIN, ADMIN)
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r.id, p.id
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r.name IN ('SUPER_ADMIN', 'ADMIN')
  AND p.action = 'schedule.manage'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

-- 3. Truy vấn kiểm chứng lại kết quả gán quyền
SELECT r.name AS "Role", p.action AS "Permission", p.description AS "Description"
FROM "Role" r
JOIN "RolePermission" rp ON r.id = rp."roleId"
JOIN "Permission" p ON rp."permissionId" = p.id
WHERE p.action = 'schedule.manage'
ORDER BY r.name;
