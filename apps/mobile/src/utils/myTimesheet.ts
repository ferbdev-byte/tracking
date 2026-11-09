/**
 * Ngày công của tôi (owner 04/11/2026): month range, day states and the calendar grid for GET /me/timesheet.
 * The server rules (late, leave, absent, exempt) are the admin timesheet's; this file only maps them for display.
 */
export interface TimesheetDay {
  date: string; checkinTime: string | null; checkoutTime: string | null; isLate: boolean; workHours: number; overtimeHours: number;
  locationName?: string | null; leaveType: string | null; isForgotEndShift: boolean; statusNote?: string | null;
}
export interface TimesheetSummary {
  totalWorkDays: number; lateCount: number; totalWorkHours: number; totalOvertimeHours: number;
  approvedLeaveDays: number; unauthorizedLeaveDays: number; forgotEndShiftDays: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const vnToday = (now = Date.now()) => { const d = new Date(now + 7 * 3600000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), iso: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` }; };
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The request range: the whole month, cut at today for the current month; null for a future month. */
export function monthRange(y: number, m: number, now = Date.now()): { startDate: string; endDate: string } | null {
  const t = vnToday(now);
  if (y > t.y || (y === t.y && m > t.m)) return null;
  const last = y === t.y && m === t.m ? t.d : daysIn(y, m);
  return { startDate: `${y}-${pad(m)}-01`, endDate: `${y}-${pad(m)}-${pad(last)}` };
}
export const shiftMonth = (y: number, m: number, by: number) => { const i = y * 12 + (m - 1) + by; return { y: Math.floor(i / 12), m: (i % 12) + 1 }; };

export type DayState = 'ok' | 'late' | 'leave' | 'absent' | 'forgot' | 'off' | 'future';
export const DAY_LABEL: Record<DayState, string> = { ok: 'Đủ công', late: 'Đi trễ', leave: 'Nghỉ phép', absent: 'Vắng', forgot: 'Quên kết thúc ca', off: 'Nghỉ', future: 'Chưa tới' };

const worked = (d: TimesheetDay) => d.workHours > 0 || (!!d.checkinTime && d.checkinTime !== '-');
export function dayState(d: TimesheetDay | undefined, date: string, today: string): DayState {
  if (date > today) return 'future';
  if (!d) return 'off';
  if (d.leaveType) return 'leave';
  if (/vắng không phép/i.test(d.statusNote || '')) return 'absent';
  if (d.isForgotEndShift) return 'forgot';
  if (d.isLate) return 'late';
  return worked(d) ? 'ok' : 'off';
}

export interface DayCell { key: string; day: number | null; date: string | null; state: DayState | null }
/** Monday-first weeks; leading blanks before day 1. */
export function calendarCells(y: number, m: number, details: TimesheetDay[], now = Date.now()): DayCell[] {
  const today = vnToday(now).iso;
  const byDate = new Map(details.map(d => [d.date, d]));
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells: DayCell[] = Array.from({ length: lead }, (_, i) => ({ key: `b${i}`, day: null, date: null, state: null }));
  for (let n = 1; n <= daysIn(y, m); n++) {
    const date = `${y}-${pad(m)}-${pad(n)}`;
    cells.push({ key: date, day: n, date, state: dayState(byDate.get(date), date, today) });
  }
  return cells;
}

export const hours = (h: number | null | undefined) => (h ? `${(Math.round(h * 10) / 10).toLocaleString('vi-VN')} giờ` : '—');
const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const dayTitle = (date: string) => { const [y, m, d] = date.split('-').map(Number); return `${WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${pad(d)}/${pad(m)}`; };
/** The day to open first: today in the current month, else the last day with công. */
export function initialDay(y: number, m: number, details: TimesheetDay[], now = Date.now()) {
  const t = vnToday(now);
  if (y === t.y && m === t.m) return t.iso;
  const withData = details.filter(d => worked(d) || d.leaveType).map(d => d.date).sort();
  return withData[withData.length - 1] || `${y}-${pad(m)}-01`;
}
