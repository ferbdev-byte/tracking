import { prisma } from '../db';
export const LUNCH_PRIVACY_REASON = 'PRIVACY_LUNCH';
export function privacyResumeTime(b: { reason?: string | null; endTime?: Date | null }) {
  if (b.reason === LUNCH_PRIVACY_REASON) return 0;
  const encoded = b.reason?.startsWith(`${LUNCH_PRIVACY_REASON}|`) ? Date.parse(b.reason.slice(LUNCH_PRIVACY_REASON.length + 1)) : NaN;
  return Number.isFinite(encoded) ? encoded : b.endTime?.getTime() ?? 0;
}
export function privacyDay(input: Date | string | number) {
  const time = new Date(input).getTime();
  const day = Math.floor((time + 25200000) / 86400000) * 86400000 - 25200000;
  const overtimeHour = parseInt(process.env.OVERTIME_MAX_CUTOFF_HOUR || '22', 10);
  return { start: day + 27000000, lunch: day + 41400000, afternoon: day + 46800000, end: day + 63000000, overtimeEnd: day + (Number.isFinite(overtimeHour) ? overtimeHour : 22) * 3600000 };
}
// After 17:30 only a shift that registered overtime (17:00–17:29) may be tracked, until the overtime cutoff (22:00).
export function canTrackShiftAt(shift: { startTime: Date; endTime?: Date | null; overtimeStart?: Date | null; breaks?: { startTime: Date; endTime?: Date | null; reason?: string | null }[] }, input: Date | string | number) {
  const time = new Date(input).getTime(), bounds = privacyDay(input);
  if (privacyDay(shift.startTime).start !== bounds.start) return false;
  const inOvertime = !!shift.overtimeStart && time >= shift.overtimeStart.getTime() && time < bounds.overtimeEnd;
  if (!Number.isFinite(time) || time < bounds.start || (time >= bounds.end && !inOvertime) || (time >= bounds.lunch && time < bounds.afternoon)) return false;
  if (time < shift.startTime.getTime() || (shift.endTime && time >= shift.endTime.getTime())) return false;
  if (shift.breaks?.some(b => time >= b.startTime.getTime() && (!b.endTime || time < b.endTime.getTime()))) return false;
  if (time < bounds.afternoon || shift.startTime.getTime() >= bounds.afternoon) return true;
  return !!shift.breaks?.some(b => b.endTime && privacyResumeTime(b) >= bounds.afternoon && privacyResumeTime(b) <= time);
}
// Keep the afternoon confirmation in the existing break record; no new schema.
export async function pauseForLunch(shift: { id: string; startTime: Date; endTime?: Date | null; status?: string; breaks?: any[] }, now = new Date()) {
  const bounds = privacyDay(shift.startTime);
  if (shift.endTime || shift.startTime.getTime() >= bounds.lunch || now.getTime() < bounds.lunch || now.getTime() >= bounds.end) return;
  if (shift.status === 'ON_BREAK' || shift.breaks?.some(b => b.endTime && new Date(b.endTime).getTime() >= bounds.afternoon)) return;
  const newBreak = await prisma.$transaction(async tx => {
    const changed = await tx.attendance.updateMany({ where: { id: shift.id, endTime: null, status: { in: ['ACTIVE', 'OVERTIME'] } }, data: { status: 'ON_BREAK' } });
    if (!changed.count) return null;
    return tx.attendanceBreak.create({ data: { attendanceId: shift.id, startTime: new Date(bounds.lunch), reason: LUNCH_PRIVACY_REASON } });
  });
  if (newBreak) { shift.status = 'ON_BREAK'; shift.breaks = [...(shift.breaks || []), newBreak]; }
}
