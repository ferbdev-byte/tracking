import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { gpsLocallyPaused } from './DeveloperGpsPrivacyState';

// Mốc trong ngày (ms tính từ 00:00 giờ Việt Nam). Một nguồn cho quy tắc và cho mọi chữ giờ trên màn hình;
// khớp utils/trackingPolicy.ts và backend (utils/shiftPrivacy.ts, shiftExpiry.ts, attendance.ts:startOvertime).
export const SHIFT_TIMES = {
  start: 27000000,        // 07:30 mở vào ca + GPS
  admissionEnd: 29700000, // 08:15 hết khung vào ca (IT bỏ qua)
  lunch: 41400000,        // 11:30 GPS nghỉ trưa
  afternoon: 46800000,    // 13:00 GPS chiều (cần xác nhận)
  overtimeOpen: 61200000, // 17:00 mở đăng ký tăng ca
  end: 63000000,          // 17:30 ca tự kết thúc
  overtimeEnd: 79200000,  // 22:00 tăng ca tự kết thúc
} as const;
const OVERTIME_START_KEY = 'attendance_shift_overtime_start';
const hhmm = (offset: number) => `${String(Math.floor(offset / 3600000)).padStart(2, '0')}:${String(Math.floor(offset / 60000) % 60).padStart(2, '0')}`;
const T = SHIFT_TIMES;
export const SHIFT_HOURS = {
  start: hhmm(T.start),
  admission: `${hhmm(T.start)}–${hhmm(T.admissionEnd)}`,
  gps: `${hhmm(T.start)} - ${hhmm(T.lunch)}, ${hhmm(T.afternoon)} - ${hhmm(T.end)}`,
  morning: `${hhmm(T.start)}–${hhmm(T.lunch)}`,
  afternoon: `${hhmm(T.afternoon)}–${hhmm(T.end)}`,
  lunch: `${hhmm(T.lunch)}–${hhmm(T.afternoon)}`,
  afternoonStart: hhmm(T.afternoon),
  end: hhmm(T.end),
  overtime: `${hhmm(T.overtimeOpen)}–${hhmm(T.end - 60000)}`,
  overtimeEnd: hhmm(T.overtimeEnd),
} as const;

export const privacyDay = (at = Date.now()) => Math.floor((at + 25200000) / 86400000) * 86400000 - 25200000;
/** Đăng ký tăng ca mở 17:00:00–17:29:59 (backend isWithinOvertimeWindow). */
export const overtimeRegistrationOpen = (at = Date.now()) => at - privacyDay(at) >= T.overtimeOpen && at - privacyDay(at) < T.end;
/** Mốc bắt đầu tăng ca của ca mở hôm đó, hoặc null. OVERTIME mà thiếu mốc (bản cũ) coi như đăng ký lúc 17:00. */
export function overtimeStartOf(status: string | null, start: number, saved: string | null): number | null {
  const at = saved ? Date.parse(saved) : NaN;
  if (Number.isFinite(at) && privacyDay(at) === privacyDay(start)) return at;
  return status === 'OVERTIME' && Number.isFinite(start) ? privacyDay(start) + T.overtimeOpen : null;
}
export async function readOvertimeStart(): Promise<number | null> {
  try {
    const [status, start, saved] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem(OVERTIME_START_KEY)]);
    return overtimeStartOf(status, Number(start), saved);
  } catch { return null; }
}
/** Khung ghi vị trí: 07:30–11:30, 13:00–17:30; ca đã đăng ký tăng ca thêm 17:30–22:00 cùng ngày. */
export function trackingWindowOpen(at: number, overtimeStart: number | null = null): boolean {
  const policy = getTrackingPolicy(at);
  if (policy === 'ALLOWED') return true;
  return policy === 'AFTER_WORK' && overtimeStart != null && privacyDay(at) === privacyDay(overtimeStart) && at >= overtimeStart && at < privacyDay(at) + T.overtimeEnd;
}

export async function canCollectLocation(at = Date.now(), expectedUserId?: string | null): Promise<boolean> {
  try {
  const [status, start, rawUser, saved] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem('user'), AsyncStorage.getItem(OVERTIME_START_KEY)]);
  const user = rawUser ? JSON.parse(rawUser) : null, userId = user?.id;
  if (!userId || (expectedUserId !== undefined && expectedUserId !== userId)) return false;
  if (!['ACTIVE', 'OVERTIME', 'ON_BREAK'].includes(status || '')) {
    // Theo dõi không cần ca (allowTrackingWithoutShift, SUPER_ADMIN bật): chỉ trong khung riêng tư, không tăng ca.
    return user.allowTrackingWithoutShift === true && getTrackingPolicy(at) === 'ALLOWED' && getTrackingPolicy(Date.now()) === 'ALLOWED' && !await gpsLocallyPaused(userId, at);
  }
  if (status === 'ON_BREAK' || !start) return false;
  const startTime = Number(start), overtime = overtimeStartOf(status, startTime, saved);
  if (!trackingWindowOpen(at, overtime) || !trackingWindowOpen(Date.now(), overtime)) return false;
  if (await gpsLocallyPaused(userId, at)) return false;
  if (!Number.isFinite(startTime) || startTime > at || privacyDay(startTime) !== privacyDay(at)) return false;
  const afternoon = privacyDay(at) + T.afternoon;
  if (at < afternoon || startTime >= afternoon) return true;
  const confirmed = Number(await AsyncStorage.getItem(`privacy_resume_${userId}_${privacyDay(at)}`));
  return confirmed >= afternoon && confirmed <= at;
  } catch { return false; }
}
export async function confirmAfternoonResume(userId: string) {
  if (Date.now() >= privacyDay() + T.afternoon && trackingWindowOpen(Date.now(), await readOvertimeStart())) {
    await AsyncStorage.setItem(`privacy_resume_${userId}_${privacyDay()}`, String(Date.now()));
    try {
      const notifications = await import('expo-notifications');
      for (const item of await notifications.getAllScheduledNotificationsAsync()) {
        if (item.content.data?.type === 'PRIVACY_RESUME' && item.content.data.userId === userId) await notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    } catch { /* Confirmation remains valid if notification cleanup fails. */ }
  }
}
export async function enforceLocalPrivacy(): Promise<boolean> {
  const [status, start, saved] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem(OVERTIME_START_KEY)]);
  if (!['ACTIVE', 'OVERTIME', 'ON_BREAK'].includes(status || '') || !start) return false;
  const overtime = overtimeStartOf(status, Number(start), saved);
  if (Date.now() >= privacyDay(Number(start)) + (overtime != null ? T.overtimeEnd : T.end)) {
    await AsyncStorage.setItem('attendance_shift_status', 'ENDED');
    return true;
  }
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  if (trackingWindowOpen(Date.now(), overtime) && user?.id && await gpsLocallyPaused(user.id)) return false;
  if (!await canCollectLocation() && status !== 'ON_BREAK' && Date.now() >= privacyDay(Number(start)) + T.lunch) {
    await AsyncStorage.setItem('attendance_shift_status', 'ON_BREAK');
    return true;
  }
  return status === 'ON_BREAK';
}
