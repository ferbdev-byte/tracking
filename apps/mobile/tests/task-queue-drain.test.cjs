// B260 (H1 of B258): a task completion queued while offline and OUTSIDE a shift must go out by itself when the network
// returns or the app comes back to the foreground. Real SQLite (node:sqlite) for the queue, fake network and fake NetInfo/AppState.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
global.__DEV__ = false;
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;

const store = new Map([['user', JSON.stringify({ id: 'u1', role: 'USER' })]]); // no attendance_shift_* keys: not in a shift
const AsyncStorage = { getItem: async k => (store.has(k) ? store.get(k) : null), setItem: async (k, v) => { store.set(k, String(v)); }, removeItem: async k => { store.delete(k); } };
const net = { connected: true, listeners: new Set() };
const NetInfo = {
  fetch: async () => ({ isConnected: net.connected, isInternetReachable: net.connected }),
  addEventListener: fn => { net.listeners.add(fn); return () => net.listeners.delete(fn); },
};
const setNet = connected => { net.connected = connected; for (const fn of [...net.listeners]) fn({ isConnected: connected, isInternetReachable: connected }); };
const app = { state: 'active', listeners: new Set() };
const AppState = {
  get currentState() { return app.state; },
  addEventListener: (type, fn) => { app.listeners.add(fn); return { remove: () => app.listeners.delete(fn) }; },
};
const setApp = state => { app.state = state; for (const fn of [...app.listeners]) fn(state); };
const http = { calls: [], handler: async () => ({ data: {} }) };
const axios = { get: async () => ({ data: {} }), post: async (url, body) => {
  if (!net.connected) throw new Error('Network Error');
  http.calls.push({ method: 'post', url, body });
  if (/\/api\/v1\/papers$/.test(url)) return { data: { id: 'p-sent', status: 'READ', kind: 'INVOICE', pages: [], fields: {}, unsure: [] } };
  if (/\/accounting\/files$/.test(url)) return { data: { id: 'file-1', already: false } };
  return { data: {} };
}, put: async (url, body) => {
  if (!net.connected) { const e = new Error('Network Error'); throw e; } // offline: nothing reaches the server, nothing counts as a PUT
  http.calls.push({ method: 'put', url, body });
  return http.handler(url, body);
} };
let sqlite;
const fakeSqlite = { openDatabaseAsync: async () => {
  sqlite = new DatabaseSync(':memory:');
  return { execAsync: async s => sqlite.exec(s), getAllAsync: async (s, ...a) => sqlite.prepare(s).all(...a), runAsync: async (s, ...a) => sqlite.prepare(s).run(...a) };
} };
Module._load = function (id, parent, main) {
  if (id === 'react-native') return { ...RN, AppState };
  if (id === 'expo-sqlite') return fakeSqlite;
  if (id === 'expo-file-system/legacy' || id === 'expo-file-system') return { documentDirectory: 'file:///docs/', makeDirectoryAsync: async () => {}, copyAsync: async () => {}, deleteAsync: async () => {} };
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: NetInfo };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  return original.call(this, id, parent, main);
};

const src = f => path.join(__dirname, '../src', f);
const Q = require(src('services/TaskQueue.ts'));
const D = require(src('services/TaskQueueDrain.ts'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 1500) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(10); } return false; };
const puts = () => http.calls.filter(c => /\/tasks\//.test(c.url));
const pending = () => Q.listPendingTaskUpdates('u1');
const FAST = { idleMs: 40, backoffMs: [30, 60, 120] };
const drainedEvents = [];
RN.DeviceEventEmitter.addListener(D.TASK_QUEUE_DRAINED, () => drainedEvents.push(Date.now()));

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const reset = async () => { http.calls = []; http.handler = async () => ({ data: {} }); net.connected = true; app.state = 'active'; drainedEvents.length = 0; sqlite && sqlite.exec('DELETE FROM task_updates'); };

test('outside a shift: offline Xong stays queued, network back sends it once by itself, banner source empties', async () => {
  await reset(); await Q.initTaskQueue();
  setNet(false);
  await Q.queueTaskUpdate('TASK', 't1', 'COMPLETED', 'u1');
  const stop = D.startTaskQueueDrain(FAST);
  await sleep(150);
  assert.equal(puts().length, 0, 'offline: nothing is sent');
  assert.equal((await pending()).length, 1, 'the update is still queued');
  setNet(true);
  assert.ok(await until(async () => (await pending()).length === 0), 'queue drains after the network returns');
  assert.equal(puts().length, 1, 'exactly one PUT');
  assert.match(puts()[0].url, /\/api\/v1\/tasks\/t1\/status$/);
  assert.deepEqual(puts()[0].body, { status: 'COMPLETED' });
  assert.equal(drainedEvents.length, 1, 'screens are told once so the banner can go');
  await sleep(150);
  assert.equal(puts().length, 1, 'no repeat after the queue is empty');
  stop();
});

test('an update queued while the app is open and online (no event at all) is still sent by the idle check', async () => {
  await reset();
  const stop = D.startTaskQueueDrain(FAST);
  await Q.queueTaskUpdate('TASK', 't2', 'COMPLETED', 'u1');
  assert.ok(await until(async () => (await pending()).length === 0));
  assert.equal(puts().length, 1);
  stop();
});

test('app back to the foreground sends a waiting update at once', async () => {
  await reset();
  http.handler = async () => { const e = new Error('Network Error'); throw e; }; // server unreachable for now
  await Q.queueTaskUpdate('TASK', 't3', 'COMPLETED', 'u1');
  const stop = D.startTaskQueueDrain({ idleMs: 5000, backoffMs: [5000] }); // slow timers: only the foreground can trigger the next try
  assert.ok(await until(async () => puts().length >= 1), 'first try fails');
  assert.equal((await pending()).length, 1);
  http.handler = async () => ({ data: {} });
  const before = puts().length;
  setApp('background'); setApp('active');
  assert.ok(await until(async () => (await pending()).length === 0), 'foreground drains it');
  assert.equal(puts().length, before + 1);
  stop();
});

test('failures retry with a growing pause, never in a storm', async () => {
  await reset();
  http.handler = async () => { const e = new Error('Network Error'); throw e; };
  await Q.queueTaskUpdate('TASK', 't4', 'COMPLETED', 'u1');
  const stop = D.startTaskQueueDrain({ idleMs: 40, backoffMs: [60, 120, 240] });
  await sleep(400);
  const n = puts().length;
  assert.ok(n >= 2 && n <= 5, `attempts in 400 ms with 60/120/240 pauses: ${n}`);
  assert.equal((await pending()).length, 1, 'still queued, not lost');
  stop();
});

test('the shift loop and the app-level drain together send one PUT, not two', async () => {
  await reset();
  let release;
  http.handler = () => new Promise(r => { release = () => r({ data: {} }); }); // the server answers slowly
  await Q.queueTaskUpdate('TASK', 't5', 'COMPLETED', 'u1');
  const stop = D.startTaskQueueDrain(FAST);
  const viaShiftLoop = Q.syncTaskUpdates('u1'); // what syncAll phase 3 does
  await sleep(120); // the drain also wakes up meanwhile
  setApp('background'); setApp('active');
  await sleep(60);
  assert.equal(puts().length, 1, 'one request is in flight');
  release(); await viaShiftLoop;
  assert.ok(await until(async () => (await pending()).length === 0));
  await sleep(100);
  assert.equal(puts().length, 1, 'still exactly one PUT');
  stop();
});

test('a task the server refuses (403) leaves the queue and is not retried forever', async () => {
  await reset();
  http.handler = async () => { const e = new Error('Forbidden'); e.response = { status: 403, data: { error: 'no' } }; throw e; };
  await Q.queueTaskUpdate('TASK', 't6', 'COMPLETED', 'u1');
  const stop = D.startTaskQueueDrain(FAST);
  assert.ok(await until(async () => (await pending()).length === 0));
  await sleep(150);
  assert.equal(puts().length, 1);
  assert.equal((await Q.getRejectedTaskUpdates('u1')).length, 1, 'kept in the rejected list with the reason');
  stop();
});

test('papers and receipts kept on the phone also go out by themselves outside a shift, only the signed-in person\'s', async () => {
  await reset();
  store.set('papers_kept_v1', JSON.stringify([{ id: 'paper-1', pages: ['file:///docs/a.jpg'], userId: 'u1' }, { id: 'paper-2', pages: ['file:///docs/b.jpg'], userId: 'u2' }]));
  store.set('acct_receipt_queue_v1', JSON.stringify([{ id: 'rc-1', userId: 'u1', pages: ['file:///docs/r1-1.jpg'], sent: [], lineId: null, savedAt: 1 }, { id: 'rc-2', userId: 'u2', pages: ['file:///docs/r2-1.jpg'], sent: [], lineId: null, savedAt: 2 }]));
  setNet(false);
  const stop = D.startTaskQueueDrain(FAST);
  await sleep(150);
  assert.equal(http.calls.length, 0, 'offline: nothing is sent');
  setNet(true);
  assert.ok(await until(async () => JSON.parse(store.get('papers_kept_v1')).length === 1 && JSON.parse(store.get('acct_receipt_queue_v1')).length === 1), 'u1 papers and receipts leave the phone');
  await sleep(150);
  assert.equal(http.calls.filter(c => /\/api\/v1\/papers$/.test(c.url)).length, 1, 'one paper POST');
  assert.equal(http.calls.filter(c => /\/accounting\/files$/.test(c.url)).length, 1, 'one receipt page POST');
  assert.equal(JSON.parse(store.get('papers_kept_v1'))[0].userId, 'u2', "another account's paper stays on the phone");
  assert.equal(JSON.parse(store.get('acct_receipt_queue_v1'))[0].userId, 'u2', "another account's receipt stays");
  stop();
  store.delete('papers_kept_v1'); store.delete('acct_receipt_queue_v1');
});

test('GPS rules untouched: the drain sends no location and does not import the location or shift sync code', async () => {
  const code = fs.readFileSync(src('services/TaskQueueDrain.ts'), 'utf8');
  assert.ok(!/SyncService|LocationQueue|BackgroundTasks|startSyncInterval|syncAll\b/.test(code.replace(/\/\/.*$/gm, '')), 'no import of the GPS or shift sync code');
  await reset();
  await Q.queueTaskUpdate('TASK', 't7', 'COMPLETED', 'u1');
  const stop = D.startTaskQueueDrain(FAST);
  assert.ok(await until(async () => (await pending()).length === 0));
  assert.ok(http.calls.every(c => !/location|attendance|checkin/i.test(c.url)), 'only task URLs were called');
  stop();
});

test('wiring: the bridge is mounted for every signed-in user and the screens refresh when the queue drains', async () => {
  const nav = fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8');
  assert.match(nav, /<TaskQueueBridge\s*\/>/, 'AppNavigator mounts the bridge');
  assert.ok(fs.existsSync(src('components/TaskQueueBridge.tsx')));
  assert.match(fs.readFileSync(src('components/TaskQueueBridge.tsx'), 'utf8'), /startTaskQueueDrain\(/);
  assert.match(fs.readFileSync(src('screens/TasksScreen.tsx'), 'utf8'), /TASK_QUEUE_DRAINED/, 'Việc tab reloads and the banner goes');
  assert.match(fs.readFileSync(src('screens/HomeScreen.tsx'), 'utf8'), /TASK_QUEUE_DRAINED/, 'Hôm nay reloads and the card updates');
  const track = fs.readFileSync(src('screens/TrackingScreen.tsx'), 'utf8');
  assert.match(track, /startSyncInterval\(user\.id\)/, 'in-shift sync loop still there');
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '\n  ', e && e.message); }
  }
  console.log(`Tổng: ${tests.length - failed}/${tests.length} PASS`);
  process.exit(failed ? 1 : 0);
})();
