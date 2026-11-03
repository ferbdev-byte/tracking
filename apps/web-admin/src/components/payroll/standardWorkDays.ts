/** Công chuẩn của kỳ lương = số ngày trong tháng − 4 (nghỉ 4 Chủ nhật): 28→24, 29→25, 30→26, 31→27. Cùng công thức với api-server `utils/payrollRun.ts`. */
export function standardWorkDays(year: number, month: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || year < 1970 || year > 9999 || month < 1 || month > 12) throw new RangeError('Tháng/năm của kỳ lương không hợp lệ.');
  return new Date(Date.UTC(year, month, 0)).getUTCDate() - 4;
}

export const STANDARD_WORK_DAYS_RULE = 'số ngày trong tháng − 4';
