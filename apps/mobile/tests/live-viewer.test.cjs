// B239: "someone is watching" mode on the phone. Viewer mode on/off, the fix filter on a replayed sample route (made-up
// coordinates, nobody's real trip), and the socket handler that must never start tracking by itself.
const assert = require('assert/strict'), fs = require('fs'), vm = require('vm'), ts = require('typescript'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const load = (file, mocks, ClockDate = Date) => {
  const mod = { exports: {} };
  const js = ts.transpileModule(read(file), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: id => mocks[id], process: { env: {} }, console: { log() {}, warn() {} }, Date: ClockDate, Promise, Math, Number });
  return mod.exports;
};

const live = load('src/services/LiveViewer.ts', {});

// 1. Viewer mode turns on, ends by itself, and cannot be stretched or switched on by junk.
const t0 = 1_800_000_000_000;
assert.equal(live.liveViewerActive(t0), false, 'off until the server says someone is watching');
assert.equal(live.noteLiveViewer(120000, 1000, t0), true);
assert.equal(live.liveViewerActive(t0 + 119999), true);
assert.equal(live.liveViewerActive(t0 + 120000), false, 'ends after 2 minutes without a new signal');
live.noteLiveViewer(10 * 3600 * 1000, 1000, t0);
assert.equal(live.liveViewerActive(t0 + 120001), false, 'a longer value from the server is cut to 2 minutes');
live.resetLiveViewerForTest();
for (const junk of [undefined, null, 'abc', NaN, -5, 0, {}]) assert.equal(live.noteLiveViewer(junk, 1000, t0), false);
assert.equal(live.liveViewerActive(t0), false, 'junk never turns the mode on');
// The app takes only two rhythms from the server. Anything else is refused and changes nothing.
for (const rhythm of [undefined, null, 0, 1, 500, 999, 2000, 3000, 4999, 60000, '1000', -1000, NaN, {}]) assert.equal(live.noteLiveViewer(120000, rhythm, t0), false, `rhythm ${String(rhythm)} is refused`);
assert.equal(live.liveViewerActive(t0), false, 'an unknown rhythm never speeds the phone up');
assert.equal(live.noteLiveViewer(120000, 5000, t0), true, 'the dashboard rhythm is accepted');
assert.equal(live.liveViewerActive(t0), false, 'and it is the normal rhythm: uploads are not sped up');
live.noteLiveViewer(120000, 1000, t0);
live.noteLiveViewer(120000, 5000, t0 + 60000);
assert.equal(live.liveViewerActive(t0 + 119999), true, 'a dashboard viewer does not cut short the faster viewer');
assert.equal(live.liveViewerActive(t0 + 120000), false, 'nor stretch it');
live.resetLiveViewerForTest();

// 2. Replay a sample route: 60 fixes, 3 s apart, about 8 m/s, with one turn. Every clean fix is kept.
const sample = [];
for (let i = 0, lat = 10.7769, lng = 106.7009; i < 60; i++) {
  sample.push({ latitude: lat, longitude: lng, accuracy: 8, time: t0 + i * 3000 });
  if (i < 30) lat += 24 / 111320; else lng += 24 / (111320 * Math.cos(lat * Math.PI / 180));
}
assert.equal(sample.filter(fix => live.keepLiveFix(fix)).length, 60, 'a clean ride loses no fix');

// 3. The same ride with trouble mixed in: only the bad fixes are dropped and the ride goes on right after.
live.resetLiveViewerForTest();
const kept = [], dropped = [];
sample.forEach((fix, i) => {
  const feed = [fix];
  if (i === 10) feed.push({ ...fix, latitude: fix.latitude + 800 / 111320, time: fix.time + 1000, accuracy: 10, bad: 'jump 800 m in 1 s' });
  if (i === 20) feed.push({ ...fix, accuracy: 120, time: fix.time + 1500, bad: 'poor accuracy right after a good fix' });
  for (const item of feed) (live.keepLiveFix(item) ? kept : dropped).push(item);
});
assert.deepEqual(dropped.map(item => item.bad), ['jump 800 m in 1 s', 'poor accuracy right after a good fix']);
assert.equal(kept.length, 60);

// 4. Poor accuracy is still accepted once no good fix has come for 10 s (indoors), and a wrong anchor heals with time.
live.resetLiveViewerForTest();
assert.equal(live.keepLiveFix({ latitude: 10.78, longitude: 106.7, accuracy: 10, time: t0 }), true);
assert.equal(live.keepLiveFix({ latitude: 10.78, longitude: 106.7, accuracy: 90, time: t0 + 4000 }), false);
assert.equal(live.keepLiveFix({ latitude: 10.78, longitude: 106.7, accuracy: 90, time: t0 + 11000 }), true);
const far = { latitude: 10.78 + 600 / 111320, longitude: 106.7, accuracy: 10 };
assert.equal(live.keepLiveFix({ ...far, time: t0 + 12000 }), false, '600 m in 12 s is 180 km/h');
assert.equal(live.keepLiveFix({ ...far, time: t0 + 20000 }), true, 'the same place 20 s after the anchor is a normal ride');

// 4b. A wrong first fix (coarse network fix that claims 40 m but is 2 or 5 km off) costs ONE real fix, not a minute of them.
for (const offKm of [2, 5]) {
  live.resetLiveViewerForTest();
  assert.equal(live.keepLiveFix({ latitude: 10.7769 + offKm * 1000 / 111320, longitude: 106.7009, accuracy: 40, time: t0 - 3000 }), true);
  const ride = sample.slice(0, 20).map(fix => live.keepLiveFix(fix));
  assert.deepEqual(ride, [false, ...Array(19).fill(true)], `${offKm} km wrong anchor: only the first real fix is lost`);
}
// A single jump is still dropped, and so are two jumps that do not agree with each other (one east, one west).
live.resetLiveViewerForTest();
const east = (fix, m) => ({ ...fix, longitude: fix.longitude + m / (111320 * Math.cos(fix.latitude * Math.PI / 180)) });
const jumps = [sample[0], sample[1], { ...east(sample[1], 900), time: sample[1].time + 1000 }, sample[2], { ...east(sample[2], 900), time: sample[2].time + 1000 },
  { ...east(sample[2], -900), time: sample[2].time + 2000 }, sample[3]].map(fix => live.keepLiveFix(fix));
assert.deepEqual(jumps, [true, true, false, true, false, false, true], 'single and disagreeing jumps are dropped, the ride is kept');

// 4c. Phone clock set back while watched: the mode ends instead of lasting the extra hour.
live.resetLiveViewerForTest();
live.noteLiveViewer(120000, 1000, t0);
assert.equal(live.liveViewerActive(t0 - 3600 * 1000), false, 'clock went back an hour: not watched any more');
assert.equal(live.liveViewerActive(t0 + 1000), false, 'and it stays off until the server says so again');
// 4d. The phone answers viewer signals at most once per 30 s, whatever the number of tabs; a clock set back answers at once.
live.resetLiveViewerForTest();
assert.deepEqual([0, 1000, 15000, 29999, 30000, 50000, 60000].map(dt => live.shouldAnswerViewer(t0 + dt)), [true, false, false, false, true, false, true]);
assert.equal(live.shouldAnswerViewer(t0), true, 'clock set back: answers instead of staying silent');
assert.equal(live.shouldAnswerViewer(t0 + 10000), false, 'and counts the 30 s from there');
live.resetLiveViewerForTest();

// 5. Socket handler: the signal alone never starts tracking; with tracking running it answers with the current position.
const run = async (trackingRunning, signal = { ttlMs: 120000, everyMs: 1000 }, { times = 1, prime, coords = { latitude: 10.78, longitude: 106.7, accuracy: 6, speed: 0, heading: 90 }, at } = {}) => {
  const sockets = [], emitted = [], clock = { t: t0 };
  class ClockDate extends Date { constructor(...args) { super(...(args.length ? args : [clock.t])); } static now() { return clock.t; } }
  const viewer = load('src/services/LiveViewer.ts', {}, ClockDate);
  const api = load('src/services/SocketClient.ts', {
    'socket.io-client': { io: () => { const handlers = {}; const socket = { connected: true, active: true, on: (k, fn) => { handlers[k] = fn; return socket; }, connect() {}, disconnect() {}, emit: (...args) => emitted.push([...args, clock.t]), handlers }; sockets.push(socket); return socket; } },
    '@react-native-async-storage/async-storage': { default: { getItem: async () => null } },
    './SyncService': { authEvents: { on() {} } },
    './TokenStorage': { getAuthToken: async () => 'synthetic-token' },
    './ShiftPrivacy': { canCollectLocation: async () => true },
    './LiveViewer': viewer,
    './BackgroundTasks': { isBackgroundTrackingRunning: async () => trackingRunning, startBackgroundTracking: async () => { throw new Error('viewer mode must not start tracking'); } },
    'expo-location': { Accuracy: { High: 4 }, getCurrentPositionAsync: async () => ({ timestamp: clock.t, coords }),
      startLocationUpdatesAsync: async () => { throw new Error('viewer mode must not start tracking'); } },
  }, ClockDate);
  if (prime) prime(viewer);
  await api.connectSocket();
  for (const ms of at || Array(times).fill(0)) { clock.t = t0 + ms; await sockets[0].handlers.live_viewer(typeof signal === 'function' ? signal(ms) : signal); }
  return { emitted, active: viewer.liveViewerActive() };
};

(async () => {
  const off = await run(false);
  assert.equal(off.emitted.length, 0, 'tracking is off: nothing is sent');
  const on = await run(true);
  assert.equal(on.active, true);
  assert.equal(on.emitted.length, 1);
  assert.equal(on.emitted[0][0], 'client_location_update');
  assert.equal(on.emitted[0][1].heading, 90);
  assert.equal(on.emitted[0][1].speed, 0);
  // The dashboard signal: the phone says where it is now, uploads are not sped up. An unknown rhythm does nothing at all.
  const team = await run(true, { ttlMs: 120000, everyMs: 5000 });
  assert.equal(team.active, false);
  assert.equal(team.emitted.length, 1);
  for (const signal of [{ ttlMs: 120000 }, { ttlMs: 120000, everyMs: 250 }, { everyMs: 1000 }, null]) {
    const refused = await run(true, signal);
    assert.equal(refused.active, false);
    assert.equal(refused.emitted.length, 0, 'a signal the app does not accept sends nothing');
  }
  assert.equal((await run(false, { ttlMs: 120000, everyMs: 5000 })).emitted.length, 0, 'tracking is off: the dashboard signal sends nothing');
  assert.equal((await run(true, undefined, { times: 3 })).emitted.length, 1, 'three tabs sending at once get one answer, not three');
  // A person standing still for 5 minutes (no new fix) while the page (every 20 s, a few ms late) and the dashboard
  // (every 20 s, offset) stay open: the viewer never goes 60 s without a point, and the phone answers at most every 30 s.
  const signals = [];
  for (let ms = 0; ms <= 300000; ms += 20000) signals.push({ ms: ms + (ms / 20000) % 3 * 7, everyMs: 1000 }, { ms: ms + 9000, everyMs: 5000 });
  signals.sort((a, b) => a.ms - b.ms);
  const still = await run(true, ms => ({ ttlMs: 120000, everyMs: signals.find(item => item.ms === ms).everyMs }), { at: signals.map(item => item.ms) });
  const times = [...still.emitted.map(args => args[args.length - 1] - t0), 300000];
  const gaps = times.slice(1).map((ms, i) => ms - times[i]);
  assert.ok(still.emitted.every(args => args[0] === 'client_location_update'));
  assert.ok(Math.max(...gaps) <= 60000, `longest silence ${Math.max(...gaps)} ms`);
  assert.ok(Math.min(...gaps.slice(0, -1)) >= 30000, `answers ${Math.min(...gaps.slice(0, -1))} ms apart`);
  assert.ok(still.emitted.length >= 8 && still.emitted.length <= 11, `${still.emitted.length} answers in 5 minutes for ${signals.length} signals`);
  const jumpy = await run(true, undefined, { prime: v => v.keepLiveFix({ latitude: 10.78, longitude: 106.7, accuracy: 6, time: t0 - 1000 }), coords: { latitude: 10.83, longitude: 106.7, accuracy: 6, speed: 0, heading: 90 } });
  assert.equal(jumpy.emitted.length, 0, 'the answer goes through the same jump filter: 5.5 km in 1 s is not sent');

  // 6. The mode's own code has no way to start or restart tracking, and the background task only shortens the upload gap.
  assert.doesNotMatch(read('src/services/LiveViewer.ts'), /startLocationUpdatesAsync|startBackgroundTracking|expo-location/);
  const handler = read('src/services/SocketClient.ts').split("socket.on('live_viewer'")[1].split("socket.on('force_logout'")[0];
  assert.doesNotMatch(handler, /startLocationUpdatesAsync|startBackgroundTracking/);
  assert.match(read('src/services/BackgroundTasks.ts'), /syncLocationsOnly\(userId, liveViewerActive\(\) \? LIVE_UPLOAD_GAP_MS : undefined\)/);
  assert.match(read('src/services/BackgroundTasks.ts'), /timeInterval: LOCATION_TRACKING_INTERVAL_MS,\s+distanceInterval: LOCATION_TRACKING_DISTANCE_M,/, 'native cadence is unchanged');
  console.log('PASS: viewer mode on/off, 2-minute cap, only the two allowed rhythms accepted, sample route replay with bad fixes dropped, socket signal never starts tracking');
})().catch(error => { console.error(error); process.exitCode = 1; });
