import assert from 'assert';
import { createLiveMotion, metersBetween, LivePoint } from '../src/lib/liveMotion';
import { dayMetrics } from '../src/lib/liveMetrics';
import { buildDemoTeam } from '../src/lib/liveDemoTeam';

// B239 team: ten simulated people on real roads, one point every 5 s (the dashboard's rhythm).
// 1. The day's figures come out of the raw points right: distance, stops, time split.
// 2. Ten dots at that rhythm still meet the owner's targets: no frame step over 15 m, standing drift under 3 m, speed within 3 km/h.
const START = Date.UTC(2026, 0, 5, 1, 0, 0); // 08:00 in Vietnam
const team = buildDemoTeam(START);
assert.strictEqual(team.length, 10);
assert.strictEqual(new Set(team.map(person => person.province)).size, 8, 'eight provinces');

// 1. Figures
for (const person of team) {
  const points = person.samples.map(sample => sample.point);
  const day = dayMetrics(points);
  const { truth } = person;
  assert.strictEqual(day.movingMs + day.standingMs + day.lostMs, truth.totalMs, `${person.name}: moving + standing + lost = total`);
  assert.ok(day.km <= truth.km + 0.15 && day.km >= truth.km * 0.96, `${person.name}: ${day.km.toFixed(2)} km against ${truth.km.toFixed(2)} km ridden`);
  assert.strictEqual(day.stops.length, truth.stops.length, `${person.name}: ${day.stops.length} stops found, ${truth.stops.length} in the scenario`);
  day.stops.forEach((stop, index) => {
    const real = truth.stops[index], last = index === truth.stops.length - 1;
    assert.ok(Math.abs(stop.from - real.from) <= 15000, `${person.name}: stop ${index + 1} starts ${(stop.from - real.from) / 1000} s off`);
    if (!last) assert.ok(Math.abs(stop.ms - real.ms) <= 20000, `${person.name}: stop ${index + 1} lasts ${(stop.ms - real.ms) / 1000} s off`);
  });
  assert.ok(Math.abs(day.lostMs - truth.lostMs) <= 10000, `${person.name}: lost ${day.lostMs / 1000} s against ${truth.lostMs / 1000} s`);
  assert.ok(day.maxKmh >= 20 && day.maxKmh <= 62, `${person.name}: top speed ${day.maxKmh} km/h`);
  assert.ok(day.avgMovingKmh >= 20 && day.avgMovingKmh <= 60, `${person.name}: average ${day.avgMovingKmh.toFixed(1)} km/h`);
  assert.strictEqual(day.state, 'standing', `${person.name}: the scenario ends with a stop`);
  assert.strictEqual(day.lastT, points[points.length - 1].t);
}
console.log('PASS 1: ten people, distance within 4 % of the road ridden, stops and lost signal match the scenario, time adds up');

// GPS noise while standing is not distance: ten minutes on one spot, wandering ±3 m.
{
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 - 0.5; };
  const still: LivePoint[] = Array.from({ length: 121 }, (_, i) => ({ lat: 10.5 + random() * 6 / 111320, lng: 106.4 + random() * 6 / 111320, t: START + i * 5000, accuracy: 10, speed: 0.1 }));
  const day = dayMetrics(still);
  assert.ok(day.km < 0.02, `standing ten minutes counted ${Math.round(day.km * 1000)} m`);
  assert.strictEqual(day.standingMs, 600000);
  assert.strictEqual(day.stops.length, 1);
  // A phone that goes quiet on the spot (it only reports after moving 2 m) was standing, not lost.
  const quiet = dayMetrics([still[0], still[1], { ...still[2], t: START + 400000 }]);
  assert.strictEqual(quiet.lostMs, 0);
  assert.strictEqual(quiet.standingMs, 400000);
  assert.deepStrictEqual(dayMetrics([]).spans, []);
  console.log(`PASS 2: ten minutes standing counted ${Math.round(day.km * 1000)} m; a quiet phone on the spot is standing`);
}

// 2. Ten dots, 60 frames a second, points arriving 800 ms after the phone made them.
{
  const FRAME_MS = 1000 / 60, LATENCY_MS = 800;
  let worstStep = 0, worstDrift = 0, worstSpeed = 0, worstDelay = 0;
  for (const person of team) {
    const motion = createLiveMotion();
    const { samples, truth } = person;
    const end = samples[samples.length - 1].at + 10000;
    let next = 0, previous: { lat: number; lng: number } | null = null, shown = 0;
    const rest = truth.stops.map(() => null as { lat: number; lng: number } | null);
    for (let wall = 0; wall <= end; wall += FRAME_MS) {
      while (next < samples.length && samples[next].at + LATENCY_MS <= wall) motion.push(samples[next++].point, wall);
      const frame = motion.frame(wall);
      if (!frame) continue;
      if (previous) worstStep = Math.max(worstStep, metersBetween(previous, frame));
      previous = { lat: frame.lat, lng: frame.lng };
      if (frame.shownT !== shown) { shown = frame.shownT; worstDelay = Math.max(worstDelay, wall - (shown - START)); }
      // Standing: from 25 s into each stop (braking, two slow points, the glide to the resting place) until it ends.
      truth.stops.forEach((stop, index) => {
        const from = stop.from - START + 25000, to = stop.from - START + stop.ms;
        if (wall < from || wall > to) return;
        if (!rest[index]) rest[index] = { lat: frame.lat, lng: frame.lng };
        worstDrift = Math.max(worstDrift, metersBetween(rest[index]!, frame));
        assert.ok(frame.standingSince !== null, `${person.name}: stop ${index + 1} not shown as standing at ${Math.round(wall / 1000)} s`);
      });
      // The speed shown is one the phone reported in the last three beats (the dot is drawn one beat late).
      if (!frame.lost && frame.standingSince === null && next >= 2) { // the very first point has nothing to glide from
        const recent = samples.slice(Math.max(0, next - 3), next).map(sample => Math.abs(frame.speedKmh - (sample.point.speed ?? 0) * 3.6));
        worstSpeed = Math.max(worstSpeed, Math.min(...recent));
      }
    }
  }
  assert.ok(worstStep < 15, `largest frame step ${worstStep.toFixed(1)} m`);
  assert.ok(worstDrift < 3, `standing drift ${worstDrift.toFixed(2)} m`);
  assert.ok(worstSpeed <= 3, `speed shown off by ${worstSpeed.toFixed(1)} km/h`);
  console.log(`PASS 3: ten dots at a 5 s rhythm: worst frame step ${worstStep.toFixed(1)} m, standing drift ${worstDrift.toFixed(2)} m, speed off ${worstSpeed.toFixed(1)} km/h, point made -> dot arrives at most ${(worstDelay / 1000).toFixed(1)} s (800 ms network assumed)`);
}
console.log('ALL PASSED');
