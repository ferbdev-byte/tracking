import { prisma } from '../db';
import { getTrackingPolicy } from './trackingPolicy';
import { canTrackShiftAt, privacyDay } from './shiftPrivacy';
import { GpsPrivacyEvent, isPausedAt, readGpsPrivacyEvents } from '../services/DeveloperGpsPrivacy';

type LiveShift = Parameters<typeof canTrackShiftAt>[0];
/** Everything the tracking rule needs about one user: the shift flag, that day's shifts (with breaks) and, optionally, developer GPS pauses. */
export type LiveSubject = { allowTrackingWithoutShift?: boolean | null; shifts: LiveShift[]; gpsPrivacy?: GpsPrivacyEvent[] };
const LOCATION_EVENTS = ['user_location_update', 'user_locations_batch'];

/**
 * THE tracking rule (product decisions 2026-11-03, MOBILE-TARGET-IA §5.3/§5.4), used for storing points AND for live display:
 * (a) inside a shift's trackable time — 07:30–11:30, confirmed afternoon to 17:30, and for a shift that started overtime until 22:00;
 * (b) a user with allowTrackingWithoutShift, inside 07:30–11:30 / 13:00–17:30, even without a shift;
 * (c) never during lunch, a break ("tạm rời ca"), a developer GPS pause, or after hours.
 */
export function canTrackLiveAt(subject: LiveSubject, at: Date | string | number): boolean {
  const time = new Date(at).getTime();
  if (!Number.isFinite(time)) return false;
  const pauses = subject.gpsPrivacy;
  if (pauses && (pauses.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(pauses, time))) return false;
  if (subject.shifts.some(shift => canTrackShiftAt(shift, time))) return true;
  if (!subject.allowTrackingWithoutShift || getTrackingPolicy(time) !== 'ALLOWED') return false;
  return !subject.shifts.some(shift => shift.breaks?.some(b => time >= b.startTime.getTime() && (!b.endTime || time < b.endTime.getTime())));
}

/** Loads the rule inputs for one user, covering shifts from the (VN) day of `from` until now. */
export async function loadLiveSubject(organizationId: string, userId: string, from: Date | string | number = Date.now()): Promise<LiveSubject> {
  const dayStart = new Date(privacyDay(from).start - 27000000);
  const [user, shifts, gpsPrivacy] = await Promise.all([
    prisma.user.findFirst({ where: { id: userId, organizationId }, select: { allowTrackingWithoutShift: true } }),
    prisma.attendance.findMany({ where: { userId, organizationId, OR: [{ startTime: { gte: dayStart } }, { endTime: null }] }, include: { breaks: true } }),
    readGpsPrivacyEvents(organizationId, userId),
  ]);
  return { allowTrackingWithoutShift: !!user?.allowTrackingWithoutShift, shifts, gpsPrivacy };
}

/** Start of the live segment containing `at` (07:30 morning, 13:00 afternoon/overtime), or null when nobody may be live. */
export function liveSegmentStart(at: Date | string | number): number | null {
  const time = new Date(at).getTime(), bounds = privacyDay(at), policy = getTrackingPolicy(at);
  if (policy === 'ALLOWED') return time < bounds.lunch ? bounds.start : bounds.afternoon;
  return policy === 'AFTER_WORK' && time < bounds.overtimeEnd ? bounds.afternoon : null; // overtime continues the afternoon
}

/**
 * Socket payload filter. Location events with a subject follow canTrackLiveAt (now AND each point);
 * without a subject, and for every other event, the old org-wide hours rule applies (fail closed).
 */
export function privateLiveEvent(event: string, data: any, now = Date.now(), subject?: LiveSubject) {
  if (subject && LOCATION_EVENTS.includes(event)) {
    if (!canTrackLiveAt(subject, now)) return null;
    if (event === 'user_location_update') return canTrackLiveAt(subject, data?.deviceTime) ? data : null;
    const locations = (data?.locations || []).filter((point: any) => canTrackLiveAt(subject, point.deviceTime));
    return locations.length ? { ...data, locations } : null;
  }
  if (getTrackingPolicy(now) === 'ALLOWED') return data;
  if (LOCATION_EVENTS.includes(event)) return null;
  if (!['new_checkin', 'new_activity', 'geofence_violation'].includes(event)) return data;
  return { ...data, latitude: null, longitude: null };
}

/**
 * Dashboard counts are computed per user with canTrackLiveAt; a cached snapshot keeps them only while still in the same live segment.
 * Check-in coordinates stay hidden outside 07:30–17:30 as before.
 */
export function privateLiveDashboard(data: any, now = Date.now(), computedAt = now) {
  const segment = liveSegmentStart(now);
  const countsOk = segment !== null && segment === liveSegmentStart(computedAt);
  const coordinatesOk = getTrackingPolicy(now) === 'ALLOWED';
  if (countsOk && coordinatesOk) return data;
  return { ...data,
    ...(countsOk ? {} : { liveCount: 0, recentCount: 0, staleCount: 0 }),
    ...(coordinatesOk ? {} : { recentCheckins: [], recentActivities: (data.recentActivities || []).map((item: any) => privateLiveEvent('new_activity', item, now)) }) };
}

/** Roster safety net: outside 07:30–17:30 only employees the caller marked live (by canTrackLiveAt) keep their position. */
export function privateLiveEmployees(employees: any[], now = Date.now(), isLive: (employee: any) => boolean = () => false) {
  if (getTrackingPolicy(now) === 'ALLOWED') return employees;
  return employees.map(employee => isLive(employee) ? employee : ({ ...employee, checkinLocation: null, checkoutLocation: null,
    lastKnownLocation: null, lastLocation: null, lastSeen: null, trackingStatus: 'PRIVACY_PAUSED',
    trackingStatusLabel: 'Tạm dừng để bảo vệ riêng tư', isLocationStale: false }));
}
