import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { createLiveMotion, metersBetween, showRecordedLine, LiveFrame } from '../src/lib/liveMotion';
import { buildDemoRoute, DemoSample } from '../src/lib/liveDemoRoute';

// B239 acceptance: replay simulated trips through the live-dot engine at 60 frames a second and measure what the viewer sees.
// Targets from the owner: no frame moves the dot more than ~15 m, standing for 5 minutes moves it less than 3 m,
// the speed shown is within 3 km/h of the trip, total delay under 5 s.
const FRAME_MS = 1000 / 60;
const LATENCY_MS = 800; // phone -> server -> browser, assumed for the simulation

type Run = { frames: { wall: number; frame: LiveFrame; step: number }[]; refused: DemoSample[]; delays: number[] };

/** deliverAt lets a test hold points back (outage) and release them together. */
function play(samples: DemoSample[], deliverAt: (sample: DemoSample) => number = sample => sample.at + LATENCY_MS, extraMs = 8000): Run {
  const motion = createLiveMotion();
  const pending = samples.map(sample => ({ sample, due: deliverAt(sample) })).sort((a, b) => a.due - b.due || a.sample.point.t - b.sample.point.t);
  const madeAt = new Map(samples.map(sample => [sample.point.t, sample.at]));
  const run: Run = { frames: [], refused: [], delays: [] };
  const end = pending[pending.length - 1].due + extraMs;
  let previous: LiveFrame | null = null, next = 0, shown = 0;
  for (let wall = 0; wall <= end; wall += FRAME_MS) {
    while (next < pending.length && pending[next].due <= wall) { if (!motion.push(pending[next].sample.point, wall)) run.refused.push(pending[next].sample); next++; }
    const frame = motion.frame(wall);
    if (!frame) continue;
    run.frames.push({ wall, frame: { ...frame }, step: previous ? metersBetween(previous, frame) : 0 });
    if (frame.shownT !== shown) { shown = frame.shownT; run.delays.push(wall - (madeAt.get(shown) ?? wall)); }
    previous = { ...frame };
  }
  return run;
}

const startT = Date.UTC(2026, 0, 5, 2, 0, 0);
// The trip's own speed over the stretch the dot is on: from the point it left to the newest point it is gliding towards.
const truthBetween = (samples: DemoSample[], from: number, to: number) => samples.filter(sample => !sample.bad && sample.point.t >= from && sample.point.t <= to).map(sample => sample.truthKmh);

console.log('=== B239 LIVE DOT: ACCEPTANCE ON SIMULATED TRIPS ===');

// 1. The full trip: ride, 5-minute stop, ride, 90 s without signal while riding on, ride, stop.
{
  const samples = buildDemoRoute({ startT });
  const run = play(samples);
  const worstStep = Math.max(...run.frames.map(item => item.step));
  assert.ok(worstStep < 15, `no frame may move the dot 15 m or more, worst ${worstStep.toFixed(1)} m`);

  assert.deepStrictEqual(run.refused.map(sample => sample.bad), [true, true], 'exactly the two bad fixes are refused');

  // Standing: from 10 s after the stop begins until it ends the dot must not wander.
  const standing = run.frames.filter(item => item.wall > 55000 + LATENCY_MS && item.wall < 345000);
  const first = standing[0].frame;
  const drift = Math.max(...standing.map(item => metersBetween(first, item.frame)));
  assert.ok(drift < 3, `standing 5 minutes: dot drifted ${drift.toFixed(2)} m`);
  assert.ok(standing.every(item => item.frame.standingSince !== null && item.frame.speedKmh === 0), 'the stop is shown as standing, speed 0');
  const since = (first.standingSince! - startT) / 1000;
  assert.ok(since >= 42 && since <= 51, `"standing since" is the moment of the stop (45 s), got ${since} s`);

  // Speed: what is shown stays within 3 km/h of the trip on the stretch the dot is on.
  let worstSpeed = 0;
  for (const { frame } of run.frames) {
    if (frame.lost || frame.standingSince !== null) continue;
    const truth = truthBetween(samples, frame.shownT - 3000, frame.lastT);
    if (!truth.length) continue;
    const off = frame.speedKmh < Math.min(...truth) ? Math.min(...truth) - frame.speedKmh : frame.speedKmh > Math.max(...truth) ? frame.speedKmh - Math.max(...truth) : 0;
    worstSpeed = Math.max(worstSpeed, off);
  }
  assert.ok(worstSpeed <= 3, `speed shown is off by ${worstSpeed.toFixed(1)} km/h`);

  // Lost signal: said after a minute of silence, and the far reappearance is run (worst frame step above), not teleported.
  const silent = run.frames.filter(item => item.wall > 372000 + LATENCY_MS + 61000 && item.wall < 465000);
  assert.ok(silent.length > 0 && silent.every(item => item.frame.lost), 'more than 60 s of silence is shown as lost signal');
  assert.strictEqual(silent[0].frame.lastT, startT + 372000, 'the last point time is kept for "lost at HH:MM"');
  const after = run.frames.filter(item => item.wall > 465000 + LATENCY_MS + 3000);
  assert.ok(after.every(item => !item.frame.lost), 'signal back: no longer lost');
  const gap = metersBetween(silent[silent.length - 1].frame, after[0].frame);
  assert.ok(gap > 500, `the dot crossed the far gap of the sample trip within 3 s (${gap.toFixed(0)} m)`);
  assert.ok(!('trail' in after[0].frame) && !('bridges' in after[0].frame), 'live view carries no trail and no join line');

  // Delay: from the phone taking a fix to the dot reaching it, while riding with signal.
  const riding = run.delays.filter((_, index) => index > 1);
  const normal = riding.filter(delay => delay < 20000); // the fix after the outage waits for the catch-up run
  const worstDelay = Math.max(...normal);
  assert.ok(worstDelay < 5000, `fix -> dot took ${worstDelay.toFixed(0)} ms`);
  console.log(`PASS 1: full trip. Worst frame step ${worstStep.toFixed(1)} m; standing drift ${drift.toFixed(2)} m; speed off by at most ${worstSpeed.toFixed(1)} km/h; fix -> dot at most ${(worstDelay / 1000).toFixed(1)} s (with ${LATENCY_MS} ms assumed network)`);
}

// 2. A trip with many stops: every stop pins the dot, every ride moves it.
{
  let worstStep = 0, worstDrift = 0;
  for (const stopSeconds of [30, 60, 120]) {
    const samples = buildDemoRoute({ startT, stopSeconds, lostSeconds: 0 });
    const run = play(samples);
    worstStep = Math.max(worstStep, ...run.frames.map(item => item.step));
    const standing = run.frames.filter(item => item.wall > 55000 + LATENCY_MS && item.wall < (45 + stopSeconds) * 1000);
    worstDrift = Math.max(worstDrift, ...standing.map(item => metersBetween(standing[0].frame, item.frame)));
    assert.ok(standing.every(item => item.frame.standingSince !== null), `stop of ${stopSeconds} s is shown as standing`);
    const moving = run.frames.filter(item => item.wall > (45 + stopSeconds + 12) * 1000 && item.wall < (45 + stopSeconds + 28) * 1000);
    assert.ok(moving.every(item => item.frame.standingSince === null && item.frame.speedKmh > 20), `riding again after a ${stopSeconds} s stop`);
  }
  assert.ok(worstStep < 15 && worstDrift < 3, `stops: worst step ${worstStep.toFixed(1)} m, drift ${worstDrift.toFixed(2)} m`);
  console.log(`PASS 2: trips with 30/60/120 s stops. Worst frame step ${worstStep.toFixed(1)} m; standing drift ${worstDrift.toFixed(2)} m`);
}

// 3. Points held back by a dead network and delivered together are replayed in order, fast, without a jump.
{
  const samples = buildDemoRoute({ startT, stopSeconds: 30, lostSeconds: 0 }).filter(sample => !sample.bad);
  const run = play(samples, sample => (sample.at >= 81000 && sample.at <= 102000 ? 103000 : sample.at) + LATENCY_MS);
  const worstStep = Math.max(...run.frames.map(item => item.step));
  assert.ok(worstStep < 15, `late batch: worst frame step ${worstStep.toFixed(1)} m`);
  assert.strictEqual(run.refused.length, 0, 'no point of the batch is dropped');
  const shownTimes = run.frames.map(item => item.frame.shownT);
  assert.ok(shownTimes.every((t, index) => index === 0 || t >= shownTimes[index - 1]), 'the dot never goes back in time');
  const caughtUp = run.frames.find(item => item.frame.shownT >= startT + 102000)!;
  assert.ok(caughtUp.wall - (103000 + LATENCY_MS) < 4000, `the batch is replayed in ${((caughtUp.wall - 103000 - LATENCY_MS) / 1000).toFixed(1)} s`);
  console.log(`PASS 3: late batch of 8 points replayed in order in ${((caughtUp.wall - 103000 - LATENCY_MS) / 1000).toFixed(1)} s, worst frame step ${worstStep.toFixed(1)} m`);
}

// 4. A phone that sends no speed: the speed is worked out from two points; duplicates and out-of-order points are ignored.
{
  const samples = buildDemoRoute({ startT, stopSeconds: 30, lostSeconds: 0, withSpeed: false, noiseM: 0.5 }).filter(sample => !sample.bad);
  const run = play(samples);
  // Straight stretch only: across a corner two points are closer than the road between them, so the estimate reads low there.
  const cruise = run.frames.filter(item => item.wall > 12000 && item.wall < 21000);
  const speeds = cruise.map(item => item.frame.speedKmh);
  assert.ok(Math.min(...speeds) >= 29 && Math.max(...speeds) <= 36, `computed speed around 32 km/h, got ${Math.min(...speeds)}..${Math.max(...speeds)}`);
  const motion = createLiveMotion();
  assert.strictEqual(motion.push(samples[3].point, 0), true);
  assert.strictEqual(motion.push(samples[3].point, 100), false, 'duplicate');
  assert.strictEqual(motion.push(samples[1].point, 200), false, 'older than what is shown');
  assert.strictEqual(motion.push({ lat: NaN, lng: 106.7, t: startT }, 300), false, 'junk');
  console.log(`PASS 4: no device speed -> computed ${Math.min(...speeds)}..${Math.max(...speeds)} km/h on a 32 km/h cruise; duplicate, old and junk points ignored`);
}

// 5. Two states of the route map: live view draws only the dot; the day's recorded line shows while reviewing.
{
  assert.strictEqual(showRecordedLine(true, false), false, 'watching live: no recorded line');
  assert.strictEqual(showRecordedLine(true, true), true, 'reviewing while live: the recorded line is back');
  assert.strictEqual(showRecordedLine(false, false), true, 'a past day (no live dot) always shows its line');
  assert.strictEqual(showRecordedLine(false, true), true);
  const source = fs.readFileSync(path.join(__dirname, '../src/components/map/MapLibreRoute.tsx'), 'utf8');
  for (const gated of ['{recordedLine && segmentCoordinates.map(', '{recordedLine && hasRoutePoints && passedCoordinates.map(', '{recordedLine && currentGpsPoint &&', '{recordedLine && (']) {
    assert.ok(source.includes(gated), `the route map hides this while live: ${gated}`);
  }
  assert.ok(source.includes("{reviewing ? 'Về trực tiếp' : 'Bám theo'}"), 'a button leads back from review to live');
  assert.ok(!/liveCut|fieldpulse-live-trail|fieldpulse-live-bridge/.test(source + fs.readFileSync(path.join(__dirname, '../src/components/map/LiveDotLayer.tsx'), 'utf8')), 'no live trail or dashed join is left');
  console.log('PASS 5: live view hides the recorded line, review shows it, "Về trực tiếp" goes back');
}

console.log('=== ALL LIVE DOT TESTS PASSED ===');
