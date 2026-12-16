-- B116 GĐ3 việc 4: mã hai lớp (TOTP) khi đăng nhập. Chỉ thêm một bảng, không đổi dòng hay cột nào của bảng cũ.
-- Bảng riêng, không thêm cột vào "User": chỗ nào trả cả dòng User cũng không mang theo bí mật.
-- Chưa ai có dòng ở đây, nên không ai phải nhập mã cho tới khi tự bật.
CREATE TABLE IF NOT EXISTS "UserTotp" (
  "userId" TEXT NOT NULL PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "secret" TEXT,
  "pendingSecret" TEXT,
  "pendingAt" TIMESTAMP(3),
  "enabledAt" TIMESTAMP(3),
  "lastStep" INTEGER,
  "recovery" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserTotp_enabled_has_secret" CHECK ("enabledAt" IS NULL OR "secret" IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS "UserTotp_org" ON "UserTotp"("organizationId");
ALTER TABLE "UserTotp" ENABLE ROW LEVEL SECURITY;
