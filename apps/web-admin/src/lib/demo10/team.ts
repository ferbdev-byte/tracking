import fixture from './teamRoutes.json';
// Same shape as LivePoint in liveMotion.ts (structural), so samples go straight into push().
export type LivePoint = { lat: number; lng: number; t: number; accuracy?: number | null; speed?: number | null; heading?: number | null };

/**
 * B239 team demo: ten SIMULATED people ("NV Demo 01".."NV Demo 10"), each riding a real road in one of eight southern
 * provinces (road geometry and stop road names in teamRoutes.json, © OpenStreetMap contributors). Nobody's real trip.
 * Everyone starts together, rides at 20-60 km/h, stops two or three times for 3.5-9 minutes; two people ride through a
 * stretch without signal. The phone reports one point every stepMs, as the real app does for the dashboard.
 */
export type TeamSample = { at: number; point: LivePoint };
export type TeamTruth = { km: number; stops: { from: number; ms: number; place: string }[]; lostMs: number; totalMs: number };
export type DemoPerson = { id: string; name: string; province: string; from: string; to: string; samples: TeamSample[]; truth: TeamTruth };

type Leg = ['ride' | 'lost', number, number] | ['stop', number]; // kind, minutes, km/h

const MAX_KMH = 60;
const CRUISE = [42, 36, 50, 32, 46, 38, 56, 34, 48, 40];
const FIRST_STOP = [3.5, 5, 7, 9];
const LOST_RIDERS = [2, 7];

function planOf(index: number): Leg[] {
  const kmh = CRUISE[index];
  const legs: Leg[] = [['ride', 7 + (index % 3), kmh], ['stop', FIRST_STOP[index % 4]], ['ride', 7, kmh * 0.8]];
  if (index % 2 === 1) legs.push(['stop', 4]);
  if (LOST_RIDERS.includes(index)) legs.push(['lost', 3, kmh], ['ride', 5, kmh]);
  else legs.push(['ride', 8, Math.min(MAX_KMH, kmh * 1.1)]);
  legs.push(['stop', 5]);
  return legs;
}

const meters = (a: number[], b: number[]) => {
  const rad = Math.PI / 180, dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

export function buildDemoTeam(startT: number, stepMs = 5000): DemoPerson[] {
  return fixture.people.map((person, index) => {
    const path = person.path as number[][];
    const lengths = path.slice(1).map((point, i) => meters(path[i], point));
    const along = (distance: number) => {
      let left = distance;
      for (let i = 0; i < lengths.length; i++) {
        if (left <= lengths[i] || i === lengths.length - 1) {
          const k = Math.min(1, left / lengths[i]), a = path[i], b = path[i + 1];
          const heading = (Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI + 360) % 360;
          return { lat: a[0] + (b[0] - a[0]) * k, lng: a[1] + (b[1] - a[1]) * k, heading };
        }
        left -= lengths[i];
      }
      return { lat: path[0][0], lng: path[0][1], heading: 0 };
    };
    let seed = 239 + index * 7919;
    const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 - 0.5; }; // -0.5..0.5, repeatable

    const samples: TeamSample[] = [];
    const truth: TeamTruth = { km: 0, stops: [], lostMs: 0, totalMs: 0 };
    const legs = planOf(index), places = (person as { stops?: string[] }).stops ?? [];
    let clock = 0, distance = 0, speed = 0; // ms, m, m/s
    for (const [legIndex, leg] of legs.entries()) {
      const [kind, minutes] = leg, cruise = kind === 'stop' ? 0 : (leg[2] as number) / 3.6, end = clock + minutes * 60000;
      if (kind === 'stop') truth.stops.push({ from: startT + clock, ms: minutes * 60000, place: places[truth.stops.length] ?? `Đường ${person.from} – ${person.to}, km ${(distance / 1000).toFixed(1)}` });
      if (kind === 'lost') truth.lostMs += minutes * 60000;
      for (; clock < end; clock += 1000) {
        // 8 s to reach the leg's speed, a stop is reached already braked (the leg before it ends slowing down).
        speed += Math.max(-3, Math.min(1.5, cruise - speed));
        if (kind !== 'stop' && end - clock <= 6000 && legs[legIndex + 1]?.[0] === 'stop') speed = Math.max(0, speed - 3);
        distance += speed;
        if (kind !== 'lost' && clock % stepMs === 0) {
          const here = along(distance), still = speed < 0.3, noise = still ? 3 : 2;
          samples.push({ at: clock, point: {
            lat: here.lat + (random() * 2 * noise) / 111320, lng: here.lng + (random() * 2 * noise) / (111320 * Math.cos(here.lat * Math.PI / 180)),
            t: startT + clock, accuracy: 8 + random() * 4, speed: Math.min(MAX_KMH / 3.6, Math.max(0, speed + (still ? 0 : random() * 0.5))), heading: here.heading,
          } });
        }
      }
    }
    truth.km = distance / 1000;
    truth.totalMs = samples[samples.length - 1].at - samples[0].at;
    return { id: person.id, name: person.name, province: person.province, from: person.from, to: person.to, samples, truth };
  });
}
