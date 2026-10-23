-- AlterTable PayrollSlip: Thêm đính kèm file phiếu lương ảnh/PDF
ALTER TABLE "PayrollSlip" ADD COLUMN IF NOT EXISTS "salaryFileUrl" TEXT;
ALTER TABLE "PayrollSlip" ADD COLUMN IF NOT EXISTS "salaryFileType" TEXT;
