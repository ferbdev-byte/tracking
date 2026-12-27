// Ứng lương on the phone (owner 2026-11-06): the notice opens the right advance, the list shows only my own advances, the words never claim money was received.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
global.__DEV__ = false;
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
const http = { calls: [], handler: async () => ({ data: {} }) };
const call = method => async (url, ...rest) => { http.calls.push({ method, url, body: method === 'get' ? undefined : rest[0], config: method === 'get' ? rest[0] : rest[1] }); return http.handler(method, url, rest); };
const axios = { get: call('get'), put: call('put'), post: call('post') };
const store = new Map();
const AsyncStorage = { getItem: async k => (store.has(k) ? store.get(k) : null), setItem: async (k, v) => { store.set(k, String(v)); }, removeItem: async k => { store.delete(k); } };
const anim = { duration() { return anim; }, delay() { return anim; } };
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }) };
  if (id === 'expo-notifications') return new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {}, easConfig: { projectId: 'x' } } };
  if (id === 'expo-device') return { isDevice: true };
  if (id === 'react-native-webview') return { WebView: () => null };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === 'expo-local-authentication') return { hasHardwareAsync: async () => true, isEnrolledAsync: async () => true, supportedAuthenticationTypesAsync: async () => [1], authenticateAsync: async () => ({ success: true }), AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 } };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g') }; }
  if (id === 'expo-sqlite') return { openDatabaseAsync: async () => ({ execAsync: async () => {}, getAllAsync: async () => [], runAsync: async () => ({}) }) };
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true }) } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: anim };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  if (id === '../services/SyncService') return { syncAll: async () => {} };
  if (id === '../navigation/AppNavigator') return { TEAM_ROLES: ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT'], CUSTOM_TAB_BAR_HEIGHT: 72 };
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const src = f => path.join(__dirname, '../src', f);
const I = require(src('utils/inbox.ts'));
const Push = require(src('services/PushNotifications.ts'));
const A = require(src('api/salaryAdvance.ts'));
const List = require(src('components/SalaryAdvanceList.tsx')).default;
const ID = '8f0f2b4c-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
let passed = 0;
const ok = (name) => { passed++; console.log(`✓ ${name}`); };

(async () => {
  assert.equal(I.inboxKind('SALARY_ADVANCE'), 'pay');
  assert.deepEqual(I.inboxDestination('SALARY_ADVANCE', ID), { screen: 'SalaryList', params: { tab: 'advance', advanceId: ID } });
  assert.deepEqual(I.inboxDestination('SALARY_ADVANCE', 'not-an-id'), { screen: 'SalaryList', params: { tab: 'advance' } }, 'a malformed id is never passed on');
  assert.deepEqual(I.inboxDestination('SALARY_SLIP'), { screen: 'SalaryList' }, 'older notices unchanged');
  ok('inbox: a salary-advance notice is a pay notice and opens Lương › Ứng lương on that advance');

  assert.deepEqual(Push.notificationDestination({ type: 'SALARY_ADVANCE', salaryAdvanceId: ID, userId: 'u1' }, 'u1'), { screen: 'SalaryList', params: { tab: 'advance', advanceId: ID } });
  assert.equal(Push.notificationDestination({ type: 'SALARY_ADVANCE', salaryAdvanceId: ID, userId: 'u2' }, 'u1'), null, "another person's push opens nothing");
  ok('push: tapping the push opens the same advance; never for another signed-in person');

  http.calls.length = 0;
  http.handler = async () => ({ data: { data: [{ id: ID, amount: '1500000', advanceDate: '2026-11-06', state: 'WAITING_TRANSFER', transferredAt: null, payrollPeriodName: null }] } });
  const mine = await A.getMySalaryAdvances();
  assert.equal(mine.length, 1);
  assert.match(http.calls[0].url, /\/api\/v1\/salary-advances\/mine$/);
  assert.equal(http.calls[0].config.headers.Authorization, 'Bearer tok');
  ok('api: reads only /salary-advances/mine with the signed-in token');

  for (const st of ['WAITING_TRANSFER', 'TRANSFERRED', 'RECONCILED', 'PAYROLL_DONE']) {
    const t = A.advanceStateText(st);
    assert.ok(t.label && t.detail, st);
    assert.doesNotMatch(`${t.label} ${t.detail}`, /đã nhận tiền|nhận được tiền/i, 'never claims the money was received');
  }
  assert.equal(A.advanceStateText('WAITING_TRANSFER').label, 'Chờ chuyển khoản');
  assert.equal(A.advanceStateText('TRANSFERRED').label, 'Đã ghi chuyển khoản');
  assert.equal(A.formatDong('1500000'), '1.500.000 đ');
  assert.equal(A.dayLabel('2026-11-06'), '06/11/2026');
  ok('words: states in plain Vietnamese, never "đã nhận tiền"');

  const markup = renderToStaticMarkup(h(List, { focusId: ID }));
  assert.match(markup, /Đang tải ứng lương/);
  ok('list: shows a loading state first (then the server list)');

  const screen = fs.readFileSync(src('screens/SalaryListScreen.tsx'), 'utf8');
  assert.match(screen, /key: 'advance', label: 'Ứng lương'/);
  assert.match(screen, /<SalaryAdvanceList focusId=\{params\.advanceId \?\? null\} \/>/);
  const inbox = fs.readFileSync(src('screens/NotificationsScreen.tsx'), 'utf8');
  assert.match(inbox, /inboxDestination\(n\.type, \(n as any\)\.resourceId\)/);
  ok('screens: Lương has an "Ứng lương" tab; the inbox passes the notice\'s record id');

  // B259 (B258 D1): the two calls of Ứng lương 1 chạm reach routes the server has, in the shape the phone reads
  http.calls.length = 0;
  http.handler = async (method, url) => (url.endsWith('/mine/limit') ? { data: { max: '1500000' } } : { data: { id: ID, amount: '1000000' } });
  const max = await A.getMyAdvanceLimit();
  assert.equal(max, 1500000, 'the server sends the limit as text; the phone reads a number');
  assert.deepEqual(A.advancePicks(max), [500000, 1000000], 'only the amounts within what is left');
  assert.match(http.calls[0].url, /\/api\/v1\/salary-advances\/mine\/limit$/);
  assert.equal(http.calls[0].config.headers.Authorization, 'Bearer tok');
  const kept = await A.askAdvance(ID, 1000000);
  assert.match(http.calls[1].url, /\/api\/v1\/salary-advances\/mine\/requests$/);
  assert.deepEqual(http.calls[1].body, { id: ID, amount: '1000000' }, 'the id and the amount only: the server takes the person from the sign-in');
  assert.equal(http.calls[1].config.headers.Authorization, 'Bearer tok');
  assert.deepEqual(kept, { id: ID, amount: '1000000' });
  const routes = fs.readFileSync(path.join(__dirname, '../../api-server/src/routes/index.ts'), 'utf8');
  assert.match(routes, /router\.get\('\/salary-advances\/mine\/limit'[\s\S]*?res\.json\(\{ max: /, 'the server answers the limit as { max }');
  assert.match(routes, /router\.post\('\/salary-advances\/mine\/requests'[\s\S]*?\.json\(\{ id: kept\.id, amount: kept\.amount \}\)/, 'the server answers the ask as { id, amount }');
  ok('api (B259): the limit and the ask call routes the server has, with the token; the limit text reads as a number');

  // B258 D2: the sheet's own send step (run in a vm with fake calls): a double tap while the first is on its way sends one ask,
  // with the id made when the sheet opened; over the limit (422) says so and claims nothing
  const sheet = fs.readFileSync(src('components/QuickAdvanceSheet.tsx'), 'utf8');
  const step = sheet.match(/const send = async \(amount: number\) => \{[\s\S]*?\n  \};/);
  assert.ok(step, 'QuickAdvanceSheet keeps its send step');
  const sent = [];
  const answers = [];
  let release = () => {};
  const ctx = {
    sending: { current: false }, idRef: { current: ID }, setBusy() {}, setAnswer: (a) => answers.push(a),
    hapticFeedback: { success() {}, error() {} }, formatDong: A.formatDong,
    askAdvance: (id, amount) => { sent.push([id, amount]); return new Promise((done) => { release = () => done({ id, amount: String(amount) }); }); },
  };
  const send = vm.runInNewContext(`${ts.transpile(step[0])}\nsend`, ctx);
  const first = send(1000000);
  const second = send(1000000);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(sent, [[ID, 1000000]], 'one ask for a double tap');
  // the answers are made inside the vm: copy them out before comparing (another realm's Object is not this one's)
  assert.deepEqual({ ...answers.at(-1) }, { text: `Đã gửi xin ứng ${A.formatDong('1000000')}. Kế toán sẽ xem và chuyển khoản.`, ok: true });
  ctx.askAdvance = async () => { throw Object.assign(new Error('HTTP 422'), { response: { status: 422 } }); };
  await send(2000000);
  assert.deepEqual({ ...answers.at(-1) }, { text: 'Số này vượt hạn mức. Chọn số nhỏ hơn.', ok: false });
  ok('sheet (B258 D2): a double tap sends one ask with the id made on open; over the limit says so, nothing claimed');

  console.log(`\n${passed} passed (salary advance on mobile)`);
})().catch((e) => { console.error(e); process.exit(1); });
