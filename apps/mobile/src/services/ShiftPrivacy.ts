import AsyncStorage from '@react-native-async-storage/async-storage';
import { DAY, FIXED_DAY, DayHours, getFixedTrackingPolicy } from '../utils/trackingPolicy';
import { gpsLocallyPaused } from './DeveloperGpsPrivacyState';

// Mốc trong ngày (ms tính từ 00:00 giờ Việt Nam). Một nguồn cho quy tắc và cho mọi chữ giờ trên màn hình;
// khớp utils/trackingPolicy.ts và backend (utils/shiftPrivacy.ts, shiftExpiry.ts, attendance.ts:startOvertime).
// Người chưa gán ca: 07:30 vào ca tới 08:15, nghỉ trưa 11:30–13:00, tự kết thúc 17:30, tăng ca tới 22:00.
// Người có ca được gán (B116): các mốc đổi theo ca đó, xem applyShiftPlan.
export const SHIFT_TIMES: DayHours = DAY;
const OVERTIME_START_KEY = 'attendance_shift_overtime_start';
/** Ca được gán đang áp dụng: bản chép của ca đang mở (máy chủ trả về), hoặc ca của người này khi chưa vào ca. */
export const SHIFT_PLAN_KEY = 'attendance_shift_plan';
const hhmm = (offset: number) => `${String(Math.floor(offset / 3600000)).padStart(2, '0')}:${String(Math.floor(offset / 60000) % 60).padStart(2, '0')}`;
const T = SHIFT_TIMES;
const hoursOf = () => ({
  start: hhmm(T.start),
  admission: `${hhmm(T.start)}–${hhmm(T.admissionEnd)}`,
  late: hhmm(T.late),
  gps: T.lunch < T.afternoon ? `${hhmm(T.start)} - ${hhmm(T.lunch)}, ${hhmm(T.afternoon)} - ${hhmm(T.end)}` : `${hhmm(T.start)} - ${hhmm(T.end)}`,
  morning: `${hhmm(T.start)}–${hhmm(T.lunch < T.afternoon ? T.lunch : T.end)}`,
  afternoon: `${hhmm(T.afternoon)}–${hhmm(T.end)}`,
  lunch: `${hhmm(T.lunch)}–${hhmm(T.afternoon)}`,
  afternoonStart: hhmm(T.afternoon),
  end: hhmm(T.end),
  overtime: `${hhmm(T.overtimeOpen)}–${hhmm(T.end - 60000)}`,
  overtimeEnd: hhmm(T.overtimeEnd),
});
export const SHIFT_HOURS: ReturnType<typeof hoursOf> = hoursOf();

/** Ca được gán (phút tính từ 00:00). Khớp backend shiftPrivacy.ShiftWindow. */
export type ShiftPlan = { startMinute: number; endMinute: number; breakStartMinute: number | null; breakEndMinute: number | null; lateGraceMinutes: number };
const minuteOk = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1440;
/** Đọc ca từ máy chủ hay từ máy; sai dạng thì coi như chưa gán ca (ngày cố định). */
export function parseShiftPlan(value: unknown): ShiftPlan | null {
  const p = value as any;
  if (!p || typeof p !== 'object' || !minuteOk(p.startMinute) || !minuteOk(p.endMinute) || p.endMinute <= p.startMinute) return null;
  const hasBreak = minuteOk(p.breakStartMinute) && minuteOk(p.breakEndMinute) && p.startMinute < p.breakStartMinute && p.breakStartMinute < p.breakEndMinute && p.breakEndMinute < p.endMinute;
  return { startMinute: p.startMinute, endMinute: p.endMinute, breakStartMinute: hasBreak ? p.breakStartMinute : null, breakEndMinute: hasBreak ? p.breakEndMinute : null, lateGraceMinutes: Number.isInteger(p.lateGraceMinutes) && p.lateGraceMinutes >= 0 ? p.lateGraceMinutes : 15 };
}
/** Mốc của một ca được gán: vào ca từ 45 phút trước tới 45 phút sau giờ vào, tự kết thúc 30 phút sau giờ ra (backend privacyDay). */
export function planDay(plan: ShiftPlan): DayHours {
  const m = 60000, start = Math.max(0, plan.startMinute - 45) * m, end = (plan.endMinute + 30) * m;
  const hasBreak = plan.breakStartMinute != null && plan.breakEndMinute != null;
  return {
    start, admissionEnd: (plan.startMinute + 45) * m, late: (plan.startMinute + plan.lateGraceMinutes) * m,
    lunch: hasBreak ? plan.breakStartMinute! * m : start, afternoon: hasBreak ? plan.breakEndMinute! * m : start,
    overtimeOpen: end - 30 * m, end, overtimeEnd: Math.max(FIXED_DAY.overtimeEnd, end),
  };
}
/** Đổi mọi mốc (quy tắc và chữ trên màn) sang ca này; null = ngày cố định như cũ. */
export function applyShiftPlan(plan: ShiftPlan | null) {
  Object.assign(DAY, plan ? planDay(plan) : FIXED_DAY);
  Object.assign(SHIFT_HOURS, hoursOf());
}
/** Đọc ca đã lưu trên máy (cả khi app chạy nền) rồi áp dụng. */
export async function loadShiftPlan(raw?: string | null): Promise<ShiftPlan | null> {
  let plan: ShiftPlan | null = null;
  try { plan = parseShiftPlan(JSON.parse((raw === undefined ? await AsyncStorage.getItem(SHIFT_PLAN_KEY) : raw) || 'null')); } catch { plan = null; }
  applyShiftPlan(plan);
  return plan;
}
export async function saveShiftPlan(value: unknown) {
  const plan = parseShiftPlan(value);
  try {
    if (plan) await AsyncStorage.setItem(SHIFT_PLAN_KEY, JSON.stringify(plan));
    else await AsyncStorage.removeItem(SHIFT_PLAN_KEY);
  } catch { /* giữ mốc trong bộ nhớ dù không ghi được */ }
  applyShiftPlan(plan);
}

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
    const [status, start, saved, plan] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem(OVERTIME_START_KEY), AsyncStorage.getItem(SHIFT_PLAN_KEY)]);
    await loadShiftPlan(plan); // callers check trackingWindowOpen right after, also from a background task
    return overtimeStartOf(status, Number(start), saved);
  } catch { return null; }
}
/** Khung ghi vị trí: 07:30–11:30, 13:00–17:30 (ca được gán: theo ca); ca đã đăng ký tăng ca thêm tới 22:00 cùng ngày. */
export function trackingWindowOpen(at: number, overtimeStart: number | null = null): boolean {
  const off = at - privacyDay(at);
  if (off >= T.start && off < T.end && !(off >= T.lunch && off < T.afternoon)) return true;
  return off >= T.end && overtimeStart != null && privacyDay(at) === privacyDay(overtimeStart) && at >= overtimeStart && off < T.overtimeEnd;
}
/** Giờ khung ghi đang mở đóng lại (epoch ms), theo ca được gán; 0 khi khung đang đóng. Hạn chót GPS chạy nền ở native (B251). */
export function trackingWindowEnd(at: number, overtimeStart: number | null = null): number {
  if (!trackingWindowOpen(at, overtimeStart)) return 0;
  const day = privacyDay(at);
  if (at - day < T.lunch) return day + T.lunch;
  return day + (overtimeStart != null && privacyDay(overtimeStart) === day ? T.overtimeEnd : T.end);
}

export async function canCollectLocation(at = Date.now(), expectedUserId?: string | null): Promise<boolean> {
  try {
  const [status, start, rawUser, saved, plan] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem('user'), AsyncStorage.getItem(OVERTIME_START_KEY), AsyncStorage.getItem(SHIFT_PLAN_KEY)]);
  await loadShiftPlan(plan);
  const user = rawUser ? JSON.parse(rawUser) : null, userId = user?.id;
  if (!userId || (expectedUserId !== undefined && expectedUserId !== userId)) return false;
  if (!['ACTIVE', 'OVERTIME', 'ON_BREAK'].includes(status || '')) {
    // Theo dõi không cần ca (allowTrackingWithoutShift, SUPER_ADMIN bật): chỉ trong khung riêng tư cố định, không tăng ca.
    return user.allowTrackingWithoutShift === true && getFixedTrackingPolicy(at) === 'ALLOWED' && getFixedTrackingPolicy(Date.now()) === 'ALLOWED' && !await gpsLocallyPaused(userId, at);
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
  const [status, start, saved, plan] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem(OVERTIME_START_KEY), AsyncStorage.getItem(SHIFT_PLAN_KEY)]);
  await loadShiftPlan(plan);
  if (!['ACTIVE', 'OVERTIME', 'ON_BREAK'].includes(status || '') || !start) return false;
  const overtime = overtimeStartOf(status, Number(start), saved);
  if (Date.now() >= privacyDay(Number(start)) + (overtime != null ? T.overtimeEnd : T.end)) {
    await AsyncStorage.setItem('attendance_shift_status', 'ENDED');
    return true;
  }
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  if (trackingWindowOpen(Date.now(), overtime) && user?.id && await gpsLocallyPaused(user.id)) return false;
  // Ca được gán không có giờ nghỉ: không tự chuyển sang nghỉ trưa.
  if (T.lunch < T.afternoon && !await canCollectLocation() && status !== 'ON_BREAK' && Date.now() >= privacyDay(Number(start)) + T.lunch) {
    await AsyncStorage.setItem('attendance_shift_status', 'ON_BREAK');
    return true;
  }
  return status === 'ON_BREAK';
}
