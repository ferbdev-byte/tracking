// Một app, tab theo vai (B116, cấu trúc lại app): which tabs each role gets, that every tab a push, the bell or a Hôm nay button
// opens exists for the role that can see it, where "Mở Đội" goes, and the order of the work cards on Hôm nay per role.
// Rendered with react-native-web; no Expo or network.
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
const anim = { duration() { return anim; }, delay() { return anim; } };
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g'), Rect: el('rect'), Line: el('line'), Polyline: el('polyline') }; }
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: anim };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (id === 'expo-notifications') return new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {}, easConfig: { projectId: 'x' } } };
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const src = f => path.join(__dirname, '../src', f);
const G = require(src('navigation/roleGroups.ts'));
const read = f => fs.readFileSync(src(f), 'utf8');
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };

// tabsForRole lives in AppNavigator (which pulls the whole app); run its own source with the same rule file
const navSrc = read('navigation/AppNavigator.tsx');
const tabsFn = navSrc.slice(navSrc.indexOf('export function tabsForRole'), navSrc.indexOf('function isNewer'));
const meta = navSrc.slice(navSrc.indexOf('const TAB_META'), navSrc.indexOf('const TAB_SCREENS'));
const tabsForRole = new Function('roleGroups', ts.transpileModule(`${meta}\n${tabsFn.replace('export ', '')}\nreturn tabsForRole;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText)(G.roleGroups);
const names = role => tabsForRole(role).map(t => t.name);

const ROLES = ['USER', 'EMPLOYEE', 'STAFF', 'OFFICE', 'ACCOUNTANT', 'MANAGER', 'ADMIN', 'IT', 'SUPER_ADMIN', '', null];
// ---------- groups ----------
assert.deepEqual(G.roleGroups('USER'), ['field']);
assert.deepEqual(G.roleGroups('employee'), ['field']);
assert.deepEqual(G.roleGroups(null), ['field'], 'no role yet: the staff set, as before');
assert.deepEqual(G.roleGroups('ACCOUNTANT'), ['accounting']);
assert.deepEqual(G.roleGroups('MANAGER'), ['boss']);
assert.deepEqual(G.roleGroups('SUPER_ADMIN'), ['boss', 'accounting'], 'the owner is both and sees both');
assert.deepEqual([...G.ACCOUNTING_ROLES], [...require(src('api/finance.ts')).FINANCE_ROLES], 'one list of accounting roles');
ok('roles: hiện trường, kế toán, quản lý; the owner in two groups');

// ---------- tabs ----------
for (const role of ROLES) {
  const n = names(role);
  assert.ok(n.length <= 5, `at most 5 tabs for ${role}`);
  assert.equal(n[0], 'HomeTab', `Hôm nay first for ${role}`);
  for (const t of ['TrackingTab', 'TasksTab', 'ProfileTab']) assert.ok(n.includes(t), `${t} for ${role}: shift start, push and assign open it by tab name`);
  assert.equal(new Set(n).size, n.length);
  assert.equal(n.includes('ManagerDashboardTab'), G.teamRoute(role) === 'ManagerDashboardTab', `"Mở Đội" matches the tabs for ${role}`);
}
assert.deepEqual(names('USER'), ['HomeTab', 'TrackingTab', 'TasksTab', 'PayTab', 'ProfileTab'], 'staff keep their tabs');
assert.deepEqual(names('ACCOUNTANT'), ['HomeTab', 'FinanceTab', 'TrackingTab', 'TasksTab', 'ProfileTab']);
assert.deepEqual(names('MANAGER'), ['HomeTab', 'ManagerDashboardTab', 'TrackingTab', 'TasksTab', 'ProfileTab']);
assert.deepEqual(names('SUPER_ADMIN'), ['HomeTab', 'FinanceTab', 'TrackingTab', 'TasksTab', 'ProfileTab']);
assert.equal(G.teamRoute('SUPER_ADMIN'), 'Team');
assert.match(navSrc, /<Stack.Screen name="Team" component=\{ManagerDashboardScreen\} \/>/, 'Đội is reachable without its tab');
assert.match(read('screens/ManagerDashboardScreen.tsx'), /onBack=\{asTab \? undefined : \(\) => navigation\.goBack\(\)\}/, 'Đội opened from Hôm nay has a back arrow');
ok('tabs: Hôm nay first, at most 5, one work tab per role; the owner gets Kế toán and reaches Đội from Hôm nay');

// ---------- every tab target exists for the role that can see it ----------
const targets = new Set();
for (const f of ['services/PushNotifications.ts', 'utils/inbox.ts', 'components/home/HomeDashboard.tsx', 'screens/HomeScreen.tsx', 'screens/AssignTaskScreen.tsx', 'screens/CheckinHistoryScreen.tsx'])
  for (const m of read(f).matchAll(/['"]([A-Z][A-Za-z]+Tab)['"]/g)) targets.add(m[1]);
// a tab only some roles have, and who can reach the button or notice that opens it
const onlyFor = { FinanceTab: r => G.roleGroups(r).includes('accounting'), ManagerDashboardTab: r => G.teamRoute(r) === 'ManagerDashboardTab', PayTab: r => G.roleGroups(r).includes('field') };
for (const t of targets) for (const role of ROLES) if (!onlyFor[t] || onlyFor[t](role)) assert.ok(names(role).includes(t), `${t} is opened for ${role} but is not one of its tabs`);
assert.ok(targets.has('FinanceTab') && targets.has('TasksTab'));
// the Kế toán reminder opens the tab; before B116 the owner had no Kế toán tab and the reminder opened nothing
assert.ok(names('SUPER_ADMIN').includes('FinanceTab'));
assert.match(read('screens/HomeScreen.tsx'), /route: 'FinanceTab' \}\)/);
// the owner's accounting notices (review, money moved / LỆCH ngân hàng) used to open nothing
const push = require(src('services/PushNotifications.ts')), inbox = require(src('utils/inbox.ts'));
const hub = { screen: 'MainTabs', params: { screen: 'FinanceTab' } };
for (const type of ['ACCOUNTING_REVIEW', 'ACCOUNTING_CASH']) {
  assert.deepEqual(JSON.parse(JSON.stringify(push.notificationDestination({ type, userId: 'o' }, 'o'))), hub);
  assert.equal(push.notificationDestination({ type, userId: 'o' }, 'x'), null, 'another account on this phone');
  assert.deepEqual(JSON.parse(JSON.stringify(inbox.inboxDestination(type))), hub);
}
ok('targets: every tab a push, the bell or a Hôm nay button opens is a tab of every role that gets it');

// ---------- Hôm nay ----------
assert.deepEqual([...G.homeCards('USER')], ['todos']);
assert.deepEqual([...G.homeCards('ACCOUNTANT')], ['finance', 'todos']);
assert.deepEqual([...G.homeCards('MANAGER')], ['todos', 'team']);
assert.deepEqual([...G.homeCards('SUPER_ADMIN')], ['todos', 'finance', 'team'], 'the owner sees approvals, money, then the team');
const Dash = require(src('components/home/HomeDashboard.tsx')).default;
const base = { name: 'Lê Văn A', status: 'NO_SHIFT', elapsed: '00h 00m', online: true, pending: 0, locationPermission: true, loading: false, canStart: false,
  salaryUnread: false, payrollUnread: false, showStaff: false, notices: [], todos: [], onStart() {}, onRefresh() {}, onNavigate() {}, now: Date.parse('2026-12-15T03:00:00Z') };
const team = { total: 9, checkedIn: 6, notCheckedIn: 3, stale: 1 }, finance = { tasks: 4, missing: 2, adjustments: 1, route: 'FinanceTab' };
const at = (html, text) => { const i = html.indexOf(text); assert.ok(i >= 0, `missing ${text}`); return i; };
const owner = renderToStaticMarkup(h(Dash, { ...base, team, finance, cards: G.homeCards('SUPER_ADMIN'), teamRoute: G.teamRoute('SUPER_ADMIN') }));
assert.ok(at(owner, 'Việc hôm nay') < at(owner, 'Kế toán hôm nay') && at(owner, 'Kế toán hôm nay') < at(owner, 'Đội hôm nay'), 'owner: both cards, merged in one Hôm nay');
assert.match(owner, /aria-label="Mở màn Đội"/);
const acct = renderToStaticMarkup(h(Dash, { ...base, finance: { ...finance, adjustments: null }, cards: G.homeCards('ACCOUNTANT') }));
assert.ok(at(acct, 'Kế toán hôm nay') < at(acct, 'Việc hôm nay'), 'accountant: Kế toán first');
assert.doesNotMatch(acct, /Đội hôm nay/);
const staff = renderToStaticMarkup(h(Dash, { ...base, cards: G.homeCards('USER') }));
assert.doesNotMatch(staff, /Đội hôm nay|Kế toán hôm nay/, 'staff never see the team or accounting cards');
assert.match(renderToStaticMarkup(h(Dash, { ...base, team, finance })), /Đội hôm nay[\s\S]*Kế toán hôm nay/, 'without an order: the old order');
assert.match(read('components/home/HomeDashboard.tsx'), /onPress=\{\(\) => p\.onNavigate\(p\.teamRoute \|\| 'ManagerDashboardTab'\)\}/, '"Mở Đội" goes where teamRoute says');
assert.match(read('screens/HomeScreen.tsx'), /cards=\{homeCards\(profile\?\.role\)\} teamRoute=\{teamRoute\(profile\?\.role\)\}/);
ok('Hôm nay: the work cards in the person\'s order, merged for the owner; "Mở Đội" opens the right place');

// ---------- the "Nhân sự" shortcut on Hôm nay = the Danh bạ row on Tôi (they used to disagree) ----------
assert.match(read('screens/HomeScreen.tsx'), /showStaff=\{DIRECTORY_ROLES\.includes\(/);
assert.match(read('screens/ProfileScreen.tsx'), /DIRECTORY_ROLES\.includes\(role\) \? <Row icon=\{Contact\} title="Danh bạ nhân sự"/);
assert.match(read('screens/ProfileScreen.tsx'), /import \{ DIRECTORY_ROLES \} from '\.\.\/navigation\/roleGroups'/);
for (const r of ['USER', 'EMPLOYEE', 'STAFF']) assert.ok(!G.DIRECTORY_ROLES.includes(r), `${r} sees no Nhân sự`);
ok('Nhân sự on Hôm nay and Danh bạ on Tôi: one role list');

// ---------- Văn phòng (B116 GĐ2): staff tabs, Gửi giấy tờ first on Hôm nay, no accounting or team ----------
assert.deepEqual(G.roleGroups('OFFICE'), ['field', 'office']);
assert.deepEqual(G.roleGroups('office'), ['field', 'office']);
assert.deepEqual(names('OFFICE'), names('USER'), 'Văn phòng keeps the staff tabs: Ca làm, Công việc, Lương');
assert.deepEqual([...G.homeCards('OFFICE')], ['docs', 'todos']);
for (const r of ['USER', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN']) assert.ok(!G.homeCards(r).includes('docs'), `${r} has no Gửi giấy tờ card`);
const office = renderToStaticMarkup(h(Dash, { ...base, cards: G.homeCards('OFFICE') }));
assert.ok(at(office, 'Gửi giấy tờ') < at(office, 'Việc hôm nay'), 'Gửi giấy tờ before Việc hôm nay');
assert.doesNotMatch(office, /Đội hôm nay|Kế toán hôm nay|home-receipt/, 'no team or accounting card');
assert.match(read('components/home/HomeDashboard.tsx'), /onPress=\{\(\) => p\.onNavigate\('SendDocument'\)\}/);
assert.match(navSrc, /<Stack.Screen name="SendDocument" component=\{SendDocumentScreen\} \/>/, 'the Gửi giấy tờ button opens a registered screen');
const sendSrc = read('screens/SendDocumentScreen.tsx');
assert.match(sendSrc, /saveToInbox\(uri\)/, 'sends through the inbox upload, the one accounting route open to Văn phòng');
assert.deepEqual([...sendSrc.matchAll(/^import .* from '\.\.\/api\/[^']+';$/gm)].map(m => m[0]), ["import { saveToInbox } from '../api/accountingEntry';"], 'calls no other API (inbox list, cash book, bank are refused to Văn phòng)');
for (const b of ['Chụp giấy tờ', 'Chọn ảnh', 'Chụp lại', 'Gửi cho kế toán']) assert.ok(sendSrc.includes(`title="${b}"`) || sendSrc.includes(`'${b}'`), `button ${b} named in the guide is on the screen`);
const guides = require(src('utils/screenGuides.ts'));
assert.ok(guides.SCREEN_GUIDES.SendDocument, 'Xem cách làm for Gửi giấy tờ');
// B240f (UI_GON on): Văn phòng's tour sends papers to Chụp giấy tờ on Hôm nay, and Lương is in Tôi
assert.ok(guides.guidePages('OFFICE')[2].lines.some(l => l.includes('Chụp giấy tờ')) && guides.guidePages('OFFICE')[2].lines.some(l => l.includes('Tab Tôi: lương')));
assert.ok(!guides.guidePages('USER')[2].lines.some(l => /Gửi giấy tờ|Chụp giấy tờ/.test(l)));
ok('Văn phòng: staff tabs, Gửi giấy tờ on Hôm nay, a screen that only uploads');

console.log(`${passed} role tab checks passed`);
