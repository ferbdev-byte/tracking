// Native delivery/Android scheduling are mocked; policy and callback are production code.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = process.argv[2] || path.resolve(__dirname, '..');
let now = Date.parse('2026-10-26T07:00:00Z');
class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
function load(relative, mocks = {}) {
  const output = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, relative), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { module: output, exports: output.exports, Date: Clock,
    console: { log() {}, warn() {}, error() {} },
    require(id) { if (id in mocks) return mocks[id]; throw Error(`Unexpected dependency: ${id}`); },
  });
  return output.exports;
}
const policy = load('src/utils/trackingPolicy.ts');
const appState = { currentState: 'active' };
let task, running = false, startCalls = 0, stopCalls = 0, serial = 0, syncCalls = 0;
let userId = 'synthetic-gps-user', status = 'ACTIVE', offline = false, overtimeStart = null, lastOptions, lastGap;
const shiftStart = String(now);
const queue = [], diagnostics = [];
// Writes are ignored so each step controls the shift state; the privacy rules themselves are production code.
const storage = { getItem: async key => key === 'user' ? (userId ? JSON.stringify({ id: userId }) : null) : key === 'attendance_shift_status' ? status : key === 'attendance_shift_start_time' ? shiftStart : key === 'attendance_shift_overtime_start' ? overtimeStart : null, setItem: async () => {} };
const privacy = load('src/services/ShiftPrivacy.ts', { '@react-native-async-storage/async-storage': { default: storage }, '../utils/trackingPolicy': policy, './DeveloperGpsPrivacyState': { gpsLocallyPaused: async () => false } });
const live = load('src/services/LiveViewer.ts'); // production filter and viewer mode (B239)
const tracking = load('src/services/BackgroundTasks.ts', {
  './ShiftPrivacy': privacy,
  './LiveViewer': live,
  'expo-task-manager': { defineTask(_name, callback) { task = callback; } },
  'expo-location': { Accuracy: { High: 4 }, hasStartedLocationUpdatesAsync: async () => running,
    startLocationUpdatesAsync: async (_name, options) => { assert.equal(appState.currentState, 'active'); assert.ok(options.foregroundService); startCalls++; running = true; lastOptions = options; },
    stopLocationUpdatesAsync: async () => { stopCalls++; running = false; } },
  'react-native-uuid': { default: { v4: () => `synthetic-${++serial}` } },
  '../utils/trackingPolicy': policy,
  'react-native': { Platform: { OS: 'android' }, AppState: appState, Alert: { alert() {} } },
  'expo-constants': { default: { executionEnvironment: 'standalone' }, ExecutionEnvironment: { StoreClient: 'expo-go' } },
  '@react-native-async-storage/async-storage': { default: storage },
  './LocationQueue': { initDatabase: async () => {}, insertLocation: async (...args) => queue.push({ args, synced: false }) },
  './SyncService': { syncAll: async () => {}, syncLocationsOnly: async (id, gap) => { syncCalls++; lastGap = gap; if (offline) throw Error('simulated network loss'); queue.filter(x => x.args[1] === id).forEach(x => { x.synced = true; }); } },
  './StorageMigration': { ensureMigrated: async () => {} },
  './DiagnosticHelper': { appendDiagnosticLog: async () => {}, recordDiagnosticTaskRun: async info => diagnostics.push(info) },
});
// A motorbike at 36 km/h: about 10 m north per 3-second fix.
const location = (i, accuracy = 8) => ({ timestamp: now, coords: { latitude: 10 + i * 0.00009, longitude: 106, accuracy, speed: 10, heading: 0 } });
const deliver = async (...locations) => task({ data: { locations } });
(async () => {
  assert.equal(await tracking.startBackgroundTracking(), true);
  assert.equal(startCalls, 1);
  appState.currentState = 'background';
  // Five simulated minutes of movement: this checks callbacks, not physical device delivery.
  for (let i = 0; i < 100; i++) { now += 3000; await deliver(location(i)); }
  assert.equal(queue.length, 100);
  assert.equal(syncCalls, 100);
  assert.ok(queue.every(x => x.synced));
  // B228: each stored point is the fix the phone delivered. Smoothing kept points ~9.5 fixes behind the bike (~250 m on the emulator).
  const worst = Math.max(...queue.map((x, i) => Math.abs(x.args[2] - location(i).coords.latitude) * 111320));
  assert.ok(worst < 1, `stored point must be the delivered fix, worst gap ${worst.toFixed(1)} m`);
  assert.equal(queue.at(-1).args[7], new Date(now).toISOString(), 'device timestamp preserved');
  assert.equal(startCalls, 1, 'background delivery does not restart native service');
  // B239: nobody watching keeps the default upload gap; an admin watching sends each fix after 1 s; the mode ends by itself.
  assert.equal(lastGap, undefined, 'nobody watching: default 5 s upload gap');
  live.noteLiveViewer(120000, 1000, now); now += 3000; await deliver(location(100));
  assert.equal(lastGap, 2500, 'an admin watching: fixes go out every 2.5 s (owner rule 2-3 s)');
  assert.equal(startCalls, 1, 'viewer mode does not restart the native service');
  now += 1000; await deliver({ timestamp: now, coords: { ...location(100).coords, latitude: 10.5 } });
  assert.equal(queue.length, 101, 'an impossible jump is not stored');
  assert.equal(diagnostics.at(-1).dropped[0].reason, 'UNSTABLE_FIX');
  now += 120000; await deliver(location(100.5));
  assert.equal(lastGap, undefined, 'two minutes without a viewer: back to the battery-saving gap');
  offline = true; now += 3000; await deliver(location(101));
  assert.equal(queue.at(-1).synced, false, 'network failure preserves the queued point');
  offline = false; now += 3000; await deliver(location(102));
  assert.ok(queue.every(x => x.synced), 'later callback retries pending points');
  const beforeBreak = queue.length;
  status = 'ON_BREAK'; await deliver(location(103));
  assert.equal(queue.length, beforeBreak, 'break privacy');
  assert.equal(diagnostics.at(-1).dropped[0].reason, 'SHIFT_ON_BREAK');
  status = 'ACTIVE'; await deliver(location(104));
  assert.equal(queue.length, beforeBreak + 1, 'GPS callback resumes after break');
  const beforeMissingUser = queue.length;
  userId = null; await deliver(location(105));
  assert.equal(queue.length, beforeMissingUser);
  userId = 'synthetic-gps-user'; await deliver(location(106, 600));
  assert.equal(queue.length, beforeMissingUser, 'reject inaccurate reading');
  assert.equal(diagnostics.at(-1).dropped[0].reason, 'LOW_ACCURACY');
  await task({ error: { message: 'simulated provider error' } });
  assert.equal(queue.length, beforeMissingUser, 'native error cannot fabricate position');
  await tracking.stopBackgroundTracking(); assert.equal(running, false);
  const stopped = stopCalls; await tracking.stopBackgroundTracking(); assert.equal(stopCalls, stopped, 'stop is idempotent after privacy shutdown');
  assert.equal(await tracking.startBackgroundTracking(), false, 'Android cannot restart service from background');
  appState.currentState = 'active'; assert.equal(await tracking.startBackgroundTracking(), true);
  now = Date.parse('2026-10-26T11:00:00Z'); status = 'ACTIVE';
  const beforeCutoff = queue.length; await deliver(location(107));
  assert.equal(queue.length, beforeCutoff, 'regular shift cutoff');
  assert.equal(await tracking.startBackgroundTracking(), false, 'no overtime registration: GPS cannot start after 17:30');
  // §5.3: a shift that registered overtime (17:00–17:29) keeps GPS until 22:00 the same day.
  status = 'OVERTIME'; overtimeStart = '2026-10-26T10:05:00.000Z';
  assert.equal(await tracking.startBackgroundTracking(), true); assert.equal(lastOptions.fieldPulseOvertimeDeadline, Date.parse('2026-10-26T15:00:00Z'), 'native deadline 22:00');
  await deliver(location(108)); assert.equal(queue.length, beforeCutoff + 1, 'overtime point at 18:00 kept');
  now = Date.parse('2026-10-26T14:59:57Z'); await deliver(location(109)); assert.equal(queue.length, beforeCutoff + 2, 'overtime point at 21:59:57 kept');
  now = Date.parse('2026-10-26T15:00:00Z'); await deliver(location(110)); assert.equal(queue.length, beforeCutoff + 2, '22:00 cutoff drops the point');
  assert.equal(running, false, 'GPS stops at the overtime cutoff');
  overtimeStart = '2026-10-25T10:05:00.000Z'; now = Date.parse('2026-10-26T12:00:00Z'); assert.equal(await tracking.startBackgroundTracking(), true, 'stale overtime key falls back to OVERTIME status (17:00)');
  status = 'ACTIVE'; assert.equal(await tracking.startBackgroundTracking(), false, 'yesterday overtime never extends today');
  console.log('PASS: 100 background callbacks with real policy/privacy; each fix stored as delivered at 36 km/h, offline retry, break/resume, ownership, accuracy, native error, restart, 17:30 cutoff and overtime to 22:00');
})().catch(error => { console.error(error); process.exitCode = 1; });
