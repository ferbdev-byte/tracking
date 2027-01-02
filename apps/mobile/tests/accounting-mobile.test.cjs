// Kế toán trên điện thoại (Giai đoạn 3, master plan): the accountant's tab and Hôm nay card, the one-screen quick entry with an
// optional receipt photo (exact request order, ids reused on retry, nothing written twice), Ứng lương from the phone, the
// missing-receipt list and the record screen. Rendered with react-native-web and a fake axios; no Expo, camera or network.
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
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }), launchImageLibraryAsync: async () => ({ canceled: true }) };
  if (id === 'expo-image-manipulator') return { manipulateAsync: async uri => ({ uri }), SaveFormat: { JPEG: 'jpeg' } };
  if (id === 'expo-file-system/legacy') return { cacheDirectory: 'file:///cache/', downloadAsync: async (url, target) => ({ status: 200, uri: target }) };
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
const E = require(src('api/accountingEntry.ts'));
const F = require(src('api/finance.ts'));
const A = require(src('api/salaryAdvance.ts'));
const Fin = require(src('screens/FinanceScreen.tsx'));
const Quick = require(src('screens/QuickEntryScreen.tsx'));
const Pay = require(src('screens/AdvancePayScreen.tsx'));
const Docs = require(src('screens/DocumentsScreen.tsx')).default;
const Detail = require(src('screens/EntryDetailScreen.tsx'));
const render = el => renderToStaticMarkup(el);
const nav = () => { const calls = []; return { calls, navigate: (...a) => calls.push(['navigate', ...a]), goBack: () => calls.push(['back']) }; };
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };
const ENTRY = '11111111-2222-4333-8444-555555555555', PAY = 'abcdef12-3456-4789-8abc-def012345678';
const form = over => ({ kind: 'EXPENSE', title: 'Mua dầu máy', party: 'Cửa hàng Minh Phát', amount: '350000', date: '2026-11-06', paid: true, method: 'CASH', accountId: '', photoUri: '', ...over });
const notFound = () => { const e = new Error('404'); e.response = { status: 404, data: { error: 'Không tìm thấy hồ sơ.' } }; throw e; };

(async () => {
  // ---------- pure rules ----------
  assert.equal(E.digitsOf('3.500.000 đ'), '3500000');
  assert.equal(E.digitsOf('00012'), '12');
  assert.equal(E.groupDigits('3500000'), '3.500.000');
  assert.equal(E.paymentReference('EXPENSE', PAY, '2026-11-06'), 'PC-20261106-ABCDEF', 'same format as the web');
  assert.equal(E.paymentReference('INCOME', PAY, '2026-11-06'), 'PT-20261106-ABCDEF');
  assert.equal(E.paymentReference('ADVANCE', PAY, '2026-11-06'), 'PC-20261106-ABCDEF', 'money handed out is money out');
  assert.equal(A.transferReference('8f0f2b4c-1a2b-4c3d-8e9f-0a1b2c3d4e5f'), 'CK-UL-8F0F2B4C', 'same reference as the web');
  ok('amounts, references: same formats as the web; a retry sends the same reference');

  const none = E.bankChoice([]), one = E.bankChoice([{ id: 'a1', name: 'TK công ty' }]), many = E.bankChoice([{ id: 'a1', name: 'A' }, { id: 'a2', name: 'B' }]);
  assert.equal(E.transferAccount(one, ''), 'a1');
  assert.equal(E.transferAccount(many, ''), null);
  assert.equal(E.transferAccount(many, 'a2'), 'a2');
  assert.equal(E.transferAccount(many, 'zz'), null, 'only an account of the list');
  assert.equal(E.canPayNow(form({ method: 'BANK' }), none), false, 'no company bank account: the money line waits');
  assert.equal(E.canPayNow(form({ method: 'BANK' }), one), true);
  assert.equal(E.canPayNow(form({ method: 'CASH' }), null), true, 'cash never needs an account');
  assert.equal(E.canPayNow(form({ paid: false }), one), false);
  ok('bank: the only company account, the chosen one, or none (record saved, money later)');

  assert.deepEqual(E.quickProblems(form(), one), []);
  assert.deepEqual(E.quickProblems(form({ title: ' ', amount: '' }), one), ['Ghi nội dung khoản tiền.', 'Nhập số tiền.']);
  assert.deepEqual(E.quickProblems(form({ kind: 'ADVANCE', party: '', title: '' }), one), ['Ghi mục đích ứng.', 'Chọn nhân viên nhận ứng.']);
  assert.deepEqual(E.quickProblems(form({ method: '' }), one), ['Chọn tiền mặt hay chuyển khoản.']);
  assert.deepEqual(E.quickProblems(form({ method: 'BANK' }), many), ['Chọn tài khoản ngân hàng đã chuyển hoặc nhận tiền.']);
  assert.deepEqual(E.quickProblems(form({ party: '' }), one), [], 'who is optional for thu/chi');
  assert.deepEqual(E.quickProblems(form({ amount: '1234567890123' }), one), ['Nhập số tiền.'], 'over 999.999.999.999 is refused');
  ok('form: four things to fill, the rest optional; problems in plain words');

  const f1 = form({ photoUri: 'file:///p.jpg' });
  assert.deepEqual(E.quickSteps(null, f1, true), ['create', 'photo', 'post', 'pay']);
  assert.deepEqual(E.quickSteps({ status: 'DRAFT', documents: 0, paid: '0' }, f1, true), ['photo', 'post', 'pay'], 'record saved before the drop');
  assert.deepEqual(E.quickSteps({ status: 'DRAFT', documents: 1, paid: '0' }, f1, true), ['post', 'pay'], 'photo already stored');
  assert.deepEqual(E.quickSteps({ status: 'APPROVED', documents: 1, paid: '0' }, f1, true), ['pay']);
  assert.deepEqual(E.quickSteps({ status: 'APPROVED', documents: 1, paid: '350000' }, f1, true), [], 'everything already written: nothing is sent again');
  assert.deepEqual(E.quickSteps(null, form({ paid: false }), false), ['create', 'post']);
  ok('steps: a retry continues where it stopped and never repeats a step');

  assert.deepEqual(E.entryStateText({ kind: 'EXPENSE', status: 'APPROVED', paid: '350000', amount: '350000' }), { record: 'Đã ghi nhận', money: 'Đã chi đủ' });
  assert.deepEqual(E.entryStateText({ kind: 'INCOME', status: 'DRAFT', paid: '0', amount: '100' }), { record: 'Bản nháp', money: 'Chưa thu' });
  assert.deepEqual(E.entryStateText({ kind: 'ADVANCE', status: 'APPROVED', paid: '500', amount: '1000' }), { record: 'Đã ghi nhận', money: 'Đã đưa một phần' });
  ok('state words: the same as the web');

  // ---------- the request sequence the phone sends ----------
  const server = { entry: null, docs: 0, version: 0 };
  http.calls = [];
  http.handler = async (method, url, rest) => {
    if (method === 'get' && url.endsWith(`/accounting/entries/${ENTRY}`)) {
      if (!server.entry) notFound();
      return { data: { entry: { ...server.entry, version: server.version, documents: server.docs }, documents: [] } };
    }
    if (method === 'post' && url.endsWith('/accounting/entries')) { server.entry = { id: ENTRY, status: 'DRAFT', paid: '0' }; server.version = 1; return { data: { id: ENTRY } }; }
    if (method === 'post' && url.endsWith('/documents')) { server.docs++; server.version++; return { data: { success: true } }; }
    if (method === 'post' && url.endsWith('/transition')) { server.entry.status = 'APPROVED'; server.version++; return { data: { success: true } }; }
    if (method === 'post' && url.endsWith('/payments')) { server.entry.paid = '350000'; server.version++; return { data: { success: true } }; }
    throw new Error(`unexpected ${method} ${url}`);
  };
  const seen = [];
  const out = await E.recordQuick(f1, { entryId: ENTRY, payId: PAY }, null, step => seen.push(step));
  assert.deepEqual(seen, ['create', 'photo', 'post', 'pay']);
  assert.deepEqual(out, { entryId: ENTRY, paymentWaiting: false, waitingOwner: false });
  const writes = http.calls.filter(c => c.method === 'post');
  assert.deepEqual(writes.map(c => c.url.replace(/^.*\/api\/v1/, '')), ['/accounting/entries', `/accounting/entries/${ENTRY}/documents`, `/accounting/entries/${ENTRY}/transition`, `/accounting/entries/${ENTRY}/payments`]);
  assert.deepEqual(writes[0].body, { id: ENTRY, kind: 'EXPENSE', title: 'Mua dầu máy', party: 'Cửa hàng Minh Phát', category: 'Khác', amount: '350000', date: '2026-11-06', note: '', missingDocumentReason: '' });
  assert.ok(writes[1].body instanceof FormData && writes[1].body.get('version') === '1', 'the photo is sent with the version read just before');
  assert.equal(writes[1].config.headers['Content-Type'], 'multipart/form-data');
  assert.deepEqual(writes[2].body, { action: 'POST', version: 2, note: '' });
  assert.deepEqual(writes[3].body, { id: PAY, version: 3, amount: '350000', date: '2026-11-06', method: 'CASH', reference: 'PC-20261106-ABCDEF', note: '', bankBalanceAfter: '' });
  assert.ok(http.calls.every(c => (c.config?.headers?.Authorization) === 'Bearer tok'), 'every call carries the signed-in token');
  ok('quick expense: record → photo → ghi nhận → payment, each at the current version, with the signed-in token');

  http.calls = [];
  const again = await E.recordQuick(f1, { entryId: ENTRY, payId: PAY }, null);
  assert.equal(http.calls.filter(c => c.method === 'post').length, 0, 'pressing again after success writes nothing');
  assert.equal(again.entryId, ENTRY);
  ok('pressing again after success sends no write');

  // dropped after the photo: the next press only records and pays
  Object.assign(server, { entry: { id: ENTRY, status: 'DRAFT', paid: '0' }, docs: 1, version: 2 });
  http.calls = [];
  await E.recordQuick(f1, { entryId: ENTRY, payId: PAY }, null);
  assert.deepEqual(http.calls.filter(c => c.method === 'post').map(c => c.url.split('/').pop()), ['transition', 'payments']);
  ok('retry after a dropped connection: only the missing steps are sent');

  // no receipt yet: the expense is saved with the "bổ sung sau" reason; a bank transfer without a company account waits
  Object.assign(server, { entry: null, docs: 0, version: 0 });
  http.calls = [];
  const noBank = await E.recordQuick(form({ method: 'BANK' }), { entryId: ENTRY, payId: PAY }, none);
  const w2 = http.calls.filter(c => c.method === 'post');
  assert.equal(w2[0].body.missingDocumentReason, 'Chưa có chứng từ khi ghi; bổ sung sau.');
  assert.deepEqual(w2.map(c => c.url.split('/').pop()), ['entries', 'transition'], 'no payment line without a company bank account');
  assert.equal(noBank.paymentWaiting, true);
  Object.assign(server, { entry: null, docs: 0, version: 0 });
  http.calls = [];
  await E.recordQuick(form({ method: 'BANK', kind: 'INCOME', party: '' }), { entryId: ENTRY, payId: PAY }, one);
  const w3 = http.calls.filter(c => c.method === 'post');
  assert.equal(w3[0].body.noParty, true, 'no counterparty: said explicitly, never a made-up name');
  assert.equal(w3[0].body.missingDocumentReason, '', 'income needs no receipt reason');
  assert.equal(w3.at(-1).body.accountId, 'a1');
  assert.equal(w3.at(-1).body.reference, 'PT-20261106-ABCDEF');
  ok('no receipt: saved as "bổ sung sau"; transfer goes through the company account or waits');

  // B116 GĐ1: above the owner's limit the server refuses "ghi nhận"; the phone sends "Xin chi" and writes no money line
  assert.deepEqual(E.quickSteps({ status: 'SUBMITTED', documents: 0, paid: '0' }, form(), true), [], 'waiting for the owner: nothing to send');
  Object.assign(server, { entry: null, docs: 0, version: 0 });
  const plainTransition = http.handler;
  http.handler = async (method, url, rest) => {
    if (method === 'post' && url.endsWith('/transition') && rest[0].action === 'POST') {
      const e = new Error('403'); e.response = { status: 403, data: { code: 'NEEDS_OWNER_APPROVAL', error: 'cần chủ công ty duyệt' } }; throw e;
    }
    if (method === 'post' && url.endsWith('/transition')) { server.entry.status = 'SUBMITTED'; server.version++; return { data: { success: true } }; }
    return plainTransition(method, url, rest);
  };
  http.calls = [];
  const big = await E.recordQuick(form({ amount: '6000000' }), { entryId: ENTRY, payId: PAY }, null);
  const w4 = http.calls.filter(c => c.method === 'post');
  assert.deepEqual(w4.map(c => c.body.action || c.url.split('/').pop()), ['entries', 'POST', 'SUBMIT'], 'asked instead, no payment line');
  assert.equal(big.waitingOwner, true);
  http.calls = [];
  assert.equal((await E.recordQuick(form({ amount: '6000000' }), { entryId: ENTRY, payId: PAY }, null)).waitingOwner, true);
  assert.equal(http.calls.filter(c => c.method === 'post').length, 0, 'pressing again while it waits writes nothing');
  http.handler = plainTransition;
  ok('above the owner\'s limit: "Xin chi" is sent, the money waits for the approval');

  // ---------- receipts, lists, Ứng lương ----------
  http.calls = [];
  http.handler = async (method, url) => {
    if (url.endsWith(`/accounting/entries/${ENTRY}`)) return { data: { entry: { id: ENTRY, status: 'APPROVED', version: 7, documents: 0, paid: '0' }, documents: [] } };
    if (url.endsWith('/documents/missing')) return { data: { data: [{ id: ENTRY, kind: 'EXPENSE', title: 'Mua dầu', party: 'Nhà xe', amount: '150000', date: '2026-11-05', status: 'APPROVED', missingDocumentReason: 'x' }] } };
    return { data: { success: true } };
  };
  await E.attachPhoto(ENTRY, 'file:///r.jpg');
  const up = http.calls.find(c => c.method === 'post');
  assert.match(up.url, new RegExp(`/api/v1/accounting/entries/${ENTRY}/documents$`));
  assert.equal(up.body.get('version'), '7');
  const missing = await F.getMissingDocuments();
  assert.equal(missing[0].title, 'Mua dầu');
  assert.match(http.calls.at(-1).url, /\/api\/v1\/accounting\/documents\/missing$/);
  assert.equal(await E.downloadDocument({ id: 'd1', name: 'chung-tu.jpg', mime: 'image/jpeg', createdAt: '' }), 'file:///cache/chung-tu-d1.jpg');
  assert.equal(F.openTaskCount([{ id: 'REVIEW', total: 2 }, { id: 'PAYROLL_ADJUSTMENT_WAITING', total: 5 }, { id: 'MISSING_DOCUMENT', total: 1 }]), 3, 'same count as the web');
  ok('receipts: attached at the current version, downloaded with the token into the app cache; missing list read from the server');

  http.calls = [];
  http.handler = async () => ({ data: { batchId: 'b', created: ['x', 'y'], existing: [], notified: ['x', 'y'] } });
  assert.deepEqual(A.advanceItems({ u1: '1500000', u2: '', u3: '0', u4: '2000000' }), [{ userId: 'u1', amount: '1500000' }, { userId: 'u4', amount: '2000000' }]);
  assert.equal(A.advanceTotal({ u1: '1500000', u4: '2000000' }), 3500000);
  await A.confirmAdvances('batch-1', [{ userId: 'u1', amount: '1500000' }]);
  assert.match(http.calls[0].url, /\/api\/v1\/accounting\/salary-advances\/batch$/);
  assert.deepEqual(http.calls[0].body, { batchId: 'batch-1', items: [{ userId: 'u1', amount: '1500000' }] });
  await A.confirmAdvances('batch-2', [{ userId: 'u1', amount: '1500000' }, { userId: 'u4', amount: '2000000' }], '  ứng giữa tháng  ');
  assert.deepEqual(http.calls[1].body, { batchId: 'batch-2', items: [{ userId: 'u1', amount: '1500000', note: 'ứng giữa tháng' }, { userId: 'u4', amount: '2000000', note: 'ứng giữa tháng' }] }, 'one note for the confirmation, trimmed, on each advance');
  await A.confirmAdvances('batch-3', [{ userId: 'u1', amount: '1500000' }], '   ');
  assert.deepEqual(http.calls[2].body, { batchId: 'batch-3', items: [{ userId: 'u1', amount: '1500000' }] }, 'a blank note is not sent');
  http.calls = [];
  http.handler = async () => ({ data: { id: 'a', already: false, notified: true, inBooks: false } });
  await A.markAdvanceTransferred('8f0f2b4c-1a2b-4c3d-8e9f-0a1b2c3d4e5f');
  assert.match(http.calls[0].url, /\/salary-advances\/8f0f2b4c-1a2b-4c3d-8e9f-0a1b2c3d4e5f\/transfer$/);
  assert.deepEqual(http.calls[0].body, { method: 'BANK', reference: 'CK-UL-8F0F2B4C' });
  ok('Ứng lương: one confirmation per batch id, transfer marked with the web\'s reference');

  // ---------- screens ----------
  const acts = render(h(Fin.QuickActions, { onGo() {} }));
  for (const label of ['Ghi khoản chi', 'Ghi khoản thu', 'Ứng lương', 'Ứng tiền công việc', 'Chụp chứng từ']) assert.match(acts, new RegExp(`aria-label="${label}"`));
  const goes = [];
  Fin.QuickActions({ onGo: (r, p) => goes.push([r, p]) }).props.children.forEach(el => el.props.onPress());
  assert.deepEqual(goes, [['QuickEntry', { kind: 'EXPENSE' }], ['QuickEntry', { kind: 'INCOME' }], ['AdvancePay', undefined], ['QuickEntry', { kind: 'ADVANCE' }], ['Documents', undefined]]);
  assert.match(render(h(Fin.MissingDocs, { list: [], onOpen() {} })), /Không có khoản chi nào đang thiếu chứng từ/);
  const md = render(h(Fin.MissingDocs, { list: missing, onOpen() {} }));
  assert.match(md, /aria-label="Mua dầu, 150\.000 ₫, ngày 05\/11\/2026, thiếu chứng từ, mở hồ sơ"/);
  const tabHub = render(h(Fin.default, { navigation: nav(), route: { name: 'FinanceTab' } }));
  assert.match(tabHub, /Kế toán/);
  assert.doesNotMatch(tabHub, /aria-label="Quay lại"/, 'as a tab there is no back button');
  assert.match(render(h(Fin.default, { navigation: nav(), route: { name: 'Finance' } })), /aria-label="Quay lại"/);
  assert.doesNotMatch(fs.readFileSync(src('screens/FinanceScreen.tsx'), 'utf8'), /chỉ xem/, 'the hub is no longer read-only');
  assert.match(tabHub, /aria-label="Ghi khoản: chọn chi, thu, ứng lương, ứng tiền công việc hoặc chụp chứng từ"/, 'one primary action opens the five jobs');
  ok('Kế toán hub: five jobs behind the one "Ghi khoản" button, missing receipts, tab without a back button');

  // ---------- figure tiles take the web's tints by meaning (owner 06/11/2026, option 3) ----------
  const { FigureTile } = require(src('components/ui/index.ts'));
  const tilesOf = el => {
    const out = {};
    const walk = n => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object' || !n.props) return;
      if (n.type === FigureTile) out[n.props.label] = [n.props.tint || 'white', n.props.valueTone || null];
      walk(n.props.children);
    };
    walk(el);
    return out;
  };
  const monthEl = Fin.MonthTiles({ cash: [{ direction: 'IN', method: 'BANK', amount: '100' }], open: { review: 0, adjustments: 0, payment: 0, advanceBalance: '0', overdue: 2, receivable: '5', payable: '7' } });
  const H = require(src('theme/uiHuong.ts')).UI_HUONG === 'h';
  if (H) {
    // hướng H (Liquid Glass ít màu): the month figures are lines on the glass with no tint; only money in takes the good
    // colour, money out stays plain ink (never orange), the overdue count is the note under what is still to pay
    const { Fig } = require(src('components/desk/desk.tsx'));
    const figs = {};
    const walk = n => { if (Array.isArray(n)) return n.forEach(walk); if (!n || typeof n !== 'object' || !n.props) return; if (n.type === Fig) figs[n.props.label] = [n.props.good ? 'good' : n.props.bad ? 'bad' : 'plain', n.props.note || null]; walk(n.props.children); };
    walk(monthEl);
    assert.deepEqual(figs, { 'Thu tháng này': ['good', null], 'Chi tháng này': ['plain', null], 'Còn phải thu': ['plain', null], 'Còn phải trả': ['plain', '2 quá hạn'] }, 'H: money in is good, the rest plain, never orange');
  } else assert.deepEqual(Object.fromEntries(Object.entries(tilesOf(monthEl)).map(([k, [t]]) => [k, t])),
    { 'Thu tháng này': 'green', 'Chi tháng này': 'slate', 'Còn phải thu': 'blue', 'Còn phải trả': 'amber' }, 'same tint as the web for the same meaning; money out is slate, never orange');
  const Sheet = require(src('screens/MyTimesheetScreen.tsx'));
  const sheetFull = { totalWorkDays: 18, lateCount: 2, totalWorkHours: 140, totalOvertimeHours: 3.5, approvedLeaveDays: 1, unauthorizedLeaveDays: 1, forgotEndShiftDays: 1 };
  if (H) {
    // hướng H, one family (owner 02/01 02:44): every count on the quiet block, spoken as "label: value"; a count that needs
    // a look (late, unexcused absence, unclosed shift) takes the refusal colour, and only when it is not zero
    const B = require(src('theme/bloom.ts')).bloomLook;
    const hTiles = el => {
      const out = {};
      const walk = n => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!n || typeof n !== 'object' || !n.props) return;
        if (n.props.accessible && n.props.accessibilityLabel) {
          const [value, label] = n.props.children, k = label.props.children;
          assert.ok(n.props.accessibilityLabel.startsWith(`${k}: `), n.props.accessibilityLabel);
          out[k] = [].concat(value.props.style).filter(x => x && x.color).pop().color === B.bad ? 'bad' : 'plain';
          return;
        }
        walk(n.props.children);
      };
      walk(el);
      return out;
    };
    assert.deepEqual(hTiles(Sheet.SummaryTiles({ s: sheetFull })), { 'Ngày công': 'plain', 'Đi trễ': 'bad', 'Tăng ca': 'plain', 'Nghỉ phép': 'plain', 'Vắng': 'bad', 'Quên kết ca': 'bad' },
      'H: late/absence/unclosed counts take the refusal colour when not zero');
    assert.deepEqual(Object.values(hTiles(Sheet.SummaryTiles({ s: null }))).filter(t => t !== 'plain'), [], 'zero counts carry no status colour');
  } else {
    assert.deepEqual(tilesOf(Sheet.SummaryTiles({ s: sheetFull })), {
      'Ngày công': ['blue', null], 'Đi trễ': ['white', 'danger'], 'Tăng ca': ['amber', null], 'Nghỉ phép': ['violet', null], 'Vắng': ['violet', 'danger'], 'Quên kết ca': ['white', 'warn'],
    }, 'HR tiles as the web; late/absence/unclosed counts take the status colour only when not zero');
    assert.deepEqual(Object.values(tilesOf(Sheet.SummaryTiles({ s: null }))).map(([, tone]) => tone).filter(Boolean), [], 'zero counts carry no status colour');
  }
  const homeSrc = fs.readFileSync(src('components/home/HomeDashboard.tsx'), 'utf8');
  assert.match(homeSrc, /<FigureTile tint="blue" label="Công chuẩn"/);
  assert.match(homeSrc, /<FigureTile tint="violet" label="Ngày nghỉ"/);
  assert.match(homeSrc, /<FigureTile label=\{salaryLabel\}/, 'the salary has no web tile: white');
  assert.match(homeSrc, /<FigureTile key=\{k\} label=\{k\} value=\{n\} format=\{String\} onPress/, 'Kế toán hôm nay counts stay white, as on the web');
  // Emulator acceptance 06/11/2026: on 320 dp (and 360 dp with a 130% system font) "11.116.461.111" showed as "11.116.461…",
  // "Điều chỉnh lương chờ duyệt" as "Điều chỉnh lương ch…" and the tab "Công việc" as "Công vi…".
  const CountUpType = require(src('components/ui/CountUp.tsx')).default;
  const parts = [];
  const collect = n => { if (Array.isArray(n)) return n.forEach(collect); if (!n || typeof n !== 'object' || !n.props) return; parts.push(n); collect(n.props.children); };
  collect(FigureTile({ label: 'Điều chỉnh lương chờ duyệt', value: 11116461111, format: String }));
  const labelEl = parts.find(n => n.props.children === 'Điều chỉnh lương chờ duyệt');
  assert.ok(labelEl && labelEl.props.numberOfLines === undefined, 'a long tile label wraps instead of being cut');
  const amountEl = parts.find(n => n.type === CountUpType);
  assert.ok(amountEl && amountEl.props.numberOfLines === 1 && amountEl.props.adjustsFontSizeToFit === true && amountEl.props.minimumFontScale >= 0.72,
    'a long amount shrinks to fit its one line (never below 13 px on an 18 px figure), never cut');
  assert.match(fs.readFileSync(src('components/ui/CountUp.tsx'), 'utf8'), /adjustsFontSizeToFit=\{adjustsFontSizeToFit\} minimumFontScale=\{minimumFontScale\}/, 'CountUp passes the fit props to its Text');
  assert.match(fs.readFileSync(src('navigation/TabBar.tsx'), 'utf8'), /styles\.tabTextActive\]\} numberOfLines=\{1\} adjustsFontSizeToFit minimumFontScale=\{0\.75\}/, 'tab labels shrink instead of being cut');
  const sheetSrc = fs.readFileSync(src('screens/MyTimesheetScreen.tsx'), 'utf8');
  assert.doesNotMatch(sheetSrc, /100 \/ 7/, 'seven 100/7 % cells overflow one row on Android: CN wrapped and dates sat under the wrong weekday');
  // Đề xuất B240 replaced the calendar of small cells (and its 14.28 % week rows) with one full-width day chart.
  assert.match(sheetSrc, /<DayBars cells=\{cells\} details=\{data\.details\} selected=\{day\}/, 'Ngày công draws every day as a bar across the full width');
  ok('figure tiles: web tints by meaning (blue/green/amber/violet/slate), counts white, no orange');

  const qe = render(h(Quick.default, { navigation: nav(), route: { params: { kind: 'EXPENSE' } } }));
  for (const s of ['Ghi khoản chi', 'Số tiền', 'Nội dung', 'Người nhận tiền (không bắt buộc)', 'Đã chi', 'Tiền mặt', 'Chụp ảnh', 'Chọn ảnh', 'Chưa có chứng từ vẫn lưu được']) assert.ok(qe.includes(s), s);
  assert.doesNotMatch(qe, /Bước 1|Bước 2/, 'one screen, no wizard');
  const adv = render(h(Quick.default, { navigation: nav(), route: { params: { kind: 'ADVANCE' } } }));
  for (const s of ['Ứng tiền công việc', 'Mục đích ứng', 'Nhân viên nhận ứng', 'Đang tải danh sách nhân viên', 'Đã đưa tiền']) assert.ok(adv.includes(s), s);
  assert.doesNotMatch(adv, /aria-label="Loại khoản"/, 'a work advance is not switched to thu/chi');
  const pay = render(h(Pay.default, { navigation: nav() }));
  for (const s of ['Ứng lương', 'Tìm theo tên hoặc mã nhân viên', 'Nhập số tiền để xác nhận', 'Chờ chuyển khoản', 'Ghi chú cho lần ứng lương này']) assert.ok(pay.includes(s), s);
  const wr = render(h(Pay.WaitingRow, { a: { id: 'a', userId: 'u', entryId: 'e', amount: '1500000', advanceDate: '2026-11-06', state: 'WAITING_TRANSFER', employeeName: 'Nguyễn Văn An', employeeCode: null, transferredAt: null, inBooks: false }, onDone() {} }));
  assert.match(wr, /aria-label="Đã chuyển khoản cho Nguyễn Văn An"/);
  assert.doesNotMatch(wr, /đã nhận tiền/i);
  assert.doesNotMatch(wr, /Ghi chú:/, 'no note line when the advance has no note');
  const wrNote = render(h(Pay.WaitingRow, { a: { id: 'b', userId: 'u', entryId: 'e', amount: '1500000', advanceDate: '2026-11-06', state: 'WAITING_TRANSFER', employeeName: 'Nguyễn Văn An', employeeCode: null, transferredAt: null, inBooks: false, note: 'ứng giữa tháng' }, onDone() {} }));
  assert.match(wrNote, /Ghi chú: ứng giữa tháng/);
  // B259: an employee's request on Ứng lương: name, amount, the day it was sent (Vietnam time), the note; Duyệt and Từ chối.
  // Từ chối needs a reason first; one press answers once even on a double tap.
  const ask = render(h(Pay.AskRow, { a: { id: 'q', userId: 'u', employeeName: 'Nguyễn Văn An', employeeCode: null, amount: '1500000', note: 'Sửa xe', createdAt: '2026-12-26T18:30:00.000Z' }, onDone() {} }));
  if (H) assert.match(ask, /aria-label="Đề nghị của Nguyễn Văn An, 1\.500\.000 đ, gửi ngày 27\/12\/2026"/, 'H: the name and the amount are two lines, read out together');
  else assert.match(ask, /Nguyễn Văn An · 1\.500\.000 đ/);
  assert.match(ask, /Gửi ngày 27\/12\/2026 · Sửa xe/, 'the day in Vietnam time');
  assert.match(ask, /aria-label="Duyệt đề nghị của Nguyễn Văn An"/);
  assert.match(ask, /aria-label="Từ chối đề nghị của Nguyễn Văn An"/);
  const paySrc = fs.readFileSync(src('screens/AdvancePayScreen.tsx'), 'utf8');
  assert.match(paySrc, /title="Gửi từ chối"[^\n]*disabled=\{busy \|\| !reason\.trim\(\)\}/, 'Từ chối needs a reason first');
  const actStep = paySrc.match(/const act = async \(job: \(\) => Promise<string>, failed: string\) => \{[\s\S]*?\n  \};/);
  assert.ok(actStep, 'AskRow keeps its one-press step');
  const said = [], errs = [];
  let jobs = 0, finish = () => {};
  const act = require('node:vm').runInNewContext(`${ts.transpile(actStep[0])}\nact`, {
    sending: { current: false }, setBusy() {}, setError: (e) => errs.push(e), hapticFeedback: { success() {} },
    onDone: (m) => said.push(m), sendError: (e, f) => `${f} (${e.message})`,
  });
  const job = () => { jobs++; return new Promise((done) => { finish = () => done('Đã duyệt'); }); };
  const first = act(job, 'Chưa duyệt được');
  const second = act(job, 'Chưa duyệt được');
  finish();
  await Promise.all([first, second]);
  assert.equal(jobs, 1, 'a double tap answers once');
  assert.deepEqual(said, ['Đã duyệt']);
  await act(async () => { throw new Error('HTTP 500'); }, 'Chưa duyệt được');
  assert.equal(errs.at(-1), 'Chưa duyệt được (HTTP 500)', 'a failure says so, nothing claimed');
  assert.deepEqual(said, ['Đã duyệt']);
  const docs = render(h(Docs, { navigation: nav() }));
  for (const s of ['1. Ảnh chứng từ', '2. Hồ sơ cần gắn', 'Gửi chứng từ', 'Chưa lưu lên Google Drive']) assert.ok(docs.includes(s), s);
  assert.match(render(h(Detail.default, { navigation: nav(), route: { params: { id: ENTRY } } })), /Đang tải hồ sơ/);
  const pdf = render(h(Detail.DocRow, { doc: { id: 'd', name: 'hoa-don.pdf', mime: 'application/pdf', createdAt: '2026-11-06T02:00:00Z' } }));
  assert.match(pdf, /PDF · mở trên web/);
  assert.match(render(h(Detail.DocRow, { doc: { id: 'd', name: 'anh.jpg', mime: 'image/jpeg', createdAt: '2026-11-06T02:00:00Z' } })), /aria-label="Xem chứng từ anh\.jpg"/);
  ok('screens: one-screen forms, Ứng lương list, receipts first-then-record, record screen');

  // ---------- navigation and Hôm nay ----------
  const navSrc = fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8');
  for (const r of ['QuickEntry', 'AdvancePay', 'Documents', 'EntryDetail']) assert.match(navSrc, new RegExp(`<Stack.Screen name="${r}"`));
  const home = fs.readFileSync(src('screens/HomeScreen.tsx'), 'utf8');
  assert.match(home, /route: 'FinanceTab' \}\)/, 'accountant and owner both have the Kế toán tab (B116)');
  const Dash = require(src('components/home/HomeDashboard.tsx')).default;
  const base = { name: 'Lê Kế Toán', status: 'NO_SHIFT', elapsed: '00h 00m', online: true, pending: 0, locationPermission: true, loading: false, canStart: false,
    salaryUnread: false, payrollUnread: false, showStaff: false, notices: [], todos: [], onStart() {}, onRefresh() {}, onNavigate() {}, now: Date.parse('2026-11-06T03:00:00Z') };
  const accountant = render(h(Dash, { ...base, finance: { tasks: 4, missing: 2, adjustments: null, route: 'FinanceTab' } }));
  assert.match(accountant, /Kế toán hôm nay/);
  assert.match(accountant, /aria-label="Việc cần xử lý: 4, mở Kế toán"/);
  assert.match(accountant, /aria-label="Thiếu chứng từ: 2, mở Kế toán"/);
  assert.doesNotMatch(accountant, /Điều chỉnh lương chờ duyệt/, 'only the owner decides payroll adjustments');
  assert.match(render(h(Dash, { ...base, finance: { tasks: 1, missing: 0, adjustments: 3, route: 'Finance' } })), /aria-label="Điều chỉnh lương chờ duyệt: 3, mở Kế toán"/);
  assert.match(render(h(Dash, { ...base, finance: null, financeError: true })), /Chưa tải được việc kế toán/);
  assert.doesNotMatch(render(h(Dash, base)), /Kế toán hôm nay/, 'staff never see the card');
  ok('navigation: new stack routes; Hôm nay card for accountant and owner (counts, owner-only adjustments), hidden for staff');

  // ---------- Giai đoạn 4: document inbox and "chưa gửi xong" ----------
  http.calls = [];
  http.handler = async (method, url) => {
    if (method === 'get' && url.endsWith(`/accounting/entries/${ENTRY}`)) return { data: { entry: { id: ENTRY, status: 'APPROVED', version: 4, documents: 0, paid: '0' }, documents: [] } };
    if (method === 'get' && url.endsWith('/accounting/files')) return { data: { data: [{ id: 'f1', name: 'chung-tu.jpg', mime: 'image/jpeg', size: 1, source: 'MOBILE', createdAt: '2026-11-06T02:00:00Z', uploadedByName: 'Lê Kế Toán' }] } };
    if (method === 'post' && url.endsWith('/accounting/files')) return { data: { id: 'f1', name: 'chung-tu.jpg', already: false } };
    if (method === 'post' && url.endsWith('/link')) return { data: { already: false, documentId: 'd9' } };
    throw new Error(`unexpected ${method} ${url}`);
  };
  const kept = await E.saveToInbox('file:///r.jpg');
  assert.equal(kept.id, 'f1');
  const save = http.calls.find(c => c.method === 'post');
  assert.match(save.url, /\/api\/v1\/accounting\/files$/);
  assert.ok(save.body instanceof FormData && save.body.get('source') === 'MOBILE', 'the inbox knows the photo came from the phone');
  assert.equal((await E.getInboxFiles())[0].name, 'chung-tu.jpg');
  await E.linkInboxFile('f1', ENTRY);
  const link = http.calls.filter(c => c.method === 'post').at(-1);
  assert.match(link.url, /\/accounting\/files\/f1\/link$/);
  assert.deepEqual(link.body, { entryId: ENTRY, version: 4 }, 'linked at the version the server has now');
  ok('inbox: "Lưu chờ gắn sau" stores the photo for the company; linking reads the record version first');

  store.clear();
  const item = (user, id) => ({ userId: user, form: form({ title: `Khoản ${id}` }), ids: { entryId: id, payId: PAY }, savedAt: 1 });
  await E.keepUnsent(item('kt', 'e-1'));
  await E.keepUnsent(item('kt', 'e-2'));
  await E.keepUnsent(item('other', 'e-3'));
  await E.keepUnsent(item('kt', 'e-1'));
  assert.deepEqual((await E.loadUnsent('kt')).map(u => u.ids.entryId), ['e-1', 'e-2'], 'kept once, newest first, only my own');
  assert.deepEqual(await E.loadUnsent(null), [], 'nobody signed in: nothing shown');
  await E.dropUnsent('e-1');
  assert.deepEqual((await E.loadUnsent('kt')).map(u => u.ids.entryId), ['e-2']);
  assert.equal(await E.photoStillThere(''), false);
  assert.equal(await E.photoStillThere('file:///gone.jpg'), false, 'cannot tell → treat the photo as gone, never retry it forever');
  assert.equal(E.isConnectionError({ message: 'Network Error' }), true);
  assert.equal(E.isConnectionError({ response: { status: 400 } }), false, 'a refusal is not kept for later');
  ok('chưa gửi xong: kept on the phone with the same ids, per person, removed once sent');

  const qeSrc = fs.readFileSync(src('screens/QuickEntryScreen.tsx'), 'utf8');
  assert.match(qeSrc, /isConnectionError\(e\) && userId\) \{[\s\S]*keepUnsent\(\{ userId, form, ids/);
  assert.match(qeSrc, /await dropUnsent\(ids\.entryId\)/);
  assert.match(fs.readFileSync(src('screens/FinanceScreen.tsx'), 'utf8'), /go\('QuickEntry', \{ kind: u\.form\.kind, resume: u\.ids\.entryId \}\)/);
  const docSrc = fs.readFileSync(src('screens/DocumentsScreen.tsx'), 'utf8');
  for (const s of ['Lưu chờ gắn sau', 'Hoặc chọn chứng từ đã lưu chờ gắn', 'Gắn vào hồ sơ', 'chưa có bản sao trên máy']) assert.ok(docSrc.includes(s), s);
  assert.match(render(h(Detail.DocRow, { doc: { id: 'x', name: 'bang-ke.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', createdAt: '2026-11-06T02:00:00Z' } })), /Excel · mở trên web/);
  ok('screens: lost connection keeps the entry and "Gửi tiếp" resumes it; inbox files can be chosen and linked; Excel/Word named');

  // Owner decision 06/11/2026: the ACB balance is the SUPER_ADMIN's (the server answers 403 to anyone else): the accountant's
  // phone neither asks for it nor shows it; this month's figures stay.
  assert.equal(F.seesBalance('SUPER_ADMIN'), true);
  for (const r of ['ACCOUNTANT', 'IT', 'USER', null, undefined]) assert.equal(F.seesBalance(r), false, String(r));
  http.calls.length = 0; http.handler = async () => ({ data: {} });
  F.prefetchHub('scope-acct', 'ACCOUNTANT'); await new Promise(r => setTimeout(r, 30));
  assert.ok(!http.calls.some(c => c.url.includes('/cashbook/balance')), 'no balance request for the accountant');
  assert.ok(http.calls.some(c => c.url.includes('/accounting/summary')), "this month's figures are still prefetched");
  http.calls.length = 0;
  F.prefetchHub('scope-sa', 'SUPER_ADMIN'); await new Promise(r => setTimeout(r, 30));
  assert.ok(http.calls.some(c => c.url.includes('/cashbook/balance')), 'the SUPER_ADMIN still gets the balance');
  const finSrc = fs.readFileSync(src('screens/FinanceScreen.tsx'), 'utf8');
  assert.match(finSrc, /owner \? fresh\('balance', getCashBalance, setBalance\) : Promise\.resolve\(\)/);
  assert.match(finSrc, /owner \? kept\('balance', setBalance\) : undefined/);
  assert.match(finSrc, /\{!owner \? null : balance === null \?/);
  assert.match(fs.readFileSync(src('screens/HomeScreen.tsx'), 'utf8'), /prefetchHub\(user\?\.id, role\)/);
  ok('balance: only the SUPER_ADMIN asks for and sees the ACB balance; the accountant keeps this month figures');

  console.log(`\n${passed} passed (accounting on mobile)`);
})().catch(e => { console.error(e); process.exit(1); });
