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

  // B259 (the owner, 27/12 16:05): the employee's own requests reach routes the server has: the list, the send (the typed amount
  // and a note) and the cancel; the person comes from the sign-in, never from the body. No limit and no preset amounts.
  http.calls.length = 0;
  http.handler = async (method, url) => (method === 'get'
    ? { data: { data: [{ id: ID, amount: '1500000', note: 'Sửa xe', status: 'WAITING', createdAt: '2026-12-27T09:00:00.000Z', decidedAt: null, refuseReason: null, advanceState: null }] } }
    : url.endsWith('/cancel') ? { data: { id: ID, status: 'CANCELLED', already: false } } : { data: { id: ID, amount: '1500000', status: 'WAITING' } });
  const list = await A.getMyAdvanceRequests();
  assert.deepEqual(list.map((r) => [r.id, r.amount, r.status]), [[ID, '1500000', 'WAITING']]);
  assert.match(http.calls[0].url, /\/api\/v1\/salary-advances\/mine\/requests$/);
  const kept = await A.askAdvance(ID, '1500000', '  Sửa xe ');
  assert.match(http.calls[1].url, /\/api\/v1\/salary-advances\/mine\/requests$/);
  assert.deepEqual(http.calls[1].body, { id: ID, amount: '1500000', note: 'Sửa xe' }, 'the id, the amount and the note only');
  assert.deepEqual(kept, { id: ID, amount: '1500000', status: 'WAITING' });
  await A.askAdvance(ID, '1500000');
  assert.deepEqual(http.calls[2].body, { id: ID, amount: '1500000' }, 'no note: none is sent');
  await A.cancelAdvanceRequest(ID);
  assert.match(http.calls[3].url, new RegExp(`/api/v1/salary-advances/mine/requests/${ID}/cancel$`));
  assert.ok(http.calls.every((c) => c.config.headers.Authorization === 'Bearer tok'));
  assert.ok(!('getMyAdvanceLimit' in A) && !('advancePicks' in A) && !('ADVANCE_PICKS' in A), 'no limit and no preset amounts');
  const routes = fs.readFileSync(path.join(__dirname, '../../api-server/src/routes/index.ts'), 'utf8');
  for (const r of [/router\.get\('\/salary-advances\/mine\/requests'/, /router\.post\('\/salary-advances\/mine\/requests'/, /router\.post\('\/salary-advances\/mine\/requests\/:id\/cancel'/]) assert.match(routes, r);
  assert.doesNotMatch(routes, /mine\/limit/, 'the server has no limit route');
  ok('api (B259): the list, the send and the cancel call routes the server has, with the token; no limit, no preset amounts');

  // B258 D2 and B259: the sheet's own send and cancel steps (run in a vm with fake calls). A double tap while the first is on its
  // way sends one request with the id made when the sheet opened; one already waiting says how to change the amount; after a
  // cancel the next send gets a new id (the old id answers the cancelled request).
  const sheet = fs.readFileSync(src('components/QuickAdvanceSheet.tsx'), 'utf8');
  const step = sheet.match(/const send = async \(\) => \{[\s\S]*?\n  \};/);
  const undo = sheet.match(/const cancel = async \(r: MyAdvanceRequest\) => \{[\s\S]*?\n  \};/);
  assert.ok(step && undo, 'QuickAdvanceSheet keeps its send and cancel steps');
  const sent = [];
  const answers = [];
  let loads = 0;
  let release = () => {};
  const ctx = {
    sending: { current: false }, idRef: { current: ID }, amount: '1000000', note: 'Sửa xe', setBusy() {}, setAnswer: (a) => answers.push(a),
    hapticFeedback: { success() {}, error() {} }, formatDong: A.formatDong, load: async () => { loads++; }, uuid: { v4: () => 'new-id' },
    askAdvance: (id, amount, note) => { sent.push([id, amount, note]); return new Promise((done) => { release = () => done({ id, amount, status: 'WAITING' }); }); },
    cancelAdvanceRequest: async () => ({ status: 'CANCELLED' }),
  };
  const run = vm.runInNewContext(`${ts.transpile(step[0])}\n${ts.transpile(undo[0])}\n({ send, cancel })`, ctx);
  const first = run.send();
  const second = run.send();
  release();
  await Promise.all([first, second]);
  assert.deepEqual(sent, [[ID, '1000000', 'Sửa xe']], 'one request for a double tap');
  // the answers are made inside the vm: copy them out before comparing (another realm's Object is not this one's)
  assert.deepEqual({ ...answers.at(-1) }, { text: `Đã gửi đề nghị ứng ${A.formatDong('1000000')}. Kế toán duyệt hoặc từ chối, bạn sẽ nhận thông báo.`, ok: true });
  ctx.askAdvance = async () => { throw Object.assign(new Error('HTTP 409'), { response: { status: 409, data: { code: 'REQUEST_WAITING' } } }); };
  await run.send();
  assert.deepEqual({ ...answers.at(-1) }, { text: 'Bạn đang có đề nghị chờ duyệt. Muốn đổi số tiền thì hủy đề nghị đó trước.', ok: false });
  assert.equal(loads, 1, 'the waiting one is shown');
  ctx.askAdvance = async () => { throw new Error('Network Error'); };
  await run.send();
  assert.deepEqual({ ...answers.at(-1) }, { text: 'Chưa gửi được. Kiểm tra mạng rồi bấm lại.', ok: false });
  await run.cancel({ id: ID });
  assert.equal(ctx.idRef.current, 'new-id', 'after a cancel the next send is a new request');
  assert.equal(loads, 2, 'the list is read again after the cancel');
  const handled = 'Kế toán đã xử lý đề nghị này, không hủy được nữa.';
  ctx.cancelAdvanceRequest = async () => { throw Object.assign(new Error('HTTP 409'), { response: { status: 409, data: { error: handled } } }); };
  await run.cancel({ id: ID });
  assert.deepEqual({ ...answers.at(-1) }, { text: handled, ok: false }, "decided a moment ago: the server's words");
  assert.equal(loads, 3, 'and the list shows what it is now');
  ctx.cancelAdvanceRequest = async () => { throw new Error('Network Error'); };
  await run.cancel({ id: ID });
  assert.deepEqual({ ...answers.at(-1) }, { text: 'Chưa hủy được. Kiểm tra mạng rồi bấm lại.', ok: false });
  assert.equal(loads, 3, 'no network: the list stays as it was');
  ok('sheet (B258 D2, B259): a double tap sends one request; a waiting one says how to change it; a cancel gives the next send a new id');

  // B259 (the owner, 27/12 16:05): kế toán answers the requests on the phone too, with the calls the web uses
  http.calls.length = 0;
  http.handler = async (method) => (method === 'get'
    ? { data: { data: [{ id: ID, userId: 'u1', employeeName: 'Nhân viên A', employeeCode: null, amount: '1500000', note: '', createdAt: '2026-12-27T02:00:00.000Z' }] } }
    : { data: { id: ID, already: false } });
  assert.deepEqual((await A.getAdvanceAsks()).map((r) => [r.id, r.amount, r.employeeName]), [[ID, '1500000', 'Nhân viên A']]);
  assert.match(http.calls[0].url, /\/api\/v1\/accounting\/salary-advances\/requests$/);
  await A.approveAdvanceAsk(ID);
  assert.match(http.calls[1].url, new RegExp(`/api/v1/accounting/salary-advances/requests/${ID}/approve$`));
  await A.refuseAdvanceAsk(ID, '  Tháng này đã ứng đủ ');
  assert.match(http.calls[2].url, new RegExp(`/api/v1/accounting/salary-advances/requests/${ID}/refuse$`));
  assert.deepEqual(http.calls[2].body, { reason: 'Tháng này đã ứng đủ' });
  assert.ok(http.calls.every((c) => c.config.headers.Authorization === 'Bearer tok'));
  const acctRoutes = fs.readFileSync(path.join(__dirname, '../../api-server/src/routes/accounting.ts'), 'utf8');
  for (const r of [/router\.get\("\/salary-advances\/requests"/, /router\.post\("\/salary-advances\/requests\/:id\/approve"/, /router\.post\("\/salary-advances\/requests\/:id\/refuse"/]) assert.match(acctRoutes, r);
  const T = require(src('accounting/taskActions.ts'));
  const askJob = { id: ID, title: 'Đề nghị ứng lương', action: { label: 'Duyệt', target: { type: 'SALARY_ADVANCE_REQUEST', id: ID } } };
  assert.deepEqual(T.taskAction('SALARY_ADVANCE_REQUEST', askJob), { label: 'Duyệt', route: 'AdvancePay' }, 'Việc cần làm opens Ứng lương instead of "làm trên máy tính"');
  ok('kế toán (B259): the waiting requests, Duyệt and Từ chối call the routes the web uses; Việc cần làm opens Ứng lương');

  // B259 demo 31/12: Ứng lương said "Đã từ chối đề nghị của …" while that request, its reason box and Gửi từ chối stayed on
  // the screen until the list came back (seconds on a slow network, room for a second tap). Once the server has answered,
  // the request leaves the list in the same step, then the list is read again.
  const pay = fs.readFileSync(src('screens/AdvancePayScreen.tsx'), 'utf8');
  const answered = pay.match(/const answered = \(id: string, msg: string\) => \{[^\n]*\};/);
  assert.ok(answered, 'AdvancePayScreen keeps its answered step');
  assert.match(pay, /<AskRow key=\{a\.id\} a=\{a\} onDone=\{msg => answered\(a\.id, msg\)\} \/>/, 'each row reports its own answer');
  let left = [{ id: 'r1' }, { id: 'r2' }], said = null, reads = 0;
  vm.runInNewContext(`${ts.transpile(answered[0])}\nanswered('r1', 'Đã duyệt')`, {
    setNotice: (m) => { said = m; }, setAsks: (f) => { left = typeof f === 'function' ? f(left) : f; }, load: async () => { reads++; },
  });
  assert.deepEqual(left.map((x) => x.id), ['r2'], 'the answered request leaves the list at once');
  assert.equal(said, 'Đã duyệt');
  assert.equal(reads, 1, 'and the list is read again');
  ok('kế toán (B259): an answered request leaves Ứng lương as soon as the server confirms, then the list is read again');

  console.log(`\n${passed} passed (salary advance on mobile)`);
})().catch((e) => { console.error(e); process.exit(1); });
