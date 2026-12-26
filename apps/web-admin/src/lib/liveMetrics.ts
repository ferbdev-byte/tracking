import { Accepted, createLiveFilter, liveStateOf, LivePoint, LiveState, LOST_MS, STILL_LOST_MS } from './liveMotion';

/**
 * B239 figures for one person's day, worked out from the raw GPS points with the same rule as the live dot
 * (createLiveFilter): GPS jumps are dropped and wandering while standing adds no distance.
 * moving + standing + lost always add up to the time between the first and the last point.
 */
export type DayState = LiveState;
export type DaySpan = { state: DayState; from: number; to: number };
export type DayStop = { from: number; ms: number; lat: number; lng: number };
export type DayMetrics = {
  km: number;
  movingMs: number; standingMs: number; lostMs: number;
  spans: DaySpan[];            // the day as coloured stretches, in time order
  stops: DayStop[];            // standing for LONG_STOP_MS or longer
  avgMovingKmh: number; maxKmh: number;
  firstT: number | null; lastT: number | null;
  state: DayState | null;      // what the person was doing at the last point
};

export const LONG_STOP_MS = 3 * 60 * 1000;
const SAME_PLACE_M = 10; // as the live dot: a phone standing still wanders a few metres

/**
 * What the person is doing at `now`: lost once nothing has come for lostMs, otherwise as at the last point.
 * `now` must be on the clock of the GPS points (see gpsNow), or a phone clock that is off shows as lost signal.
 */
export function stateNow(day: DayMetrics, now: number, lostMs = LOST_MS): DayState | null {
  if (day.lastT === null) return null;
  const state = day.state ?? 'standing';
  return now - day.lastT > (state === 'standing' ? Math.max(lostMs, STILL_LOST_MS) : lostMs) ? 'lost' : state; // B251: as the live dot
}

/** What a panel shows for a person: their dot's own state when there is one, else worked out from the day's points. */
export function shownState(person: { day: DayMetrics; now?: number; state?: DayState | null }, now: number, lostMs = LOST_MS): DayState | null {
  return person.state ?? stateNow(person.day, person.now ?? now, lostMs);
}

/**
 * "Now" on the phone's clock for a person watched live: the newest point's own time plus the time since it arrived here.
 * The live dot counts silence the same way (from the arrival), so the figures and the dot turn to lost signal together.
 * Before any live point has arrived there is nothing to go by but this computer's clock.
 */
export function gpsNow(arrival: { t: number; wall: number } | null, wall: number): number {
  return arrival ? arrival.t + Math.max(0, wall - arrival.wall) : wall;
}

/** One person's points of today on the team page: the recorded ones are loaded once, the live ones are added as they come. */
export type DayTrack = { points: LivePoint[]; lastT: number; arrival: { t: number; wall: number } | null };
export const newDayTrack = (): DayTrack => ({ points: [], lastT: 0, arrival: null });

/**
 * Adds a live point. False when it is not newer than the last one: the server sends each point twice, and a catch-up batch
 * is older, so neither may set the person's clock back.
 * The first point is the last known position loaded with the page: an old one counts from its own time, so it reads as old.
 */
export function addLivePoint(track: DayTrack, point: LivePoint, wall: number, lostMs = LOST_MS): boolean {
  if (!Number.isFinite(point.t) || point.t <= track.lastT) return false;
  track.arrival = { t: point.t, wall: !track.arrival && wall - point.t > lostMs ? point.t : wall };
  track.points.push(point);
  track.lastT = point.t;
  return true;
}

/**
 * The team page asks the API once per person for today's recorded points. The API allows one address 400 requests per
 * 15 minutes for everything an admin does, so these asks have a smaller allowance of their own, remembered across reloads.
 * `saved` is what the last call returned as `save` (the times of the asks still counted).
 */
export const HISTORY_BUDGET = 150;
const HISTORY_WINDOW_MS = 15 * 60 * 1000;
export function takeHistoryBudget(saved: string | null, want: number, now: number): { granted: number; save: string } {
  const used = (saved ? saved.split(',').map(Number) : []).filter((at) => Number.isFinite(at) && at <= now && now - at < HISTORY_WINDOW_MS);
  const granted = Math.max(0, Math.min(want, HISTORY_BUDGET - used.length));
  return { granted, save: [...used, ...Array<number>(granted).fill(now)].join(',') };
}

export function dayMetrics(points: LivePoint[], lostMs = LOST_MS): DayMetrics {
  const accept = createLiveFilter(lostMs);
  const parts: { from: number; to: number; state: DayState; meters: number; lat: number; lng: number; kmh: number }[] = [];
  let previous: { lat: number; lng: number; t: number; acc: number } | null = null;
  let newest: Accepted | null = null;
  for (const point of [...points].sort((a, b) => a.t - b.t)) {
    const got = accept(point);
    if (!got) continue;
    if (previous) {
      // A long silence that ends where it began is a stop (a still phone sends nothing); one that ends far away is lost signal.
      // After a wrong place (reanchored) nobody knows where the person was: lost signal, and the way from there is not counted.
      const state: DayState = got.reanchored ? 'lost'
        : got.pinned ? 'standing'
        : got.gapMs > lostMs ? (got.moved <= Math.max(previous.acc, SAME_PLACE_M) ? 'standing' : 'lost')
        : 'moving';
      // Standing is recognised two points late; the stretch since the person really stopped is standing too.
      if (got.pinned && got.standingSince !== null) {
        for (let i = parts.length - 1; i >= 0 && parts[i].from >= got.standingSince; i--) { parts[i].state = 'standing'; parts[i].meters = 0; }
      }
      // Across lost signal the straight line is counted: the least the person can have travelled.
      parts.push({ from: previous.t, to: got.fix.t, state, meters: state === 'standing' || got.reanchored ? 0 : got.moved, lat: previous.lat, lng: previous.lng, kmh: got.fix.raw * 3.6 });
    }
    previous = got.fix;
    newest = got;
  }

  const spans: DaySpan[] = [], stops: DayStop[] = [];
  const total = { moving: 0, standing: 0, lost: 0 };
  let meters = 0, movingMeters = 0, maxKmh = 0, spanStart: (typeof parts)[number] | null = null;
  parts.forEach((part, index) => {
    total[part.state] += part.to - part.from;
    meters += part.meters;
    if (part.state === 'moving') { movingMeters += part.meters; maxKmh = Math.max(maxKmh, part.kmh); }
    if (!spanStart || spanStart.state !== part.state) { spanStart = part; spans.push({ state: part.state, from: part.from, to: part.to }); }
    else spans[spans.length - 1].to = part.to;
    const span = spans[spans.length - 1];
    if (span.state === 'standing' && (index === parts.length - 1 || parts[index + 1].state !== 'standing') && span.to - span.from >= LONG_STOP_MS) {
      stops.push({ from: span.from, ms: span.to - span.from, lat: spanStart.lat, lng: spanStart.lng });
    }
  });
  return {
    km: meters / 1000,
    movingMs: total.moving, standingMs: total.standing, lostMs: total.lost,
    spans, stops,
    avgMovingKmh: total.moving > 0 ? (movingMeters / 1000) / (total.moving / 3600000) : 0,
    maxKmh: Math.round(maxKmh),
    firstT: parts.length ? parts[0].from : previous?.t ?? null,
    lastT: previous?.t ?? null,
    // As the live dot words it (liveStateOf): a point that came back after lost signal is a person moving or standing, not lost.
    state: newest ? liveStateOf({ lost: false, standingSince: newest.pinned ? newest.standingSince : null, speedKmh: Math.round(newest.fix.raw * 3.6) }) : null,
  };
}
