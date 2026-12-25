// B244c: the Ca làm screen queues a check-in, shows "Đã check-in", then sendCheckinNow posts it with the 60 s the screen
// used to wait. A refusal comes back as the server's message, a network failure stays queued for the sync pass, and the
// sync pass skips a check-in while the screen is sending it (one upload per photo). SyncService runs with its imports mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

const queue = { rows: [], synced: [], failed: [], retries: [] };
const posts = [], logs = [];
let reply = async () => ({ status: 201 });
const axios = {
  interceptors: { request: { use() {} }, response: { use() {} } },
  isAxiosError: () => false,
  post: (url, body, config) => { const call = { url, body, config }; posts.push(call); return reply(call); },
};
class FakeForm { constructor() { this.parts = []; } append(k, v) { this.parts.push([k, v]); } get(k) { return this.parts.find(p => p[0] === k)?.[1]; } }
const mocks = {
  axios: { __esModule: true, default: axios },
  eventemitter3: { EventEmitter: class { on() {} emit() {} } },
  './CheckinQueue': {
    getUnsyncedCheckins: async () => queue.rows,
    markCheckinsAsSynced: async ids => { queue.synced.push(...ids); },
    markCheckinsAsFailed: async (ids, reason) => { queue.failed.push([...ids, reason]); },
    incrementCheckinRetries: async ids => { queue.retries.push(...ids); },
  },
  './TokenStorage': { getAuthToken: async () => 'tok', removeAuthToken: async () => {}, blockAuthSession: async () => {} },
  './DiagnosticHelper': { appendDiagnosticLog: async line => { logs.push(line); }, clearDiagnosticData: async () => {}, recordDiagnosticSync: async () => {} },
};
const generic = new Proxy({}, { get: (_, key) => key === '__esModule' ? true : key === 'default' ? {} : async () => undefined });
const out = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/services/SyncService.ts'), 'utf8'), {
  compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: out, exports: out.exports, console: { log() {}, warn() {}, error() {} }, process: { env: { EXPO_PUBLIC_API_URL: 'https://api.test' } },
  FormData: FakeForm, setTimeout, clearTimeout, require: id => mocks[id] || generic });
const { sendCheckinNow, isCheckinSending, syncCheckins } = out.exports;

const row = (eventId, extra = {}) => ({ eventId, latitude: 10.1, longitude: 106.2, accuracy: 12, deviceTime: '2026-12-25T04:00:00.000Z',
  type: 'REGULAR', imageUri: `file:///data/${eventId}.jpg`, locationUnavailable: 0, ...extra });
const sent = id => posts.filter(p => p.body.get('eventId') === id);
process.exitCode = 1; // a promise left hanging ends the run without the PASS line: count that as a failure

(async () => {
  // Sent at once with the 60 s; the upload and the server's answer are timed in the app log.
  reply = async ({ config }) => { config.onUploadProgress({ loaded: 512, total: 100 * 1024 }); config.onUploadProgress({ loaded: 100 * 1024, total: 100 * 1024 }); return { status: 201 }; };
  const first = sendCheckinNow('u1', row('c1'));
  assert.equal(isCheckinSending('c1'), true, 'marked as sending before its first await');
  assert.equal(await first, null);
  assert.equal(isCheckinSending('c1'), false);
  assert.equal(posts[0].url, 'https://api.test/api/v1/checkins');
  assert.equal(posts[0].config.timeout, 60000, 'the 60 s the screen used to wait');
  assert.equal(posts[0].config.headers.Authorization, 'Bearer tok');
  assert.equal(posts[0].body.get('eventId'), 'c1');
  assert.equal(posts[0].body.get('photo').uri, 'file:///data/c1.jpg');
  assert.equal(posts[0].body.get('latitude'), '10.1');
  assert.deepEqual(queue.synced, ['c1']);
  assert.match(logs.at(-1), /^\[CHECKIN_SEND\] upload=\d+ms server=\d+ms kb=100 status=201$/);

  // Refused for good: the message comes back for the alert, the row is kept with its photo (-1).
  reply = async () => { throw { response: { status: 403, data: { error: 'Cannot check-in outside of an active shift' } } }; };
  assert.equal(await sendCheckinNow('u1', row('c2')), 'Cannot check-in outside of an active shift');
  assert.deepEqual(queue.failed.at(-1), ['c2', 'OUT_OF_SHIFT']);
  assert.match(logs.at(-1), /^\[CHECKIN_SEND\] total=\d+ms status=403$/, 'no progress events: one total time');
  reply = async () => { throw { response: { status: 400, data: { error: 'Invalid input data' } } }; };
  assert.equal(await sendCheckinNow('u1', row('c2b')), 'Invalid input data');
  assert.deepEqual(queue.failed.at(-1), ['c2b', 'HTTP_400']);

  // Network failure: not refused, stays queued with a retry ("Chưa gửi, sẽ tự gửi lại").
  reply = async () => { throw new Error('Network Error'); };
  assert.equal(await sendCheckinNow('u1', row('c3')), null);
  assert.deepEqual(queue.retries, ['c3']);
  assert.match(logs.at(-1), /status=network$/);

  // Overtime check-in without a photo or a position: no photo part, no coordinates.
  reply = async () => ({ status: 201 });
  await sendCheckinNow('u1', row('c4', { imageUri: '', type: 'OVERTIME', latitude: null, longitude: null, accuracy: null, locationUnavailable: 1 }));
  assert.equal(sent('c4')[0].body.get('photo'), undefined);
  assert.equal(sent('c4')[0].body.get('latitude'), undefined);
  assert.equal(sent('c4')[0].body.get('type'), 'OVERTIME');

  // While the screen is still sending c5, a sync pass skips it and sends the rest with its own 10 s.
  let release;
  // Only the first c5 request waits; a second one (the bug this guards against) is answered at once and counted below.
  reply = ({ body }) => body.get('eventId') === 'c5' && !release ? new Promise(done => { release = () => done({ status: 201 }); }) : Promise.resolve({ status: 201 });
  const slow = sendCheckinNow('u1', row('c5'));
  queue.rows = [row('c5'), row('c6')];
  await syncCheckins('u1');
  assert.equal(sent('c6').length, 1);
  assert.equal(sent('c6')[0].config.timeout, 10000, 'the sync pass keeps its 10 s');
  assert.equal(typeof release, 'function', 'the screen request is in flight');
  release(); await slow;
  assert.equal(sent('c5').length, 1, 'one upload of c5: the screen\'s');
  assert.equal(isCheckinSending('c5'), false);

  // Once the screen is done, a row still queued is the sync pass's again; a 429 still ends the pass.
  reply = async ({ body }) => { if (body.get('eventId') === 'c7') throw { response: { status: 429, headers: {} } }; return { status: 201 }; };
  queue.rows = [row('c7'), row('c8')];
  await syncCheckins('u1');
  assert.equal(sent('c7').length, 1);
  assert.equal(sent('c8').length, 0, '429 ends the pass, as before');
  assert.ok(queue.retries.includes('c7'));

  process.exitCode = 0;
  console.log('PASS checkin-send-now: sent with 60 s, refusal message, network retry, no photo, one upload while sending, 429 stop');
})().catch(error => { console.error(error); process.exit(1); });
