/**
 * Đội (owner 04/11/2026, ideas 1–5): pure helpers for the status bar, the "Cần để ý" list, filters, grouping by unit,
 * the one-line card summary and the employee detail. Inputs are the /admin/employees rows and the /leaves list the
 * tab already loads; nothing here reads a location (privacy-hidden people stay a separate group).
 */
import { privacyDay } from '../services/ShiftPrivacy';
// Team members' own assigned shifts are not on this phone: the nudge keeps the fixed day (B116), never the viewer's shift.
import { FIXED_DAY as T } from './trackingPolicy';
import { vnTime } from './homeToday';

export interface TeamEmployee {
  id: string; name?: string; username?: string; fullName?: string; phone?: string | null;
  department?: string | null; team?: string | null; attendanceMode?: string | null; allowTrackingWithoutShift?: boolean;
  trackingStatus: string; trackingStatusLabel?: string; isLocationStale?: boolean; secondsSinceLastGps?: number | null;
  checkinCountToday?: number; lastCheckinTime?: string | null;
  shift?: { status?: string | null; startTime?: string | null; endTime?: string | null } | null;
}

export type TeamGroup = 'live' | 'stale' | 'lost' | 'hidden' | 'ended' | 'none';
export const GROUP_LABEL: Record<TeamGroup, string> = {
  live: 'Trực tuyến', stale: 'Tín hiệu cũ', lost: 'Mất tín hiệu', hidden: 'Vị trí đang ẩn', ended: 'Đã kết thúc ca', none: 'Chưa vào ca',
};
export const GROUP_ORDER: TeamGroup[] = ['live', 'stale', 'lost', 'hidden', 'ended', 'none'];
const HIDDEN = ['PRIVACY_PAUSED', 'AFTERNOON_PENDING', 'GPS_PENDING'];
const OPEN = ['ACTIVE', 'ON_BREAK', 'OVERTIME', 'WORKING'];

const ms = (iso?: string | null) => (iso ? Date.parse(iso) : NaN);
/** In a shift right now: an open attendance (or tracked without a shift). */
export function inShift(e: TeamEmployee) {
  const s = e.shift;
  if (!s) return false;
  if (s.endTime || s.status === 'ENDED') return false;
  return !!s.startTime || (!!e.allowTrackingWithoutShift && OPEN.includes(String(s.status)));
}
export function teamGroup(e: TeamEmployee): TeamGroup {
  // Out of a shift the person is "ended"/"none" even when GPS is outside the allowed hours (e.g. after 17:30).
  if (!inShift(e)) return e.shift?.startTime ? 'ended' : 'none';
  if (HIDDEN.includes(e.trackingStatus)) return 'hidden';
  switch (e.trackingStatus) {
    case 'LIVE': case 'RECENT': return 'live';
    case 'OFFLINE': return e.trackingStatusLabel === 'Đã kết thúc ca' ? 'ended' : 'lost';
    case 'NOT_STARTED': return 'none';
    default: return 'stale'; // STALE, GPS_STALE_HEARTBEAT_RECENT, NOT_TRACKING
  }
}

export interface TeamSummary { total: number; working: number; checkins: number; counts: Record<TeamGroup, number> }
export function teamSummary(list: TeamEmployee[]): TeamSummary {
  const counts = { live: 0, stale: 0, lost: 0, hidden: 0, ended: 0, none: 0 } as Record<TeamGroup, number>;
  for (const e of list) counts[teamGroup(e)]++;
  return { total: list.length, working: list.filter(inShift).length, checkins: list.reduce((n, e) => n + (Number(e.checkinCountToday) || 0), 0), counts };
}

const minutes = (s: number) => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};
const vnDate = (at: number) => new Date(at + 25200000).toISOString().slice(0, 10);
/** People with an approved leave covering today (VN date). */
export function onLeaveToday(leaves: any[], now = Date.now()): Set<string> {
  const today = vnDate(now);
  const ids = new Set<string>();
  for (const l of leaves || []) {
    if (l?.status !== 'APPROVED' || !l.userId) continue;
    const from = vnDate(ms(l.startDate)), to = vnDate(ms(l.endDate || l.startDate));
    if (from <= today && today <= to) ids.add(l.userId);
  }
  return ids;
}

export type AttentionKind = 'lost' | 'stale' | 'late' | 'nocheckin';
export interface Attention { id: string; kind: AttentionKind; name: string; text: string; phone?: string | null }
const nameOf = (e: TeamEmployee) => e.fullName || e.name || e.username || 'Nhân viên';
/**
 * Who needs the manager now, most urgent first:
 * lost signal / signal older than 15 min, not started after 08:15 on a working day (not exempt, not on leave),
 * in shift 2 h with no check-in yet.
 */
export function teamAttention(list: TeamEmployee[], now = Date.now(), leaveIds: Set<string> = new Set()): Attention[] {
  const day = privacyDay(now), t = now - day;
  const sunday = new Date(day + 25200000).getUTCDay() === 0;
  const out: Attention[] = [];
  for (const e of list) {
    const g = teamGroup(e), name = nameOf(e), base = { id: e.id, name, phone: e.phone || null };
    const sec = e.secondsSinceLastGps;
    if (g === 'lost') out.push({ ...base, kind: 'lost', text: sec != null ? `Mất tín hiệu ${minutes(sec)}` : 'Mất tín hiệu' });
    else if (g === 'stale' && sec != null && sec >= 900) out.push({ ...base, kind: 'stale', text: `Tín hiệu cũ ${minutes(sec)}` });
    else if (g === 'none' && !sunday && t >= T.admissionEnd && t < T.end && String(e.attendanceMode || '').toUpperCase() !== 'EXEMPT'
      && !e.allowTrackingWithoutShift && !leaveIds.has(e.id)) out.push({ ...base, kind: 'late', text: `Quá ${vnTime(day + T.admissionEnd)} chưa vào ca` });
    if (out[out.length - 1]?.id === e.id) continue; // one line per person: the most urgent reason
    if (inShift(e) && !(Number(e.checkinCountToday) > 0)) {
      const start = ms(e.shift?.startTime);
      if (Number.isFinite(start) && now - start >= 2 * 3600000) out.push({ ...base, kind: 'nocheckin', text: `Vào ca ${minutes((now - start) / 1000)}, chưa check-in` });
    }
  }
  const rank: Record<AttentionKind, number> = { lost: 0, stale: 1, late: 2, nocheckin: 3 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.name.localeCompare(b.name, 'vi'));
}

export type TeamFilter = 'all' | 'working' | 'attention' | 'none' | 'ended' | `g:${TeamGroup}`;
export function filterTeam<E extends TeamEmployee>(list: E[], filter: TeamFilter, attention: Attention[] = []): E[] {
  if (filter === 'all') return list;
  if (filter === 'working') return list.filter(inShift);
  if (filter === 'attention') { const ids = new Set(attention.map(a => a.id)); return list.filter(e => ids.has(e.id)); }
  if (filter === 'none' || filter === 'ended') return list.filter(e => teamGroup(e) === filter);
  const g = filter.slice(2) as TeamGroup;
  return list.filter(e => teamGroup(e) === g);
}

export const unitLabel = (e: TeamEmployee) => `${e.department || 'Chưa gán phòng'}${e.team ? ` • ${e.team}` : ''}`;
export interface TeamUnit<E extends TeamEmployee = TeamEmployee> { key: string; label: string; working: number; total: number; people: E[] }
/** Group by phòng • đội (alphabetical, Vietnamese order); people inside: needing attention first, then by name. */
export function groupByUnit<E extends TeamEmployee>(list: E[], attention: Attention[] = []): TeamUnit<E>[] {
  const flagged = new Set(attention.map(a => a.id));
  const map = new Map<string, TeamUnit<E>>();
  for (const e of list) {
    const key = unitLabel(e);
    const u = map.get(key) || { key, label: key, working: 0, total: 0, people: [] };
    u.people.push(e); u.total++; if (inShift(e)) u.working++;
    map.set(key, u);
  }
  const units = [...map.values()].sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  for (const u of units) u.people.sort((a, b) => Number(flagged.has(b.id)) - Number(flagged.has(a.id)) || nameOf(a).localeCompare(nameOf(b), 'vi'));
  return units;
}

/** Hướng B (04/11/2026): three collapsible groups under "N người cần gọi". */
export type TeamSection = 'working' | 'none' | 'ended';
export const SECTION_ORDER: TeamSection[] = ['working', 'none', 'ended'];
export const SECTION_LABEL: Record<TeamSection, string> = { working: 'Đang làm', none: 'Chưa vào ca', ended: 'Đã về' };
const SIGNAL_RANK: Record<TeamGroup, number> = { lost: 0, stale: 1, hidden: 2, live: 3, ended: 4, none: 5 };
/** In a shift → Đang làm (weak signal first); shift ended → Đã về; else Chưa vào ca. Names in Vietnamese order. */
export function teamSections<E extends TeamEmployee>(list: E[]): Record<TeamSection, E[]> {
  const out: Record<TeamSection, E[]> = { working: [], none: [], ended: [] };
  for (const e of list) out[inShift(e) ? 'working' : teamGroup(e) === 'ended' ? 'ended' : 'none'].push(e);
  const byName = (a: E, b: E) => nameOf(a).localeCompare(nameOf(b), 'vi');
  out.working.sort((a, b) => SIGNAL_RANK[teamGroup(a)] - SIGNAL_RANK[teamGroup(b)] || byName(a, b));
  out.none.sort(byName); out.ended.sort(byName);
  return out;
}

/** One line under the name: "Vào 07:42 · 3 check-in · GPS 1 phút trước". */
export function cardLine(e: TeamEmployee): string {
  const start = ms(e.shift?.startTime), end = ms(e.shift?.endTime);
  const parts: string[] = [];
  const g = teamGroup(e);
  if (Number.isFinite(start)) parts.push(`Vào ${vnTime(start)}`);
  else if (!inShift(e)) parts.push('Chưa vào ca');
  if (Number.isFinite(end)) parts.push(`Kết thúc ${vnTime(end)}`);
  parts.push(`${Number(e.checkinCountToday) || 0} check-in`);
  if (g !== 'hidden' && inShift(e) && e.secondsSinceLastGps != null) parts.push(e.secondsSinceLastGps < 60 ? 'GPS vừa xong' : `GPS ${minutes(e.secondsSinceLastGps)} trước`);
  return parts.join(' · ');
}

/** Minutes since the shift started (until it ended, or now). */
export function workedText(e: TeamEmployee, now = Date.now()): string {
  const start = ms(e.shift?.startTime);
  if (!Number.isFinite(start)) return '—';
  const end = ms(e.shift?.endTime);
  return minutes(((Number.isFinite(end) ? end : now) - start) / 1000);
}

/** Phone for tel:/Zalo: digits only, Vietnamese +84 → 0. */
export function dialable(phone?: string | null): string | null {
  const d = String(phone || '').replace(/[^\d+]/g, '').replace(/^\+?84/, '0').replace(/\+/g, '');
  return d.length >= 8 ? d : null;
}

/** Monday of this VN week as YYYY-MM-DD, and today, for /admin/timesheet-range. */
export function weekRange(now = Date.now()) {
  const today = privacyDay(now), dow = (new Date(today + 25200000).getUTCDay() + 6) % 7;
  return { startDate: vnDate(today - dow * 86400000), endDate: vnDate(today) };
}
/** Days of the week with a real shift start, from timesheet-range `details` rows of one person. */
export function startsFromTimesheet(details: any[], userId: string): number[] {
  return (details || []).filter(d => d?.userId === userId && d.checkinTime && d.checkinTime !== '-' && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map(d => Date.parse(`${d.date}T${/^\d{2}:\d{2}$/.test(d.checkinTime) ? d.checkinTime : '08:00'}:00+07:00`));
}
