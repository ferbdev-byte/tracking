import assert from 'assert';
import { createLiveFilter, createLiveMotion, liveStateOf, metersBetween, teamDotStatus, LivePoint } from '../src/lib/liveMotion';
import { addLivePoint, dayMetrics, gpsNow, HISTORY_BUDGET, newDayTrack, shownState, stateNow, takeHistoryBudget } from '../src/lib/liveMetrics';
import { buildDemoTeam } from '../src/lib/demo10/team';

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
// 4. The day card and the live dot say the same thing. Found on the real employee page with test data (25/12): old points
// at the office, then a trip 195 km away. The filter kept the office as its anchor, dropped every later point as a jump,
// and the card read "lost signal" under a dot that was standing still.
{
  const office = { lat: 9.9777, lng: 105.1014 }, town = { lat: 10.7769, lng: 106.7009 };
  const T0 = Date.UTC(2026, 0, 5, 1, 10, 0);
  const points: LivePoint[] = [];
  for (let i = 0; i < 12; i++) points.push({ lat: office.lat + i * 0.00002, lng: office.lng, t: T0 + i * 300000, accuracy: 8, speed: 0 });
  const tripStart = T0 + 11 * 300000 + 8 * 60000;
  for (let i = 0; i < 20; i++) points.push({ lat: town.lat + i * 0.00027, lng: town.lng, t: tripStart + i * 3000, accuracy: 6, speed: 10 }); // 30 m every 3 s
  for (let i = 20; i < 24; i++) points.push({ lat: town.lat + 19 * 0.00027, lng: town.lng, t: tripStart + i * 3000, accuracy: 6, speed: 0 });
  const lastT = points[points.length - 1].t;

  const day = dayMetrics(points);
  assert.strictEqual(day.lastT, lastT, 'the trip after the far-away start is kept, not dropped as jumps');
  assert.ok(day.km > 0.5 && day.km < 0.7, `${day.km.toFixed(2)} km: the 195 km from the wrong place is not counted as travelled`);
  assert.ok(day.spans.some(span => span.state === 'lost' && span.to === tripStart + 3000), 'the stretch nobody knows about is lost signal');

  // The dot of the same person: it only gets the points that arrive while the page is open (the trip), on a viewer's
  // computer whose clock is 3 hours behind the phone's.
  const SKEW = 3 * 3600000;
  const dot = createLiveMotion();
  let arrival: { t: number; wall: number } | null = null, wall = 0;
  for (const point of points.slice(12)) {
    wall = point.t - SKEW + 400; // 400 ms on the way
    dot.push(point, wall);
    arrival = { t: point.t, wall };
  }
  const word = (at: number) => liveStateOf(dot.frame(at)!);
  for (let at = wall; at < wall + 8000; at += 16) dot.frame(at); // let the dot reach its last point
  assert.strictEqual(word(wall + 8000), 'standing');
  assert.strictEqual(stateNow(day, gpsNow(arrival, wall + 8000)), 'standing', 'card = dot while the person stands');
  assert.strictEqual(gpsNow(arrival, wall + 8000) - lastT, 8000, 'the delay shown is the time since the newest point arrived, whatever the two clocks say');
  assert.strictEqual(stateNow(day, wall + 8000), 'standing', 'reading this computer\'s clock instead would still pass here, by luck of the sign');
  assert.strictEqual(stateNow(day, wall + 8000 + 2 * SKEW), 'lost', 'and would read lost at once with the clocks off the other way: hence gpsNow');
  assert.strictEqual(word(wall + 59000), 'standing');
  assert.strictEqual(stateNow(day, gpsNow(arrival, wall + 59000)), 'standing');
  // B251: a still phone sends a point every 2.5 min, so a standing person is not lost after a minute of silence, only after 5.
  assert.strictEqual(word(wall + 61000), 'standing');
  assert.strictEqual(stateNow(day, gpsNow(arrival, wall + 61000)), 'standing', 'standing: a minute of silence is the still phone between two points');
  assert.strictEqual(word(wall + 299000), 'standing');
  assert.strictEqual(stateNow(day, gpsNow(arrival, wall + 299000)), 'standing');
  assert.strictEqual(word(wall + 301000), 'lost');
  assert.strictEqual(stateNow(day, gpsNow(arrival, wall + 301000)), 'lost', 'card and dot turn to lost signal together, 5 min after the last arrival while standing');

  // While moving: the same, checked at the 15th trip point.
  const moving = dayMetrics(points.slice(0, 12 + 15));
  const dot2 = createLiveMotion();
  points.slice(12, 12 + 15).forEach(point => dot2.push(point, point.t));
  const end = points[12 + 14].t;
  for (let at = end; at < end + 2000; at += 16) dot2.frame(at);
  assert.strictEqual(liveStateOf(dot2.frame(end + 2000)!), 'moving');
  assert.strictEqual(stateNow(moving, gpsNow({ t: end, wall: end }, end + 2000)), 'moving', 'card = dot while the person moves');
  // A moving phone sends a point every few seconds, so its silence is lost signal after a minute, as before B251.
  assert.strictEqual(liveStateOf(dot2.frame(end + 59000)!), 'moving');
  assert.strictEqual(stateNow(moving, gpsNow({ t: end, wall: end }, end + 59000)), 'moving');
  assert.strictEqual(liveStateOf(dot2.frame(end + 61000)!), 'lost');
  assert.strictEqual(stateNow(moving, gpsNow({ t: end, wall: end }, end + 61000)), 'lost', 'card and dot turn to lost signal together, 60 s after the last arrival while moving');

  // The rule itself: one wild point is dropped; two accurate ones in a row that agree move the anchor, at the cost of one point.
  const accept = createLiveFilter();
  const at = (place: { lat: number; lng: number }, second: number, accuracy = 6): LivePoint => ({ ...place, t: T0 + second * 1000, accuracy, speed: 0 });
  assert.ok(accept(at(office, 0)));
  assert.strictEqual(accept(at(town, 3)), null, 'a single jump is dropped');
  const back = accept(at(office, 6));
  assert.ok(back && !back.reanchored, 'and the next point at the old place goes on as before');
  assert.strictEqual(accept(at(town, 9)), null);
  assert.strictEqual(accept(at(town, 12, 80)), null, 'a vague second point does not move the anchor');
  const moved = accept(at(town, 15));
  assert.ok(moved && moved.reanchored, 'two accurate points in a row at the new place move the anchor');
  console.log(`PASS 4: far-away start kept (${day.km.toFixed(2)} km, not 195); card and dot agree while moving, standing and at lost signal, with the clocks 3 h apart`);
}

// 5. Review V1 (B239d): the card reads the whole day, the dot only the points since the page opened, so each could say
// something else. Made-up coordinates. A trip ends at T0 with a good point; indoors the phone goes on answering every
// 30 s with vague points (70 m off, accuracy 70 m), then falls silent. The card now takes the dot's own state, and a dot
// that still hears from the phone does not say lost signal.
{
  const T0 = START + 7 * 3600000; // 15:00 in Vietnam
  const road = (i: number) => ({ lat: 10.03 + i * 0.00027, lng: 105.78 });
  const trip: LivePoint[] = [];
  for (let i = 0; i < 20; i++) trip.push({ ...road(i), t: T0 - (19 - i) * 3000, accuracy: 6, speed: i === 19 ? 0 : 10 });
  const indoors: LivePoint[] = [20000, 50000, 80000, 110000].map(after => ({ lat: road(19).lat + 0.00063, lng: 105.78, t: T0 + after, accuracy: 70, speed: 0 }));
  const all = [...trip, ...indoors];
  const live = all.slice(10);                        // the page opened half-way through the trip
  const dot = createLiveMotion();
  let arrival: { t: number; wall: number } | null = null, next = 0;
  // B251: a still phone sends a point every 2.5 min, so the standing dot says lost only 5 min after the last answer (+110 s).
  const checks = [55000, 75000, 100000, 125000, 175000, 405000, 415000], seen: string[] = [];
  for (let wall = live[0].t + 300; checks.length; wall += 16) {
    for (; next < live.length && live[next].t + 300 <= wall; next++) { dot.push(live[next], live[next].t + 300); arrival = { t: live[next].t, wall: live[next].t + 300 }; }
    const frame = dot.frame(wall)!;
    if (wall < T0 + checks[0]) continue;
    const after = checks.shift()!, dotState = liveStateOf(frame);
    const day = dayMetrics(all.filter(point => point.t + 300 <= wall)); // the card: recorded points and live ones
    const alone = stateNow(day, gpsNow(arrival, wall));                  // what the card would say without the dot
    seen.push(`+${after / 1000}s dot ${dotState}, card alone ${alone}`);
    const silent = (after - 110000) / 1000;
    assert.strictEqual(dotState, silent > 300 ? 'lost' : 'standing', `+${after / 1000} s: the phone ${silent < 0 ? 'still answers, so the dot is not lost' : `has been silent for ${silent} s`}`);
    assert.strictEqual(shownState({ day, now: gpsNow(arrival, wall), state: dotState }, wall), dotState, `+${after / 1000} s: the card says what the dot says`);
  }
  console.log(`PASS 5: trip ends, vague indoor answers every 30 s, then silence: ${seen.join('; ')}; with the dot's state the card always agrees`);
}

// 6. Team page: each person on their own phone's clock; a point never comes twice and never sets the clock back.
{
  const T0 = START + 3600000;
  const NOW = T0 + 10 * 60000; // this computer's clock
  const fast = newDayTrack(), slow = newDayTrack(), stale = newDayTrack();
  const point = (t: number, lat = 10.03): LivePoint => ({ lat, lng: 105.78, t, accuracy: 6, speed: 0 });
  // Two phones whose clocks are 3 hours ahead and 3 hours behind, each with a position 2 s old when the page loads.
  assert.ok(addLivePoint(fast, point(NOW + 3 * 3600000 - 2000), NOW));
  assert.ok(addLivePoint(slow, point(NOW - 3 * 3600000 - 2000), NOW - 1));
  // slow's first point looks 3 hours old to this computer: it counts from its own time, as the dot does on loading
  for (const track of [fast, slow]) track.points.unshift(point(track.lastT - 300000), point(track.lastT - 150000)); // recorded points, loaded later
  assert.strictEqual(shownState({ day: dayMetrics(fast.points), now: gpsNow(fast.arrival, NOW + 20000) }, NOW + 20000), 'standing', 'a phone clock 3 h ahead is not lost signal');
  assert.strictEqual(gpsNow(fast.arrival, NOW + 20000) - fast.lastT, 20000, 'and its point is 20 s old');
  // B251: these phones stand still, and a still phone sends a point every 2.5 min: a minute of silence is not lost signal, 5 minutes is.
  assert.strictEqual(shownState({ day: dayMetrics(fast.points), now: gpsNow(fast.arrival, NOW + 61000) }, NOW + 61000), 'standing', 'standing, silent for 61 s: still standing');
  assert.strictEqual(shownState({ day: dayMetrics(fast.points), now: gpsNow(fast.arrival, NOW + 301000) }, NOW + 301000), 'lost', 'standing, silent for 301 s: lost');
  // The same point again (the server sends it as a single and in a batch), then an older catch-up point.
  const before = { ...fast.arrival! };
  assert.strictEqual(addLivePoint(fast, point(fast.lastT), NOW + 5000), false, 'the same point twice counts once');
  assert.strictEqual(addLivePoint(fast, point(fast.lastT - 60000), NOW + 6000), false, 'an older point is not added');
  assert.deepStrictEqual(fast.arrival, before, 'and neither moves the clock');
  assert.strictEqual(addLivePoint(fast, point(NaN), NOW + 7000), false, 'a position without a time is not a point');
  assert.ok(addLivePoint(fast, point(fast.lastT + 5000), NOW + 8000));
  assert.deepStrictEqual(fast.arrival, { t: before.t + 5000, wall: NOW + 8000 });
  // A last known position that is 20 minutes old when the page loads reads as old at once, not as fresh.
  assert.ok(addLivePoint(stale, point(NOW - 20 * 60000), NOW));
  assert.strictEqual(gpsNow(stale.arrival, NOW) - stale.lastT, 20 * 60000);
  assert.strictEqual(shownState({ day: dayMetrics(stale.points), now: gpsNow(stale.arrival, NOW) }, NOW), 'lost');
  assert.ok(addLivePoint(stale, point(NOW - 20 * 60000 + 5000), NOW + 5000), 'the next point arrives now');
  assert.strictEqual(gpsNow(stale.arrival, NOW + 6000) - stale.lastT, 1000);

  // The allowance of history requests: 150 in 15 minutes, across reloads.
  let saved: string | null = null, got = 0;
  for (let reload = 0; reload < 4; reload++) {
    const taken = takeHistoryBudget(saved, 50, NOW + reload * 1000);
    saved = taken.save; got += taken.granted;
  }
  assert.strictEqual(got, HISTORY_BUDGET, 'three reloads with 50 people are served, the fourth is not');
  assert.strictEqual(takeHistoryBudget(saved, 50, NOW + 14 * 60000).granted, 0);
  assert.strictEqual(takeHistoryBudget(saved, 20, NOW + 15 * 60000 + 500).granted, 20, 'after 15 minutes the first asks no longer count');
  assert.strictEqual(takeHistoryBudget('x,,9e99', 50, NOW).granted, 50, 'a damaged saved value is ignored');
  console.log('PASS 6: per-person clocks, no double point, no clock set back, old last-known position reads as old, history allowance 150 per 15 min');
}

// 7. Review V2 (B239d): on the team map, silence alone is not lost signal while tracking is still alive.
{
  const T = START + 2 * 3600000;
  const lost = { lost: true, standingSince: T - 300000, speedKmh: 0, lastT: T };
  const standing = { lost: false, standingSince: T - 300000, speedKmh: 0, lastT: T };
  const moving = { lost: false, standingSince: null, speedKmh: 32, lastT: T };
  for (const [status, label] of [['LIVE', 'GPS mới cập nhật'], ['BACKGROUND', 'Điểm GPS gần nhất'], ['RECENT', 'GPS trong 5 phút gần đây'], ['OVERTIME', 'Tăng ca']]) {
    assert.deepStrictEqual(teamDotStatus(lost, { status, label }), { state: 'standing', text: label }, `${status}: a still phone that sends nothing is standing, under the label shown before`);
  }
  assert.deepStrictEqual(teamDotStatus(lost, { status: 'LIVE' }), { state: 'standing', text: 'Đứng yên' });
  // Review round 2: location switched off while the app still reports in. No GPS for over 5 minutes is lost signal, not standing.
  assert.deepStrictEqual(teamDotStatus(lost, { status: 'GPS_STALE_HEARTBEAT_RECENT', label: 'App còn tín hiệu · GPS cũ' }), { state: 'lost', text: 'App còn tín hiệu · GPS cũ' });
  assert.strictEqual(teamDotStatus(null, { status: 'GPS_STALE_HEARTBEAT_RECENT', label: 'App còn tín hiệu · GPS cũ' }).state, 'lost');
  for (const status of ['STALE', 'OFFLINE', 'NOT_TRACKING', undefined]) {
    const got = teamDotStatus(lost, { status, label: 'Điểm GPS cũ · chờ cập nhật' });
    assert.strictEqual(got.state, 'lost', `${status}: tracking is not alive, so silence is lost signal`);
    assert.ok(got.text.startsWith('Mất tín hiệu lúc '), got.text);
  }
  // A dot that has fresh points says its own words, whatever the label.
  assert.strictEqual(teamDotStatus(standing, { status: 'OFFLINE', label: 'Chưa có cập nhật mới' }).state, 'standing');
  assert.ok(teamDotStatus(standing, { status: 'LIVE', label: 'GPS mới cập nhật' }).text.startsWith('Dừng từ '));
  assert.deepStrictEqual(teamDotStatus(moving, { status: 'BACKGROUND', label: 'Điểm GPS gần nhất' }), { state: 'moving', text: 'Đang đi · 32 km/h' });
  // A position without a usable time has no engine: the label alone.
  assert.deepStrictEqual(teamDotStatus(null, { status: 'RECENT', label: 'GPS trong 5 phút gần đây' }), { state: 'standing', text: 'GPS trong 5 phút gần đây' });
  assert.deepStrictEqual(teamDotStatus(null, {}), { state: 'lost', text: 'Mất kết nối' });
  console.log('PASS 7: silent dot + GPS within 5 minutes = standing under the old label; silent dot + older GPS = lost signal, even while the app reports in');
}
console.log('ALL PASSED');
