// Đề xuất B240f (navigation/uiGon.ts): the app slimmed by role. Pure parts only, no React: the tabs of each role, the
// cash-flow filters, the paper helpers and the papers kept on the phone without a network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const original = Module._load;
const store = {};
let online = false;
let gonOn = false;
const sent = [];
const disk = [];
Module._load = function (id, parent, main) {
  if (id === 'axios') return { __esModule: true, default: { post: async (url, body) => { if (!online) throw new Error('Network Error'); sent.push(body.get ? body.get('id') : url); return { data: {} }; } } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async (k) => store[k] ?? null, setItem: async (k, v) => { store[k] = v; } } };
  if (id === '../services/TokenStorage') return { getAuthToken: async () => 'token' };
  if (id === 'expo-file-system/legacy') return { documentDirectory: 'file:///docs/', makeDirectoryAsync: async () => {}, copyAsync: async ({ from, to }) => { disk.push(['copy', from, to]); }, deleteAsync: async (uri) => { disk.push(['delete', uri]); } };
  if (id === '../navigation/uiGon' && gonOn) return { UI_GON: true, gonOn: () => true, setGonRole: () => {} };
  return original.call(this, id, parent, main);
};
global.FormData = class { constructor() { this.m = []; } append(k, v) { this.m.push([k, v]); } get(k) { return (this.m.find(([x]) => x === k) || [])[1]; } };

const { gonTabs } = require('../src/navigation/roleGroups.ts');
const { UI_GON, gonOn: slimOn, setGonRole } = require('../src/navigation/uiGon.ts');
const flow = require('../src/api/cashFlow.ts');
const papers = require('../src/api/papers.ts');

assert.equal(UI_GON, true, 'the slimmed UI is the real one (owner approved the demo 26/12 12:48)');
assert.equal(slimOn(), false, 'before a role is known no slimmed step runs');
setGonRole(true); assert.equal(slimOn(), true, 'staff, office, accountant: the slimmed steps');
setGonRole(false); assert.equal(slimOn(), false, 'quản lý, admin, IT, the owner: the full screens');
const srcOf = (f) => fs.readFileSync(require('node:path').join(__dirname, '../src', f), 'utf8');
assert.match(srcOf('navigation/AppNavigator.tsx'), /if \(!role\) return null;\s+setGonRole\(!!gonTabs\(role\)\);/, 'the tab navigator sets the role before any screen draws');
for (const [f, re] of [['screens/TaskDetailScreen.tsx', /const gon = gonOn\(\);/], ['screens/TasksScreen.tsx', /useState<TaskFilter>\(\(\) => gonOn\(\) \? 'OPEN' : 'ALL'\)/],
  ['screens/LeaveScreen.tsx', /const pickTypes = \(\): Record<string, string> => gonOn\(\)/], ['screens/HomeScreen.tsx', /if \(!gonOn\(\) \|\| gonTabs\(profile\?\.role\)\?\.includes\('flow'\)/]])
  assert.match(srcOf(f), re, `${f}: the slimmed steps ask gonOn(), so quản lý keeps the full ones`);
for (const r of ['EMPLOYEE', 'USER', 'OFFICE', undefined]) assert.deepEqual(gonTabs(r), ['home', 'tasks', 'me'], `three tabs for ${r}`);
assert.deepEqual(gonTabs('ACCOUNTANT'), ['home', 'flow', 'write', 'me'], 'four tabs for the accountant');
for (const r of ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT']) assert.equal(gonTabs(r), null, `${r} keeps its tabs`);

const L = [
  { id: '1', source: 'BANK', direction: 'IN', amount: 5, canTag: false },
  { id: '2', source: 'BANK', direction: 'OUT', amount: 3, canTag: true, tag: null },
  { id: '3', source: 'CASH', direction: 'OUT', amount: 2, canTag: true, tag: 'OTHER' },
  { id: '4', source: 'BANK', direction: 'OUT', amount: 1, canTag: false, tag: null },
];
assert.deepEqual(flow.filterFlow(L, 'in').map((l) => l.id), ['1']);
assert.deepEqual(flow.filterFlow(L, 'out').map((l) => l.id), ['2', '3', '4']);
assert.deepEqual(flow.filterFlow(L, 'untagged').map((l) => l.id), ['2'], 'only money out that may be sorted and is not yet');
assert.equal(flow.filterFlow(L, 'all').length, 4);
// F2a (B258): "Phân loại" opens a day that still has a line to sort, newest first (it used to open today and say all was
// sorted); a day just finished points to another one; an older server without the days keeps today, as before
assert.equal(flow.untaggedDay({ tags: { untagged: 3, untaggedDays: ['2026-12-26', '2026-12-20'] } }), '2026-12-26');
assert.equal(flow.untaggedDay({ tags: { untaggedDays: ['2026-12-26', '2026-12-20'] } }, '2026-12-26'), '2026-12-20');
assert.equal(flow.untaggedDay({ tags: { untaggedDays: ['2026-12-26'] } }, '2026-12-26'), null);
assert.equal(flow.untaggedDay({ tags: { untagged: 3 } }), null, 'an older server: no day, the screen opens today');
assert.equal(flow.untaggedDay(null), null);
assert.equal(flow.untaggedDay({ tags: { untaggedDays: ['26/12', '2026-12-20'] } }), '2026-12-20', 'only a real date is opened');
{
  const read = (f) => fs.readFileSync(require('node:path').join(__dirname, '../src', f), 'utf8');
  assert.match(read('screens/HomeScreen.tsx'), /untaggedDay: untaggedDay\(flow\)/, 'Hôm nay keeps the day with the count');
  assert.match(read('components/home/HomeGon.tsx'), /p\.onNavigate\('FlowTab', \{ filter: 'untagged', \.\.\.\(p\.needs\?\.untaggedDay \? \{ day: p\.needs\.untaggedDay \} : \{\}\) \}\)/, 'Phân loại sends that day');
  const screen = read('screens/CashFlowScreen.tsx');
  assert.match(screen, /const asked = route\?\.params\?\.day;/, 'Dòng tiền opens the day it is sent');
  assert.match(screen, /const next = filter === 'untagged' \? untaggedDay\(flow, day\) : null;/);
  assert.match(screen, /title=\{`Mở ngày \$\{dayWords\(next, today\)\}`\}/, 'a sorted day offers the next day with a line to sort');
  // B259: Cần làm of kế toán has the employees' advance requests (Duyệt opens Ứng lương), not counted again as "việc kế toán khác"
  assert.match(read('screens/HomeScreen.tsx'), /const asks = Number\(groups\.find\(g => g\.id === 'SALARY_ADVANCE_REQUEST'\)\?\.total\) \|\| 0;/);
  assert.match(read('screens/HomeScreen.tsx'), /asks, advances: [^\n]*tasks: openTaskCount\(groups\) - asks \}/);
  assert.match(read('components/home/HomeGon.tsx'), /\{p\.needs\.asks \? <Row title=\{`\$\{p\.needs\.asks\} đề nghị ứng lương chờ duyệt`\} button="Duyệt" main onPress=\{\(\) => p\.onNavigate\('AdvancePay'\)\} \/> : null\}/);
}
assert.deepEqual(flow.FLOW_TAGS.map((x) => x.tag), ['SALARY', 'OPERATIONS', 'PAYMENT', 'OTHER'], 'the four B242 tags');

const p = { id: 'p1', status: 'SAVED', kind: 'INVOICE', pages: ['x'], fields: { amount: '1.250.000 đ' }, unsure: [], match: { lineId: 'l', text: '09:12 · 1.250.000 đ' } };
assert.ok(papers.sure(p));
assert.ok(!papers.sure({ ...p, unsure: ['amount'] }), 'a yellow field never goes in a batch');
assert.equal(papers.savedText(p, false), 'Đã lưu hồ sơ · Đã xếp vào: Hóa đơn', 'văn phòng never sees the bank line');
assert.equal(papers.savedText(p, true), 'Đã lưu hồ sơ · Đã xếp vào: Hóa đơn · Đã ghép với dòng ACB 09:12 · 1.250.000 đ');
// B252b: văn phòng's "Đúng, lưu" on a paper with money leaves it waiting for kế toán (the server answers READ): said so, no bank line
assert.equal(papers.savedText({ ...p, status: 'READ' }, false), 'Đã lưu hồ sơ · Chờ kế toán xác nhận: Hóa đơn');
assert.equal(Object.keys(papers.KIND_LABEL).length, 7, 'hóa đơn, phiếu thu, phiếu chi, ủy nhiệm chi, hợp đồng, biên bản, khác');

// with the slimmed UI on, the one-minute tour is the only help left: it names the new tabs and real buttons only
gonOn = true;
const { guidePages } = require('../src/utils/screenGuides.ts');
const path = require('node:path');
const appSrc = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.tsx?$/.test(e.name) && !/screenGuides\.ts$/.test(e.name)) appSrc.push(fs.readFileSync(f, 'utf8')); } };
walk(path.join(__dirname, '..', 'src'));
const allSrc = appSrc.join('\n');
for (const r of ['USER', 'OFFICE', 'ACCOUNTANT', 'MANAGER']) {
  const lines = guidePages(r).flatMap((pg) => [pg.title, ...pg.lines]);
  assert.ok(!lines.some((l) => /Xem cách làm/.test(l)), `${r}: no screen shows "Xem cách làm" any more`);
  for (const [, name] of lines.join('\n').matchAll(/“([^”]+)”/g)) assert.ok(allSrc.includes(name), `${r}: “${name}” is a real button`);
}
for (const r of ['USER', 'OFFICE', 'ACCOUNTANT']) assert.ok(!guidePages(r).some((pg) => pg.lines.some((l) => /Tab (Lương|Kế toán|Công việc)|Trượt/.test(l))), `${r}: the tour names only the slimmed tabs`);
assert.ok(guidePages('ACCOUNTANT')[2].lines.some((l) => l.startsWith('Tab Dòng tiền')) && !guidePages('ACCOUNTANT')[2].lines.some((l) => l.startsWith('Tab Việc')));
assert.ok(guidePages('OFFICE')[2].lines.some((l) => l.includes('Chụp giấy tờ')) && !guidePages('USER')[2].lines.some((l) => l.includes('Chụp giấy tờ')));

// Ca làm (vòng 2): a start, check-in or end asked from Hôm nay goes back there once, and only within two minutes
const trk = fs.readFileSync(path.join(__dirname, '../src/screens/TrackingScreen.tsx'), 'utf8');
// owner's phone shot 26/12 13:16: Ca làm showed an English DIAGNOSTIC chip and a Xem cách làm row over the log title
assert.match(trk, /\{isDeveloper && <Button title="Chẩn đoán" /, 'the diagnostic chip is Vietnamese and only for the IT developer account');
assert.doesNotMatch(allSrc, /DIAGNOSTIC ACTIVE/, 'no English diagnostic chip left');
assert.match(fs.readFileSync(path.join(__dirname, '../src/components/ui/ScreenPurpose.tsx'), 'utf8'), /if \(!g \|\| UI_GON\) return null;/, 'no "Màn này để" / "Xem cách làm" row on any screen, for every role');
const backSrc = trk.match(/const homeBackRef[\s\S]*?navigation\.navigate\("HomeTab"\);\s*\};/);
assert.ok(backSrc, 'TrackingScreen keeps backHome');
let wentHome = 0;
const backHome = require('node:vm').runInNewContext(`${ts.transpile(backSrc[0])}\nbackHome`, { useRef: (v) => ({ current: v }), gonOn: () => true, Set, Date, navigation: { navigate: () => wentHome++ } });
const asked = Date.now();
backHome(asked); backHome(asked + 1); backHome(asked); backHome(null); backHome(asked - 121000);
assert.equal(wentHome, 2, 'each ask goes back once, even after another ask; no ask or a stale one stays on Ca làm');
assert.match(trk, /if \(!gonOn\(\) \|\| !capturedImageUri \|\| checkinType !== "REGULAR"/, 'the check-in photo goes by itself only in the slimmed UI');

// Phân loại ACB (vòng 2, C7): a suggested tag for each line still to sort; the same payee as last time beats the word rules
const yesterday = [{ id: 'y1', source: 'BANK', direction: 'OUT', amount: 1, text: 'UNC 2512 Công ty TNHH Mẫu Một vận chuyển', tag: 'PAYMENT', canTag: true }];
const S = (text, extra = {}) => ({ id: text, source: 'BANK', direction: 'OUT', amount: 1, text, tag: null, canTag: true, ...extra });
assert.equal(flow.suggestTag(S('UNC 2612 Công ty TNHH Mẫu Một vận chuyển'), yesterday), 'PAYMENT', 'sorted like last time');
assert.equal(flow.suggestTag(S('UNC 2612 Công ty TNHH Mẫu Một vận chuyển'), []), 'OPERATIONS', 'vận chuyển, with no history');
assert.equal(flow.suggestTag(S('CK ứng lương NV BL-0412'), yesterday), 'SALARY');
assert.equal(flow.suggestTag(S('CK VPP MAU thanh toán hóa đơn 0000123'), []), 'OPERATIONS');
assert.equal(flow.suggestTag(S('CK Công ty TNHH Mẫu Hai'), yesterday), null, 'company words alone are not the same payee');
assert.equal(flow.suggestTag(S('CK lương', { tag: 'SALARY' }), []), null, 'a sorted line gets no suggestion');
assert.equal(flow.suggestTag(S('Nhận tiền lương', { direction: 'IN', canTag: false }), []), null, 'money in is not sorted');

// Báo cáo ngày (vòng 2, C4): written from the day, so the person only taps Gửi
const { composeDayReport } = require('../src/utils/homeToday.ts');
const at = (h, m) => Date.UTC(2026, 11, 26, h - 7, m);
const day = [{ at: at(7, 52), kind: 'start', title: '' }, { at: at(8, 1), kind: 'checkin', title: '' }, { at: at(17, 10), kind: 'end', title: '' }];
assert.equal(composeDayReport(day, [{ name: 'Thu gom tại Khu A', photoCount: 2 }, { name: 'Vệ sinh khu tập kết', photoCount: 0 }]),
  'Ca làm: 07:52 – 17:10.\nCheck-in có ảnh: 1 lần.\nViệc đã xong (2):\n- Thu gom tại Khu A (2 ảnh)\n- Vệ sinh khu tập kết');
assert.equal(composeDayReport([], []), 'Hôm nay chưa có việc nào báo xong.');
// C4 "nếu server cho thì tự gửi khi kết thúc ca": the server keeps one report a day, so the end seen while the app is
// open sends it, once, for staff; the accountant keeps the Báo cáo ngày row in Cần làm (no report card there)
const home = fs.readFileSync(path.join(__dirname, '../src/screens/HomeScreen.tsx'), 'utf8');
assert.match(home, /shiftStatus !== 'ENDED' \|\| !sawActive\.current \|\| !doneToday\s+\|\| !timeline\?\.some\(i => i\.kind === 'end'\) \|\| reportSend !== 'idle'\) return;\s+sawActive\.current = false;\s+void sendReport\(composeDayReport\(timeline, doneToday\)\);/,
  'only an end seen in this session, with the end in the day, sends; once');
assert.match(home, /gonTabs\(profile\?\.role\)\?\.includes\('flow'\) \|\| shiftStatus !== 'ENDED'/, 'not for the accountant');
// the shift-end send races the list read on coming back to Hôm nay: a list read before the send must not undo "Đã gửi"
assert.match(home, /sentOn\.current = new Date\(privacyDay\(\) \+ 25200000\)\.toISOString\(\)\.slice\(0, 10\);\s+hapticFeedback\.success\(\);/, 'the day is kept only after the server said yes');
assert.match(home, /const mine = sentOn\.current === day;\s+setDoneToday\(sent && !mine \? null :[^\n]+\n\s+if \(!sent && !mine\) setReportSend/, 'a stale list keeps the sent card');
assert.match(fs.readFileSync(path.join(__dirname, '../src/components/home/HomeGon.tsx'), 'utf8'), /x\.key !== 'report' \|\| \(g\.some\(r => r !== 'field'\) && \(accountant \|\| !p\.report\)\)/,
  'the accountant keeps Báo cáo ngày after the shift');

// Xin nghỉ and Ứng lương (vòng 2): "đã báo quản lý" only once the server recorded the day. Ứng lương (B259, the owner 27/12 16:05):
// the employee types the amount, with dots added while typing; no limit and no preset amounts; each state in plain words
const adv = require('../src/api/salaryAdvance.ts');
assert.ok(!('advancePicks' in adv) && !('getMyAdvanceLimit' in adv), 'no preset amounts and no limit');
assert.deepEqual([{ status: 'WAITING' }, { status: 'APPROVED', advanceState: 'WAITING_TRANSFER' }, { status: 'APPROVED', advanceState: 'TRANSFERRED' }, { status: 'REFUSED', refuseReason: 'Tháng này đã ứng đủ' }, { status: 'CANCELLED' }].map(adv.requestStateText),
  ['Chờ kế toán duyệt', 'Đã duyệt · Chờ chuyển khoản', 'Đã duyệt · Đã ghi chuyển khoản', 'Không được duyệt. Lý do: Tháng này đã ứng đủ', 'Bạn đã hủy']);
assert.match(fs.readFileSync(path.join(__dirname, '../src/components/QuickAdvanceSheet.tsx'), 'utf8'), /value=\{groupDigits\(amount\)\} onChangeText=\{v => setAmount\(digitsOf\(v\)\)\} keyboardType="number-pad"/,
  'the amount: number keys, dots added while typing');
const qls = fs.readFileSync(path.join(__dirname, '../src/components/QuickLeaveSheet.tsx'), 'utf8');
// the company has no annual leave (owner 26/12 10:38): no screen, guide or form names it, in either look (as B247b on main)
assert.ok(![...appSrc, fs.readFileSync(path.join(__dirname, '../src/utils/screenGuides.ts'), 'utf8')].some(s => /phép năm/i.test(s)), 'no "phép năm" anywhere');
assert.match(fs.readFileSync(path.join(__dirname, '../src/screens/LeaveScreen.tsx'), 'utf8'), /useState\('OTHER'\)[\s\S]*Object\.entries\(pickTypes\(\)\)\.filter\(\(\[key\]\) => key !== 'ANNUAL'\)/, 'the full form neither defaults to nor offers ANNUAL');
const leaveSrc = qls.match(/const WEEKDAY[\s\S]*?export function leaveAnswer[\s\S]*?\r?\n}\r?\n/);
assert.ok(leaveSrc, 'QuickLeaveSheet keeps dayText and leaveAnswer');
const lv = require('node:vm').runInNewContext(`${ts.transpile(leaveSrc[0].replace(/export /g, ''))}\n({ dayText, leaveAnswer })`, {});
assert.equal(lv.dayText('2026-12-27'), 'Chủ nhật 27/12');
assert.equal(lv.leaveAnswer('2026-12-28', 'APPROVED'), 'Đã ghi nghỉ Thứ Hai 28/12, đã báo quản lý.');
assert.equal(lv.leaveAnswer('2026-12-28', 'PENDING'), 'Đã gửi đơn nghỉ Thứ Hai 28/12.', 'a server that keeps it waiting (before B247) gets no "đã báo quản lý"');
assert.equal(lv.leaveAnswer('2026-12-28', null, 409), 'Ngày Thứ Hai 28/12 đã có đơn nghỉ rồi.');
assert.match(lv.leaveAnswer('2026-12-28', null, 1), /^Chưa gửi được/);
assert.ok(!/ANNUAL/.test(qls), 'the company has no annual leave');

(async () => {
  await papers.keepPaper({ id: 'k1', pages: ['file://a.jpg'] });
  await papers.keepPaper({ id: 'k1', pages: ['file://a.jpg'] });
  await papers.keepPaper({ id: 'k2', pages: ['file://b.jpg'] });
  assert.equal(await papers.keptCount(), 2, 'the same paper kept twice is kept once');
  // B252b: the pages are copied out of the camera's cache (Android may clear it) into the app's own folder
  assert.deepEqual(JSON.parse(store.papers_kept_v1).map((k) => k.pages), [['file:///docs/giay-to-cho-gui/k1-1.jpg'], ['file:///docs/giay-to-cho-gui/k2-1.jpg']]);
  assert.ok(disk.some(([op, from, to]) => op === 'copy' && from === 'file://a.jpg' && to === 'file:///docs/giay-to-cho-gui/k1-1.jpg'));
  assert.equal(await papers.sendKeptPapers(), 0, 'still no network: nothing sent');
  assert.equal(await papers.keptCount(), 2, 'and nothing lost');
  online = true;
  assert.equal(await papers.sendKeptPapers(), 2);
  assert.deepEqual(sent, ['k1', 'k2'], 'each kept paper goes out once, with the id made when it was scanned');
  assert.equal(await papers.keptCount(), 0);
  assert.ok(disk.some(([op, uri]) => op === 'delete' && uri === 'file:///docs/giay-to-cho-gui/k2-1.jpg'), 'the kept copy is deleted once the server has the paper');
  console.log('ui-gon: ok');
})().catch((e) => { console.error(e); process.exit(1); });
