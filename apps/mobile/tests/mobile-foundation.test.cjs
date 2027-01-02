// Foundation: role-based tabs, stack routes, Calm primitives and their states — rendered with
// react-native-web, without Expo, GPS, storage or network.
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
const stackNames = [];
const haptics = [];
const tabPresses = [];
const Null = () => null;
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  // hướng H: look/bloomTab's tabs use hooks, so the press test below reads their props from a render
  if (id === 'react-native' && parent && /bloomTab\.tsx$/.test(parent.filename)) return { ...RN, Pressable: (p) => { tabPresses.push(p); return React.createElement(RN.Pressable, p); } };
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'expo-local-authentication') return { hasHardwareAsync: async () => false, isEnrolledAsync: async () => false, supportedAuthenticationTypesAsync: async () => [], authenticateAsync: async () => ({ success: false }), AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 } };
  if (id === 'react-native-webview') return { WebView: () => null };
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  // the sky of kiểu B behind the app (ui/AppBackground, B240b); the shipped look draws none of it
  if (id === 'react-native-svg') return new Proxy({ __esModule: true, default: Null }, { get: (target, key) => key in target ? target[key] : Null });
  if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  // DefaultTheme and ThemeProvider: hướng H gives React Navigation a clear background (navigation/AppNavigator.tsx)
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {}, DefaultTheme: { dark: false, colors: {}, fonts: {} }, ThemeProvider: ({ children }) => children };
  if (id === '@react-navigation/native-stack') return { createNativeStackNavigator: () => ({ Navigator: ({ children }) => React.createElement(React.Fragment, null, children), Screen: ({ name }) => { stackNames.push(name); return null; } }) };
  if (id === '@react-navigation/bottom-tabs') return { createBottomTabNavigator: () => ({ Navigator: Null, Screen: Null }) };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null } };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (id === '../utils/haptics' || id === '../../utils/haptics') return { hapticFeedback: { touch() { haptics.push('touch'); }, selection() { haptics.push('selection'); } } };
  // the tab bars of directions E and F, not chosen (theme/uiHuong.ts; the build draws 'h'): their modules reach expo
  if (id === '../components/look/keypad' || id === '../components/look/dayline') return { TabKeys: Null, TabWords: Null };
  if (/^\.\.\/(screens|services|api)\//.test(id) || /^\.\.\/components\/(TermsGate|PushNotificationsBridge|ShiftPrivacyBridge)$/.test(id)) {
    return new Proxy({ __esModule: true, default: Null }, { get: (target, key) => key in target ? target[key] : async () => undefined });
  }
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const nav = require('../src/navigation/AppNavigator.tsx');
const { StateView, Chip, Button, ScreenHeader, Sheet, Toast, errorStateKind, chipColors } = require('../src/components/ui/index.ts');
const { theme, TAB_BAR_HEIGHT, UI_HUONG } = require('../src/theme/index.ts');
assert.equal(nav.CUSTOM_TAB_BAR_HEIGHT, TAB_BAR_HEIGHT, 'one tab-bar height token (MS-029)');

// --- Tabs by role (IA §1, §5.1)
const STAFF = ['HomeTab', 'TrackingTab', 'TasksTab', 'PayTab', 'ProfileTab'];
const TEAM = ['HomeTab', 'ManagerDashboardTab', 'TrackingTab', 'TasksTab', 'ProfileTab'];
const ACCOUNTANT = ['HomeTab', 'FinanceTab', 'TrackingTab', 'TasksTab', 'ProfileTab'];
for (const role of ['ACCOUNTANT', 'accountant', 'SUPER_ADMIN']) {
  // Giai đoạn 3: the accountant's daily work gets its own tab; Lương moves into Tôi (like team roles)
  const tabs = nav.tabsForRole(role);
  assert.deepEqual(tabs.map(t => t.name), ACCOUNTANT, `accountant tabs for ${role}`);
  assert.deepEqual(tabs.map(t => t.title), ['Hôm nay', 'Kế toán', 'Ca làm', 'Công việc', 'Tôi']);
  assert.deepEqual(tabs.filter(t => t.payBadge).map(t => t.name), ['ProfileTab'], 'Lương lives in Tôi for the accountant');
}
for (const role of ['USER', 'STAFF', 'EMPLOYEE', 'user', undefined, null, '']) {
  const tabs = nav.tabsForRole(role);
  assert.deepEqual(tabs.map(t => t.name), STAFF, `staff tabs for ${role}`);
  assert.deepEqual(tabs.map(t => t.title), ['Hôm nay', 'Ca làm', 'Công việc', 'Lương', 'Tôi']);
  assert.deepEqual(tabs.filter(t => t.payBadge).map(t => t.name), ['PayTab'], 'new-payslip dot on Lương');
}
// B240f (navigation/uiGon.ts, on in the real app): the slimmed tabs; every old tab stays registered (hidden), so
// every navigate() to it still opens, and quản lý / the owner keep theirs.
for (const [role, names, titles] of [
  ['USER', ['HomeTab', 'TasksTab', 'ProfileTab'], ['Hôm nay', 'Việc', 'Tôi']],
  ['OFFICE', ['HomeTab', 'TasksTab', 'ProfileTab'], ['Hôm nay', 'Việc', 'Tôi']],
  ['ACCOUNTANT', ['HomeTab', 'FlowTab', 'WriteTab', 'ProfileTab'], ['Hôm nay', 'Dòng tiền', 'Ghi', 'Tôi']],
]) {
  const gon = nav.gonTabsForRole(role);
  assert.deepEqual(gon.filter(t => !t.hidden).map(t => t.name), names, `slimmed tabs for ${role}`);
  assert.deepEqual(gon.filter(t => !t.hidden).map(t => t.title), titles);
  for (const t of nav.tabsForRole(role)) assert.ok(gon.some(g => g.name === t.name), `${role}: ${t.name} still registered`);
  assert.deepEqual(gon.filter(t => t.payBadge).map(t => t.name), ['ProfileTab'], 'the new-payslip dot moves to Tôi');
}
for (const role of ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT']) assert.deepEqual(nav.gonTabsForRole(role), nav.tabsForRole(role), `${role} keeps its tabs`);
// B116: Hôm nay first for everyone; the owner (SUPER_ADMIN) is quản lý and kế toán, so it has the accountant's tabs above
for (const role of ['MANAGER', 'ADMIN', 'IT', 'manager']) {
  const tabs = nav.tabsForRole(role);
  assert.deepEqual(tabs.map(t => t.name), TEAM, `team tabs for ${role}`);
  assert.deepEqual(tabs.map(t => t.title), ['Hôm nay', 'Đội', 'Ca làm', 'Công việc', 'Tôi']);
  assert.deepEqual(tabs.filter(t => t.payBadge).map(t => t.name), ['ProfileTab'], 'Lương lives in Tôi for team roles');
}

// --- Stack routes exist for every role (not conditional), and every navigate target resolves.
renderToStaticMarkup(h(nav.default, { initialRouteName: 'MainTabs' }));
for (const name of ['Login', 'MainTabs', 'CheckinHistory', 'TaskDetail', 'LeaveScreen', 'ReportScreen', 'StaffScreen', 'PayrollList', 'PayrollDetail', 'SalaryList', 'SalaryDetail', 'Finance', 'QuickEntry', 'AdvancePay', 'Documents', 'EntryDetail']) {
  assert.ok(stackNames.includes(name), `stack route ${name}`);
}
const known = new Set([...stackNames, ...STAFF, ...TEAM, ...ACCOUNTANT]);
const srcRoot = path.join(__dirname, '../src');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
for (const file of walk(srcRoot).filter(f => /\.tsx?$/.test(f) && !/backup/i.test(f))) {
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/(?:navigate|replace|push)\(\s*['"]([A-Za-z]+)['"]|screen:\s*['"]([A-Za-z]+)['"]|route:\s*['"]([A-Z][A-Za-z]+)['"]/g)) {
    const name = m[1] || m[2] || m[3];
    assert.ok(known.has(name), `${path.relative(srcRoot, file)} navigates to unknown route ${name}`);
  }
}

// --- Bottom tab bar: labels, roles, selection, spoken badge, press behaviour.
function tabProps(names, index, badgeOn) {
  const routes = names.map(name => ({ key: `${name}-k`, name }));
  const descriptors = Object.fromEntries(routes.map(r => [r.key, { options: { title: nav.tabsForRole(names.includes('ManagerDashboardTab') ? 'MANAGER' : 'USER').find(t => t.name === r.name).title, tabBarBadge: r.name === badgeOn ? 'MỚI' : undefined } }]));
  const calls = [];
  const navigation = { emit: e => { calls.push(['emit', e.type, e.target]); return { defaultPrevented: false }; }, navigate: (name) => calls.push(['navigate', name]) };
  return { props: { state: { index, routes }, descriptors, navigation }, calls };
}
const staffBar = tabProps(STAFF, 3, 'PayTab');
const markup = renderToStaticMarkup(h(nav.BottomTabBar, staffBar.props));
assert.match(markup, /role="tablist"/);
assert.equal((markup.match(/role="tab"/g) || []).length, 5);
assert.match(markup, /aria-label="Lương, có phiếu mới chưa xem"[^>]*aria-selected="true"/);
assert.equal((markup.match(/aria-selected="true"/g) || []).length, 1);
assert.equal((markup.match(/chưa xem/g) || []).length, 1, 'only the Lương tab carries the badge');
for (const label of ['Hôm nay', 'Ca làm', 'Công việc', 'Lương', 'Tôi']) assert.match(markup, new RegExp(`>${label}<`));
const teamMarkup = renderToStaticMarkup(h(nav.BottomTabBar, tabProps(TEAM, 0, null).props));
assert.match(teamMarkup, />Đội</);
assert.doesNotMatch(teamMarkup, /Lương|chưa xem/);
// Press: a different tab emits tabPress then navigates by route name; the focused tab does not navigate.
let items;
if (UI_HUONG === 'h') {
  tabPresses.length = 0; renderToStaticMarkup(h(nav.BottomTabBar, staffBar.props)); items = tabPresses.map(props => ({ props }));
  assert.equal(items.length, 5, 'hướng H: five tabs read from the render');
} else {
  const tree = nav.BottomTabBar(staffBar.props).props.children; // dock › bar (App v2: the sliding pill is the bar's first child)
  items = React.Children.toArray(tree.props.children).flat().filter(item => item.props && item.props.accessibilityRole === 'tab');
}
items[0].props.onPress();
items[3].props.onPress();
assert.deepEqual(staffBar.calls, [['emit', 'tabPress', 'HomeTab-k'], ['navigate', 'HomeTab'], ['emit', 'tabPress', 'PayTab-k']]);
assert.deepEqual(haptics, ['selection']);
assert.ok(items.every(item => item.props.accessibilityRole === 'tab'));
assert.deepEqual(items.map(item => item.props.accessibilityState.selected), [false, false, false, true, false], 'native selected state on the current tab only');

// --- StateView: every non-data state, same words, never an error shown as empty.
const sv = props => renderToStaticMarkup(h(StateView, props));
const loading = sv({ kind: 'loading' });
assert.match(loading, /aria-busy="true"/);
assert.match(loading, /aria-label="Đang tải…"/);
const empty = sv({ kind: 'empty', title: 'Chưa có công việc nào.', action: { label: 'Làm mới', onPress() {} } });
assert.match(empty, /Chưa có công việc nào\./);
assert.match(empty, />Làm mới</);
assert.doesNotMatch(empty, /role="alert"/);
const failed = sv({ kind: 'error', error: { response: { status: 500, data: { message: 'Không đọc được bảng công.' } } }, onRetry() {} });
assert.match(failed, /role="alert"/);
assert.match(failed, /Không đọc được bảng công\./, 'server message verbatim');
assert.match(failed, />Thử lại</);
assert.match(sv({ kind: 'error', error: { isAxiosError: true, message: 'Network Error' } }), /Không kết nối được máy chủ/);
const busy = sv({ kind: 'error', error: { response: { status: 429 } }, onRetry() {} });
assert.match(busy, /thử lại sau ít phút/);
assert.match(busy, />Thử lại</);
assert.match(busy, /role="alert"/);
const denied = sv({ kind: 'error', error: { response: { status: 403 } }, role: 'USER' });
assert.match(denied, /không có quyền/);
assert.match(denied, /Vai trò USER/);
assert.doesNotMatch(denied, />Thử lại</, 'no retry for a permission denial');
assert.match(sv({ kind: 'offline', pendingCount: 3 }), /3 mục đang chờ đồng bộ/);
assert.match(sv({ kind: 'offline' }), /Ngoại tuyến/);
assert.match(sv({ kind: 'outOfHours', hours: '07:30–08:15' }), /07:30–08:15/);
assert.equal(errorStateKind({ response: { status: 429 } }), 'rateLimited');
assert.equal(errorStateKind({ status: 403 }), 'noPermission');
assert.equal(errorStateKind(new Error('x')), 'error');

// --- Chips: tinted fill, text colour meets 4.5:1, label in words. Hướng H: the fill is glass, measured over its sky.
const { bloomSky } = require('../src/theme/bloom.ts');
const { worst } = require('./glass-ground.cjs');
for (const [tone, { bg, fg }] of Object.entries(chipColors)) {
  assert.ok(worst(fg, bg, bloomSky) >= 4.5, `chip ${tone}: ${worst(fg, bg, bloomSky).toFixed(2)}:1`);
  assert.match(renderToStaticMarkup(h(Chip, { label: `Trạng thái ${tone}`, tone })), new RegExp(`Trạng thái ${tone}`));
}

// --- Button / header / sheet / toast: roles, labels, 44 px targets.
for (const key of ['minHeight', 'buttonHeight', 'largeButtonHeight', 'iconButtonSize']) assert.ok(theme.touchTarget[key] >= 44, key);
const btn = renderToStaticMarkup(h(Button, { title: 'Bắt đầu ca', onPress() {}, loading: true }));
assert.match(btn, /role="button"/);
assert.match(btn, /role="progressbar"/, "loading shows visible progress");
assert.match(btn, /aria-disabled="true"/);
const header = renderToStaticMarkup(h(ScreenHeader, { title: 'Lương', subtitle: 'Tháng 10/2026', onBack() {} }));
assert.match(header, /role="heading"[^>]*>Lương|>Lương</);
assert.match(header, /aria-label="Quay lại"/);
assert.match(header, /Tháng 10\/2026/);
assert.equal(renderToStaticMarkup(h(Sheet, { visible: false, onClose() {}, children: 'x' })), '');
assert.equal(renderToStaticMarkup(h(Toast, { visible: false, message: 'x', onDismiss() {} })), '');
const toast = renderToStaticMarkup(h(Toast, { visible: true, message: 'Không gửi được báo cáo.', type: 'danger', duration: 0, onDismiss() {} }));
assert.match(toast, /role="alert"/);
assert.match(toast, /aria-label="Đóng thông báo"/);

Module._load = original;
console.log('PASS: role tabs, stack routes and navigate targets, tab bar a11y/press, StateView states, chips, primitives');
