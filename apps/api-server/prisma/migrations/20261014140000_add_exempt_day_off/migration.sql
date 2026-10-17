-- CreateTable
CREATE TABLE "ExemptDayOff" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExemptDayOff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExemptDayOff_organizationId_userId_idx" ON "ExemptDayOff"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "ExemptDayOff_userId_date_idx" ON "ExemptDayOff"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ExemptDayOff_userId_date_key" ON "ExemptDayOff"("userId", "date");

-- AddForeignKey
ALTER TABLE "ExemptDayOff" ADD CONSTRAINT "ExemptDayOff_userId_organizationId_fkey" FOREIGN KEY ("userId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExemptDayOff" ADD CONSTRAINT "ExemptDayOff_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExemptDayOff" ADD CONSTRAINT "ExemptDayOff_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed permission 'attendance.exempt.manage'
INSERT INTO "Permission" ("id", "action", "description")
VALUES (gen_random_uuid(), 'attendance.exempt.manage', 'Quyền quản lý chế độ miễn chấm công (Bật/tắt EXEMPT, sửa ghi chú)')
ON CONFLICT ("action") DO NOTHING;
