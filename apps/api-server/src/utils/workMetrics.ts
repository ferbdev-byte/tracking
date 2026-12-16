import { getTodayDateStringGMT7 } from './timezone';
import { createHash } from 'node:crypto';
import { standardWorkDays } from './payrollRun';

/**
 * EXEMPT days off (owner rule 2026-11-03): from EXEMPT_SUNDAY_ONLY_FROM on, the day off is exactly the first
 * EXEMPT_SUNDAYS_OFF Sundays of the month (a fifth Sunday is a working day) and staff no longer choose days.
 * Earlier months keep the rule they were paid under: up to LEGACY_EXEMPT_DAYS_OFF declared days, topped up with Sundays.
 */
export const EXEMPT_SUNDAY_ONLY_FROM = '2026-11';
export const EXEMPT_SUNDAYS_OFF = 4;
export const LEGACY_EXEMPT_DAYS_OFF = 2;
export const isExemptSundayOnlyMonth = (yearMonth: string) => String(yearMonth).slice(0, 7) >= EXEMPT_SUNDAY_ONLY_FROM;

export function automaticExemptSeed(user: { id: string; username: string; role: string } | undefined): string | undefined {
  return user?.username === 'vongoccuong' && user.role === 'IT' ? user.id : undefined;
}

export interface DayWorkMetricsResult {
  isLate: boolean;
  isForgotEndShift: boolean;
  workHours: number;
  overtimeHours: number;
  isWorkingShift: boolean;
  /** Ended before the shift's end time (B116 GĐ2). */
  isEarlyLeave: boolean;
  earlyLeaveMinutes: number;
}

/** A shift's hours in minutes from 00:00 GMT+7; days 1 = Monday ... 7 = Sunday (same as WeeklyAvailability). */
export interface ShiftRule {
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
  lateGraceMinutes: number;
  days: number[];
}

/** The day every timesheet used before shift plans existed; a person with no plan keeps exactly this. */
export const DEFAULT_SHIFT: ShiftRule = {
  startMinute: 480,
  endMinute: 1050,
  breakStartMinute: 690,
  breakEndMinute: 780,
  lateGraceMinutes: 15,
  days: [1, 2, 3, 4, 5, 6],
};

/** 1 = Monday ... 7 = Sunday for a 'YYYY-MM-DD' in Vietnam. */
export const vnIsoDay = (dateStr: string) => getVNUTCDayOfWeek(dateStr) || 7;
export const isShiftDay = (shift: ShiftRule, dateStr: string) => shift.days.includes(vnIsoDay(dateStr));

/**
 * Computes day of week (0 = Sunday, 1 = Monday, ..., 6 = Saturday)
 * using UTC midday (+07:00), making it strictly server timezone-agnostic.
 */
export function getVNUTCDayOfWeek(dateStr: string): number {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  return d.getUTCDay();
}

/** Công chuẩn cho tháng 'YYYY-MM' — cùng công thức kỳ lương: standardWorkDays (số ngày trong tháng − 4). */
export function getExemptStandardWorkDays(yearMonthStr: string): number {
  const [year, month] = String(yearMonthStr).split('-').map(Number);
  return standardWorkDays(year, month);
}

export interface ExemptDayOffCheckResult {
  isDayOff: boolean;
  isDefaultFallback: boolean;
}

/**
 * Checks if a given date (YYYY-MM-DD) is a day off for flexible/exempt workers.
 * From EXEMPT_SUNDAY_ONLY_FROM: day off = one of the first EXEMPT_SUNDAYS_OFF Sundays ({ isDefaultFallback: true }); declared days are ignored.
 * Earlier months (legacy rule, LEGACY_EXEMPT_DAYS_OFF):
 * 1. If date is in declaredDaysOff: { isDayOff: true, isDefaultFallback: false }
 * 2. If declaredDaysOff has the full quota: all other days are working days -> { isDayOff: false, isDefaultFallback: false }
 * 3. If declaredDaysOff has fewer: fill the missing quota with the first Sundays of that month that are NOT in declaredDaysOff
 *    (or, for the automatic IT account, with seeded days). If date matches: { isDayOff: true, isDefaultFallback: true }
 * 4. Otherwise: { isDayOff: false, isDefaultFallback: false }
 */
export function isExemptScheduledDayOff(
  dateStr: string,
  declaredDaysOff: string[] = [],
  automaticSeed?: string
): ExemptDayOffCheckResult {
  if (!dateStr || !dateStr.includes('-')) {
    return { isDayOff: false, isDefaultFallback: false };
  }

  if (isExemptSundayOnlyMonth(dateStr)) {
    const sunday = getVNUTCDayOfWeek(dateStr) === 0 && Number(dateStr.slice(8, 10)) <= EXEMPT_SUNDAYS_OFF * 7;
    return { isDayOff: sunday, isDefaultFallback: sunday };
  }

  // 1. Explicitly declared day off
  if (declaredDaysOff.includes(dateStr)) {
    return { isDayOff: true, isDefaultFallback: false };
  }

  // Quota already declared, no fallback needed
  if (declaredDaysOff.length >= LEGACY_EXEMPT_DAYS_OFF) {
    return { isDayOff: false, isDefaultFallback: false };
  }

  // 2. Find fallback Sundays in the same month
  const parts = dateStr.split('-');
  if (parts.length < 3) return { isDayOff: false, isDefaultFallback: false };
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  if (isNaN(year) || isNaN(month)) return { isDayOff: false, isDefaultFallback: false };

  const missingCount = LEGACY_EXEMPT_DAYS_OFF - declaredDaysOff.length;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const fallbackSundays: string[] = [];

  if (automaticSeed) {
    // Monthly allocation is reproducible; it never creates attendance or GPS events.
    const candidates = Array.from({ length: daysInMonth }, (_, i) => `${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)
      .filter(date => !declaredDaysOff.includes(date))
      .map(date => ({ date, rank: createHash('sha256').update(`${automaticSeed}:${date}`).digest('hex') }))
      .sort((a, b) => a.rank.localeCompare(b.rank));
    const allocated = candidates.slice(0, missingCount).some(candidate => candidate.date === dateStr);
    return { isDayOff: allocated, isDefaultFallback: allocated };
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayOfWeek = getVNUTCDayOfWeek(dStr);
    if (dayOfWeek === 0) { // Sunday
      if (!declaredDaysOff.includes(dStr)) {
        fallbackSundays.push(dStr);
        if (fallbackSundays.length === missingCount) {
          break;
        }
      }
    }
  }

  if (fallbackSundays.includes(dateStr)) {
    return { isDayOff: true, isDefaultFallback: true };
  }

  return { isDayOff: false, isDefaultFallback: false };
}

/**
 * Shared calculation of overtime hours for flexible/exempt employees.
 * Shift end threshold: after 17:30 (1050 minutes in VN GMT+7) or shifts starting after 17:30.
 * Returns rounded overtime hours (2 decimal places).
 */
export function calcExemptOvertime(
  shiftStart?: Date | string | null,
  shiftEnd?: Date | string | null
): number {
  if (!shiftStart || !shiftEnd) return 0;

  const startDate = new Date(shiftStart);
  const endDate = new Date(shiftEnd);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return 0;

  const vnStartH = (startDate.getUTCHours() + 7) % 24;
  const vnStartM = startDate.getUTCMinutes();
  const vnStartMin = vnStartH * 60 + vnStartM;

  const vnEndH = (endDate.getUTCHours() + 7) % 24;
  const vnEndM = endDate.getUTCMinutes();
  const vnEndMin = vnEndH * 60 + vnEndM;

  let actualOvertimeHours = 0;
  if (vnStartMin >= 1050) {
    actualOvertimeHours = Math.max(0, (vnEndMin - vnStartMin) / 60);
  } else if (vnEndMin > 1050) {
    actualOvertimeHours = Math.max(0, (vnEndMin - 1050) / 60);
  }

  return Math.round(actualOvertimeHours * 100) / 100;
}

/**
 * Calculates work hours, overtime, late arrival and forgot-end-shift status for a given shift.
 * Standard workday (VN GMT+7):
 * - Morning: 08:00 - 11:30 (480 to 690 min) -> max 3.5h
 * - Lunch break: 11:30 - 13:00 (690 to 780 min)
 * - Afternoon: 13:00 - 17:30 (780 to 1050 min) -> max 4.5h
 * Total standard day: 8.0h
 * Late threshold: startMin > 495 (after 08:15). Overtime shifts (>= 17:30) are exempt.
 * Overtime: worked beyond 17:30 (1050 min) or shifts starting after 17:30.
 * Forgot end shift: no endTime on past days or after 17:30 today.
 */
export function calculateDayWorkMetrics(params: {
  shiftStart?: Date | string | null;
  shiftEnd?: Date | string | null;
  status?: string | null;
  dateStr: string;
  todayStr?: string;
  now?: Date;
  /** The person's shift plan; DEFAULT_SHIFT (08:00-17:30) when absent. */
  shift?: ShiftRule | null;
}): DayWorkMetricsResult {
  const { shiftStart, shiftEnd, status, dateStr } = params;
  const now = params.now || new Date();
  const todayStr = params.todayStr || getTodayDateStringGMT7();
  const shift = params.shift || DEFAULT_SHIFT;
  const S = shift.startMinute, E = shift.endMinute;
  // shortcut: same-day shifts only (end after start, no overnight plan); the migration's CHECK enforces it.
  const segments: [number, number][] = shift.breakStartMinute != null && shift.breakEndMinute != null
    ? [[S, shift.breakStartMinute], [shift.breakEndMinute, E]]
    : [[S, E]];
  const workedMin = (from: number, to: number) => segments.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(to, b) - Math.max(from, a)), 0);

  if (!shiftStart) {
    return {
      isLate: false,
      isForgotEndShift: false,
      workHours: 0,
      overtimeHours: 0,
      isWorkingShift: false,
      isEarlyLeave: false,
      earlyLeaveMinutes: 0,
    };
  }

  const startDate = new Date(shiftStart);
  const vnStartH = (startDate.getUTCHours() + 7) % 24;
  const vnStartM = startDate.getUTCMinutes();
  const startMin = vnStartH * 60 + vnStartM;

  // Late after start + grace. A shift started at or after the plan's end is overtime and never late.
  const isOvertimeShift = startMin >= E;
  const isLate = !isOvertimeShift && startMin > S + shift.lateGraceMinutes;

  let isForgotEndShift = false;
  let isEarlyLeave = false;
  let earlyLeaveMinutes = 0;
  let dayWorkHours = 0;
  let dayOvertimeHours = 0;

  if (shiftEnd) {
    const endDate = new Date(shiftEnd);
    const vnEndH = (endDate.getUTCHours() + 7) % 24;
    const vnEndM = endDate.getUTCMinutes();
    const endMin = vnEndH * 60 + vnEndM;

    if (isOvertimeShift) {
      dayOvertimeHours = Math.max(0, (endMin - startMin) / 60);
    } else {
      dayWorkHours = workedMin(startMin, Math.min(endMin, E)) / 60;
      if (endMin > E) {
        dayOvertimeHours = (endMin - Math.max(startMin, E)) / 60;
      }
      if (endMin < E && endMin > startMin) {
        isEarlyLeave = true;
        earlyLeaveMinutes = E - endMin;
      }
    }
  } else {
    // No end time
    const currentVnMinutes = (now.getUTCHours() + 7) * 60 + now.getUTCMinutes();
    const isOvertime = status === 'OVERTIME';
    const cutoffMin = isOvertime ? 1320 : E; // 22:00 if OVERTIME, otherwise the shift's end

    if (dateStr < todayStr || (dateStr === todayStr && currentVnMinutes > cutoffMin)) {
      isForgotEndShift = true;
    }
    const maxEstimateMin = Math.min(E, Math.max(startMin, currentVnMinutes));
    dayWorkHours = workedMin(startMin, maxEstimateMin) / 60;

    if (isOvertime && currentVnMinutes > E) {
      dayOvertimeHours = (Math.min(currentVnMinutes, 1320) - Math.max(startMin, E)) / 60;
    }
  }

  dayWorkHours = Math.round(dayWorkHours * 100) / 100;
  dayOvertimeHours = Math.round(dayOvertimeHours * 100) / 100;

  return {
    isLate,
    isForgotEndShift,
    workHours: dayWorkHours,
    overtimeHours: dayOvertimeHours,
    isWorkingShift: dayWorkHours > 0 || dayOvertimeHours > 0 || !!shiftStart,
    isEarlyLeave,
    earlyLeaveMinutes,
  };
}
