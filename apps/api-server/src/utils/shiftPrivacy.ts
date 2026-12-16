import { prisma } from '../db';
import { getTrackingPolicy, TrackingPolicy } from './trackingPolicy';
export const LUNCH_PRIVACY_REASON = 'PRIVACY_LUNCH';
/** B116: copy of the person's assigned shift plan, kept on the attendance row at start. Minutes from 00:00 (VN). */
export type ShiftWindow = { startMinute: number; endMinute: number; breakStartMinute: number | null; breakEndMinute: number | null; lateGraceMinutes: number };
/** Vào ca opens 45 min before the plan start and closes 45 min after; the shift closes itself 30 min after the plan end. */
export const PLAN_START_EARLY_MIN = 45, PLAN_START_LATE_MIN = 45, PLAN_AUTO_END_AFTER_MIN = 30;
const minuteOk = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1440;
/** Reads the stored copy (Prisma Json). Anything malformed reads as "no plan", i.e. the fixed day as before. */
export function planOf(value: unknown): ShiftWindow | null {
  const p = value as any;
  if (!p || typeof p !== 'object' || !minuteOk(p.startMinute) || !minuteOk(p.endMinute) || p.endMinute <= p.startMinute) return null;
  const hasBreak = minuteOk(p.breakStartMinute) && minuteOk(p.breakEndMinute) && p.startMinute < p.breakStartMinute && p.breakStartMinute < p.breakEndMinute && p.breakEndMinute < p.endMinute;
  return { startMinute: p.startMinute, endMinute: p.endMinute, breakStartMinute: hasBreak ? p.breakStartMinute : null, breakEndMinute: hasBreak ? p.breakEndMinute : null, lateGraceMinutes: Number.isInteger(p.lateGraceMinutes) && p.lateGraceMinutes >= 0 ? p.lateGraceMinutes : 15 };
}
export function privacyResumeTime(b: { reason?: string | null; endTime?: Date | null }) {
  if (b.reason === LUNCH_PRIVACY_REASON) return 0;
  const encoded = b.reason?.startsWith(`${LUNCH_PRIVACY_REASON}|`) ? Date.parse(b.reason.slice(LUNCH_PRIVACY_REASON.length + 1)) : NaN;
  return Number.isFinite(encoded) ? encoded : b.endTime?.getTime() ?? 0;
}
/**
 * The day's hours for privacy and auto close. Without a plan: 07:30, lunch 11:30–13:00, end 17:30, overtime to 22:00 (as before).
 * With a plan (B116): start 45 min before the plan start, lunch = the plan break (none: no lunch pause),
 * end = plan end + 30 min, overtime to 22:00 or the end, whichever is later. Overnight plans are not supported.
 */
export function privacyDay(input: Date | string | number, plan?: ShiftWindow | null) {
  const time = new Date(input).getTime();
  const day = Math.floor((time + 25200000) / 86400000) * 86400000 - 25200000;
  const overtimeHour = parseInt(process.env.OVERTIME_MAX_CUTOFF_HOUR || '22', 10);
  const overtimeEnd = day + (Number.isFinite(overtimeHour) ? overtimeHour : 22) * 3600000;
  if (!plan) return { start: day + 27000000, lunch: day + 41400000, afternoon: day + 46800000, end: day + 63000000, overtimeEnd };
  const at = (minute: number) => day + minute * 60000;
  const start = at(Math.max(0, plan.startMinute - PLAN_START_EARLY_MIN)), end = at(plan.endMinute + PLAN_AUTO_END_AFTER_MIN);
  const hasBreak = plan.breakStartMinute != null && plan.breakEndMinute != null;
  return { start, lunch: hasBreak ? at(plan.breakStartMinute!) : start, afternoon: hasBreak ? at(plan.breakEndMinute!) : start, end, overtimeEnd: Math.max(overtimeEnd, end) };
}
/** Regular hours (no overtime) at one moment: the plan of the shift running then, else the fixed day (getTrackingPolicy). */
export function hoursPolicy(input: Date | string | number, shifts: { startTime: Date; endTime?: Date | null; shiftPlan?: unknown }[] = []): TrackingPolicy {
  const time = new Date(input).getTime();
  const shift = Number.isFinite(time) ? shifts.find(s => planOf(s.shiftPlan) && s.startTime.getTime() <= time && (!s.endTime || time <= s.endTime.getTime())) : undefined;
  if (!shift) return getTrackingPolicy(input);
  const b = privacyDay(shift.startTime, planOf(shift.shiftPlan));
  return time < b.start ? 'BEFORE_WORK' : time >= b.end ? 'AFTER_WORK' : time >= b.lunch && time < b.afternoon ? 'LUNCH_BREAK' : 'ALLOWED';
}
// After the end (17:30, or plan end + 30) only a shift that registered overtime may be tracked, until the overtime cutoff (22:00).
export function canTrackShiftAt(shift: { startTime: Date; endTime?: Date | null; overtimeStart?: Date | null; shiftPlan?: unknown; breaks?: { startTime: Date; endTime?: Date | null; reason?: string | null }[] }, input: Date | string | number) {
  // Bounds of the shift's own day: a moment on another day falls outside [start, end) and [overtimeStart, overtimeEnd).
  const time = new Date(input).getTime(), bounds = privacyDay(shift.startTime, planOf(shift.shiftPlan));
  const inOvertime = !!shift.overtimeStart && time >= shift.overtimeStart.getTime() && time < bounds.overtimeEnd;
  if (!Number.isFinite(time) || time < bounds.start || (time >= bounds.end && !inOvertime) || (time >= bounds.lunch && time < bounds.afternoon)) return false;
  if (time < shift.startTime.getTime() || (shift.endTime && time >= shift.endTime.getTime())) return false;
  if (shift.breaks?.some(b => time >= b.startTime.getTime() && (!b.endTime || time < b.endTime.getTime()))) return false;
  if (time < bounds.afternoon || shift.startTime.getTime() >= bounds.afternoon) return true;
  return !!shift.breaks?.some(b => b.endTime && privacyResumeTime(b) >= bounds.afternoon && privacyResumeTime(b) <= time);
}
// Keep the afternoon confirmation in the existing break record; no new schema.
export async function pauseForLunch(shift: { id: string; startTime: Date; endTime?: Date | null; status?: string; shiftPlan?: unknown; breaks?: any[] }, now = new Date()) {
  const bounds = privacyDay(shift.startTime, planOf(shift.shiftPlan));
  if (shift.endTime || shift.startTime.getTime() >= bounds.lunch || now.getTime() < bounds.lunch || now.getTime() >= bounds.end) return;
  if (shift.status === 'ON_BREAK' || shift.breaks?.some(b => b.endTime && new Date(b.endTime).getTime() >= bounds.afternoon)) return;
  const newBreak = await prisma.$transaction(async tx => {
    const changed = await tx.attendance.updateMany({ where: { id: shift.id, endTime: null, status: { in: ['ACTIVE', 'OVERTIME'] } }, data: { status: 'ON_BREAK' } });
    if (!changed.count) return null;
    return tx.attendanceBreak.create({ data: { attendanceId: shift.id, startTime: new Date(bounds.lunch), reason: LUNCH_PRIVACY_REASON } });
  });
  if (newBreak) { shift.status = 'ON_BREAK'; shift.breaks = [...(shift.breaks || []), newBreak]; }
}
