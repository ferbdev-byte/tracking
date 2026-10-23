-- ============================================================
-- MIGRATION: Add EmployeeSalaryProfile + PayrollItem.isManualOverride
-- DATE: 2026-10-24
-- RULES: ADD COLUMN IF NOT EXISTS only. NO inserts into _prisma_migrations.
--        All ALTER TABLE ADD CONSTRAINT statements must be idempotent.
-- ============================================================

-- 1. Bảng hồ sơ lương nhân viên (EmployeeSalaryProfile)
--    Mỗi nhân viên có 1 hồ sơ trong tổ chức.
CREATE TABLE IF NOT EXISTS "EmployeeSalaryProfile" (
    "id"                  TEXT NOT NULL,
    "organizationId"      TEXT NOT NULL,
    "userId"              TEXT NOT NULL,
    "baseSalary"          BIGINT NOT NULL DEFAULT 0,
    "positionBonus"       BIGINT NOT NULL DEFAULT 0,
    "responsibilityBonus" BIGINT NOT NULL DEFAULT 0,
    "note"                TEXT,
    "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmployeeSalaryProfile_pkey" PRIMARY KEY ("id")
);

-- Unique: 1 hồ sơ / nhân viên / tổ chức (KHÔNG đặt unique chỉ trên userId để hỗ trợ multi-tenant an toàn)
CREATE UNIQUE INDEX IF NOT EXISTS "EmployeeSalaryProfile_organizationId_userId_key"
    ON "EmployeeSalaryProfile"("organizationId", "userId");

CREATE INDEX IF NOT EXISTS "EmployeeSalaryProfile_organizationId_idx"
    ON "EmployeeSalaryProfile"("organizationId");

CREATE INDEX IF NOT EXISTS "EmployeeSalaryProfile_userId_idx"
    ON "EmployeeSalaryProfile"("userId");

-- FK đến Organization (Idempotent)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeSalaryProfile_organizationId_fkey'
    ) THEN
        ALTER TABLE "EmployeeSalaryProfile"
            ADD CONSTRAINT "EmployeeSalaryProfile_organizationId_fkey"
            FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE;
    END IF;
END $$;

-- FK đến User (Idempotent)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'EmployeeSalaryProfile_userId_fkey'
    ) THEN
        ALTER TABLE "EmployeeSalaryProfile"
            ADD CONSTRAINT "EmployeeSalaryProfile_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE;
    END IF;
END $$;

-- 2. PayrollItem: thêm cờ isManualOverride để đánh dấu khoản đã chỉnh tay
ALTER TABLE "PayrollItem"
    ADD COLUMN IF NOT EXISTS "isManualOverride" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "PayrollItem"
    ADD COLUMN IF NOT EXISTS "overrideNote" TEXT;

-- 3. PayrollSlip: đánh dấu phiếu đã được tính lương tự động
ALTER TABLE "PayrollSlip"
    ADD COLUMN IF NOT EXISTS "autoCalculatedAt" TIMESTAMP(3);

ALTER TABLE "PayrollSlip"
    ADD COLUMN IF NOT EXISTS "hasSalaryProfile" BOOLEAN NOT NULL DEFAULT false;

-- ============================================================
-- NOTE: Vai trò ACCOUNTANT được quản lý qua bảng Role (RBAC động).
-- Không tự INSERT vào DB. Tạo vai trò thủ công trên Web Admin tại
-- mục Tổ chức -> Vai trò & Phân quyền nếu cần gán role ACCOUNTANT cho nhân viên.
-- ============================================================
