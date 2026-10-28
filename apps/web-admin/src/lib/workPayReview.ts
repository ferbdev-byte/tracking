import type { TimesheetDetailItem } from './timesheetExporter';

export function resolveWorkPayTab(query: string | null, initial: 'month' | 'review' | 'payroll', preferPayroll: boolean) {
  if (query === 'month' || query === 'review' || query === 'payroll') return query;
  return initial === 'month' && preferPayroll ? 'payroll' : initial;
}

export function monthRange(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0, 4)) < 2000 || Number(month.slice(0, 4)) > 2100) return null;
  const [year, value] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year, value, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${days}`, days };
}

export function reviewReasons(day: TimesheetDetailItem): string[] {
  const reasons: string[] = [];
  if (day.isForgotEndShift) reasons.push('Cần xác nhận kết thúc ca');
  if (day.isLate) reasons.push('Có ghi nhận đi trễ');
  return reasons;
}
