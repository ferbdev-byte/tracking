// Biến động ACB on the phone (07/11/2026) and the colour-coded Kế toán hub: the three groups, the words, the confirm body (record
// id made once per line and sent again on every retry, so a double press or a dropped connection never makes a second record),
// "Xác nhận tất cả" one line after the other, "Đã ghi" only after the server answered, the optional paper, no balance anywhere,
// and the hub's four parts in the web's colours (every pair 4.5:1). Rendered with react-native-web and a fake axios.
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
const anim = { duration() { return anim; }, delay() { return anim; } };
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }), launchImageLibraryAsync: async () => ({ canceled: true }) };
  if (id === 'expo-image-manipulator') return { manipulateAsync: async uri => ({ uri }), SaveFormat: { JPEG: 'jpeg' } };
  if (id === 'expo-file-system/legacy') return { cacheDirectory: 'file:///cache/' };
  if (id === 'expo-notifications') return new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {}, easConfig: { projectId: 'x' } } };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g'), Rect: el('rect'), Line: el('line'), Polyline: el('polyline') }; }
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true }) } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: anim };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const src = f => path.join(__dirname, '../src', f);
const B = require(src('accounting/bankFeed.ts'));
const Hub = require(src('accounting/hub.ts'));
const Api = require(src('api/bankFeed.ts'));
const Screen = require(src('screens/BankFeedScreen.tsx'));
const Fin = require(src('screens/FinanceScreen.tsx'));
const render = el => renderToStaticMarkup(el);
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };

const LINE = 'aaaaaaaa-1111-4222-8333-444444444444', ENTRY = '11111111-2222-4333-8444-555555555555', RULE = '99999999-8888-4777-8666-555555555555';
const BEN_A = { id: 'p-ben-a', name: 'Bên A' };
const line = over => ({
  id: LINE, accountId: 'acc-1', date: '2026-11-07', occurredAt: '2026-11-07T02:12:00Z', direction: 'OUT', amount: '350000', description: 'MUA HANG BEN A',
  reference: 'FT123', classification: 'UNCLASSIFIED', classifiedByRuleId: null, movementId: null, entryId: null, entryTitle: null, entryCategory: null,
  entryParty: null, entryKind: null, missingPaper: false, state: 'WAITING', suggestion: { classification: null, category: null, party: BEN_A, pattern: 'ben a' }, ...over,
});
const account = over => ({ id: 'acc-1', name: 'ACB Kế toán', bankName: 'ACB', accountLast4: '1234', keeperUserId: 'acct', keeperName: 'Lê Kế Toán',
  connectionStatus: 'ACTIVE', lastSyncAt: '2026-11-07T02:15:00Z', lastSyncStatus: 'OK', connectionError: false, ...over });

(async () => {
  // ---------- words, groups, amounts ----------
  assert.deepEqual(B.LABEL_TEXT, { PURCHASE: 'Mua hàng', EXPENSE: 'Chi phí', ADVANCE: 'Ứng tiền', REVENUE: 'Tiền thu', FUNDING: 'Tiền nạp', INTERNAL_TRANSFER: 'Chuyển giữa tài khoản', ADVANCE_RETURN: 'Hoàn ứng' });
  assert.deepEqual(B.PURPOSES.OUT, ['PURCHASE', 'EXPENSE', 'ADVANCE', 'INTERNAL_TRANSFER'], 'money out: never income, funding or a refund');
  assert.deepEqual(B.PURPOSES.IN, ['REVENUE', 'FUNDING', 'ADVANCE_RETURN', 'INTERNAL_TRANSFER']);
  for (const k of Object.keys(B.LABEL_TEXT)) assert.ok(B.LABEL_HINT[k], `${k} has a one-line hint`);
  assert.equal(B.signedAmount({ direction: 'IN', amount: '100000000' }), '+100.000.000 đ');
  assert.equal(B.signedAmount({ direction: 'OUT', amount: '350000' }), '−350.000 đ', 'a real minus sign');
  assert.equal(B.vndText('1500000.00'), '1.500.000 đ');
  assert.equal(B.lineWhen({ date: '2026-11-07', occurredAt: '2026-11-07T02:12:00Z' }), '07/11 · 09:12', 'Vietnam time');
  assert.equal(B.lineWhen({ date: '2026-11-07', occurredAt: null }), '07/11');
  const feed = B.normalizeFeed({ accounts: [account()], lines: [line(), line({ id: 'm1', state: 'MACHINE' }), line({ id: 'd1', state: 'DONE', suggestion: null })], counts: { waiting: 1, machine: 1, done: 1, missingPaper: 0 } });
  const g = B.groupFeed(feed.lines);
  assert.deepEqual([g.waiting.map(l => l.id), g.machine.map(l => l.id), g.done.map(l => l.id)], [[LINE], ['m1'], ['d1']]);
  assert.deepEqual(B.normalizeFeed({}), { accounts: [], lines: [], counts: { waiting: 0, machine: 0, done: 0, missingPaper: 0 } }, 'a partial answer never crashes the screen');
  ok('words as the web, purposes by direction, amounts "+"/"−" with "đ", three groups');

  // ---------- connection, empty, hub summary ----------
  assert.deepEqual(B.connectionWords(account()), { live: true, text: 'Đang nhận tự động', problem: null });
  assert.equal(B.connectionWords(account({ connectionStatus: 'PAUSED' })).text, 'Chưa nối tự động — báo chủ');
  assert.equal(B.connectionWords(account({ connectionStatus: null })).text, 'Chưa nối tự động — báo chủ');
  assert.equal(B.connectionWords(account({ connectionError: true })).problem, 'Lần nhận gần nhất bị lỗi — báo chủ');
  assert.equal(B.accountTitle(account()), 'ACB Kế toán · ACB ··1234');
  assert.equal(B.noAccountText('ACCOUNTANT'), 'Chủ chưa giao tài khoản kế toán cho bạn');
  const sum = B.hubBankSummary({ ...feed, counts: { waiting: 2, machine: 3, done: 4, missingPaper: 1 } }, 'ACCOUNTANT');
  assert.deepEqual([sum.hasAccount, sum.toConfirm, sum.badge], [true, 5, '5 chờ xác nhận'], 'machine lines also wait for a press');
  assert.equal(B.hubBankSummary(B.normalizeFeed({}), 'ACCOUNTANT').account, 'Chủ chưa giao tài khoản kế toán cho bạn');
  assert.equal(B.hubBankSummary(null, 'ACCOUNTANT'), null);
  ok('connection status words, no kept account said plainly, hub count = waiting + machine');

  // ---------- one press: choice, problems, body ----------
  const waiting = line();
  const first = B.initialChoice(waiting);
  assert.deepEqual(first, { classification: null, party: BEN_A, remember: true }, 'party preselected, "lần sau tự nhận" on when there are words');
  assert.equal(B.initialChoice(line({ suggestion: { classification: 'REVENUE', category: null, party: null, pattern: null } })).classification, null, 'a suggestion against the direction is dropped');
  assert.equal(B.initialChoice(line({ state: 'MACHINE', classification: 'PURCHASE', suggestion: { classification: 'PURCHASE', category: 'Mua hàng', party: BEN_A, pattern: 'ben a' } })).remember, false, 'a machine line already has its rule');
  assert.equal(B.confirmProblem(waiting, first), 'Chọn khoản này là gì.');
  assert.equal(B.confirmProblem(waiting, { classification: 'ADVANCE', party: null, remember: false }), 'Chọn người nhận tiền ứng.');
  assert.equal(B.confirmProblem(waiting, { classification: 'EXPENSE', party: null, remember: false }), null, 'an expense needs nobody in particular');
  assert.equal(B.confirmProblem(line({ state: 'MACHINE' }), { classification: null, party: null, remember: false }), null, 'a machine line as suggested needs nothing');
  const ids = { entryId: ENTRY, ruleId: RULE };
  assert.deepEqual(B.confirmBody(waiting, { ...first, classification: 'PURCHASE' }, ids), { id: ENTRY, classification: 'PURCHASE', partyId: 'p-ben-a', remember: { id: RULE, pattern: 'ben a' } });
  assert.deepEqual(B.confirmBody(waiting, { classification: 'EXPENSE', party: null, remember: false }, ids), { id: ENTRY, classification: 'EXPENSE', noParty: true });
  assert.deepEqual(B.confirmBody(waiting, { classification: 'ADVANCE', party: null, remember: false }, ids), { id: ENTRY, classification: 'ADVANCE' }, 'an advance never says "no party"');
  assert.deepEqual(B.confirmBody(line({ direction: 'IN' }), { classification: 'FUNDING', party: BEN_A, remember: false }, ids), { id: ENTRY, classification: 'FUNDING' }, 'funding makes no record: no party sent');
  const machine = line({ id: 'm1', state: 'MACHINE', classification: 'PURCHASE', classifiedByRuleId: 'r1', suggestion: { classification: 'PURCHASE', category: 'Mua hàng', party: BEN_A, pattern: 'ben a' } });
  assert.deepEqual(B.confirmBody(machine, B.initialChoice(machine), ids), { id: ENTRY }, 'a machine line sends only { id }');
  assert.deepEqual(B.confirmBody(machine, { classification: 'EXPENSE', party: null, remember: true }, ids, true), { id: ENTRY, classification: 'EXPENSE', noParty: true }, 'a corrected machine line: the new purpose, no second rule');
  ok('one press: purpose + party (+ "lần sau tự nhận"), advance needs a person, machine lines send { id }');

  // ---------- ids made once per line ----------
  let made = 0;
  const keeper = B.idKeeper(() => `id-${++made}`);
  assert.deepEqual(keeper.idsFor('L1'), { entryId: 'id-1', ruleId: 'id-2' });
  assert.deepEqual(keeper.idsFor('L1'), { entryId: 'id-1', ruleId: 'id-2' }, 'a second press: the same ids');
  assert.deepEqual(keeper.idsFor('L2'), { entryId: 'id-3', ruleId: 'id-4' });
  assert.equal(made, 4);
  const screenSrc = fs.readFileSync(src('screens/BankFeedScreen.tsx'), 'utf8');
  assert.match(screenSrc, /const keeper = idKeeper\(\(\) => String\(uuid\.v4\(\)\)\);/, 'the screen keeps one id pair per line for the app session');
  assert.match(screenSrc, /confirmBankLine\(line\.id, confirmBody\(line, choice, keeper\.idsFor\(line\.id\), isEdited\)\)/);
  assert.match(screenSrc, /if \(inFlight\.current\.has\(line\.id\) \|\| settled\[line\.id\]\) return;/, 'one press at a time per line');
  ok('ids: made once per line, reused on every press');

  // ---------- the request the phone sends, and the retry after a dropped connection ----------
  http.calls = [];
  http.handler = async (method, url) => {
    if (method === 'get' && url.endsWith('/accounting/bank/feed')) return { data: { accounts: [account()], lines: [line()], counts: { waiting: 1, machine: 0, done: 0, missingPaper: 0 } } };
    throw new Error(`unexpected ${method} ${url}`);
  };
  const got = await Api.getBankFeed();
  assert.equal(got.lines[0].id, LINE);
  assert.match(http.calls[0].url, /\/api\/v1\/accounting\/bank\/feed$/);
  assert.equal(http.calls[0].config.headers.Authorization, 'Bearer tok');
  assert.equal(http.calls[0].config.params, undefined);
  await Api.getBankFeed('acc-1');
  assert.deepEqual(http.calls[1].config.params, { accountId: 'acc-1' });
  // the first confirm reaches the server but the answer is lost; the second press sends the same body and gets replay: true
  const server = { records: new Set(), answers: 0 };
  http.calls = [];
  http.handler = async (method, url, rest) => {
    if (method !== 'post' || !url.endsWith(`/accounting/bank/${LINE}/confirm`)) throw new Error(`unexpected ${method} ${url}`);
    const replay = server.records.has(rest[0].id);
    server.records.add(rest[0].id);
    if (++server.answers === 1) throw new Error('Network Error');
    return { data: { lineId: LINE, classification: 'PURCHASE', entryId: rest[0].id, ruleId: RULE, replay } };
  };
  const once = B.idKeeper((() => { let n = 0; return () => [ENTRY, RULE][n++ % 2]; })());
  const body = () => B.confirmBody(waiting, { ...first, classification: 'PURCHASE' }, once.idsFor(LINE));
  await assert.rejects(Api.confirmBankLine(LINE, body()), /Network Error/);
  const again = await Api.confirmBankLine(LINE, body());
  assert.deepEqual(http.calls.map(c => c.body), [http.calls[0].body, http.calls[0].body], 'the retry sends exactly the same body');
  assert.equal(server.records.size, 1, 'one record on the server');
  assert.deepEqual([again.replay, again.entryId], [true, ENTRY]);
  assert.ok(http.calls.every(c => c.config.headers.Authorization === 'Bearer tok'));
  ok('API: GET /bank/feed and POST /bank/:lineId/confirm with the token; a retry after a lost answer is a replay, not a second record');

  // ---------- refusals and "Xác nhận tất cả" ----------
  const refusal = code => { const e = new Error(code); e.response = { status: 400, data: { code, error: 'server words' } }; return e; };
  assert.equal(B.confirmErrorText(refusal('PARTY_REQUIRED')), 'Chọn người nhận tiền ứng.');
  assert.match(B.confirmErrorText(refusal('ALREADY_RECONCILED')), /đã được ghi rồi/);
  assert.equal(B.confirmErrorText(refusal('PERSONAL_OWNER_ONLY')), null, 'the server words are shown as they are');
  assert.equal(B.errorCode(refusal('KEEPER_ONLY')), 'KEEPER_ONLY');
  const order = [];
  const out = await B.confirmEach([{ id: 'a' }, { id: 'b' }, { id: 'c' }], async l => { order.push(l.id); if (l.id === 'b') throw refusal('ALREADY_RECONCILED'); return { lineId: l.id, classification: 'EXPENSE', entryId: l.id, ruleId: null, replay: false }; });
  assert.deepEqual(order, ['a', 'b', 'c'], 'one after the other');
  assert.deepEqual(out, { done: ['a', 'c'], failed: ['b'], stopped: false }, 'a refused line keeps its error, the rest go on');
  const net = await B.confirmEach([{ id: 'a' }, { id: 'b' }], async l => { if (l.id === 'a') throw new Error('Network Error'); return {}; });
  assert.deepEqual(net, { done: [], failed: ['a'], stopped: true }, 'no answer at all: stop, never send blindly');
  let inFlight = 0, most = 0;
  await B.confirmEach([{ id: 'x' }, { id: 'y' }, { id: 'z' }], async () => { most = Math.max(most, ++inFlight); await new Promise(r => setTimeout(r, 5)); inFlight--; return {}; });
  assert.equal(most, 1, 'never two requests at once');
  ok('refusals in plain words; "Xác nhận tất cả" sends one line at a time, stops on a lost connection');

  // ---------- after the server answered ----------
  const settled = B.settledLine(waiting, { lineId: LINE, classification: 'PURCHASE', entryId: ENTRY, ruleId: RULE, replay: false });
  assert.deepEqual([settled.state, settled.entryId, settled.missingPaper, settled.suggestion], ['DONE', ENTRY, true, null]);
  assert.equal(B.settledLine(line({ direction: 'IN' }), { lineId: LINE, classification: 'FUNDING', entryId: null, ruleId: null, replay: false }).missingPaper, false);
  assert.equal(B.doneWords({ ...settled, entryTitle: null, entryParty: 'Bên A' }), 'Đã ghi sổ: Mua hàng · Bên A');
  assert.equal(B.doneWords({ classification: 'FUNDING', entryId: null, entryTitle: null, entryParty: null }), 'Đã xác nhận: Tiền nạp');
  assert.equal(B.doneWords({ classification: 'EXPENSE', entryId: ENTRY, entryTitle: 'Phí SMS', entryParty: '(Không có đối tượng)' }), 'Đã ghi sổ: Chi phí “Phí SMS”');
  for (const w of [B.doneWords(settled), B.doneWords({ classification: 'REVENUE', entryId: ENTRY, entryTitle: 'x', entryParty: null })]) assert.doesNotMatch(w, /đã chuyển|đã nhận tiền/i);
  assert.deepEqual(B.filterParties([BEN_A, { id: 'p2', name: 'Nhà xe Thành Công' }], 'thanh cong').map(p => p.id), ['p2'], 'search without accents');
  ok('"Đã ghi" says what the books hold (never "đã chuyển tiền"); party search without accents');

  // ---------- the screen pieces ----------
  const noop = () => {};
  const props = over => ({ line: waiting, choice: first, edited: false, busy: false, error: null, onChoice: noop, onEdit: noop, onPickParty: noop, onConfirm: noop, ...over });
  const w = render(h(Screen.LineCard, props({ choice: { ...first, classification: 'PURCHASE' } })));
  for (const s of ['−350.000 đ', '07/11 · 09:12', 'MUA HANG BEN A', 'Khoản này là gì?', 'Mua hàng', 'Chi phí', 'Ứng tiền', 'Chuyển giữa tài khoản', 'Bên A', 'Máy tìm thấy tên này trong nội dung',
    'Lần sau tự nhận khoản giống thế này', 'Máy nhớ chữ “ben a”', 'Xác nhận']) assert.ok(w.includes(s), s);
  assert.ok(!w.includes('Tiền thu') && !w.includes('Tiền nạp'), 'money out shows only the out purposes');
  // (react-native-web drops accessibilityState on a Touchable's child; the native view gets it) the chosen one carries the tick
  assert.equal((w.match(/lucide-check"/g) || []).length, 1, 'one purpose is marked');
  assert.match(w, /aria-label="Mua hàng: Trả tiền mua hàng" role="radio"(?:(?!role="radio")[\s\S])*lucide-check"/, 'the chosen purpose is marked');
  assert.match(screenSrc, /accessibilityRole="radio" accessibilityState=\{\{ checked: on \}\}/, 'and says so to screen readers');
  const adv = render(h(Screen.LineCard, props({ choice: { classification: 'ADVANCE', party: null, remember: false } })));
  assert.ok(adv.includes('Người nhận tiền ứng (bắt buộc)') && adv.includes('Chọn người nhận tiền ứng'));
  assert.match(adv, /aria-label="Xác nhận: Chọn người nhận tiền ứng\."/, 'the button says what is missing');
  const inward = render(h(Screen.LineCard, props({ line: line({ direction: 'IN', amount: '100000000', description: 'LE THANH DUY CHUYEN TIEN' }), choice: { classification: null, party: null, remember: false } })));
  for (const s of ['+100.000.000 đ', 'Tiền thu', 'Tiền nạp', 'Hoàn ứng', 'Chuyển giữa tài khoản']) assert.ok(inward.includes(s), s);
  const m = render(h(Screen.LineCard, props({ line: machine, choice: B.initialChoice(machine) })));
  for (const s of ['Máy nhận là', 'Mua hàng · Bên A', 'Sửa', 'Xác nhận']) assert.ok(m.includes(s), s);
  assert.ok(!m.includes('Khoản này là gì?'), 'as the machine said: no purpose grid until "Sửa"');
  assert.ok(render(h(Screen.LineCard, props({ line: machine, choice: B.initialChoice(machine), edited: true }))).includes('Thôi sửa'));
  const done = render(h(Screen.LineCard, props({ settled: { result: { lineId: LINE, classification: 'PURCHASE', entryId: ENTRY, ruleId: RULE, replay: false }, party: 'Bên A' } })));
  for (const s of ['Đã ghi sổ: Mua hàng · Bên A', 'Chụp hóa đơn', 'Chọn ảnh', 'thiếu chứng từ']) assert.ok(done.includes(s), s);
  assert.ok(!done.includes('Khoản này là gì?'));
  const noRecord = render(h(Screen.LineCard, props({ line: line({ direction: 'IN' }), settled: { result: { lineId: LINE, classification: 'FUNDING', entryId: null, ruleId: null, replay: false }, party: null } })));
  assert.ok(noRecord.includes('Đã xác nhận: Tiền nạp') && !noRecord.includes('Chụp hóa đơn'), 'no record, no paper to ask for');
  const dr = render(h(Screen.DoneRow, { line: line({ state: 'DONE', classification: 'EXPENSE', entryId: ENTRY, entryTitle: 'Phí SMS', missingPaper: true, suggestion: null }), onAttached: noop }));
  for (const s of ['Đã ghi sổ: Chi phí “Phí SMS”', 'Thiếu hóa đơn', 'Chụp hóa đơn']) assert.ok(dr.includes(s), s);
  assert.ok(render(h(Screen.AccountCard, { a: account() })).includes('Đang nhận tự động'));
  const off = render(h(Screen.AccountCard, { a: account({ connectionStatus: 'PAUSED' }) }));
  assert.ok(off.includes('Chưa nối tự động — báo chủ') && off.includes('ACB ··1234'));
  assert.match(render(h(Screen.default, { navigation: { goBack() {}, navigate() {} } })), /Biến động ACB/, 'the screen opens (loading first)');
  assert.ok(screenSrc.includes("setSettled(prev => ({ ...prev, [line.id]: { result: r"), '"Đã ghi" only from the server answer');
  assert.match(screenSrc, /await attachPhoto\(entryId, pick\.uri\)/, 'the paper goes through the existing attach (version read first)');
  assert.match(screenSrc, /pickReceiptPhoto\(source\)/);
  ok('screen: purpose buttons by direction, party preselected, advance asks for a person, machine lines, "Đã ghi" + optional paper');

  // ---------- no balance, no new native module ----------
  for (const f of ['screens/BankFeedScreen.tsx', 'api/bankFeed.ts', 'accounting/bankFeed.ts']) {
    const code = fs.readFileSync(src(f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); // comments may say "no balance"
    assert.doesNotMatch(code, /Số dư|cashbook\/balance|balance/i, `${f} shows no balance`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  const deps = new Set(Object.keys(pkg.dependencies));
  for (const f of ['screens/BankFeedScreen.tsx', 'screens/FinanceScreen.tsx', 'components/HubPart.tsx', 'api/bankFeed.ts', 'accounting/bankFeed.ts', 'accounting/hub.ts']) {
    for (const [, spec] of fs.readFileSync(src(f), 'utf8').matchAll(/from '([^'.][^']*)'/g)) {
      const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      assert.ok(deps.has(name), `${f} imports ${spec}, which is a dependency already (OTA-safe)`);
    }
  }
  const navSrc = fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8');
  assert.match(navSrc, /<Stack.Screen name="BankFeed" component=\{BankFeedScreen\} \/>/);
  ok('no balance on the feed; only existing libraries (OTA to runtime 1.0.6); BankFeed is a stack route');

  // ---------- the hub: four colour-coded parts ----------
  // hướng H: a square or card can be glass, measured over the sky it floats on (tests/glass-ground.cjs)
  const { worst } = require('./glass-ground.cjs'), { bloomSky } = require(src('theme/bloom.ts'));
  const ratio = (a, b) => worst(a, b, bloomSky);
  const { calm, tints } = require(src('theme/designTokens.ts'));
  // kiểu D (he-thong.md mục 4): each part takes the theme tint of its meaning, no orange or peach; the other looks keep the web's pairs
  const kieuD = require(src('theme/uiKieu.ts')).UI_KIEU === 'd';
  const pair = (name, fg, bg) => (kieuD ? [tints[name].fg, tints[name].bg] : [fg, bg]);
  assert.deepEqual(Object.fromEntries(Object.entries(Hub.HUB_PARTS).map(([k, p]) => [k, [p.title, p.fg, p.bg]])), {
    bank: ['Biến động ACB', ...pair('green', '#0F6E56', '#E1F5EE')], cash: ['Thu chi', ...pair('amber', '#854F0B', '#FAEEDA')],
    advance: ['Ứng và công nợ', ...pair('blue', '#993C1D', '#FAECE7')], papers: ['Giấy tờ', ...pair('violet', '#534AB7', '#EEEDFE')],
  }, 'the web colours for the four parts (kiểu D: leaf, gold ink, river blue, plum)');
  assert.equal(new Set(Object.values(Hub.HUB_PARTS).map(p => p.fg)).size, 4, 'four parts, four colours');
  assert.equal(Hub.HUB_PARTS.bank.purpose, 'Tiền ra vào tài khoản, tự về');
  for (const [k, p] of [...Object.entries(Hub.HUB_PARTS), ...Object.entries(Hub.PURPOSE_TINT)]) {
    for (const [fg, bg, what] of [[p.fg, p.bg, 'icon on its square'], [p.fg, p.tile, 'title on the card'], [calm.inkMuted, p.tile, 'purpose line'], [calm.ink, p.tile, 'text'], [calm.onNavy, p.fg, 'white on the part colour']]) {
      assert.ok(ratio(fg, bg) >= 4.5, `${k} ${what}: ${fg} on ${bg} (${ratio(fg, bg).toFixed(2)})`);
    }
  }
  assert.deepEqual(Object.keys(Hub.PURPOSE_TINT).sort(), Object.keys(B.LABEL_TEXT).sort(), 'every purpose has a colour');
  const hub = render(h(Fin.default, { navigation: { navigate() {}, goBack() {} }, route: { name: 'FinanceTab' } }));
  const finSrc = fs.readFileSync(src('screens/FinanceScreen.tsx'), 'utf8');
  if (require(src('theme/uiHuong.ts')).UI_HUONG === 'h') {
    // hướng H (components/desk): the four parts are keys and one opens at a time under its purpose; at rest the hub shows the
    // keys and the record key, and each part's purpose and entry keys are read from the source
    for (const p of Object.values(Hub.HUB_PARTS)) assert.ok(hub.includes(p.title), p.title);
    for (const s of ['aria-label="Ghi khoản: chọn chi, thu, ứng lương, ứng tiền công việc hoặc chụp chứng từ"', 'aria-label="Bốn phần việc kế toán"', 'Việc cần làm']) assert.ok(hub.includes(s), s);
    for (const k of ['bank', 'cash', 'advance']) assert.match(finSrc, new RegExp(`part === '${k}' \\? <>\\s*<Head>\\{HUB_PARTS\\.${k}\\.purpose\\}</Head>`), `${k}: its purpose heads the open part`);
    for (const s of ['`Mở Biến động ACB: ${bank.toConfirm} khoản chờ xác nhận`', 'keyA11y="Ứng lương"', 'keyA11y="Ứng tiền công việc"', 'a11y="Chụp và gắn chứng từ vào hồ sơ"',
      '>Chứng từ còn thiếu</Head>', '<QuickLineCard navigation={navigation} />', '<MonthTiles cash={summary.value.cash} open={summary.value.open} />']) assert.ok(finSrc.includes(s), s);
  } else {
    for (const p of Object.values(Hub.HUB_PARTS)) { assert.ok(hub.includes(p.title), p.title); assert.ok(hub.includes(p.purpose), p.purpose); }
    for (const s of ['Ghi nhanh', 'aria-label="Ghi khoản: chọn chi, thu, ứng lương, ứng tiền công việc hoặc chụp chứng từ"', 'aria-label="Mở Biến động ACB"', 'aria-label="Ứng lương"', 'aria-label="Ứng tiền công việc"',
      'Chứng từ còn thiếu', 'aria-label="Chụp và gắn chứng từ vào hồ sơ"', 'Điều chỉnh lương chờ', 'Số liệu tháng', 'Việc cần làm']) assert.ok(hub.includes(s), s);
  }
  const order2 = ['Biến động ACB', 'Thu chi', 'Ứng và công nợ', 'Giấy tờ'].map(t => hub.indexOf(t));
  assert.deepEqual([...order2].sort((a, b) => a - b), order2, 'the parts in order: bank, cash, advances, papers');
  assert.match(finSrc, /onPress=\{\(\) => go\('BankFeed'\)\}/);
  assert.match(finSrc, /fresh\('bankfeed', \(\) => getBankFeed\(\), setFeed\)/);
  const part = feed => render(h(Fin.BankPartBody, { feed, role: 'ACCOUNTANT' }));
  assert.ok(part({ ok: true, value: B.normalizeFeed({}) }).includes('Chủ chưa giao tài khoản kế toán cho bạn'));
  const live = part({ ok: true, value: { ...feed, counts: { waiting: 2, machine: 1, done: 0, missingPaper: 0 } } });
  for (const s of ['ACB Kế toán · ACB ··1234', 'Đang nhận tự động', '3 khoản chờ bạn xác nhận']) assert.ok(live.includes(s), s);
  assert.ok(part({ ok: true, value: { ...feed, accounts: [account({ connectionStatus: 'PAUSED' })] } }).includes('Chưa nối tự động — báo chủ'));
  assert.ok(part({ ok: false, error: { response: { status: 503 } } }).includes('Chưa tải được biến động'));
  ok('hub: four parts in the web colours (4.5:1), each named with its purpose; every old feature still on the hub; bank card counts and status');

  console.log(`\n${passed} passed (Biến động ACB on mobile)`);
})().catch(e => { console.error(e); process.exit(1); });
