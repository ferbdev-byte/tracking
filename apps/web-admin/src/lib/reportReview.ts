import type { PeriodReportSummaryData } from './timesheetExporter';

// The summary endpoint returns a flat payload; older cached responses may be wrapped.
// Its breakdown rows use `id/name/employeeCode`; the table, sort, search and Excel read `key/label/code` (LR-098/099).
export function readReportSummary(value: PeriodReportSummaryData | { data?: PeriodReportSummaryData } | null | undefined): PeriodReportSummaryData | null {
  if (!value) return null;
  const data = 'meta' in value ? value : value.data || null;
  if (!data) return null;
  type ApiRow = PeriodReportSummaryData['breakdown'][number] & { id?: string; name?: string; employeeCode?: string };
  return {
    ...data,
    breakdown: (data.breakdown || []).map((row: ApiRow) => ({
      ...row,
      key: row.key ?? row.id ?? '',
      label: row.label ?? row.name ?? '',
      code: row.code ?? row.employeeCode,
    })),
  };
}

export type ReviewFilter = 'all' | 'review' | 'late' | 'absence' | 'end';
export type ReportSort = 'hours' | 'name' | 'late';
export interface ReportRow {
  key: string; label: string; code?: string; department?: string; memberCount?: number;
  totalWorkDays: number; totalWorkHours: number; totalOvertimeHours: number; lateCount: number;
  onTimeRate: number; approvedLeaveDays: number; unauthorizedLeaveDays: number; forgotEndShiftDays: number;
}
export const reportSearchText = (value: string) => value.toLocaleLowerCase('vi-VN').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
export function needsReportReview(row: ReportRow) {
  return row.lateCount > 0 || row.unauthorizedLeaveDays > 0 || row.forgotEndShiftDays > 0;
}
export function filterReportRows(rows: ReportRow[], query: string, filter: ReviewFilter, sort: ReportSort): ReportRow[] {
  const needle = reportSearchText(query);
  return rows.filter(row => {
    if (needle && !reportSearchText(`${row.label} ${row.code || ''} ${row.department || ''}`).includes(needle)) return false;
    return filter === 'all' || (filter === 'review' ? needsReportReview(row) : filter === 'late' ? row.lateCount > 0 : filter === 'absence' ? row.unauthorizedLeaveDays > 0 : row.forgotEndShiftDays > 0);
  }).slice().sort((a, b) => sort === 'name' ? a.label.localeCompare(b.label, 'vi-VN') : (sort === 'late' ? b.lateCount - a.lateCount : b.totalWorkHours - a.totalWorkHours) || a.label.localeCompare(b.label, 'vi-VN'));
}
export function matchesReportPeriod(meta: { from: string; to: string; groupBy: string } | undefined, from: string, to: string, groupBy: string) {
  return !!meta && meta.from === from && meta.to === to && meta.groupBy === groupBy;
}
export function reportPresetDates(preset: string, today: string) {
  const anchor = new Date(`${today}T00:00:00Z`);
  const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
  const monday = anchor.getTime() - ((anchor.getUTCDay() + 6) % 7) * 86400000;
  if (preset === 'this_week') return { from: iso(monday), to: today };
  if (preset === 'last_week') return { from: iso(monday - 7 * 86400000), to: iso(monday - 86400000) };
  if (preset === 'this_month') return { from: today.slice(0, 8) + '01', to: today };
  if (preset === 'last_month') return { from: iso(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 1, 1)), to: iso(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 0)) };
  return { from: today, to: today };
}
