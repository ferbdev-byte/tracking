import { getTodayDateStringGMT7 } from './timezone';

export interface DayWorkMetricsResult {
  isLate: boolean;
  isForgotEndShift: boolean;
  workHours: number;
  overtimeHours: number;
  isWorkingShift: boolean;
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
  dateStr: string;
  todayStr?: string;
  now?: Date;
}): DayWorkMetricsResult {
  const { shiftStart, shiftEnd, dateStr } = params;
  const now = params.now || new Date();
  const todayStr = params.todayStr || getTodayDateStringGMT7();

  if (!shiftStart) {
    return {
      isLate: false,
      isForgotEndShift: false,
      workHours: 0,
      overtimeHours: 0,
      isWorkingShift: false,
    };
  }

  const startDate = new Date(shiftStart);
  const vnStartH = (startDate.getUTCHours() + 7) % 24;
  const vnStartM = startDate.getUTCMinutes();
  const startMin = vnStartH * 60 + vnStartM;

  // Late check: after 08:15 (495m). Overtime shift exempt from late!
  const isOvertimeShift = startMin >= 1050; // >= 17:30
  let isLate = false;
  if (!isOvertimeShift && startMin > 495) {
    isLate = true;
  }

  let isForgotEndShift = false;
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
      // Regular shift: morning 08:00 - 11:30 [480, 690]
      const mStart = Math.max(startMin, 480);
      const mEnd = Math.min(Math.min(endMin, 1050), 690);
      const morningMin = Math.max(0, mEnd - mStart);

      // Afternoon 13:00 - 17:30 [780, 1050]
      const aStart = Math.max(startMin, 780);
      const aEnd = Math.min(Math.min(endMin, 1050), 1050);
      const afternoonMin = Math.max(0, aEnd - aStart);

      dayWorkHours = (morningMin + afternoonMin) / 60;

      // Overtime past 17:30
      if (endMin > 1050) {
        dayOvertimeHours = (endMin - Math.max(startMin, 1050)) / 60;
      }
    }
  } else {
    // No end time
    const currentVnMinutes = (now.getUTCHours() + 7) * 60 + now.getUTCMinutes();
    if (dateStr < todayStr || (dateStr === todayStr && currentVnMinutes > 1050)) {
      isForgotEndShift = true;
    }
    const maxEstimateMin = Math.min(1050, Math.max(startMin, currentVnMinutes));
    const mStart = Math.max(startMin, 480);
    const mEnd = Math.min(maxEstimateMin, 690);
    const morningMin = Math.max(0, mEnd - mStart);
    const aStart = Math.max(startMin, 780);
    const aEnd = Math.min(maxEstimateMin, 1050);
    const afternoonMin = Math.max(0, aEnd - aStart);
    dayWorkHours = (morningMin + afternoonMin) / 60;
  }

  dayWorkHours = Math.round(dayWorkHours * 100) / 100;
  dayOvertimeHours = Math.round(dayOvertimeHours * 100) / 100;

  return {
    isLate,
    isForgotEndShift,
    workHours: dayWorkHours,
    overtimeHours: dayOvertimeHours,
    isWorkingShift: dayWorkHours > 0 || dayOvertimeHours > 0 || !!shiftStart,
  };
}
