// B192d kịch bản 11: giờ máy chỉnh nhanh 2 tiếng thì máy chủ (đúng luật) không nhận điểm, nhưng app không báo gì.
// App so giờ máy với header Date của máy chủ thử ở mỗi lần gọi API: lệch từ 3 phút thì báo một lần (hộp thoại khi app mở,
// thông báo khi chạy nền) và giữ dấu cho màn Hôm nay; giờ đúng lại thì xoá dấu. Dữ liệu mẫu, không mạng.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const compile = file => ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture(appState = 'active') {
  const store = new Map(), alerts = [], notes = [];
  const mocks = {
    '@react-native-async-storage/async-storage': { default: { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); }, removeItem: async k => { store.delete(k); } } },
    'react-native': { Alert: { alert: (title, body) => alerts.push([title, body]) }, AppState: { currentState: appState } },
    'expo-notifications': { scheduleNotificationAsync: async n => { notes.push(n); } },
  };
  const mod = { exports: {} };
  vm.runInNewContext(compile('services/ClockSkew.ts'), { module: mod, exports: mod.exports, Promise, Date, Math, require: id => { if (id in mocks) return mocks[id]; throw Error('unexpected ' + id); } });
  return { api: mod.exports, store, alerts, notes };
}
const server = Date.parse('2026-12-23T07:57:28Z');
const header = new Date(server).toUTCString();

(async () => {
  let f = fixture();
  assert.equal(f.api.clockSkewMs(header, server + 2 * 3600000 + 4 * 60000), 2 * 3600000 + 4 * 60000);
  assert.equal(f.api.clockSkewMs(undefined, server), null, 'no Date header: nothing to compare');
  assert.equal(f.api.clockSkewMs('not a date', server), null);
  assert.equal(f.api.clockSkewMessage(2 * 3600000 + 4 * 60000 + 20000), 'Giờ trên máy đang nhanh 2 giờ 4 phút. Vào Cài đặt, bật Đặt giờ tự động để GPS được ghi.');
  assert.equal(f.api.clockSkewMessage(-7 * 60000), 'Giờ trên máy đang chậm 7 phút. Vào Cài đặt, bật Đặt giờ tự động để GPS được ghi.');

  // Fast clock: told once, the mark stays for Hôm nay.
  await f.api.noteServerDate(header, server + 2 * 3600000 + 4 * 60000);
  await f.api.noteServerDate(header, server + 2 * 3600000 + 4 * 60000);
  assert.deepEqual(f.alerts, [['Giờ trên máy bị sai', 'Giờ trên máy đang nhanh 2 giờ 4 phút. Vào Cài đặt, bật Đặt giờ tự động để GPS được ghi.']], 'one dialog, not one per request');
  assert.equal(f.store.get('clock_skew_ms'), String(2 * 3600000 + 4 * 60000));
  // Clock set right again: the mark goes, a later skew is told again.
  await f.api.noteServerDate(header, server + 20000);
  assert.equal(f.store.has('clock_skew_ms'), false);
  await f.api.noteServerDate(header, server - 10 * 60000);
  assert.equal(f.alerts.length, 2);
  console.log('PASS: app open: a fast or slow clock is told once, the mark clears when the clock is right');

  f = fixture('background');
  await f.api.noteServerDate(header, server + 2 * 3600000);
  assert.equal(f.alerts.length, 0); assert.equal(f.notes.length, 1);
  assert.equal(f.notes[0].content.title, 'Giờ trên máy bị sai'); assert.equal(f.notes[0].trigger, null);
  await f.api.noteServerDate(header, server + 2 * 3600000);
  assert.equal(f.notes.length, 1, 'background sync every few seconds does not repeat the notification');
  console.log('PASS: app in the background: one notification instead');

  f = fixture();
  await f.api.noteServerDate(header, server + 2 * 60000);
  await f.api.noteServerDate(undefined, server + 2 * 3600000);
  assert.equal(f.alerts.length + f.notes.length, 0); assert.equal(f.store.size, 0);
  console.log('PASS: under 3 minutes or no Date header: nothing said');

  // Wiring: every answer from our API (success or error) is compared; other hosts are not.
  const sync = fs.readFileSync(path.join(__dirname, '../src/services/SyncService.ts'), 'utf8');
  assert.match(sync, /\(response\) => \{ noteApiDate\(response\); return response; \}/);
  assert.match(sync, /noteApiDate\(error\.response\);/);
  assert.match(sync, /String\(answer\?\.config\?\.url \?\? ''\)\.startsWith\(API_URL \+ '\/'\)\)/, 'host match ends at the path, so tracking-ih70.onrender.com.evil.com does not count');
  const home = fs.readFileSync(path.join(__dirname, '../src/screens/HomeScreen.tsx'), 'utf8');
  assert.match(home, /AsyncStorage\.getItem\(CLOCK_SKEW_KEY\)/);
  console.log('PASS: API answers feed the check, Hôm nay reads the mark');
})().catch(e => { console.error(e); process.exit(1); });
