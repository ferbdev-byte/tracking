// KEEP IN SYNC with apps/api-server/src/utils/trackingPolicy.ts

export type TrackingPolicy = 'ALLOWED' | 'BEFORE_WORK' | 'LUNCH_BREAK' | 'AFTER_WORK';

export function getTrackingPolicy(input: string | number | Date, shiftStatus?: string): TrackingPolicy {
  const d = new Date(input);
  if (isNaN(d.getTime())) return 'ALLOWED';

  const ms = d.getTime() + 7 * 3600 * 1000;
  const t = new Date(ms);
  
  const h = t.getUTCHours();
  const m = t.getUTCMinutes();
  const s = t.getUTCSeconds();
  
  const timeInSeconds = h * 3600 + m * 60 + s;
  
  if (timeInSeconds < 28800) return 'BEFORE_WORK'; // < 08:00
  if (timeInSeconds >= 41400 && timeInSeconds < 46800) return 'LUNCH_BREAK'; // 11:30 - 13:00

  // Nếu ca đang ở trạng thái tăng ca (OVERTIME), cho phép theo dõi đến 22:00
  if (shiftStatus === 'OVERTIME') {
    if (timeInSeconds >= 79200) return 'AFTER_WORK'; // >= 22:00
    return 'ALLOWED';
  }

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
