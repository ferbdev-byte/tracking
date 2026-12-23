// B116 GĐ2 bổ sung: ca vào lúc mất mạng được gửi lên khi có mạng lại. Máy chủ gắn cờ ngoài công trình thì app báo lúc đó:
// hộp thoại khi app đang mở, thông báo khi app chạy nền. Trong công trình, trả 200 (đã nhận) hay lỗi thì không báo. Dữ liệu mẫu, không mạng.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const src = path.join(__dirname, '../src');
const compile = file => ts.transpileModule(fs.readFileSync(path.join(src, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture({ appState = 'active', answer }) {
  const alerts = [], notes = [], synced = [], failed = [];
  const queue = [{ eventId: 'e1', userId: 'nv', type: 'START', latitude: 10.1, longitude: 105.1, accuracy: 20, deviceTime: '2026-12-16T00:40:00.000Z' }];
  const siteMessage = { exports: {} };
  vm.runInNewContext(compile('utils/siteMessage.ts'), { module: siteMessage, exports: siteMessage.exports, Math });
  const noop = new Proxy({}, { get: (_, k) => k === '__esModule' ? false : async () => {} });
  const mocks = {
    axios: { default: Object.assign({ post: async () => { if (answer instanceof Error) throw answer; return answer; }, isAxiosError: () => false }, { interceptors: { response: { use() {} } } }) },
    '@react-native-async-storage/async-storage': { default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } },
    eventemitter3: { EventEmitter: class { on() {} emit() {} } },
    './AttendanceQueue': { getUnsyncedAttendances: async () => queue, markAttendancesAsSynced: async ids => { synced.push(...ids); }, markAttendancesAsFailed: async ids => { failed.push(...ids); }, incrementAttendanceRetries: async () => {}, hasPendingStartAttendance: async () => false },
    './TokenStorage': { getAuthToken: async () => 'dummy', removeAuthToken: async () => true, blockAuthSession() {} },
    './DiagnosticHelper': { appendDiagnosticLog: async () => {}, clearDiagnosticData: async () => {}, recordDiagnosticSync: async () => {} },
    '../utils/siteMessage': siteMessage.exports,
    'react-native': { Alert: { alert: (title, body) => alerts.push([title, body]) }, AppState: { currentState: appState } },
    'expo-notifications': { scheduleNotificationAsync: async n => { notes.push(n); } },
  };
  const mod = { exports: {} };
  vm.runInNewContext(compile('services/SyncService.ts'), { module: mod, exports: mod.exports, process: { env: {} }, console: { log() {}, warn() {}, error() {} }, Promise, Date, setTimeout, clearTimeout,
    require: id => id in mocks ? mocks[id] : id.startsWith('./') ? noop : (() => { throw Error('unexpected ' + id); })() });
  return { api: mod.exports, alerts, notes, synced, failed };
}
const OUTSIDE = { status: 201, data: { success: true, data: { id: 'a1', site: { status: 'OUTSIDE', name: 'Bãi A', distanceMeters: 2460 } } } };
const TEXT = 'Ca vào lúc mất mạng đã gửi lên máy chủ. Lúc vào ca, bạn cách Bãi A khoảng 2,5 km. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.';

(async () => {
  let f = fixture({ answer: OUTSIDE });
  await f.api.syncAttendances('nv');
  assert.deepEqual(f.alerts, [['Ngoài công trình', TEXT]]); assert.deepEqual(f.synced, ['e1'], 'the start is still marked sent');
  console.log('PASS: app open: a dialog says the offline start was outside the site');

  f = fixture({ appState: 'background', answer: OUTSIDE });
  await f.api.syncAttendances('nv');
  assert.equal(f.alerts.length, 0); assert.equal(f.notes.length, 1);
  assert.equal(f.notes[0].content.body, TEXT); assert.equal(f.notes[0].trigger, null); assert.deepEqual(f.synced, ['e1']);
  console.log('PASS: app in the background: a notification instead');

  for (const answer of [
    { status: 201, data: { data: { id: 'a1', site: { status: 'INSIDE', name: 'Bãi A', distanceMeters: 0 } } } },
    { status: 201, data: { data: { id: 'a1' } } },
    { status: 200, data: { data: { id: 'a1' }, message: 'Already processed' } },
  ]) {
    f = fixture({ answer }); await f.api.syncAttendances('nv');
    assert.equal(f.alerts.length + f.notes.length, 0); assert.deepEqual(f.synced, ['e1']);
  }
  f = fixture({ answer: Object.assign(Error('422'), { response: { status: 422, data: { code: 'X' } } }) }); await f.api.syncAttendances('nv');
  assert.equal(f.alerts.length + f.notes.length, 0); assert.deepEqual(f.failed, ['e1']);
  console.log('PASS: inside, no site check, already sent or refused: nothing to say');

  // B192c: the server refuses a start that arrives late (422 ATTENDANCE_START_WINDOW): the person is told at once, the event is quarantined.
  const LATE = Object.assign(Error('422'), { response: { status: 422, data: { code: 'ATTENDANCE_START_WINDOW', error: 'Chỉ bấm Vào ca được từ 07:30 đến 08:15 (giờ Việt Nam). Ngoài giờ này thì báo quản lý.' } } });
  const LATE_TEXT = 'Lượt Vào ca lúc mất mạng chưa được máy chủ nhận. Chỉ bấm Vào ca được từ 07:30 đến 08:15 (giờ Việt Nam). Ngoài giờ này thì báo quản lý. Điểm GPS đã ghi vẫn giữ trong máy.';
  f = fixture({ answer: LATE }); await f.api.syncAttendances('nv');
  assert.deepEqual(f.alerts, [['Chưa được vào ca', LATE_TEXT]]); assert.deepEqual(f.failed, ['e1']);
  f = fixture({ appState: 'background', answer: LATE }); await f.api.syncAttendances('nv');
  assert.equal(f.alerts.length, 0); assert.equal(f.notes.length, 1); assert.equal(f.notes[0].content.body, LATE_TEXT); assert.deepEqual(f.failed, ['e1']);
  f = fixture({ answer: Object.assign(Error('422'), { response: { status: 422, data: { code: 'ATTENDANCE_START_WINDOW' } } }) }); await f.api.syncAttendances('nv');
  assert.match(f.alerts[0][1], /Cần quản lý kiểm tra yêu cầu vào ca\./, 'no server text: a plain fallback');
  console.log('PASS: late start refused (422 window): dialog or notification, event quarantined');

  const broken = fixture({ answer: OUTSIDE });
  await assert.doesNotReject(broken.api.tellOutsideSite(null), 'a missing site never breaks the sync');
  assert.equal(broken.alerts[0][1], 'Ca vào lúc mất mạng đã gửi lên máy chủ. Lúc vào ca, bạn ở ngoài công trình được giao. Quản lý sẽ xem lại, bạn cứ làm việc bình thường.');
  console.log('PASS: no name or distance: a plain sentence, never throws');
})().catch(e => { console.error(e); process.exitCode = 1; });
