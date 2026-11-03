// KEEP IN SYNC with apps/api-server/src/utils/trackingPolicy.ts

export type TrackingPolicy = 'ALLOWED' | 'BEFORE_WORK' | 'LUNCH_BREAK' | 'AFTER_WORK';
export function canStartAttendance(input: string | number | Date, role: string): boolean {
  if (role === 'IT') return true;
  const time = new Date(input).getTime();
  if (!Number.isFinite(time)) return false;
  const seconds = ((time + 25200000) % 86400000) / 1000;
  return seconds >= 27000 && seconds <= 29700;
}

export function getTrackingPolicy(input: string | number | Date, shiftStatus?: string): TrackingPolicy {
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

export function isLateStart(input: string | number | Date, attendanceMode?: string): boolean {
  if (attendanceMode === 'EXEMPT') return false;
  const d = new Date(input);
  if (isNaN(d.getTime())) return false;

  const ms = d.getTime() + 7 * 3600 * 1000;
  const t = new Date(ms);
  
  const h = t.getUTCHours();
  const m = t.getUTCMinutes();
  const s = t.getUTCSeconds();
  
  const timeInSeconds = h * 3600 + m * 60 + s;
  
  return timeInSeconds > 29700; // > 08:15:00
}
