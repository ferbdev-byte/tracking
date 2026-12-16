// KEEP IN SYNC with apps/api-server/src/utils/trackingPolicy.ts (fixed day) and shiftPrivacy.ts (privacyDay with a plan, hoursPolicy)

export type TrackingPolicy = 'ALLOWED' | 'BEFORE_WORK' | 'LUNCH_BREAK' | 'AFTER_WORK';

/** Mốc trong ngày, ms tính từ 00:00 giờ Việt Nam. FIXED_DAY là ngày cố định của công ty (người chưa gán ca). */
export const FIXED_DAY = Object.freeze({
  start: 27000000,        // 07:30 mở vào ca + GPS
  admissionEnd: 29700000, // 08:15 hết khung vào ca (IT bỏ qua)
  late: 29700000,         // sau 08:15 là vào trễ
  lunch: 41400000,        // 11:30 GPS nghỉ trưa
  afternoon: 46800000,    // 13:00 GPS chiều (cần xác nhận)
  overtimeOpen: 61200000, // 17:00 mở đăng ký tăng ca
  end: 63000000,          // 17:30 ca tự kết thúc
  overtimeEnd: 79200000,  // 22:00 tăng ca tự kết thúc
});
export type DayHours = { -readonly [K in keyof typeof FIXED_DAY]: number };
/** Mốc đang dùng: ngày cố định, hoặc ca được gán của người đang đăng nhập (B116, ShiftPrivacy.applyShiftPlan đổi tại chỗ). */
export const DAY: DayHours = { ...FIXED_DAY };

const offsetOf = (time: number) => (time + 25200000) % 86400000;

function policyIn(day: DayHours, input: string | number | Date): TrackingPolicy {
  const time = new Date(input).getTime();
  if (isNaN(time)) return 'AFTER_WORK';
  const off = offsetOf(time);
  if (off < day.start) return 'BEFORE_WORK';
  if (off >= day.lunch && off < day.afternoon) return 'LUNCH_BREAK';
  if (off >= day.end) return 'AFTER_WORK';
  return 'ALLOWED';
}

export function canStartAttendance(input: string | number | Date, role: string): boolean {
  if (role === 'IT') return true;
  const time = new Date(input).getTime();
  if (!Number.isFinite(time)) return false;
  const off = offsetOf(time);
  return off >= DAY.start && off <= DAY.admissionEnd;
}

export function getTrackingPolicy(input: string | number | Date, shiftStatus?: string): TrackingPolicy {
  return policyIn(DAY, input);
}

/** Giờ cố định 07:30–11:30, 13:00–17:30, không theo ca được gán: theo dõi không cần ca (backend canTrackLiveAt). */
export function getFixedTrackingPolicy(input: string | number | Date): TrackingPolicy {
  return policyIn(FIXED_DAY, input);
}

export function isLateStart(input: string | number | Date, attendanceMode?: string): boolean {
  if (attendanceMode === 'EXEMPT') return false;
  const time = new Date(input).getTime();
  if (isNaN(time)) return false;
  return Math.floor(offsetOf(time) / 1000) * 1000 > DAY.late; // whole seconds, as before (> 08:15:00)
}
