/**
 * B239 live dot: turns GPS points that arrive every few seconds into a position for every animation frame.
 * The dot is drawn one beat late: it glides from the point it has reached to the next point already received, taking as long
 * as the gap between the two arrivals. It never guesses ahead, so it never overshoots and snaps back.
 * Standing still pins the dot, impossible jumps are dropped, and a real far move after lost signal is run, not teleported.
 * No DOM here: the map layer calls push() for each point and frame() on every requestAnimationFrame.
 */
export type LivePoint = { lat: number; lng: number; t: number; accuracy?: number | null; speed?: number | null; heading?: number | null };
export type LiveFrame = {
  lat: number; lng: number; heading: number; accuracy: number;
  speedKmh: number;             // rounded; 0 while standing or lost
  standingSince: number | null; // device time the person stopped
  lost: boolean;                // nothing received for more than a minute
  lastT: number;                // device time of the newest accepted point
  shownT: number;               // device time of the point the dot has reached (history may be drawn up to here)
  trail: [number, number][];    // [lng, lat] the dot has passed while this page was open
  bridges: [number, number][][]; // dashed joins across lost-signal gaps
};

const MAX_SPEED = 160 / 3.6;   // m/s: faster than this between two points is a GPS jump
const POOR_ACCURACY = 50;      // m
const LOST_MS = 60000;
const STILL_SPEED = 1;         // m/s
const RESUME_SPEED = 1.5;      // m/s: above STILL_SPEED so the state does not flicker
const STILL_RADIUS_MIN = 10;   // m: a phone reporting ±3 m still wanders a few metres
const DRAW_SPEED_MAX = 500;    // m/s: catch-up after a gap or a late batch, at most ~8 m per frame at 60 fps
const TRAIL_MAX = 2000;

type Fix = { lat: number; lng: number; t: number; acc: number; raw: number; heading: number | null };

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

/** lostMs: silence after which the dot is shown as lost (the demo page shortens it so a short video can show it). */
export function createLiveMotion(lostMs = LOST_MS) {
  let last: Fix | null = null;   // newest accepted point
  let lastWall = 0;              // when it arrived
  let pos: { lat: number; lng: number } | null = null;
  let segment: { from: { lat: number; lng: number }; to: Fix; start: number; duration: number } | null = null;
  const queue: (Fix & { interval: number; bridge: boolean })[] = [];
  let heading = 0, headingTarget = 0, speed = 0, accuracy = 0, shownT = 0, frameWall = 0;
  let standing: { anchor: Fix; since: number } | null = null;
  let slowRun = 0, slowSince = 0, awayRun = 0;
  const trail: [number, number][] = [];
  const bridges: [number, number][][] = [];

  /** Returns false when the point is ignored (old, duplicate, or an impossible jump). */
  function push(point: LivePoint, wall: number): boolean {
    if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || !Number.isFinite(point.t)) return false;
    const acc = Number.isFinite(point.accuracy) && (point.accuracy as number) > 0 ? (point.accuracy as number) : 20;
    const fixHeading = Number.isFinite(point.heading) ? (point.heading as number) : null;
    if (!last) {
      last = { lat: point.lat, lng: point.lng, t: point.t, acc, raw: 0, heading: fixHeading };
      lastWall = wall; pos = { lat: point.lat, lng: point.lng }; accuracy = acc; shownT = point.t;
      heading = headingTarget = fixHeading ?? 0;
      // A first point that is already slow counts towards standing, so a parked person is not shown as moving for long.
      if (Number.isFinite(point.speed) && (point.speed as number) < STILL_SPEED) { slowRun = 1; slowSince = point.t; }
      trail.push([point.lng, point.lat]);
      return true;
    }
    if (point.t <= last.t) return false; // the history line already has it
    const seconds = (point.t - last.t) / 1000, moved = metersBetween(last, point);
    if (moved / seconds > MAX_SPEED) return false;
    if (acc > POOR_ACCURACY && moved > POOR_ACCURACY && seconds * 1000 < lostMs) return false; // a vague fix far away
    const raw = Number.isFinite(point.speed) && (point.speed as number) >= 0 ? (point.speed as number) : moved / seconds;
    const fix: Fix = { lat: point.lat, lng: point.lng, t: point.t, acc, raw, heading: fixHeading };
    const gapMs = point.t - last.t;

    if (standing) {
      const radius = Math.max(standing.anchor.acc, STILL_RADIUS_MIN), away = metersBetween(standing.anchor, fix);
      const leaving = away > radius || raw > RESUME_SPEED;
      awayRun = leaving ? awayRun + 1 : 0;
      // One stray point does not unpin the dot; two in a row, or one clearly outside, does.
      if (!(awayRun >= 2 || away > 2 * radius || raw > 2 * RESUME_SPEED)) { last = fix; lastWall = wall; return true; }
      standing = null; awayRun = 0; slowRun = 0;
    } else {
      const slow = raw < STILL_SPEED && moved <= Math.max(last.acc, STILL_RADIUS_MIN);
      if (slow && slowRun === 0) slowSince = fix.t;
      slowRun = slow ? slowRun + 1 : 0;
      if (slowRun >= 2) {
        // The dot rests on the first slow point (it is already heading there); later points are only noise around it.
        standing = { anchor: last, since: slowSince };
        awayRun = 0; last = fix; lastWall = wall;
        return true;
      }
    }
    queue.push({ ...fix, interval: clamp(wall - lastWall, 250, 4000), bridge: gapMs > lostMs && moved > 30 });
    last = fix; lastWall = wall;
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
        if (next.bridge) { bridges.push([[pos.lng, pos.lat], [next.lng, next.lat]]); if (bridges.length > 50) bridges.shift(); }
      }
      const progress = (wall - segment.start) / segment.duration;
      if (progress < 1) {
        pos = { lat: segment.from.lat + (segment.to.lat - segment.from.lat) * progress, lng: segment.from.lng + (segment.to.lng - segment.from.lng) * progress };
        break;
      }
      pos = { lat: segment.to.lat, lng: segment.to.lng };
      shownT = segment.to.t;
      trail.push([pos.lng, pos.lat]); if (trail.length > TRAIL_MAX) trail.shift();
      carry = segment.start + segment.duration;
      segment = null;
    }
    const turn = ((headingTarget - heading + 540) % 360) - 180; // shortest way round
    heading = (heading + turn * Math.min(1, elapsed / 250) + 360) % 360;
    const lost = wall - lastWall > lostMs;
    const still = standing !== null && !segment && queue.length === 0;
    if (still) speed = 0;
    return {
      lat: pos.lat, lng: pos.lng, heading, accuracy,
      speedKmh: still || lost ? 0 : Math.round(speed * 3.6),
      standingSince: still ? standing!.since : null,
      lost, lastT: last.t, shownT, trail, bridges,
    };
  }

  return { push, frame };
}

export type LiveMotion = ReturnType<typeof createLiveMotion>;
