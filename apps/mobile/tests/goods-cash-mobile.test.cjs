// Kế toán đầu-cuối, giai đoạn 2 (09/11/2026): the web's goods lines, R1 cash warning, cash on hand, deposits and withdrawals
// in the app. The pure rules are the web's files byte for byte, and their arithmetic is checked against the server's own
// parser (quantity in thousandths, half-up to the đồng). The request bodies: goods go with the create; a cash move sends the
// same transfer id on every press and a reason only after the server asked (409 POSSIBLE_DUPLICATE).
// Rendered with react-native-web and a fake axios; no Expo, camera or network.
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
  if (id === 'expo-file-system/legacy') return { cacheDirectory: 'file:///cache/' };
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
const web = f => path.join(__dirname, '../../web-admin/src/components/accounting', f);
const G = require(src('accounting/goodsForm.ts'));
const W = require(src('accounting/cashMove.ts'));
const E = require(src('api/accountingEntry.ts'));
const C = require(src('api/cash.ts'));
const Detail = require(src('screens/EntryDetailScreen.tsx'));
const Fin = require(src('screens/FinanceScreen.tsx'));
const Quick = require(src('screens/QuickEntryScreen.tsx'));
const CashMove = require(src('screens/CashMoveScreen.tsx')).default;
const Server = require(path.join(__dirname, '../../api-server/src/services/accounting/goods.ts'));
const render = el => renderToStaticMarkup(el);
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };
const ENTRY = '11111111-2222-4333-8444-555555555555', PAY = 'abcdef12-3456-4789-8abc-def012345678';
const form = over => ({ kind: 'INCOME', title: 'Bán sắt cho kho Hưng Thịnh', party: 'Kho Hưng Thịnh', amount: '15000000', date: '2026-11-09', paid: true, method: 'CASH', accountId: '', photoUri: '', ...over });
const row = (name, quantity, unitPrice, unit = 'kg') => ({ name, unit, quantity, unitPrice });
const conflict = (code, error) => { const e = new Error(String(code)); e.response = { status: 409, data: { code, error } }; return e; };

(async () => {
  // ---------- 1. the web's rules, not new ones ----------
  {
    const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(read(src('accounting/goodsForm.ts')), read(web('goodsForm.ts')), 'goods rules: the web file, byte for byte');
    assert.equal(read(src('accounting/cashMove.ts')), read(web('cashMove.ts')), 'cash move words: the web file, byte for byte');
    ok('the app copies the web goods and cash-move rules byte for byte');
  }

  // ---------- 2. arithmetic: kg in thousandths, half-up to the đồng, the same as the server ----------
  {
    assert.equal(G.lineAmount(row('Sắt phế liệu', '1.000', '15000')), '15000000', '1 tấn sắt × 15.000 đ/kg');
    assert.equal(G.lineAmount(row('Sắt phế liệu', '1000', '16000')), '16000000', 'tomorrow 16k');
    assert.equal(G.lineAmount(row('Nhôm', '1234,5', '16000')), '19752000');
    assert.equal(G.lineAmount(row('Đồng', '0,001', '500')), '1', '0,5 đ rounds up');
    assert.equal(G.lineAmount(row('Đồng', '0,001', '499')), '0', '0,499 đ rounds down');
    assert.equal(G.lineAmount(row('Nhựa', '2,5', '3')), '8', '7,5 đ rounds up');
    assert.equal(G.lineAmount(row('Sắt', '', '15000')), null, 'no quantity yet');
    assert.equal(G.lineAmount(row('Sắt', '1,2345', '15000')), null, 'at most 3 decimals');
    assert.equal(G.normalizeQuantity('1.000'), '1000', '"1.000" is a thousand kg');
    assert.equal(G.normalizeQuantity('1 234,5'), '1234.5');
    assert.equal(G.normalizeQuantity('1.5'), '1.5');
    assert.equal(G.normalizeQuantity('0'), '', 'zero is not a quantity');
    assert.equal(G.goodsTotal([row('Sắt', '1.000', '15000'), row('Nhôm', '200', '30000')]), '21000000');
    assert.equal(G.goodsTotal([row('Sắt', '1.000', '15000'), row('Nhôm', '', '30000')]), null, 'no total while a line is incomplete');
    assert.equal(G.tonnes(row('Sắt', '1.000', '15000')), '= 1 tấn');
    // the server's own parser gives the same line amounts
    for (const [q, p] of [['1000', '15000'], ['1234.5', '16000'], ['0.001', '500'], ['0.001', '499'], ['2.5', '3'], ['999.999', '123457']]) {
      const [server] = Server.parseGoods('EXPENSE', [{ name: 'X', unit: 'kg', quantity: q, unitPrice: p }]);
      assert.equal(G.lineAmount(row('X', q.replace('.', ','), p)), server.amount.toString(), `${q} × ${p}: app = server`);
    }
    assert.equal(E.quantityText('1000.000'), '1.000');
    assert.equal(E.quantityText('1234.500'), '1.234,5');
    assert.equal(E.quantityText('0.5'), '0,5');
    ok('arithmetic: thousandths, half-up to the đồng, identical to the server parser; quantities read "1.000" / "1.234,5"');
  }

  // ---------- 3. the quick form with goods lines ----------
  const one = E.bankChoice([{ id: 'a1', name: 'ACB công ty' }]);
  {
    const goods = [row('Sắt phế liệu', '1.000', '15000')];
    assert.deepEqual(E.quickProblems(form({ goods }), one), [], 'a complete sale by weight is ready');
    assert.deepEqual(E.quickProblems(form({ goods: [row('', '1.000', '15000')], amount: '15000000' }), one),
      ['Điền đủ tên hàng, số lượng và đơn giá ở từng dòng hàng (hoặc bỏ dòng thừa).']);
    assert.deepEqual(E.quickProblems(form({ goods, amount: '14000000' }), one), ['Số tiền phải bằng tổng các dòng hàng.'], 'the amount is the sum of the lines');
    assert.deepEqual(E.quickProblems(form({ goods: [row('Sắt', '1', '0')], amount: '0' }), one), ['Tổng các dòng hàng phải lớn hơn 0 đ.']);
    assert.deepEqual(E.formGoods({ kind: 'ADVANCE', goods }), [], 'an advance never carries goods');
    assert.deepEqual(E.formGoods({ kind: 'EXPENSE' }), [], 'an entry kept on the phone before 09/11 has no goods field');
    assert.deepEqual(E.quickProblems(form({ kind: 'ADVANCE', party: 'Nguyễn Văn A', goods: [row('', '', '')] }), one), [], 'goods of an advance are ignored');
    ok('quick form: lines complete, amount = their sum, nothing on an advance');
  }

  // ---------- 4. the request bodies: goods with the create, nothing else changes ----------
  {
    const server = { entry: null, version: 0 };
    http.handler = async (method, url) => {
      if (method === 'get' && url.endsWith(`/accounting/entries/${ENTRY}`)) {
        if (!server.entry) { const e = new Error('404'); e.response = { status: 404, data: {} }; throw e; }
        return { data: { entry: { ...server.entry, version: server.version, documents: 0 }, documents: [], goods: [] } };
      }
      if (method === 'post' && url.endsWith('/accounting/entries')) { server.entry = { id: ENTRY, status: 'DRAFT', paid: '0' }; server.version = 1; return { data: { id: ENTRY } }; }
      if (method === 'post' && url.endsWith('/transition')) { server.entry.status = 'APPROVED'; server.version++; return { data: {} }; }
      if (method === 'post' && url.endsWith('/payments')) { server.entry.paid = '1'; server.version++; return { data: {} }; }
      throw new Error(`unexpected ${method} ${url}`);
    };
    const sale = form({ goods: [row('  Sắt   phế liệu ', '1.000', '15000'), row('Nhôm', '200,5', '30000')], amount: '15000000' });
    sale.amount = G.goodsTotal(sale.goods);
    http.calls = [];
    await E.recordQuick(sale, { entryId: ENTRY, payId: PAY }, one);
    const writes = http.calls.filter(c => c.method === 'post');
    assert.deepEqual(writes.map(c => c.url.split('/').pop()), ['entries', 'transition', 'payments']);
    assert.deepEqual(writes[0].body.goods, [
      { name: 'Sắt phế liệu', unit: 'kg', quantity: '1000', unitPrice: '15000' },
      { name: 'Nhôm', unit: 'kg', quantity: '200.5', unitPrice: '30000' },
    ], 'names trimmed, quantities normalised, prices as plain digits');
    assert.equal(writes[0].body.amount, '21015000', 'the amount sent is the sum of the lines');
    const parsed = Server.parseGoods('INCOME', writes[0].body.goods);
    Server.requireGoodsTotal(parsed, BigInt(writes[0].body.amount)); // the server's own check accepts it
    assert.equal(writes[2].body.amount, '21015000', 'the payment is the same amount');

    server.entry = null; http.calls = [];
    await E.recordQuick(form({ amount: '350000' }), { entryId: ENTRY, payId: PAY }, one);
    assert.ok(!('goods' in http.calls.find(c => c.method === 'post').body), 'no goods lines: no goods field (the web body is unchanged)');

    server.entry = null; http.calls = [];
    await E.recordQuick(form({ kind: 'ADVANCE', party: 'Nguyễn Văn A', amount: '500000', goods: [row('Sắt', '1', '1')] }), { entryId: ENTRY, payId: PAY }, one);
    assert.ok(!('goods' in http.calls.find(c => c.method === 'post').body), 'an advance never sends goods');
    ok('create: goods [{ name, unit, quantity, unitPrice }] go with the record, accepted by the server check; none otherwise');
  }

  // ---------- 5. last price from /goods/recent: sell side for income, buy side for expense ----------
  {
    const recent = [{ name: 'Sắt phế liệu', unit: 'kg', sell: { price: '15000', date: '2026-11-08' }, buy: { price: '11000', date: '2026-11-07' }, last: '2026-11-08' }];
    http.calls = []; http.handler = async () => ({ data: { data: recent } });
    assert.deepEqual(await E.getRecentGoods(), recent);
    assert.match(http.calls[0].url, /\/api\/v1\/accounting\/goods\/recent$/);
    assert.equal(http.calls[0].config.headers.Authorization, 'Bearer tok');
    assert.deepEqual(G.lastPrice(recent, 'sắt phế liệu', 'INCOME'), { price: '15000', date: '2026-11-08', unit: 'kg' }, 'selling: the last selling price');
    assert.deepEqual(G.lastPrice(recent, 'Sắt phế liệu', 'EXPENSE'), { price: '11000', date: '2026-11-07', unit: 'kg' }, 'buying: the last buying price');
    assert.equal(G.lastPrice(recent, 'Đồng', 'INCOME'), null);
    const lines = fs.readFileSync(src('components/GoodsLines.tsx'), 'utf8');
    assert.match(lines, /last && !rows\[i\]\.unitPrice \? \{ unitPrice: last\.price, unit: last\.unit \}/, 'the last price fills only an empty price (web rule)');
    ok('last price: from /goods/recent, selling side for a sale, buying side for a purchase, only into an empty price');
  }

  // ---------- 6. R1: an expense of 5 triệu or more paid in cash ----------
  {
    assert.match(G.cashPaymentWarning('EXPENSE', 'CASH', '5000000'), /từ 5 triệu phải chuyển khoản/);
    assert.equal(G.cashPaymentWarning('EXPENSE', 'CASH', '4999999'), null);
    assert.equal(G.cashPaymentWarning('EXPENSE', 'BANK', '20000000'), null, 'a transfer is fine');
    assert.equal(G.cashPaymentWarning('INCOME', 'CASH', '20000000'), null, 'selling for cash is not R1');
    const q = fs.readFileSync(src('screens/QuickEntryScreen.tsx'), 'utf8');
    assert.match(q, /const cashWarning = form\.paid \? cashPaymentWarning\(form\.kind, form\.method, form\.amount\) : null;/);
    assert.match(q, /\{cashWarning \? <Text style=\{s\.warn\} accessibilityRole="alert" testID="cash-r1-warning">\{cashWarning\}<\/Text> : null\}/);
    ok('R1: a cash purchase of 5.000.000 đ or more is warned about (never blocked)');
  }

  // ---------- 7. the record shows its goods ----------
  {
    http.handler = async () => ({ data: { entry: { id: ENTRY, kind: 'INCOME', amount: '15000000' }, documents: [], goods: [{ name: 'Sắt phế liệu', unit: 'kg', quantity: '1000.000', unitPrice: '15000', amount: '15000000' }] } });
    const view = await E.getEntry(ENTRY);
    assert.equal(view.goods.length, 1);
    http.handler = async () => ({ data: { entry: { id: ENTRY }, documents: [] } });
    assert.deepEqual((await E.getEntry(ENTRY)).goods, [], 'an older server answer without goods still reads');
    const html = text(render(h(Detail.GoodsList, { kind: 'INCOME', goods: [
      { name: 'Sắt phế liệu', unit: 'kg', quantity: '1000.000', unitPrice: '15000', amount: '15000000' },
      { name: 'Nhôm', unit: 'kg', quantity: '200.500', unitPrice: '30000', amount: '6015000' },
    ] })));
    assert.match(html, /Hàng hóa bán \(2\)/);
    assert.match(html, /Sắt phế liệu 1\.000 kg × 15\.000 đ\/kg 15\.000\.000 đ/);
    assert.match(html, /Nhôm 200,5 kg × 30\.000 đ\/kg 6\.015\.000 đ/);
    assert.match(html, /Tổng 21\.015\.000 đ/);
    assert.match(text(render(h(Detail.GoodsList, { kind: 'EXPENSE', goods: [{ name: 'Sắt', unit: 'kg', quantity: '2000', unitPrice: '10000', amount: '20000000' }] }))), /Hàng hóa mua \(1\)/);
    ok('record: each goods line with its quantity, price of its own day and amount, and their total');
  }

  // ---------- 8. cash on hand, deposits and withdrawals ----------
  const cashData = {
    balance: '3500000', inToday: '15000000', outToday: '11500000', since: '2026-11-01', movements: 4, lastDeposit: { date: '2026-11-09', amount: '10000000' },
    deposits: [
      { id: 'd1', kind: 'DEPOSIT', date: '2026-11-09', amount: '10000000', accountName: 'ACB công ty', reference: 'NOP-d1', seenOnBank: false },
      { id: 'd2', kind: 'WITHDRAWAL', date: '2026-11-08', amount: '2000000', accountName: 'ACB công ty', reference: 'RUT-d2', seenOnBank: true },
    ],
  };
  {
    http.calls = []; http.handler = async () => ({ data: { data: cashData } });
    assert.deepEqual(await C.getCash(), cashData);
    assert.match(http.calls[0].url, /\/api\/v1\/accounting\/cash$/);
    const today = '2026-11-09';
    const f = { id: 'tr-1', amount: '10000000', date: today, accountId: '', reference: '' };
    const many = E.bankChoice([{ id: 'a1', name: 'A' }, { id: 'a2', name: 'B' }]);
    assert.deepEqual(C.cashMoveProblems('DEPOSIT', f, one, today), []);
    assert.deepEqual(C.cashMoveProblems('DEPOSIT', { ...f, amount: '' }, one, today), ['Nhập số tiền nộp.']);
    assert.deepEqual(C.cashMoveProblems('WITHDRAWAL', { ...f, date: '2026-11-10' }, one, today), ['Ngày rút không được sau hôm nay.']);
    assert.deepEqual(C.cashMoveProblems('DEPOSIT', f, many, today), ['Chọn tài khoản đã nộp.'], 'several accounts: the person chooses, never a guess');
    assert.equal(C.cashMoveProblems('DEPOSIT', f, E.bankChoice([]), today).length, 1, 'no company bank account: cannot record');
    assert.deepEqual(C.cashMoveBody(f, one), { id: 'tr-1', amount: '10000000', date: today, accountId: 'a1', reference: '' }, 'the only account goes with the body');
    assert.deepEqual(C.cashMoveBody({ ...f, accountId: 'a2', reference: ' GNT 0123 ' }, many), { id: 'tr-1', amount: '10000000', date: today, accountId: 'a2', reference: 'GNT 0123' });
    assert.deepEqual(C.cashMoveBody(f, one, '  hai giấy nộp tiền '), { id: 'tr-1', amount: '10000000', date: today, accountId: 'a1', reference: '', confirmDuplicate: true, duplicateReason: 'hai giấy nộp tiền' });
    ok('cash move form: amount typed, date not after today, the account chosen; reason only after the server asks');

    // a press, a dropped connection, the same press again; then a 409 asking for a reason, answered once
    const posts = [];
    let step = 0;
    http.calls = [];
    http.handler = async (method, url, rest) => {
      posts.push({ url, body: rest[0] });
      step++;
      if (step === 1) { const e = new Error('timeout'); e.code = 'ECONNABORTED'; throw e; }
      if (step === 2) throw conflict('POSSIBLE_DUPLICATE', 'Đã có lần nộp 10.000.000 đ ngày 08/11/2026 (ACB công ty). Nếu đây là một lần nộp khác, ghi lý do rồi bấm lại.');
      return { data: { data: { id: 'tr-1', kind: 'DEPOSIT', replay: false, ...cashData, balance: '-6500000' } } };
    };
    const body = C.cashMoveBody(f, one);
    await assert.rejects(C.recordCashMove('DEPOSIT', body), e => !e.response);
    const e2 = await C.recordCashMove('DEPOSIT', body).catch(e => e);
    assert.ok(C.isPossibleDuplicate(e2), 'the server asked whether this is another deposit');
    assert.equal(C.isPossibleDuplicate(conflict('REQUEST_ID_USED', 'x')), false);
    const done = await C.recordCashMove('DEPOSIT', C.cashMoveBody(f, one, 'có hai giấy nộp tiền'));
    assert.equal(done.balance, '-6500000');
    assert.deepEqual(posts.map(p => p.url.replace(/^.*\/api\/v1/, '')), ['/accounting/cash/deposits', '/accounting/cash/deposits', '/accounting/cash/deposits']);
    assert.deepEqual(new Set(posts.map(p => p.body.id)), new Set(['tr-1']), 'one transfer id for every press of this form');
    assert.deepEqual(posts[0].body, posts[1].body, 'the retry after a dropped connection sends exactly the same');
    assert.ok(!('confirmDuplicate' in posts[0].body), 'never pre-confirmed');
    assert.equal(posts[2].body.confirmDuplicate, true);
    assert.equal(posts[2].body.duplicateReason, 'có hai giấy nộp tiền');
    assert.ok(http.calls.every(c => c.config.headers.Authorization === 'Bearer tok'));
    http.calls = []; http.handler = async () => ({ data: { data: cashData } });
    await C.recordCashMove('WITHDRAWAL', C.cashMoveBody({ ...f, id: 'tr-2' }, one));
    assert.match(http.calls[0].url, /\/api\/v1\/accounting\/cash\/withdrawals$/);
    ok('deposit / withdrawal: the same id on every retry; on 409 POSSIBLE_DUPLICATE the reason is sent with confirmDuplicate');

    const screen = fs.readFileSync(src('screens/CashMoveScreen.tsx'), 'utf8');
    assert.match(screen, /const \[form, setForm\] = useState<CashMoveForm>\(fresh\);/, 'the id is made once, when the form opens');
    assert.match(screen, /recordCashMove\(kind, cashMoveBody\(form, bank, dupAsk \? dupReason : undefined\)\)/);
    assert.match(screen, /const dup = isPossibleDuplicate\(e\);\s+if \(dup\) setDupAsk\(true\);/);
    assert.match(screen, /const lock = busy \|\| sent \|\| dupAsk;/, 'after a dropped connection or a duplicate question the sent values stay as they were');
    assert.equal((screen.match(/setForm\(fresh\(\)\)/g) || []).length, 1, 'a new id only for "Ghi lần … khác", after the server confirmed');
    ok('cash move screen: id once per form, values locked while a retry is pending, a new id only after success');
  }

  // ---------- 9. what the accountant sees ----------
  {
    const html = text(render(h(Fin.CashCard, { cash: { ok: true, value: cashData }, onMove: () => {} })));
    assert.match(html, /Tiền mặt theo sổ/);
    assert.match(html, /3\.500\.000 ₫/);
    assert.match(html, /Hôm nay: vào 15\.000\.000 ₫, ra 11\.500\.000 ₫\./);
    assert.match(html, /Nộp gần nhất: 10\.000\.000 ₫ ngày 09\/11\/2026\./);
    assert.match(html, /Nộp tiền mặt vào tài khoản/);
    assert.match(html, /Rút tiền mặt từ tài khoản/);
    assert.match(html, /Nộp 10\.000\.000 đ 09\/11\/2026 · ACB công ty Chờ ACB báo/);
    assert.match(html, /Rút 2\.000\.000 đ 08\/11\/2026 · ACB công ty ACB đã báo, đã khớp/);
    assert.doesNotMatch(html, /Số âm/);
    const negative = text(render(h(Fin.CashCard, { cash: { ok: true, value: { ...cashData, balance: '-1500000', deposits: [] } }, onMove: () => {} })));
    assert.match(negative, /-1\.500\.000 ₫/);
    assert.match(negative, /Số âm nghĩa là có khoản chi tiền mặt mà tiền mặt vào chưa được ghi/);
    const denied = Object.assign(new Error('403'), { response: { status: 403 } });
    assert.match(text(render(h(Fin.CashCard, { cash: { ok: false, error: denied }, onMove: () => {} }))), /Bạn chưa xem được tiền mặt theo sổ\./);
    const moves = [];
    const tree = h(Fin.CashCard, { cash: { ok: true, value: cashData }, onMove: k => moves.push(k) });
    // press both buttons through their props (SSR has no events)
    const find = (node, id, out = []) => { if (!node || typeof node !== 'object') return out; if (node.props?.testID === id) out.push(node); React.Children.forEach(node.props?.children, ch => find(ch, id, out)); return out; };
    const rendered = Fin.CashCard(tree.props);
    find(rendered, 'cash-deposit')[0].props.onPress();
    find(rendered, 'cash-withdraw')[0].props.onPress();
    assert.deepEqual(moves, ['DEPOSIT', 'WITHDRAWAL']);
    const fin = fs.readFileSync(src('screens/FinanceScreen.tsx'), 'utf8');
    assert.match(fin, /<CashCard cash=\{cash\} onMove=\{kind => go\('CashMove', \{ kind \}\)\}/);
    assert.match(fin, /fresh\('cash', getCash, setCash\)/);
    assert.match(fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8'), /<Stack\.Screen name="CashMove" component=\{CashMoveScreen\} \/>/);

    const dep = text(render(h(CashMove, { navigation: { goBack() {}, navigate() {} }, route: { params: { kind: 'DEPOSIT' } } })));
    assert.match(dep, /Nộp tiền mặt vào tài khoản/);
    assert.match(dep, /Chuyển nội bộ, không phải thu chi/);
    assert.match(dep, /Ghi lần nộp/);
    const wd = text(render(h(CashMove, { navigation: { goBack() {}, navigate() {} }, route: { params: { kind: 'WITHDRAWAL' } } })));
    assert.match(wd, /Rút tiền mặt từ tài khoản/);
    assert.match(wd, /Ghi lần rút/);
    assert.match(wd, /Rút từ tài khoản/);
    ok('Kế toán › Thu chi: the cash card (figure, today, last deposit, negative explained), Nộp / Rút open the one-screen form');
  }

  // ---------- 9b. tiền mặt đầu kỳ: the count at the start of day D, declared by the SUPER_ADMIN only ----------
  {
    const read = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(read(src('accounting/cashOpening.ts')), read(web('cashOpening.ts')), 'opening words and checks: the web file, byte for byte');
    http.calls = []; http.handler = async () => ({ data: { data: { ...cashData, opening: { amount: '5000000', date: '2026-11-07' } } } });
    const back = await C.recordOpening('5000000', '2026-11-07');
    assert.deepEqual(http.calls[0].body, { amount: '5000000', date: '2026-11-07' });
    assert.match(http.calls[0].url, /\/api\/v1\/accounting\/cash\/opening$/);
    assert.equal(back.opening.amount, '5000000');
    const withOpening = { ...cashData, opening: { amount: '5000000', date: '2026-11-07' }, beforeOpening: 2 };
    const accountant = text(render(h(Fin.CashCard, { cash: { ok: true, value: withOpening }, onMove: () => {} })));
    assert.match(accountant, /Gồm 5\.000\.000 đ tiền mặt đếm được đầu ngày 07\/11\/2026, cộng trừ các khoản tiền mặt ghi từ ngày đó\. 2 khoản tiền mặt trước ngày đó/);
    assert.doesNotMatch(accountant, /Khai tiền mặt đầu kỳ|Sửa tiền mặt đầu kỳ/, 'the accountant never gets the form');
    const notYet = text(render(h(Fin.CashCard, { cash: { ok: true, value: { ...cashData, balance: '-1500000', opening: null } }, onMove: () => {} })));
    assert.match(notYet, /Chưa khai tiền mặt đầu kỳ: đếm tiền trong quỹ rồi báo chủ \(SUPER_ADMIN\)/);
    assert.match(notYet, /hoặc tiền mặt có sẵn từ trước khi dùng sổ \(khai ở “Khai tiền mặt đầu kỳ”\)/);
    const ownerHtml = text(render(h(Fin.CashCard, { cash: { ok: true, value: { ...cashData, opening: null } }, onMove: () => {}, owner: true })));
    assert.match(ownerHtml, /Khai tiền mặt đầu kỳ/);
    assert.doesNotMatch(ownerHtml, /báo chủ/);
    assert.match(text(render(h(Fin.CashCard, { cash: { ok: true, value: withOpening }, onMove: () => {}, owner: true }))), /Sửa tiền mặt đầu kỳ/);
    const form = text(render(h(require(src('components/CashOpeningForm.tsx')).default, { current: null, onDone() {}, onCancel() {} })));
    assert.match(form, /Đếm tiền mặt trong quỹ vào đầu một ngày/);
    assert.match(form, /Ghi tiền mặt đầu kỳ/);
    const fin = fs.readFileSync(src('screens/FinanceScreen.tsx'), 'utf8');
    assert.match(fin, /owner=\{owner\}/, 'owner = seesBalance(role) = SUPER_ADMIN');
    ok('tiền mặt đầu kỳ: the web rule byte for byte, the card says where the figure comes from, only the SUPER_ADMIN gets the form');
  }

  // ---------- 10. the quick entry screen still renders, with the goods button on thu/chi only ----------
  {
    const nav = { goBack() {}, navigate() {} };
    const income = text(render(h(Quick.default, { navigation: nav, route: { params: { kind: 'INCOME' } } })));
    assert.match(income, /Ghi theo hàng hóa \(số kg × đơn giá\)/);
    assert.match(income, /Ví dụ bán 1 tấn sắt giá 15\.000 đ\/kg/);
    const expense = text(render(h(Quick.default, { navigation: nav, route: { params: { kind: 'EXPENSE' } } })));
    assert.match(expense, /Ví dụ mua 1 tấn sắt/);
    const advance = text(render(h(Quick.default, { navigation: nav, route: { params: { kind: 'ADVANCE' } } })));
    assert.doesNotMatch(advance, /Ghi theo hàng hóa/);
    ok('quick entry: "Ghi theo hàng hóa" on a sale and a purchase, never on an advance');
  }

  console.log(`\n${passed} passed (goods, cash on hand, deposits and withdrawals on mobile)`);
})().catch(e => { console.error(e); process.exit(1); });
