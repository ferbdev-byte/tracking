import type { LivePoint } from './liveMotion';

/**
 * B239 sample trip for the live-dot demo page and its test. SIMULATED DATA: the path is drawn by hand on an empty grid and
 * moved to a public spot; it is nobody's real trip. Phases: ride, stop, ride, lost signal while still riding, ride, stop.
 * Two bad fixes are mixed in (an 700 m jump and a vague fix 200 m away) so the filter has something to drop.
 */
export type DemoSample = { at: number; point: LivePoint; truthKmh: number; phase: 'run' | 'stop'; bad?: boolean };
export type DemoOptions = { runSeconds?: [number, number, number]; stopSeconds?: number; lostSeconds?: number; stepMs?: number; withSpeed?: boolean; startT?: number; noiseM?: number };

const BASE = { lat: 10.7769, lng: 106.7009 };
const PATH: [number, number][] = [[0, 0], [0, 150], [250, 150], [250, 600], [900, 600], [900, 1500], [1600, 1500], [1600, 2400]]; // metres east, north

function along(distance: number) {
  let left = distance;
  for (let i = 1; i < PATH.length; i++) {
    const [ax, ay] = PATH[i - 1], [bx, by] = PATH[i], leg = Math.hypot(bx - ax, by - ay);
    if (left <= leg || i === PATH.length - 1) {
      const k = Math.min(1, left / leg);
      return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, heading: (Math.atan2(bx - ax, by - ay) * 180 / Math.PI + 360) % 360 };
    }
    left -= leg;
  }
  return { x: 0, y: 0, heading: 0 };
}

export function buildDemoRoute(options: DemoOptions = {}): DemoSample[] {
  const { runSeconds = [45, 30, 30], stopSeconds = 300, lostSeconds = 90, stepMs = 3000, withSpeed = true, startT = Date.UTC(2026, 0, 5, 2, 0, 0), noiseM = 2 } = options;
  let seed = 239;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 - 0.5; }; // -0.5..0.5, repeatable
  // [seconds, cruise m/s, sends points]
  const phases: [number, number, boolean][] = [[runSeconds[0], 9, true], [stopSeconds, 0, true], [runSeconds[1], 11, true], [lostSeconds, 8, false], [runSeconds[2], 8, true], [20, 0, true]];
  const speedAt = (second: number) => {
    let from = 0, previous = 0;
    for (let i = 0; i < phases.length; i++) {
      const [length, cruise] = phases[i], next = phases[i + 1]?.[1] ?? 0;
      if (second < from + length) {
        const into = second - from, remaining = from + length - second;
        const rampIn = previous + (cruise - previous) * Math.min(1, into / 6);         // 6 s to reach the new speed
        return next === 0 && cruise > 0 && remaining < 5 ? rampIn * (remaining / 5) : rampIn; // 5 s to brake before a stop
      }
      from += length; previous = next === 0 ? 0 : cruise; // a phase before a stop ends braked
    }
    return 0;
  };
  const total = phases.reduce((sum, phase) => sum + phase[0], 0);
  const samples: DemoSample[] = [];
  let distance = 0, clock = 0, phaseEnd = 0, phaseIndex = -1, sends = true;
  for (let ms = 0; ms <= total * 1000; ms += 100) {
    const second = ms / 1000, speed = speedAt(second);
    while (phaseIndex < phases.length - 1 && second >= phaseEnd) { phaseIndex++; phaseEnd += phases[phaseIndex][0]; sends = phases[phaseIndex][2]; }
    if (ms >= clock) {
      clock += stepMs;
      if (sends) {
        const here = along(distance), still = speed < 0.05, noise = still ? noiseM * 2 : noiseM;
        const x = here.x + random() * 2 * noise, y = here.y + random() * 2 * noise;
        const fix = (east: number, north: number, extra: Partial<LivePoint> = {}): LivePoint => ({
          lat: BASE.lat + north / 111320, lng: BASE.lng + east / (111320 * Math.cos(BASE.lat * Math.PI / 180)), t: startT + ms,
          accuracy: still ? 9 + random() * 3 : 8 + random() * 3,
          ...(withSpeed ? { speed: Math.max(0, speed + random() * 0.4), heading: here.heading } : {}), ...extra });
        samples.push({ at: ms, point: fix(x, y), truthKmh: speed * 3.6, phase: still ? 'stop' : 'run' });
        if (ms === 21000) samples.push({ at: ms + 1000, point: fix(x + 700, y, { t: startT + ms + 1000 }), truthKmh: speed * 3.6, phase: 'run', bad: true });
        if (ms === (runSeconds[0] + 6) * 1000) samples.push({ at: ms + 1500, point: fix(x + 200, y, { t: startT + ms + 1500, accuracy: 150 }), truthKmh: 0, phase: 'stop', bad: true });
      }
    }
    distance += speed * 0.1;
  }
  return samples;
}
