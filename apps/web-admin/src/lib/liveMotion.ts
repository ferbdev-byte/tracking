/**
 * B239 live dot: turns GPS points that arrive every few seconds into a position for every animation frame.
 * The dot is drawn one beat late: it glides from the point it has reached to the next point already received, taking as long
 * as the gap between the two arrivals. It never guesses ahead, so it never overshoots and snaps back.
 * Standing still pins the dot, impossible jumps are dropped, and a real far move after lost signal is run, not teleported.
 * Only the dot is drawn: no trail behind it and no line across a lost-signal gap (owner's decision, 25/12).
 * No DOM here: the map layer calls push() for each point and frame() on every requestAnimationFrame.
 */
export type LivePoint = { lat: number; lng: number; t: number; accuracy?: number | null; speed?: number | null; heading?: number | null };
export type LiveFrame = {
  lat: number; lng: number; heading: number; accuracy: number;
  speedKmh: number;             // rounded; 0 while standing or lost
  standingSince: number | null; // device time the person stopped
  lost: boolean;                // nothing received for more than a minute (5 minutes while standing, B251)
  lastT: number;                // device time of the newest accepted point
  shownT: number;               // device time of the point the dot has reached
};

const MAX_SPEED = 160 / 3.6;   // m/s: faster than this between two points is a GPS jump
const POOR_ACCURACY = 50;      // m
export const LOST_MS = 60000;
// B251: a still phone sends one point every 2.5 min (app GPS_STILL_TASK), so a standing person is lost only after two of them
// are missed, as the server's 5 minutes. Silence while moving stays lost after LOST_MS.
export const STILL_LOST_MS = 300000;
const STILL_SPEED = 1;         // m/s
const RESUME_SPEED = 1.5;      // m/s: above STILL_SPEED so the state does not flicker
const STILL_RADIUS_MIN = 10;   // m: a phone reporting ±3 m still wanders a few metres
const DRAW_SPEED_MAX = 500;    // m/s: catch-up after a gap or a late batch, at most ~8 m per frame at 60 fps
const GLIDE_MAX = 6000;        // ms: longest glide between two arrivals; covers the dashboard's 5 s rhythm without a pause

export type Fix = { lat: number; lng: number; t: number; acc: number; raw: number; heading: number | null };
/**
 * pinned: the person is standing, so this point does not move the dot and adds no distance.
 * reanchored: the point before it was a wrong place, so the way from there to here was never travelled.
 */
export type Accepted = { fix: Fix; pinned: boolean; standingSince: number | null; gapMs: number; moved: number; reanchored?: boolean };

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180, dLng = (b.lng - a.lng) * rad;
  const y = Math.sin(dLng) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dLng);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * One rule for the live dot and for the day's figures (liveMetrics): which points count and when a person is standing.
 * Feed points in time order; null means the point is ignored (old, duplicate, junk, or an impossible jump).
 */
export function createLiveFilter(lostMs = LOST_MS) {
  let last: Fix | null = null;
  let standing: { anchor: Fix; since: number } | null = null;
  let slowRun = 0, slowSince = 0, awayRun = 0;
  let jump: { lat: number; lng: number; t: number } | null = null; // the last accurate point dropped as an impossible jump

  return function accept(point: LivePoint): Accepted | null {
    if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || !Number.isFinite(point.t)) return null;
    const acc = Number.isFinite(point.accuracy) && (point.accuracy as number) > 0 ? (point.accuracy as number) : 20;
    const fixHeading = Number.isFinite(point.heading) ? (point.heading as number) : null;
    if (!last) {
      last = { lat: point.lat, lng: point.lng, t: point.t, acc, raw: 0, heading: fixHeading };
      // A first point that is already slow counts towards standing, so a parked person is not shown as moving for long.
      if (Number.isFinite(point.speed) && (point.speed as number) < STILL_SPEED) { slowRun = 1; slowSince = point.t; }
      return { fix: last, pinned: false, standingSince: null, gapMs: 0, moved: 0 };
    }
    if (point.t <= last.t) return null; // already have it
    const seconds = (point.t - last.t) / 1000, moved = metersBetween(last, point);
    let reanchored = false;
    if (moved / seconds > MAX_SPEED) {
      // One wild point is a GPS jump and is dropped. Two accurate ones in a row that agree with each other mean the point
      // before them was the wrong one (a coarse first fix far off): the person is here, at the cost of one point.
      const accurate = acc <= POOR_ACCURACY;
      const agrees = accurate && jump !== null && point.t > jump.t && metersBetween(jump, point) / ((point.t - jump.t) / 1000) <= MAX_SPEED;
      if (!agrees) {
        if (accurate) jump = { lat: point.lat, lng: point.lng, t: point.t };
        return null;
      }
      reanchored = true; standing = null; slowRun = 0; awayRun = 0;
    }
    jump = null;
    if (acc > POOR_ACCURACY && moved > POOR_ACCURACY && seconds * 1000 < lostMs) return null; // a vague fix far away
    const raw = Number.isFinite(point.speed) && (point.speed as number) >= 0 ? (point.speed as number) : reanchored ? 0 : moved / seconds;
    const fix: Fix = { lat: point.lat, lng: point.lng, t: point.t, acc, raw, heading: fixHeading };
    const gapMs = point.t - last.t;

    if (standing) {
      const radius = Math.max(standing.anchor.acc, STILL_RADIUS_MIN), away = metersBetween(standing.anchor, fix);
      const leaving = away > radius || raw > RESUME_SPEED;
      awayRun = leaving ? awayRun + 1 : 0;
      // One stray point does not unpin the dot; two in a row, or one clearly outside, does.
      if (!(awayRun >= 2 || away > 2 * radius || raw > 2 * RESUME_SPEED)) { last = fix; return { fix, pinned: true, standingSince: standing.since, gapMs, moved }; }
      standing = null; awayRun = 0; slowRun = 0;
    } else {
      const slow = raw < STILL_SPEED && moved <= Math.max(last.acc, STILL_RADIUS_MIN);
      if (slow && slowRun === 0) slowSince = fix.t;
      slowRun = slow ? slowRun + 1 : 0;
      if (slowRun >= 2) {
        // The dot rests on the first slow point (it is already heading there); later points are only noise around it.
        standing = { anchor: last, since: slowSince };
        awayRun = 0; last = fix;
        return { fix, pinned: true, standingSince: slowSince, gapMs, moved };
      }
    }
    last = fix;
    return { fix, pinned: false, standingSince: null, gapMs, moved, reanchored };
  };
}

/**
 * lostMs: silence after which the dot is shown as lost. timeScale: how many times faster than real time the points are
 * replayed (demo pages only); the silence is counted in replayed time, the points keep their real device times.
 */
export function createLiveMotion(lostMs = LOST_MS, timeScale = 1) {
  const accept = createLiveFilter(lostMs);
  let last: Fix | null = null;   // newest accepted point
  let lastWall = 0;              // when it arrived
  let pos: { lat: number; lng: number } | null = null;
  let segment: { from: { lat: number; lng: number }; to: Fix; start: number; duration: number } | null = null;
  const queue: (Fix & { interval: number; bridge: boolean })[] = [];
  let heading = 0, headingTarget = 0, speed = 0, accuracy = 0, shownT = 0, frameWall = 0;
  let standingSince: number | null = null;

  /** Returns false when the point is ignored (old, duplicate, or an impossible jump). */
  function push(point: LivePoint, wall: number): boolean {
    const got = accept(point);
    if (!got) {
      // A newer point that is dropped (a GPS jump, a vague fix indoors) still shows the phone is answering: not lost signal.
      if (last && Number.isFinite(point.t) && point.t > last.t) lastWall = wall;
      return false;
    }
    const { fix } = got;
    if (!last) {
      pos = { lat: fix.lat, lng: fix.lng }; accuracy = fix.acc; shownT = fix.t;
      heading = headingTarget = fix.heading ?? 0;
    } else if (!got.pinned) {
      queue.push({ ...fix, interval: clamp(wall - lastWall, 250, GLIDE_MAX), bridge: !!got.reanchored || (got.gapMs > lostMs && got.moved > 30) });
    }
    last = fix; lastWall = wall; standingSince = got.standingSince;
    return true;
  }

  function frame(wall: number): LiveFrame | null {
    if (!pos || !last) return null;
    const elapsed = frameWall ? wall - frameWall : 0;
    frameWall = wall;
    let carry: number | null = null; // a segment that ends inside this frame hands its end time to the next one
    for (;;) {
      if (!segment) {
        const next = queue.shift();
        if (!next) break;
        const distance = metersBetween(pos, next);
        // A backlog (points that arrived together) is replayed in order, faster; a lost-signal gap is run in about a second.
        const wanted = next.bridge ? 1000 : next.interval / (queue.length + 1);
        const duration = Math.max(wanted, (distance / DRAW_SPEED_MAX) * 1000);
        segment = { from: { ...pos }, to: next, start: carry ?? wall, duration };
        // Light smoothing: jitter is damped, a real change of speed is followed at once.
        speed = Math.abs(next.raw - speed) > 1.5 ? next.raw : speed + 0.6 * (next.raw - speed);
        accuracy = next.acc;
        if (next.heading !== null && next.raw > STILL_SPEED) headingTarget = next.heading;
        else if (distance > 3) headingTarget = bearing(pos, next);
      }
      const progress = (wall - segment.start) / segment.duration;
      if (progress < 1) {
        pos = { lat: segment.from.lat + (segment.to.lat - segment.from.lat) * progress, lng: segment.from.lng + (segment.to.lng - segment.from.lng) * progress };
        break;
      }
      pos = { lat: segment.to.lat, lng: segment.to.lng };
      shownT = segment.to.t;
      carry = segment.start + segment.duration;
      segment = null;
    }
    const turn = ((headingTarget - heading + 540) % 360) - 180; // shortest way round
    heading = (heading + turn * Math.min(1, elapsed / 250) + 360) % 360;
    const still = standingSince !== null && !segment && queue.length === 0;
    if (still) speed = 0;
    // Standing as liveStateOf reads it (pinned, or no speed): the same rule as the card (liveMetrics.stateNow).
    const standing = still || Math.round(speed * 3.6) <= 0;
    const lost = wall - lastWall > (standing ? Math.max(lostMs, STILL_LOST_MS) : lostMs) / timeScale;
    return {
      lat: pos.lat, lng: pos.lng, heading, accuracy,
      speedKmh: still || lost ? 0 : Math.round(speed * 3.6),
      standingSince: still ? standingSince : null,
      lost, lastT: last.t, shownT,
    };
  }

  return { push, frame };
}

export type LiveMotion = ReturnType<typeof createLiveMotion>;

/**
 * Whether the route map draws the day's recorded line. While a person is watched live only the dot is shown; the line
 * comes back when the viewer reviews the route ("Xem lại") and goes away again on "Về trực tiếp".
 */
export function showRecordedLine(isLive: boolean, reviewing: boolean): boolean {
  return !isLive || reviewing;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export type LiveState = 'moving' | 'standing' | 'lost';

/** What a person is doing: one rule for the words next to the dot and for the day's figures (liveMetrics). */
export function liveStateOf(status: { lost: boolean; standingSince: number | null; speedKmh: number }): LiveState {
  if (status.lost) return 'lost';
  return status.standingSince !== null || status.speedKmh <= 0 ? 'standing' : 'moving';
}

/** The words next to a live dot, the same on the employee page and on the dashboard. */
export function liveStatusText(status: { lost: boolean; standingSince: number | null; speedKmh: number; lastT: number }): string {
  const state = liveStateOf(status);
  if (state === 'lost') return `Mất tín hiệu lúc ${clock(status.lastT)}`;
  if (state === 'moving') return `Đang đi · ${status.speedKmh} km/h`;
  return status.standingSince !== null ? `Dừng từ ${clock(status.standingSince)}` : 'Đứng yên';
}

// Tracking statuses with a GPS point in the last 5 minutes (lib/trackingStatusUtils).
const TRACKING_ALIVE = ['LIVE', 'RECENT', 'OVERTIME', 'BACKGROUND'];

/**
 * State and words under a dot on the team map. `frame` is null when the dot has no engine (a position without a usable time).
 * Silence alone is not lost signal while tracking is still alive: a still phone sends nothing, and an older API or app
 * never answers "someone is watching". Such a person is standing, under the label the dashboard showed before the live dot.
 */
export function teamDotStatus(
  frame: { lost: boolean; standingSince: number | null; speedKmh: number; lastT: number } | null,
  tracking: { status?: string; label?: string },
): { state: LiveState; text: string } {
  const alive = !!tracking.status && TRACKING_ALIVE.includes(tracking.status);
  if (!frame) return { state: alive ? 'standing' : 'lost', text: tracking.label || 'Mất kết nối' };
  const state = liveStateOf(frame);
  if (state === 'lost' && alive) return { state: 'standing', text: tracking.label || 'Đứng yên' };
  // The app still reports in but has had no GPS for over 5 minutes (location switched off, no fix indoors): lost signal,
  // under the label that says so. Counting it as standing would never show such a person as lost.
  if (state === 'lost' && tracking.status === 'GPS_STALE_HEARTBEAT_RECENT' && tracking.label) return { state, text: tracking.label };
  return { state, text: liveStatusText(frame) };
}
