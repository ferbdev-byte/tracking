// KEEP IN SYNC with apps/mobile/src/utils/trackingPolicy.ts

export type TrackingPolicy = 'ALLOWED' | 'BEFORE_WORK' | 'LUNCH_BREAK' | 'AFTER_WORK';
/** B116: the person's assigned shift (minutes from 00:00 VN). Missing = fixed day 07:30–08:15. */
export type StartPlan = { startMinute: number; lateGraceMinutes?: number | null } | null | undefined;
/** Vào ca: 07:30–08:15, or 45 min before to 45 min after the assigned shift start. */
export function canStartAttendance(input: string | number | Date, role: string, plan?: StartPlan): boolean {
  if (role === 'IT') return true;
  const time = new Date(input).getTime();
  if (!Number.isFinite(time)) return false;
  const seconds = ((time + 25200000) % 86400000) / 1000;
  if (plan) return seconds >= (plan.startMinute - 45) * 60 && seconds <= (plan.startMinute + 45) * 60;
  return seconds >= 27000 && seconds <= 29700;
}

export function getTrackingPolicy(input: string | number | Date): TrackingPolicy {
  const d = new Date(input);
  if (isNaN(d.getTime())) return 'AFTER_WORK';

  const ms = d.getTime() + 7 * 3600 * 1000;
  const t = new Date(ms);
  
  const h = t.getUTCHours();
  const m = t.getUTCMinutes();
  const s = t.getUTCSeconds();
  
  const timeInSeconds = h * 3600 + m * 60 + s;
  
  if (timeInSeconds < 27000) return 'BEFORE_WORK'; // < 07:30
  if (timeInSeconds >= 41400 && timeInSeconds < 46800) return 'LUNCH_BREAK'; // 11:30 - 13:00
  if (timeInSeconds >= 63000) return 'AFTER_WORK'; // >= 17:30
  
  return 'ALLOWED';
}

/** Late: after 08:15, or after the assigned shift start + its grace minutes (default 15). */
export function isLateStart(input: string | number | Date, attendanceMode?: string, plan?: StartPlan): boolean {
  if (attendanceMode === 'EXEMPT') return false;
  const d = new Date(input);
  if (isNaN(d.getTime())) return false;
  if (plan) return ((d.getTime() + 25200000) % 86400000) / 1000 > (plan.startMinute + (plan.lateGraceMinutes ?? 15)) * 60;

  const ms = d.getTime() + 7 * 3600 * 1000;
  const t = new Date(ms);
  
  const h = t.getUTCHours();
  const m = t.getUTCMinutes();
  const s = t.getUTCSeconds();
  
  const timeInSeconds = h * 3600 + m * 60 + s;
  
  return timeInSeconds > 29700; // > 08:15:00
}
