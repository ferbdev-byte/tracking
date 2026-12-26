/**
 * Hôm nay (owner 04/11/2026, ideas 1–4): pure helpers for the shift ring, the contextual action and reminder,
 * the day timeline, the mini route and the week strip. Every input is already on the phone (AsyncStorage + SQLite).
 */
import { privacyDay, SHIFT_HOURS, SHIFT_TIMES as T } from '../services/ShiftPrivacy';

const pad = (n: number) => String(n).padStart(2, '0');
/** HH:MM Vietnam time (UTC+7), independent of the phone's Intl data. */
export const vnTime = (ms: number) => { const v = new Date(ms + 25200000); return `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`; };
const duration = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
};
const ACTIVE = ['ACTIVE', 'ON_BREAK', 'OVERTIME'];

/* ---------- 1. Shift ring ---------- */
export interface RingModel {
  /** Percent of the ring (07:30 → 17:30, or 22:00 with overtime) covered by the worked span. */
  from: number; to: number;
  lunchFrom: number; lunchTo: number;
  /** Centre line under the elapsed time: what is left, or why the ring is empty. */
  caption: string;
  endLabel: string;
}
export function ringModel(status: string, now: number, overtime: boolean, shiftStart?: number | null, exempt = false): RingModel {
  const day = privacyDay(now), end = overtime ? T.overtimeEnd : T.end, span = end - T.start;
  const at = (offset: number) => Math.max(0, Math.min(100, Math.round(((offset - T.start) / span) * 1000) / 10));
  const nowOff = now - day;
  const lunchFrom = at(T.lunch), lunchTo = at(T.afternoon), endLabel = overtime ? SHIFT_HOURS.overtimeEnd : SHIFT_HOURS.end;
  if (!ACTIVE.includes(status)) {
    const caption = status === 'ENDED' ? 'Ca đã kết thúc'
      : exempt ? 'Chưa vào ca' // B179: no admission deadline for someone exempt from attendance
      : nowOff < T.start ? `Vào ca từ ${SHIFT_HOURS.admission.split('–')[0]}`
      : nowOff < T.admissionEnd ? `Vào ca tới ${SHIFT_HOURS.admission.split('–')[1]}` : 'Chưa vào ca';
    return { from: 0, to: status === 'ENDED' ? 100 : 0, lunchFrom, lunchTo, caption, endLabel };
  }
  const from = shiftStart ? at(shiftStart - day) : 0, to = Math.max(from, at(nowOff));
  const left = day + end - now;
  return { from, to, lunchFrom, lunchTo, endLabel, caption: left > 0 ? `còn ${duration(left)}` : `đã tới ${endLabel}` };
}

/* ---------- 2. Contextual action + reminder ---------- */
export type HomeAction = 'start' | 'checkin' | 'resume' | 'history' | 'none';
export function homeAction(status: string, canStart: boolean): HomeAction {
  if (status === 'ACTIVE' || status === 'OVERTIME') return 'checkin';
  if (status === 'ON_BREAK') return 'resume';
  if (status === 'ENDED') return 'history';
  return canStart ? 'start' : 'none';
}
export interface Nudge { tone: 'info' | 'warn'; text: string }
/** One line under the main button that changes with the clock. `reportDue` = today's report not sent yet. */
export function homeNudge(status: string, now: number, opts: { canStart?: boolean; reportDue?: boolean; exempt?: boolean } = {}): Nudge | null {
  const off = now - privacyDay(now), mins = (ms: number) => Math.max(1, Math.ceil(ms / 60000));
  if (status === 'ACTIVE') {
    if (off >= T.lunch - 15 * 60000 && off < T.lunch) return { tone: 'info', text: `${SHIFT_HOURS.lunch.split('–')[0]} nghỉ trưa · GPS tạm dừng tới ${SHIFT_HOURS.afternoonStart}` };
    if (off >= T.lunch && off < T.afternoon) return { tone: 'info', text: `Đang nghỉ trưa · GPS ghi lại từ ${SHIFT_HOURS.afternoonStart}` };
    if (opts.reportDue && off >= T.end - 60 * 60000 && off < T.end) return { tone: 'warn', text: `Nhớ gửi báo cáo ngày trước ${SHIFT_HOURS.end}` };
    if (off >= T.overtimeOpen && off < T.end) return { tone: 'warn', text: `Cần làm thêm? Đăng ký tăng ca trước ${SHIFT_HOURS.end} (còn ${mins(T.end - off)} phút)` };
    return null;
  }
  if (status === 'OVERTIME') return off >= T.overtimeEnd - 30 * 60000 && off < T.overtimeEnd
    ? { tone: 'warn', text: `Tăng ca tự kết thúc lúc ${SHIFT_HOURS.overtimeEnd} (còn ${mins(T.overtimeEnd - off)} phút)` }
    : { tone: 'info', text: `Đang tăng ca · GPS ghi tới ${SHIFT_HOURS.overtimeEnd}` };
  if (status === 'ON_BREAK') return { tone: 'info', text: 'Đang tạm rời ca · GPS dừng cho tới khi bạn quay lại' };
  if (status === 'ENDED') return opts.reportDue ? { tone: 'warn', text: 'Báo cáo ngày chưa gửi' } : null;
  if (opts.exempt) return null; // B179: exempt from attendance (User.attendanceMode EXEMPT), so no reminder to start a shift
  if (opts.canStart && off >= T.start && off < T.admissionEnd) return { tone: 'warn', text: `Khung vào ca mở tới ${SHIFT_HOURS.admission.split('–')[1]} · còn ${mins(T.admissionEnd - off)} phút` };
  if (off < T.start) return { tone: 'info', text: `Khung vào ca mở lúc ${SHIFT_HOURS.admission.split('–')[0]}` };
  return null;
}

/* ---------- 3. Today timeline ---------- */
export type TimelineKind = 'start' | 'break' | 'resume' | 'checkin' | 'overtime' | 'end';
export interface TimelineItem { at: number; kind: TimelineKind; title: string; sub?: string }
export interface TimelineInput {
  starts?: number[]; ends?: number[];
  breaks?: { startTime: string; endTime?: string | null }[];
  checkins?: { deviceTime: string; synced?: number | boolean | null; type?: string | null; locationUnavailable?: number | boolean | null }[];
  overtimeStart?: number | null;
}
export function buildTimeline(input: TimelineInput, now = Date.now()): TimelineItem[] {
  const day = privacyDay(now), next = day + 86400000;
  const today = (ms: number) => Number.isFinite(ms) && ms >= day && ms < next;
  const items: TimelineItem[] = [];
  for (const at of input.starts || []) if (today(at)) items.push({ at, kind: 'start', title: 'Vào ca' });
  for (const b of input.breaks || []) {
    const from = Date.parse(b.startTime), to = b.endTime ? Date.parse(b.endTime) : NaN;
    if (!today(from)) continue;
    items.push({ at: from, kind: 'break', title: 'Tạm rời ca', sub: Number.isFinite(to) ? duration(to - from) : `đang tạm rời · ${duration(now - from)}` });
    if (today(to)) items.push({ at: to, kind: 'resume', title: 'Quay lại ca' });
  }
  for (const c of input.checkins || []) {
    const at = Date.parse(c.deviceTime);
    if (!today(at)) continue;
    const sent = !!Number(c.synced);
    const where = Number(c.locationUnavailable) ? 'không kèm GPS' : 'kèm GPS';
    items.push({ at, kind: 'checkin', title: c.type === 'OVERTIME' ? 'Check-in tăng ca' : 'Check-in ảnh', sub: `${where} · ${sent ? 'đã gửi' : 'chờ gửi'}` });
  }
  if (input.overtimeStart != null && today(input.overtimeStart)) items.push({ at: input.overtimeStart, kind: 'overtime', title: 'Bắt đầu tăng ca', sub: `GPS tới ${SHIFT_HOURS.overtimeEnd}` });
  for (const at of input.ends || []) if (today(at)) items.push({ at, kind: 'end', title: 'Kết thúc ca' });
  return items.sort((a, b) => a.at - b.at);
}

/** Đề xuất B240f vòng 2 (C4): the day's report written from what the phone already knows (the shift, the check-ins, the
 *  tasks finished today with their photos), so the person only taps Gửi. */
export function composeDayReport(items: TimelineItem[], done: { name?: string | null; photoCount?: number | null }[]): string {
  const start = items.find(i => i.kind === 'start'), end = [...items].reverse().find(i => i.kind === 'end');
  const checkins = items.filter(i => i.kind === 'checkin').length;
  const lines: string[] = [];
  if (start) lines.push(`Ca làm: ${vnTime(start.at)}${end && end.at > start.at ? ` – ${vnTime(end.at)}` : ''}.`);
  if (checkins) lines.push(`Check-in có ảnh: ${checkins} lần.`);
  lines.push(done.length ? `Việc đã xong (${done.length}):` : 'Hôm nay chưa có việc nào báo xong.');
  for (const t of done) lines.push(`- ${t.name || 'Việc được giao'}${t.photoCount ? ` (${t.photoCount} ảnh)` : ''}`);
  return lines.join('\n');
}

/* ---------- 4a. Mini route ---------- */
export interface RoutePoint { latitude: number; longitude: number; accuracy?: number | null; deviceTime?: string }
export interface RouteModel { km: number; count: number; path: string; start?: { x: number; y: number }; end?: { x: number; y: number }; marks: { x: number; y: number }[] }
const R = 6371000;
export function meters(a: RoutePoint, b: RoutePoint) {
  const rad = Math.PI / 180, dLat = (b.latitude - a.latitude) * rad, dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/**
 * Distance and an SVG path for today's points. Points worse than 50 m accuracy are dropped; the anchor only moves
 * after 15 m (GPS jitter while standing still is not distance) and a step faster than 150 km/h is treated as a jump.
 */
export function routeModel(points: RoutePoint[], width: number, height: number, marks: RoutePoint[] = [], inset = 6): RouteModel {
  const good = points.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && !(Math.abs(p.latitude) < 1e-6 && Math.abs(p.longitude) < 1e-6) && (p.accuracy == null || p.accuracy <= 50));
  const kept: RoutePoint[] = [];
  let total = 0;
  for (const p of good) {
    const last = kept[kept.length - 1];
    if (!last) { kept.push(p); continue; }
    const d = meters(last, p);
    if (d < 15) continue;
    const dt = (Date.parse(p.deviceTime || '') - Date.parse(last.deviceTime || '')) / 1000;
    if (Number.isFinite(dt) && dt > 0 && d / dt > 41.7) continue;
    total += d; kept.push(p);
  }
  const model: RouteModel = { km: Math.round(total / 100) / 10, count: kept.length, path: '', marks: [] };
  if (kept.length < 2) return model;
  const lat0 = kept.reduce((s, p) => s + p.latitude, 0) / kept.length, k = Math.cos((lat0 * Math.PI) / 180);
  const xs = kept.map(p => p.longitude * k), ys = kept.map(p => -p.latitude);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1e-9), spanY = Math.max(maxY - minY, 1e-9);
  const scale = Math.min((width - 2 * inset) / spanX, (height - 2 * inset) / spanY);
  const offX = (width - spanX * scale) / 2, offY = (height - spanY * scale) / 2;
  const project = (p: RoutePoint) => ({ x: Math.round((offX + (p.longitude * k - minX) * scale) * 10) / 10, y: Math.round((offY + (-p.latitude - minY) * scale) * 10) / 10 });
  const step = Math.max(1, Math.ceil(kept.length / 150));
  const drawn = kept.filter((_, i) => i % step === 0 || i === kept.length - 1).map(project);
  model.path = drawn.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
  model.start = drawn[0]; model.end = drawn[drawn.length - 1];
  model.marks = marks.filter(m => Number.isFinite(m.latitude) && Number.isFinite(m.longitude) && (m.latitude || m.longitude)).map(project)
    .filter(m => m.x >= 0 && m.x <= width && m.y >= 0 && m.y <= height);
  return model;
}

/* ---------- 4b. Week strip (Mon–Sat, VN days) ---------- */
export type DayState = 'worked' | 'live' | 'today' | 'missed' | 'future';
export interface WeekDay { label: string; date: number; state: DayState }
const LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export function weekModel(starts: number[], now: number, status: string): { days: WeekDay[]; worked: number; elapsed: number } {
  const today = privacyDay(now), dow = (new Date(today + 25200000).getUTCDay() + 6) % 7; // 0 = Monday … 6 = Sunday
  const monday = today - dow * 86400000;
  const startDays = new Set(starts.filter(Number.isFinite).map(ms => privacyDay(ms)));
  const days = LABELS.map((label, i) => {
    const date = monday + i * 86400000;
    const state: DayState = date > today ? 'future'
      : date === today ? (ACTIVE.includes(status) ? 'live' : startDays.has(date) ? 'worked' : 'today')
      : startDays.has(date) ? 'worked' : 'missed';
    return { label, date, state };
  });
  return { days, worked: days.filter(d => d.state === 'worked' || d.state === 'live').length, elapsed: days.filter(d => d.state !== 'future').length };
}
