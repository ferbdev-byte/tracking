-- Chuyển nội bộ giữa các tài khoản của chính công ty (TRANSFER_OUT / TRANSFER_IN).
-- Ràng buộc loại hồ sơ gốc (20261030090000_internal_accounting) không có tên: tìm theo định nghĩa rồi thay bằng bản có tên.
-- Chỉ nới danh sách cho phép, không đổi dữ liệu cũ.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = '"AccountingEntry"'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%''PAYROLL''%' AND pg_get_constraintdef(oid) ILIKE '%''RECEIVABLE''%'
      AND pg_get_constraintdef(oid) NOT ILIKE '%dueDate%' AND pg_get_constraintdef(oid) NOT ILIKE '%payrollSlipId%'
      AND conname <> 'AccountingEntry_kind_chk'
  LOOP
    EXECUTE format('ALTER TABLE "AccountingEntry" DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE "AccountingEntry" DROP CONSTRAINT IF EXISTS "AccountingEntry_kind_chk";
ALTER TABLE "AccountingEntry" ADD CONSTRAINT "AccountingEntry_kind_chk"
  CHECK ("kind" IN ('INCOME','EXPENSE','ADVANCE','RECEIVABLE','PAYABLE','PAYROLL','TRANSFER_OUT','TRANSFER_IN'));
