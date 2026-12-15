// Làm lại Kế toán, đợt 5 — "Ghi nhanh" in the app. The parser is the web's file (a copy this test keeps identical, and the web's
// own parser test runs against it); the plan follows the web's rules; a ready line is saved with the quick entry's steps
// (create → record → one payment line, ids made once): a second press writes nothing, a dropped connection continues from
// the missing step, debts never get a payment, nothing about money is guessed. The card is on the Kế toán hub.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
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
const mobileQuickLine = path.join(__dirname, '../src/accounting/quickLine.ts');
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }), launchImageLibraryAsync: async () => ({ canceled: true }) };
  if (id === 'expo-image-manipulator') return { manipulateAsync: async uri => ({ uri }), SaveFormat: { JPEG: 'jpeg' } };
  if (id === 'expo-file-system/legacy') return { cacheDirectory: 'file:///cache/' };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g'), Rect: el('rect'), Line: el('line'), Polyline: el('polyline') }; }
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'expo-notifications') return new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {}, easConfig: { projectId: 'x' } } };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true }) } };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: { duration() { return this; }, delay() { return this; } } };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  // the web's parser test, run against the app's copy
  if (id === '../src/components/accounting/quickLine') return original.call(this, mobileQuickLine, parent, main);
  return original.call(this, id, parent, main);
};
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };
const web = path.join(__dirname, '../../web-admin');

// 1. the same parser as the web
{
  // line endings depend on the checkout (CRLF on Windows), the content must not
  const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const w = read(path.join(web, 'src/components/accounting/quickLine.ts'));
  const m = read(mobileQuickLine);
  assert.equal(m, w.replace('import { today as vnToday } from "./types";', 'import { today as vnToday } from "./today";'), 'the app parser is the web file (only where "today" comes from differs)');
  const webToday = fs.readFileSync(path.join(web, 'src/components/accounting/types.ts'), 'utf8').match(/export const today = \(\) =>\s*([^;]+);/)[1].replace(/\s+/g, ' ');
  assert.ok(fs.readFileSync(path.join(__dirname, '../src/accounting/today.ts'), 'utf8').includes(webToday), 'and "today" is computed the same way');
  ok('the app parser is the web parser, byte for byte');
}
{
  const log = console.log; const lines = [];
  console.log = (...a) => lines.push(a.join(' '));
  try { require(path.join(web, 'tests/quick-line.test.ts')); } finally { console.log = log; }
  const pass = lines.filter(l => l.startsWith('PASS:')).length;
  assert.ok(pass >= 10, `web parser test on the app copy: ${pass} passed`);
  ok(`the web's parser test passes on the app copy (${pass} cases)`);
}

const P = require(path.join(__dirname, '../src/accounting/quickLinePlan.ts'));
const E = require(path.join(__dirname, '../src/api/accountingEntry.ts'));
const TODAY = '2026-11-06';
const parties = [
  { id: 'p1', name: 'Công ty Vật tư Minh Phát', lastMethod: null, lastCategory: null },
  { id: 'p2', name: 'Khách hàng Hòa Bình', lastMethod: null, lastCategory: null },
  { id: 'p3', name: 'Nhà xe Thành Công', lastMethod: 'CASH', lastCategory: 'Vận hành / lương / tạm ứng' },
];
const people = [{ id: 'u1', name: 'Nguyễn Văn An' }, { id: 'u2', name: 'Trần Thị Bình' }];
const ctx = P.lineContext(parties, people);
const one = { state: 'one', account: { id: 'acc-1', name: 'ACB công ty' } };
const many = { state: 'many', accounts: [{ id: 'acc-1', name: 'ACB công ty' }, { id: 'acc-2', name: 'ACB vận hành' }] };
const plan = (text, answers = {}, bank = one) => P.planQuickLine(text, ctx, answers, bank, TODAY);

// 2. the web's rules, on the phone
{
  const p = plan('chi 350k mua dầu máy cắt sắt tiền mặt');
  assert.equal(p.state, 'ready');
  assert.deepEqual([p.record.kind, p.record.amount, p.record.paid, p.record.method, p.record.noParty, p.record.partyId, p.record.category, p.record.date],
    ['EXPENSE', '350000', true, 'CASH', true, '', 'Vận hành / lương / tạm ứng', TODAY]);
  assert.equal(p.record.note, 'Ghi nhanh: chi 350k mua dầu máy cắt sắt tiền mặt');
  ok('a cash expense with nobody in particular is ready: no party, paid now, cash, group from its words');
}
{
  assert.equal(plan('thu 5tr Hòa Bình ck').record.accountId, 'acc-1', 'the only company account');
  const ask = plan('thu 5tr Hòa Bình ck', {}, many);
  assert.equal(ask.question.text, 'Tiền qua tài khoản nào?');
  assert.deepEqual(ask.question.choices.map(c => c.label), ['ACB công ty', 'ACB vận hành']);
  const r = plan('thu 5tr Hòa Bình ck', ask.question.choices[1].answer, many);
  assert.deepEqual([r.state, r.record.accountId, r.record.partyId, r.record.category], ['ready', 'acc-2', 'p2', 'Thu từ khách hàng']);
  assert.equal(plan('thu 5tr Hòa Bình ck', {}, null).question.key, 'wait', 'accounts still loading: nothing is guessed');
  const none = plan('thu 5tr Hòa Bình ck', {}, { state: 'none' });
  assert.deepEqual(none.question.choices.map(c => c.label), ['Tiền mặt', 'Chưa trả, ghi sau']);
  const later = plan('thu 5tr Hòa Bình ck', none.question.choices[1].answer, { state: 'none' });
  assert.deepEqual([later.state, later.record.paid, later.record.method], ['ready', false, '']);
  ok('a transfer goes through a company account: the only one, one tap among several, never one that does not exist');
}
{
  // two partners share a short name: one question, the tapped one is saved; a commune that only shares a word is nobody
  const two = P.lineContext([...parties, { id: 'p4', name: 'UBND xã Tân Hiệp', lastMethod: null, lastCategory: null }, { id: 'p5', name: 'Hợp tác xã Tân Hiệp', lastMethod: null, lastCategory: null }], people);
  const q = P.planQuickLine('thu 5tr Tân Hiệp tiền mặt', two, {}, one, TODAY);
  assert.equal(q.question.text, 'Có nhiều đối tượng trùng tên này. Chọn đúng người:');
  assert.deepEqual(q.question.choices.map(c => c.label).sort(), ['Hợp tác xã Tân Hiệp', 'UBND xã Tân Hiệp']);
  const picked = P.planQuickLine('thu 5tr Tân Hiệp tiền mặt', two, q.question.choices[0].answer, one, TODAY);
  assert.equal(picked.state, 'ready');
  assert.equal(picked.record.partyId, q.question.choices[0].answer.party.id);
  const none = plan('chi 500k xăng xã Vĩnh Bình tiền mặt');
  assert.deepEqual([none.state, none.record.partyId, none.record.noParty], ['ready', '', true]);
  for (const t of ['nộp 20tr vào tài khoản', 'rút 5tr']) assert.notEqual(plan(t).state, 'ready', `${t}: pointed to the Nộp / Rút buttons, nothing recorded`);
  ok('same short name on two partners asks which one; a shared word is not a partner; nộp / rút are not recorded here');
}
{
  const a = plan('nợ 5tr4 vật tư hạn 30/11');
  assert.equal(a.question.text, 'Công ty nợ ai?');
  const b = plan('nợ Minh Phát 5tr4 vật tư');
  assert.equal(b.question.key, 'due');
  const r = plan('nợ Minh Phát 5tr4 vật tư', b.question.choices[3].answer);
  assert.deepEqual([r.state, r.record.kind, r.record.partyId, r.record.dueDate, r.record.paid], ['ready', 'PAYABLE', 'p1', '2026-11-30', false]);
  assert.equal(plan('Hòa Bình nợ 3tr hạn 20/11').record.kind, 'RECEIVABLE');
  ok('debts: the partner and the due date are asked when missing; a debt is never paid by Ghi nhanh');
}
{
  const r = plan('ứng 2tr cho An đi công trình tiền mặt');
  assert.deepEqual([r.state, r.record.kind, r.record.party, r.record.partyId, r.record.noParty, r.record.category], ['ready', 'ADVANCE', 'Nguyễn Văn An', '', false, 'Vận hành / lương / tạm ứng']);
  const s = plan('ứng lương Bình 1tr');
  assert.deepEqual([s.state, s.person.name, s.amount], ['salary-advance', 'Trần Thị Bình', '1000000']);
  ok('a work advance names the employee; a salary advance goes to its own screen');
}
{
  const a = plan('chi 350 mua dầu');
  assert.equal(a.state, 'ask');
  assert.equal(a.question.choices.length, 0, 'an amount is fixed in the text, never with buttons');
  assert.match(a.question.text, /350 đồng hay 350\.000 đồng/);
  assert.match(plan('chi 1tr và 2tr').question.text, /2 số tiền/);
  assert.match(plan('trả nợ Minh Phát 2tr').question.text, /khoản nợ đã ghi/);
  assert.match(plan('chi 200k xăng tiền mặt 10/11').question.text, /không được sau hôm nay/);
  ok('money doubts are asked in words: no guessed amount, no second record for a debt payment, no money on a future day');
}
{
  const r = plan('chi 500k Thành Công');
  assert.deepEqual([r.state, r.record.method, r.record.category], ['ready', 'CASH', 'Vận hành / lương / tạm ứng']);
  assert.deepEqual(r.learned, ['tiền mặt như lần trước với Nhà xe Thành Công', 'nhóm “Vận hành / lương / tạm ứng” như lần trước']);
  assert.equal(plan('chi 500k Thành Công ck').record.method, 'BANK', 'what the line says wins');
  ok('đợt 4 on the phone: a known partner is filled like last time; the line still wins');
}

// 3. saving: the quick entry's own steps, ids made once
const ENTRY = '11111111-2222-4333-8444-555555555555', PAY = 'abcdef12-3456-4789-8abc-def012345678';
const server = { entry: null, failPayOnce: false };
http.handler = async (method, url, rest) => {
  if (method === 'get' && url.endsWith(`/entries/${ENTRY}`)) {
    if (!server.entry) { const e = new Error('404'); e.response = { status: 404 }; throw e; }
    return { data: { entry: server.entry, documents: [] } };
  }
  if (method === 'post' && url.endsWith('/entries')) { server.entry = { id: ENTRY, status: 'DRAFT', version: 1, documents: 0, paid: '0', kind: rest[0].kind }; return { data: { id: ENTRY } }; }
  if (method === 'post' && url.endsWith('/transition')) { server.entry = { ...server.entry, status: 'APPROVED', version: 2 }; return { data: { success: true } }; }
  if (method === 'post' && url.endsWith('/payments')) {
    if (server.failPayOnce) { server.failPayOnce = false; throw new Error('Network Error'); }
    server.entry = { ...server.entry, paid: rest[0].amount, version: 3 }; return { data: { success: true } };
  }
  return { data: {} };
};
const writes = () => http.calls.filter(c => c.method === 'post').map(c => c.url.replace(/^.*\/accounting/, ''));
(async () => {
  {
    http.calls = []; server.entry = null;
    const r = plan('chi 350k mua dầu máy cắt sắt tiền mặt').record;
    const steps = [];
    const out = await E.recordQuickLine(r, { entryId: ENTRY, payId: PAY }, s => steps.push(s));
    assert.deepEqual(steps, ['create', 'post', 'pay']);
    assert.deepEqual(writes(), ['/entries', `/entries/${ENTRY}/transition`, `/entries/${ENTRY}/payments`]);
    const [create, post, pay] = http.calls.filter(c => c.method === 'post').map(c => c.body);
    assert.deepEqual(create, { id: ENTRY, kind: 'EXPENSE', title: 'Mua dầu máy cắt sắt', noParty: true, category: 'Vận hành / lương / tạm ứng', workplace: '', amount: '350000', date: TODAY, dueDate: '', note: 'Ghi nhanh: chi 350k mua dầu máy cắt sắt tiền mặt', missingDocumentReason: 'Chưa có chứng từ khi ghi; bổ sung sau.' });
    assert.deepEqual(post, { action: 'POST', version: 1, note: '' });
    assert.deepEqual(pay, { id: PAY, version: 2, amount: '350000', date: TODAY, method: 'CASH', reference: 'PC-20261106-ABCDEF', note: '', bankBalanceAfter: '' });
    assert.deepEqual(out, { entryId: ENTRY, paid: true, waitingOwner: false });
    http.calls = [];
    await E.recordQuickLine(r, { entryId: ENTRY, payId: PAY });
    assert.deepEqual(writes(), [], 'a second press writes nothing');
    ok('record → ghi nhận → one payment line, in that order; a second press writes nothing');
  }
  {
    http.calls = []; server.entry = null; server.failPayOnce = true;
    const r = plan('thu 5tr Hòa Bình ck').record;
    await assert.rejects(E.recordQuickLine(r, { entryId: ENTRY, payId: PAY }), /Network Error/);
    assert.deepEqual(writes(), ['/entries', `/entries/${ENTRY}/transition`, `/entries/${ENTRY}/payments`]);
    http.calls = [];
    await E.recordQuickLine(r, { entryId: ENTRY, payId: PAY });
    assert.deepEqual(writes(), [`/entries/${ENTRY}/payments`], '"Ghi tiếp" only does the missing step');
    const pay = http.calls.find(c => c.method === 'post').body;
    assert.deepEqual([pay.id, pay.method, pay.accountId, pay.reference], [PAY, 'BANK', 'acc-1', 'PT-20261106-ABCDEF']);
    assert.equal(http.calls.filter(c => c.method === 'post' && c.url.endsWith('/entries')).length, 0);
    ok('a dropped connection: "Ghi tiếp" continues from the missing step with the same ids; a transfer names its account');
  }
  {
    http.calls = []; server.entry = null;
    const r = plan('nợ Minh Phát 5tr4 vật tư hạn 30/11').record;
    const out = await E.recordQuickLine(r, { entryId: ENTRY, payId: PAY });
    assert.deepEqual(writes(), ['/entries', `/entries/${ENTRY}/transition`], 'no payment for a debt');
    const create = http.calls.find(c => c.method === 'post').body;
    assert.deepEqual([create.kind, create.partyId, create.party, create.noParty, create.dueDate, create.missingDocumentReason], ['PAYABLE', 'p1', undefined, undefined, '2026-11-30', 'Chưa có chứng từ khi ghi; bổ sung sau.']);
    assert.equal(out.paid, false);
    http.calls = []; server.entry = null;
    await E.recordQuickLine(plan('ứng 2tr cho An đi công trình tiền mặt').record, { entryId: ENTRY, payId: PAY });
    const adv = http.calls.find(c => c.method === 'post').body;
    assert.deepEqual([adv.kind, adv.party, adv.partyId, adv.noParty, adv.missingDocumentReason], ['ADVANCE', 'Nguyễn Văn An', undefined, undefined, '']);
    ok('a debt is recorded without money; a work advance names the employee and needs no receipt');
  }
  {
    const Card = require(path.join(__dirname, '../src/components/QuickLineCard.tsx'));
    const html = renderToStaticMarkup(React.createElement(Card.default, { navigation: { navigate() {} } }));
    assert.match(html, /Ghi nhanh/);
    assert.match(html, /Gõ như khi nói/);
    assert.match(html, /chi 350k mua dầu tiền mặt/);
    const done = Card.doneText(plan('chi 350k mua dầu máy cắt sắt tiền mặt').record, true);
    assert.equal(done, 'Đã lưu và ghi nhận “Mua dầu máy cắt sắt”, đã ghi lần chi 350.000 đ (tiền mặt).');
    assert.ok(!/đã chuyển tiền|đã nhận tiền/i.test(done));
    const asked = Card.doneText(plan('chi 6tr sửa xe tiền mặt').record, false, true);
    assert.match(asked, /gửi xin chi 6\.000\.000 đ/);
    assert.match(asked, /chờ chủ công ty duyệt/);
    const hub = fs.readFileSync(path.join(__dirname, '../src/screens/FinanceScreen.tsx'), 'utf8');
    assert.ok(hub.includes('<QuickLineCard navigation={navigation} />'), 'on the Kế toán hub');
    assert.ok(hub.includes('title="Ghi khoản"'), '"Ghi khoản" stays for the full forms');
    assert.ok(/<ScrollView [^>]*keyboardShouldPersistTaps="handled"/.test(hub), 'with the keyboard open, one press on "Ghi" records (found on the emulator)');
    const card = fs.readFileSync(path.join(__dirname, '../src/components/QuickLineCard.tsx'), 'utf8');
    assert.ok(/if \(!ready \|\| inFlight\.current\) return;\s*inFlight\.current = true;/.test(card), 'one press per line');
    assert.ok(card.includes('ids: { entryId: String(uuid.v4()), payId: String(uuid.v4()) }'), 'ids made once per line');
    assert.ok(card.includes("Chưa ghi xong “{attempt.text}”: {error}") && card.includes("sendError(e, 'Không gửi được')"), 'the error box does not say "Chưa ghi xong" twice');
    ok('the card is on the Kế toán hub, says what was saved without claiming money moved, and takes one press per line');
  }
  console.log(`\n${passed} passed (Ghi nhanh on mobile)`);
})().catch(e => { console.error(e); process.exitCode = 1; });
