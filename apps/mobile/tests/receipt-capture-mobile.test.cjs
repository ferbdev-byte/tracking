// Chụp hóa đơn và Việc cần làm trên điện thoại (B116 GĐ1): which screen each job opens, where "Vừa chi X đ" goes, the words the
// receipt screen shows, the queue that keeps a receipt on the phone without a network, and the big button on Hôm nay.
// Rendered with react-native-web and a fake axios / file system; no Expo, camera or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
const call = method => async (url, ...rest) => { http.calls.push({ method, url, body: method === 'get' ? undefined : rest[0] }); return http.handler(method, url, rest); };
const axios = { get: call('get'), put: call('put'), post: call('post') };
const store = new Map();
const AsyncStorage = { getItem: async k => (store.has(k) ? store.get(k) : null), setItem: async (k, v) => { store.set(k, String(v)); }, removeItem: async k => { store.delete(k); } };
const disk = new Set();
const FileSystem = {
  documentDirectory: 'file:///doc/', cacheDirectory: 'file:///cache/',
  makeDirectoryAsync: async () => {},
  copyAsync: async ({ from, to }) => { if (!disk.has(from)) throw new Error('no file'); disk.add(to); },
  deleteAsync: async uri => { disk.delete(uri); },
};
const anim = { duration() { return anim; }, delay() { return anim; } };
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }), launchImageLibraryAsync: async () => ({ canceled: true }) };
  if (id === 'expo-image-manipulator') return { manipulateAsync: async uri => ({ uri }), SaveFormat: { JPEG: 'jpeg' } };
  if (id === 'expo-file-system/legacy') return FileSystem;
  if (id === 'expo-notifications') return new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {}, easConfig: { projectId: 'x' } } };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g'), Rect: el('rect'), Line: el('line'), Polyline: el('polyline') }; }
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true }) } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: anim };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const src = f => path.join(__dirname, '../src', f);
const plain = v => JSON.parse(JSON.stringify(v));
const T = require(src('accounting/taskActions.ts'));
const R = require(src('accounting/receiptFlow.ts'));
const push = require(src('services/PushNotifications.ts'));
const inbox = require(src('utils/inbox.ts'));
const Screen = require(src('screens/ReceiptCaptureScreen.tsx'));
const Dash = require(src('components/home/HomeDashboard.tsx')).default;
const render = el => renderToStaticMarkup(el);
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };
const LINE = '11111111-2222-4333-8444-555555555555';
const netDown = () => { throw new Error('Network Error'); };
const refused = () => { const e = new Error('400'); e.response = { status: 400, data: { error: 'Không phải ảnh.' } }; throw e; };

(async () => {
  // ---------- Việc cần làm: one button per job ----------
  const entry = id => ({ id: 'x', title: 'Mua vật tư', action: { target: { type: 'ENTRY', id } } });
  assert.deepEqual(plain(T.taskAction('MISSING_DOCUMENT', entry('e1'))), { label: 'Chụp hóa đơn', route: 'EntryDetail', params: { id: 'e1' } });
  assert.deepEqual(plain(T.taskAction('REVIEW', entry('e2'))), { label: 'Xem hồ sơ', route: 'EntryDetail', params: { id: 'e2' } });
  assert.deepEqual(plain(T.taskAction('BANK_UNCLASSIFIED', { id: 'b', title: 'x' })), { label: 'Chọn khoản này là gì', route: 'BankFeed' });
  assert.deepEqual(plain(T.taskAction('BANK_TO_BOOK', { id: 'b', title: 'x' })), { label: 'Ghi sổ', route: 'BankFeed' });
  assert.equal(T.taskAction('REVIEW', { id: 'x', title: 'x', action: { target: { type: 'PERIOD', id: 'p' } } }), null, 'only records open a record');
  assert.equal(T.taskAction('REVIEW', { id: 'x', title: 'x' }), null);
  assert.equal(T.taskAction('PERIOD_CLOSE', entry('e3')), null, 'a job the phone has no screen for gets no button');
  ok('Việc cần làm: records open the record (Chụp hóa đơn when the paper is missing), ACB jobs open Biến động ACB, others none');

  // ---------- "Vừa chi X đ": push and bell ----------
  assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_BANK_OUT', userId: 'a', lineId: LINE, amount: '2300000' }, 'a')),
    { screen: 'ReceiptCapture', params: { lineId: LINE, amount: '2300000' } });
  assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_BANK_OUT', userId: 'a', lineId: 'not-a-uuid', amount: '2300000' }, 'a')),
    { screen: 'ReceiptCapture', params: {} }, 'a bad line id opens the plain camera, and no amount without its line');
  assert.deepEqual(plain(push.notificationDestination({ type: 'ACCOUNTING_BANK_OUT', userId: 'a', lineId: LINE, amount: '1e9' }, 'a')),
    { screen: 'ReceiptCapture', params: { lineId: LINE } });
  assert.equal(push.notificationDestination({ type: 'ACCOUNTING_BANK_OUT', userId: 'a', lineId: LINE }, 'b'), null, 'another account on this phone');
  assert.deepEqual(plain(inbox.inboxDestination('ACCOUNTING_BANK_OUT', LINE)), { screen: 'ReceiptCapture' });
  ok('Vừa chi: the push opens the camera for that ACB line (checked ids only), the bell opens the camera');

  // ---------- the words ----------
  assert.equal(R.money('8500000'), '8.500.000 đ');
  assert.equal(R.money(null), '0 đ');
  assert.equal(R.dayText('2026-12-18'), '18/12/2026');
  assert.equal(R.dayText('18/12'), '');
  assert.deepEqual(plain(R.readingRows({ kind: 'INVOICE', amount: '8500000', date: '2026-12-18', seller: 'Cửa hàng Minh Phát', reference: null })),
    [['Số tiền', '8.500.000 đ'], ['Ngày', '18/12/2026'], ['Người bán', 'Cửa hàng Minh Phát']]);
  assert.deepEqual(plain(R.readingRows({ kind: 'OTHER', amount: null, date: null, seller: null, reference: null })), [], 'only what the machine really read');
  assert.equal(R.lineText({ date: '2026-12-18', amount: '8500000' }), 'Khớp dòng ACB 18/12/2026 · tiền ra 8.500.000 đ');
  ok('words: money, day, what the machine read, the matching ACB line');

  // ---------- the queue ----------
  disk.add('file:///cache/a.jpg'); disk.add('file:///cache/b.jpg');
  const kept = await R.keepReceipt('u1', ['file:///cache/a.jpg', 'file:///cache/b.jpg'], LINE, [], 1000);
  assert.equal(kept.pages.length, 2);
  assert.ok(kept.pages.every(p => p.startsWith('file:///doc/hoa-don-cho-gui/') && disk.has(p)), 'copied out of the cache');
  assert.ok(!disk.has('file:///cache/a.jpg') && !disk.has('file:///cache/b.jpg'), 'cache copies deleted');
  disk.add('file:///cache/c.jpg');
  await R.keepReceipt('u2', ['file:///cache/c.jpg'], null, [], 2000);
  assert.equal(await R.keptCount('u1'), 1);
  assert.equal(await R.keptCount('u2'), 1);
  assert.equal(await R.keptCount(null), 0);

  // no network: nothing lost
  http.calls = []; http.handler = async () => netDown();
  assert.deepEqual(plain(await R.sendKept('u1')), { sent: 0, left: 1 });
  assert.ok(kept.pages.every(p => disk.has(p)));

  // the connection drops after the first page: that page is remembered and never sent again
  let n = 0;
  http.calls = []; http.handler = async (method, url) => {
    if (method === 'post' && url.endsWith('/accounting/files')) { if (++n === 2) netDown(); return { data: { id: `f${n}`, already: false } }; }
    throw new Error(`unexpected ${method} ${url}`);
  };
  assert.deepEqual(plain(await R.sendKept('u1')), { sent: 0, left: 1 });
  assert.deepEqual(plain(JSON.parse(store.get('acct_receipt_queue_v1')).find(q => q.userId === 'u1').sent), ['f1']);

  // network back: the second page goes up, both are paired with the line, the copies deleted; u2's receipt untouched
  http.calls = []; http.handler = async (method, url, rest) => {
    if (method === 'post' && url.endsWith('/accounting/files')) return { data: { id: 'f2', already: false } };
    if (method === 'post' && url.endsWith('/pair')) { assert.equal(rest[0].lineId, LINE); return { data: { already: false, entryId: null, documentId: null } }; }
    throw new Error(`unexpected ${method} ${url}`);
  };
  assert.deepEqual(plain(await R.sendKept('u1')), { sent: 1, left: 0 });
  assert.deepEqual(http.calls.map(c => c.url.replace(/^.*\/accounting/, '')), ['/files', '/files/f1/pair', '/files/f2/pair']);
  assert.ok(kept.pages.every(p => !disk.has(p)), 'sent copies deleted');
  assert.equal(await R.keptCount('u2'), 1, 'another account on this phone keeps its own receipt');

  // the server refuses a page: kept on the phone, nothing deleted
  http.calls = []; http.handler = async () => refused();
  assert.deepEqual(plain(await R.sendKept('u2')), { sent: 0, left: 1 });
  // a refused pairing (someone else paired the line) still sends the photo: it waits in Chờ ghép
  disk.add('file:///cache/d.jpg');
  await R.keepReceipt('u3', ['file:///cache/d.jpg'], LINE, [], 3000);
  http.calls = []; http.handler = async (method, url) => {
    if (url.endsWith('/accounting/files')) return { data: { id: 'f9', already: false } };
    const e = new Error('409'); e.response = { status: 409, data: { error: 'Ảnh này đã ghép với một dòng ACB khác.' } }; throw e;
  };
  assert.deepEqual(plain(await R.sendKept('u3')), { sent: 1, left: 0 });
  ok('queue: kept off the cache, sent when the network is back, pages never sent twice, other accounts untouched');

  // ---------- the screen ----------
  const nav = { navigate() {}, goBack() {} };
  const plainScreen = render(h(Screen.default, { navigation: nav, route: { params: {} } }));
  assert.doesNotMatch(plainScreen, /Màn này để|Xem cách làm/, 'B240f: UI_GON is on, no screen draws its purpose line');
  assert.match(plainScreen, /Chụp tờ 1/);
  assert.match(plainScreen, /Chọn ảnh có sẵn/);
  assert.doesNotMatch(plainScreen, /Khoản vừa chi/);
  const fromPush = render(h(Screen.default, { navigation: nav, route: { params: { lineId: LINE, amount: '2300000' } } }));
  assert.match(fromPush, /Khoản vừa chi 2\.300\.000 đ\. Ảnh sẽ lưu vào khoản này\./);
  assert.doesNotMatch(render(h(Screen.default, { navigation: nav, route: { params: { lineId: 'x', amount: '2300000' } } })), /Khoản vừa chi/, 'a bad id is ignored');
  ok('screen: one button to start, no purpose line (UI_GON on); from the push it names the amount');

  // ---------- Hôm nay ----------
  const base = { name: 'Lê Kế Toán', status: 'NO_SHIFT', elapsed: '00h 00m', online: true, pending: 0, locationPermission: true, loading: false, canStart: false,
    salaryUnread: false, payrollUnread: false, showStaff: false, notices: [], todos: [], onStart() {}, onRefresh() {}, now: Date.parse('2026-12-15T03:00:00Z') };
  const went = [];
  const accountant = render(h(Dash, { ...base, onNavigate: r => went.push(r), finance: { tasks: 4, missing: 2, adjustments: null, route: 'FinanceTab' } }));
  assert.match(accountant, /Chụp hóa đơn/);
  assert.match(accountant, /aria-label="Chụp hóa đơn, máy tự tìm dòng ACB"/);
  assert.doesNotMatch(render(h(Dash, { ...base, onNavigate() {} })), /Chụp hóa đơn/, 'staff never see it');
  const navSrc = fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8');
  assert.match(navSrc, /<Stack.Screen name="ReceiptCapture" component=\{ReceiptCaptureScreen\} \/>/);
  ok('Hôm nay: big Chụp hóa đơn button for accounting roles only; the screen is on the stack');

  console.log(`${passed} receipt capture checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
