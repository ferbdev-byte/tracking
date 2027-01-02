// Mảng 01 (khung, đăng nhập, Tôi, hệ thống): real screen modules with a tiny hook runtime and mocked
// services — no Expo, storage, network or device. Checks role labels, entries, push status, support,
// view-only days off, inline session revoke and inline login errors.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

function harness(file, mocks, props = {}) {
  let slots = [], cursor = 0, effects = [], dirty = true, tree;
  const createElement = (type, p, ...children) => ({ type, props: { ...p, children: children.length > 1 ? children : children[0] } });
  const flat = list => (Array.isArray(list) ? list : [list]).flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== true);
  const react = {
    createElement, Fragment: 'Fragment', Children: { toArray: flat },
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], v => { const next = typeof v === 'function' ? v(slots[i]) : v; if (!Object.is(next, slots[i])) { slots[i] = next; dirty = true; } }]; },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useCallback(fn, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((v, j) => !Object.is(v, old.deps[j]))) slots[i] = { deps, fn }; return slots[i].fn; },
    useEffect(fn, deps) { const i = cursor++, old = slots[i]; if (!old || !deps || deps.some((v, j) => !Object.is(v, old.deps[j]))) { slots[i] = { deps, cleanup: old?.cleanup }; effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = fn(); }); } },
  };
  react.forwardRef = render => p => render(p, null);
  const all = { react: { __esModule: true, default: react, ...react }, ...mocks };
  const output = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { esModuleInterop: true, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module: output, exports: output.exports, console, Date, Promise, JSON, Object, Array, String, Number, Math, setTimeout, clearTimeout, __DEV__: false, process: { env: {} }, require: id => { assert.ok(id in all, `${file} imports ${id} (add a mock)`); return all[id]; } });
  const Component = output.exports.default;
  function render() { let limit = 30; while (dirty && --limit) { dirty = false; cursor = 0; tree = Component(props); const run = effects; effects = []; run.forEach(fn => fn()); } assert.ok(limit, 'render loop'); return tree; }
  async function flush() { for (let i = 0; i < 20; i++) { await new Promise(r => setImmediate(r)); render(); } return tree; }
  // Expands same-module helper components (hook-free) so their output is searchable.
  function nodes(...args) {
    const node = args.length ? args[0] : tree;
    if (Array.isArray(node)) return node.flatMap(n => nodes(n));
    if (!node || typeof node !== 'object') return [];
    if (typeof node.type === 'function') return nodes(node.type(node.props));
    return [node, ...nodes(node.props?.children), ...nodes(node.props?.right)];
  }
  const strings = node => Array.isArray(node) ? node.flatMap(strings) : typeof node === 'string' || typeof node === 'number' ? [String(node)] : node && typeof node === 'object' && typeof node.type !== 'function' ? strings(node.props?.children) : node && typeof node.type === 'function' ? strings(node.type(node.props)) : [];
  const text = () => nodes().flatMap(n => [n.type === 'Text' ? strings(n.props.children).join('') : null, n.props?.title, n.props?.label, n.props?.subtitle, n.props?.message, n.props?.value, n.props?.note].filter(x => typeof x === 'string')).join('\n');
  const find = pred => nodes().find(pred);
  const byLabel = label => find(n => n.props?.accessibilityLabel === label && typeof n.props.onPress === 'function');
  const button = title => find(n => n.type === 'Button' && n.props.title === title);
  render();
  return { render, flush, nodes, text, find, byLabel, button, exports: output.exports, get tree() { return tree; } };
}

const plain = x => JSON.parse(JSON.stringify(x));
// A pure module loaded as it is (no imports of its own).
const realModule = file => { const m = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: m, exports: m.exports, String, Array }); return m.exports; };
const deep = () => new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : deep(), apply: () => deep() });
const nativeMock = extra => new Proxy({ StyleSheet: { create: x => x }, Platform: { OS: 'android', Version: 34 }, ...extra }, { get: (o, k) => k in o ? o[k] : k });
const store = initial => { const map = new Map(Object.entries(initial)); const log = []; return { __esModule: true, map, log, default: { getItem: async k => map.get(k) ?? null, setItem: async (k, v) => { log.push(['set', k, v]); map.set(k, v); }, removeItem: async k => { log.push(['remove', k]); map.delete(k); } } }; };
const ui = { Button: 'Button', Chip: 'Chip', Sheet: 'Sheet', ScreenHeader: 'ScreenHeader', StateView: 'StateView', Skeleton: 'Skeleton', Card: 'Card',
  errorStatus: e => e?.response?.status ?? (typeof e?.status === 'number' ? e.status : undefined),
  errorStateKind: e => { const s = e?.response?.status; return s === 429 ? 'rateLimited' : s === 403 ? 'noPermission' : 'error'; } };

async function profileScenario({ stored, server, serverError, push, developer = false, kieuD = false }) {
  const calls = { navigate: [], dispatch: 0, settings: 0, logout: 0 };
  const storage = store({ user: JSON.stringify(stored) });
  const h = harness('src/screens/ProfileScreen.tsx', {
    '../components/DiagnosticModal': 'DiagnosticModal', '../components/AccountSessionsSheet': 'AccountSessionsSheet', '../components/AppReleaseInfo': 'AppReleaseInfo', '../components/AppLock': { AppLockSetting: 'AppLockSetting' }, '../components/ui/ScreenReveal': 'ScreenReveal', '../components/AvatarHalo': 'AvatarHalo',
    '../components/QuickLeaveSheet': 'QuickLeaveSheet', '../components/QuickAdvanceSheet': 'QuickAdvanceSheet',
    '../hooks/useDeveloperAccess': { useDeveloperAccess: () => developer }, '../services/DeveloperAccessState': { getDeveloperGeneration: () => 1 },
    '../services/SyncService': { logout: async () => { calls.logout++; } }, '../services/PushNotifications': { readPushPermission: async () => push },
    '../services/TermsService': { loadTerms: async () => ({ userId: 'u1', version: '2026-10-25.1', acceptedAt: null, sections: [{ title: '1. Mục đích', body: 'GPS' }] }) },
    'react-native': nativeMock({ AppState: { addEventListener: () => ({ remove() {} }) }, Linking: { openSettings: async () => { calls.settings++; } }, Alert: { alert: () => { throw Error('unexpected Alert'); } } }),
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, '@react-navigation/native': { CommonActions: { reset: x => x }, useFocusEffect: fn => fn() },
    'lucide-react-native': new Proxy({}, { get: (_, k) => String(k) }), '@react-native-async-storage/async-storage': storage,
    axios: { __esModule: true, default: { get: async () => { if (serverError) throw serverError; return { data: { user: server } }; } } },
    '../services/TokenStorage': { getAuthToken: async () => 'token-a' }, '../api/payroll': { getMyPayrollSlips: async () => [{ id: 'p2' }], getMySalarySlips: async () => [{ id: 's1' }] },
    './EditProfileModal': 'EditProfileModal', './ExemptDaysModal': 'ExemptDaysModal', './SupportModal': 'SupportModal', '../theme': kieuD ? { theme: deep(), UI_KIEU: 'd', UI_SAC: 'sang' } : { theme: deep() }, '../components/ui': ui,
    '../navigation/roleGroups': realModule('src/navigation/roleGroups.ts'),
    // B240f: this file checks the full Tôi (quản lý, admin, IT and the owner keep it); the slimmed Tôi is checked by the web demo run
    '../navigation/uiGon': { UI_GON: false, gonOn: () => false }, '../api/finance': { vnd: v => `${v} ₫` },
    '../navigation/AppNavigator': { tabsForRole: role => ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT'].includes(String(role || '').toUpperCase()) ? [{ key: 'team' }, { key: 'me' }] : String(role || '').toUpperCase() === 'ACCOUNTANT' ? [{ key: 'finance' }, { key: 'me' }] : [{ key: 'pay' }, { key: 'me' }] },
    '../utils/haptics': { hapticFeedback: new Proxy({}, { get: () => () => {} }) },
    // B116 app cho người mới: Cỡ chữ (A+) and Xem lại hướng dẫn
    '../theme/textScale': { TEXT_SIZE: 'md', TEXT_SIZES: [{ key: 'md', title: 'Chữ vừa' }, { key: 'lg', title: 'Chữ lớn (A+)' }, { key: 'xl', title: 'Chữ rất lớn (A++)' }] },
    '../services/TextSizeService': { applyTextSize: async key => { calls.textSize = key; return 'reopen'; }, applyUiSac: async sac => { calls.look = sac; return 'reopen'; } },
    '../services/CompanyWifi': { saveThisWifi: async () => ({ ok: true, message: '' }) }, // B254: the Wi-Fi row for admins; not under test here
    '../components/FirstRunGuide': { openFirstRunGuide: () => { calls.guide = (calls.guide || 0) + 1; } },
    // hướng H (B270-3o): the pieces Tôi draws when the web demo or a build picks 'h'; this file checks the build's own look
    '../components/look/bloomDesk': { DESK_H: false, Pay: 'Pay', Person: 'Person', Tile: 'Tile', Tiles: 'Tiles' },
  }, { navigation: { navigate: route => calls.navigate.push(route), dispatch: () => { calls.dispatch++; } } });
  storage.map.set('last_seen_salary_slip_id', 's1');
  await h.flush();
  return { h, calls, storage };
}

(async () => {
  // --- MS-077: role labels from the upper-case server role (and tolerant of old lower-case values)
  {
    const { h } = await profileScenario({ stored: { id: 'u1', role: 'USER' }, server: { id: 'u1', role: 'USER' }, push: 'on' });
    const { roleLabel, DIRECTORY_ROLES, initialsOf } = h.exports;
    assert.equal(initialsOf('Nguyễn Văn A'), 'NA'); assert.equal(initialsOf('nguyenvana'), 'N'); assert.equal(initialsOf(''), 'U');
    for (const [role, label] of [['USER', 'Nhân viên'], ['EMPLOYEE', 'Nhân viên'], ['STAFF', 'Nhân viên'], ['MANAGER', 'Quản lý'], ['manager', 'Quản lý'], ['ADMIN', 'Quản trị viên'], ['SUPER_ADMIN', 'Quản trị cấp cao'], ['IT', 'Kỹ thuật viên IT'], ['ACCOUNTANT', 'Kế toán'], ['', 'Nhân viên'], [undefined, 'Nhân viên']]) assert.equal(roleLabel(role), label, String(role));
    assert.deepEqual(plain(DIRECTORY_ROLES), ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT', 'ACCOUNTANT']);
  }
  // --- Staff: entries, real push status off + settings button, no directory, normal hours
  {
    const { h, calls, storage } = await profileScenario({ stored: { id: "u1", role: "USER" }, server: { id: "u1", role: "USER", fullName: 'Nguyễn Văn A', employeeCode: 'nv0001', attendanceMode: 'NORMAL' }, push: 'off' });
    const t = h.text();
    for (const s of ['Tôi', 'Nguyễn Văn A', 'Mã nhân viên: NV0001', 'Nhân viên', 'Nghỉ phép', 'Báo cáo ngày', 'Lịch sử check-in', 'Phiếu lương của tôi', 'Bảng công của tôi', 'Đã tắt', 'Mở cài đặt thông báo của máy', 'Giờ tiêu chuẩn', 'Hỗ trợ & báo lỗi', 'Quyền riêng tư', 'Đăng xuất khỏi thiết bị']) assert.ok(t.includes(s), s);
    for (const s of ['Danh bạ nhân sự', 'không có tab Lương', 'Phòng kỹ thuật', 'developer', 'Ngày nghỉ']) assert.ok(!t.includes(s), 'staff must not see ' + s);
    for (const [label, route] of [['Nghỉ phép', 'LeaveScreen'], ['Báo cáo ngày', 'ReportScreen'], ['Lịch sử check-in', 'CheckinHistory'], ['Phiếu lương của tôi', 'SalaryList'], ['Bảng công của tôi, có mục mới', 'PayrollList']]) { h.byLabel(label).props.onPress(); assert.equal(calls.navigate.at(-1), route, label); }
    assert.ok(t.includes('MỚI'), 'unread timesheet badge');
    h.button('Mở cài đặt thông báo của máy').props.onPress(); assert.equal(calls.settings, 1);
    // Logout goes through a confirmation sheet, then keeps queues (SyncService.logout) and clears remember_me.
    h.byLabel('Đăng xuất khỏi thiết bị. Dữ liệu chưa đồng bộ sẽ được giữ lại').props.onPress(); h.render();
    assert.equal(h.find(n => n.type === 'Sheet' && n.props.title === 'Đăng xuất').props.visible, true);
    h.button('Đăng xuất').props.onPress(); await h.flush(); assert.equal(calls.logout, 1); assert.equal(calls.dispatch, 1);
    assert.ok(storage.log.some(([op, k]) => op === 'remove' && k === 'remember_me'));
    // B116 app cho người mới: Cỡ chữ (A+) kept on the phone, and the one-minute tour opens again from Tôi
    assert.ok(t.includes('Đang dùng: Chữ vừa'));
    h.byLabel('Cỡ chữ').props.onPress(); h.render();
    assert.equal(h.find(n => n.type === 'Sheet' && n.props.title === 'Cỡ chữ').props.visible, true);
    assert.ok(h.find(n => n.type === 'Button' && n.props.accessibilityLabel === 'Chữ vừa, đang dùng'), 'the size in use is marked');
    h.button('Chữ lớn (A+)').props.onPress(); await h.flush();
    assert.equal(calls.textSize, 'lg');
    assert.ok(h.text().includes('Đã lưu. Tắt app rồi mở lại để thấy chữ mới.'), 'when the app cannot restart itself, say what to do');
    h.byLabel('Xem lại hướng dẫn').props.onPress(); assert.equal(calls.guide, 1);
    assert.ok(!t.includes('Giao diện'), 'Nền sáng / Nền tối is a kiểu D row only');
  }
  // --- B270 kiểu D: Giao diện (Nền sáng / Nền tối) beside Cỡ chữ, kept on the phone the way Cỡ chữ is
  {
    const { h, calls } = await profileScenario({ stored: { id: 'u1', role: 'USER' }, server: { id: 'u1', role: 'USER' }, push: 'on', kieuD: true });
    assert.ok(h.text().includes('Đang dùng: Nền sáng'));
    assert.ok(h.text().includes('Mới') && !h.text().includes('MỚI'), 'kiểu D sets no word in capitals: the unread badge reads "Mới"');
    h.byLabel('Giao diện').props.onPress(); h.render();
    assert.equal(h.find(n => n.type === 'Sheet' && n.props.title === 'Giao diện').props.visible, true);
    assert.ok(h.find(n => n.type === 'Button' && n.props.accessibilityLabel === 'Nền sáng, đang dùng'), 'the look in use is marked');
    h.button('Nền sáng').props.onPress(); await h.flush();
    assert.equal(calls.look, undefined, 'the look in use is not saved again');
    h.byLabel('Giao diện').props.onPress(); h.render();
    h.button('Nền tối').props.onPress(); await h.flush();
    assert.equal(calls.look, 'toi');
    assert.ok(h.text().includes('Đã lưu. Tắt app rồi mở lại để thấy màu mới.'), 'when the app cannot restart itself, say what to do');
  }
  // --- Manager (stale stored role replaced by server role): directory, pay from Tôi, developer tools, EXEMPT days off (view only)
  {
    const { h, calls } = await profileScenario({ stored: { id: 'u1', role: 'USER' }, server: { id: 'u1', role: 'MANAGER', isDeveloper: true, attendanceMode: 'EXEMPT' }, push: 'on', developer: true });
    const t = h.text();
    for (const s of ['Quản lý', 'Danh bạ nhân sự', 'Vai trò Quản lý không có tab Lương. Xem phiếu của chính bạn tại đây.', 'Đang bật', 'Phòng kỹ thuật', 'developer', 'Ngày nghỉ', 'Nghỉ 4 Chủ nhật đầu tháng (chạm để xem)', 'Chỉ xem', 'Linh hoạt, không giới hạn khung giờ', 'duyệt đơn trong phạm vi đội']) assert.ok(t.includes(s), s);
    assert.ok(!t.includes('Mở cài đặt thông báo của máy'), 'no settings button while push is on');
    assert.ok(!t.includes('Giờ tiêu chuẩn'), 'EXEMPT hides fixed hours');
    h.byLabel('Danh bạ nhân sự').props.onPress(); assert.equal(calls.navigate.at(-1), 'StaffScreen');
    h.byLabel('Ngày nghỉ').props.onPress(); h.render(); assert.equal(h.find(n => n.type === 'ExemptDaysModal').props.visible, true);
    h.byLabel('Hỗ trợ & báo lỗi').props.onPress(); h.render(); assert.equal(h.find(n => n.type === 'SupportModal').props.visible, true);
  }
  // --- ACCOUNTANT (Giai đoạn 3): a Kế toán tab instead of Lương, so Lương lives here with the note; gets the directory;
  //     unknown push permission is said, not hidden
  {
    const { h } = await profileScenario({ stored: { id: 'u1', role: 'ACCOUNTANT' }, server: { id: 'u1', role: 'ACCOUNTANT' }, push: 'unknown' });
    const t = h.text(); assert.ok(t.includes('Kế toán') && t.includes('Danh bạ nhân sự') && t.includes('Không xác định'));
    assert.ok(t.includes('Vai trò Kế toán không có tab Lương. Xem phiếu của chính bạn tại đây.'));
    assert.ok(t.includes('Ghi thu chi, ứng lương, chụp chứng từ'));
  }
  // --- /auth/me failure keeps the stored profile and says so (never a blank or "empty" card)
  {
    const { h } = await profileScenario({ stored: { id: 'u1', role: 'MANAGER', fullName: 'Trần B' }, serverError: { response: { status: 500, data: {} } }, push: 'on' });
    const state = h.find(n => n.type === 'StateView' && n.props.kind === 'error'); assert.ok(state, 'error banner');
    assert.equal(state.props.title, 'Chưa tải được hồ sơ mới nhất'); assert.ok(h.text().includes('Trần B') && h.text().includes('Quản lý'));
  }
  console.log('PASS: Tôi — role labels, entries by role, pay entry for team roles, real push status, days off view-only, logout confirm, load error');

  // --- Support: default BUG, payload to /support/report, empty validation, 429/400/network/503 messages, no fake success
  {
    const posts = []; let reply = async () => ({ data: { success: true, receivedAt: '2026-11-03T02:15:00Z' } });
    const h = harness('src/screens/SupportModal.tsx', {
      'react-native': nativeMock({}), axios: { __esModule: true, default: { post: async (...args) => { posts.push(args); return reply(); } } },
      'expo-updates': { updateId: 'abcdef1234567890', channel: 'production', isEmbeddedLaunch: false }, 'expo-constants': { __esModule: true, default: { expoConfig: { version: '1.0.5' } } },
      '../services/TokenStorage': { getAuthToken: async () => 'token-a' }, '../theme': { theme: deep() }, '../theme/bloom': { bloomLook: deep() }, '../components/ui': ui,
    }, { visible: true, onClose() {}, profile: { fullName: 'Nguyễn Văn A' } });
    await h.flush();
    const radio = label => h.find(n => n.props?.accessibilityRole === 'radio' && h.nodes(n.props.children).some(c => c.props?.children === label));
    assert.equal(radio('Báo lỗi').props.accessibilityState.selected, true, 'BUG is the default');
    assert.deepEqual(plain(h.exports.SUPPORT_CATEGORIES.map(c => c[0])), ['BUG', 'FEEDBACK', 'ACCOUNT', 'OTHER']);
    await h.button('Gửi báo cáo').props.onPress(); await h.flush();
    assert.equal(posts.length, 0); assert.ok(h.text().includes('Vui lòng mô tả lỗi hoặc góp ý của bạn trước khi gửi.'));
    const input = () => h.find(n => n.props?.accessibilityLabel === 'Mô tả chi tiết vấn đề / Góp ý' && n.props.onChangeText);
    assert.equal(input().props.maxLength, 2000);
    radio('Góp ý').props.onPress(); input().props.onChangeText('  Không chấm công được lúc 07:40  '); h.render();
    await h.button('Gửi báo cáo').props.onPress(); await h.flush();
    assert.equal(posts.length, 1); const [url, body, config] = posts[0];
    assert.ok(url.endsWith('/api/v1/support/report')); assert.equal(config.headers.Authorization, 'Bearer token-a');
    assert.equal(body.category, 'FEEDBACK'); assert.equal(body.message, 'Không chấm công được lúc 07:40');
    assert.ok(body.appVersion.includes('1.0.5') && body.appVersion.includes('abcdef12') && body.appVersion.length <= 100); assert.equal(body.platform, 'android 34');
    assert.ok(h.text().includes('Đã gửi báo cáo')); assert.equal(input().props.value, '', 'sent text is cleared');
    const fail = async (error, expected) => { reply = async () => { throw error; }; input().props.onChangeText('Lỗi'); h.render(); await h.button('Gửi báo cáo').props.onPress(); await h.flush(); assert.ok(h.text().includes(expected), expected); assert.ok(!h.text().includes('Đã gửi báo cáo'), 'no success on failure'); assert.equal(input().props.value, 'Lỗi', 'text kept for retry'); };
    await fail({ response: { status: 429, data: { error: 'Bạn đã gửi quá nhiều báo cáo. Vui lòng thử lại sau ít phút.', code: 'SUPPORT_RATE_LIMITED' } } }, 'Bạn đã gửi quá nhiều báo cáo. Vui lòng thử lại sau ít phút.');
    assert.ok(h.text().includes('Tạm dừng gửi báo cáo'));
    await fail({ response: { status: 400, data: { error: 'Invalid input data', details: [{ path: ['message'], message: 'Mô tả tối đa 2000 ký tự.' }] } } }, 'Mô tả tối đa 2000 ký tự.');
    await fail({ isAxiosError: true, message: 'Network Error' }, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
    await fail({ response: { status: 503, data: { error: 'Chưa gửi được báo cáo. Vui lòng thử lại.' } } }, 'Chưa gửi được báo cáo. Vui lòng thử lại.');
    console.log('PASS: Hỗ trợ — category (default BUG), real POST /support/report payload, validation, 429/400/offline/503 shown, no simulated success');
  }

  // --- Days off: view-only "4 Chủ nhật đầu tháng", inline error with retry (no Alert)
  {
    let gets = 0, reply = async () => ({ data: { rule: 'FIXED_SUNDAYS', standardWorkDays: 26, declaredDays: [], fallbackDays: ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'] } });
    const h = harness('src/screens/ExemptDaysModal.tsx', {
      'react-native': nativeMock({ Alert: { alert: () => { throw Error('unexpected Alert'); } } }), 'lucide-react-native': new Proxy({}, { get: (_, k) => String(k) }),
      axios: { __esModule: true, default: { get: async () => { gets++; return reply(); } } }, '../services/TokenStorage': { getAuthToken: async () => 'token-a' }, '../theme': { theme: deep() }, '../components/ui': ui,
    }, { visible: true, onClose() {} });
    await h.flush();
    const t = h.text();
    for (const s of ['Nghỉ 4 Chủ nhật đầu tháng', 'Công chuẩn: 26 công', 'Chủ nhật nghỉ (4)', '01/11/2026', '22/11/2026', 'Chỉ xem: không chọn hay xoá ngày nghỉ']) assert.ok(t.includes(s), s);
    const actions = h.nodes().filter(n => typeof n.props?.onPress === 'function').map(n => n.props.accessibilityLabel);
    assert.deepEqual(plain(actions), ['Tháng trước', 'Tháng sau'], 'month navigation is the only action (choose/remove closed)');
    reply = async () => { throw { response: { status: 500, data: { error: 'Lỗi máy chủ' } } }; };
    h.byLabel('Tháng sau').props.onPress(); await h.flush();
    const state = h.find(n => n.type === 'StateView' && n.props.kind === 'error'); assert.equal(state.props.title, 'Không thể tải danh sách ngày nghỉ');
    assert.ok(!h.text().includes('Công chuẩn'), 'no stale month data under an error');
    state.props.onRetry(); await h.flush(); assert.equal(gets, 3);
    console.log('PASS: Ngày nghỉ — view-only 4 Sundays, standard days from API, inline error + retry');
  }

  // --- Sessions: inline confirm, revoke other device reloads, revoking this device logs out
  {
    const revoked = []; let logouts = 0, closes = 0;
    const rows = [{ id: 'me', deviceLabel: 'FieldPulse 1.0.5 · android', isCurrent: true, createdAt: '2026-11-01T00:32:00Z', lastSeenAt: '2026-11-03T02:40:00Z' }, { id: 'old', deviceLabel: 'FieldPulse 1.0.4 · ios', isCurrent: false, createdAt: '2026-10-20T01:01:00Z', lastSeenAt: '2026-10-28T10:20:00Z' }];
    const h = harness('src/components/AccountSessionsSheet.tsx', {
      'react-native': nativeMock({}), './ui': ui, '../theme': { theme: deep() },
      '../services/AccountSessions': { readAccountSessions: async () => rows, revokeAccountSession: async id => { revoked.push(id); } },
      '../services/DeveloperAccessState': { getDeveloperGeneration: () => 1 }, '../services/SyncService': { logout: async () => { logouts++; } },
    }, { visible: true, onClose: () => { closes++; } });
    await h.flush();
    const starts = () => h.nodes().filter(n => n.type === 'Button' && n.props.title === 'Đăng xuất phiên này');
    assert.equal(starts().length, 2);
    starts()[1].props.onPress(); h.render();
    assert.ok(h.text().includes('Đăng xuất phiên này?') && h.text().includes('FieldPulse 1.0.4 · ios. Những thiết bị khác vẫn giữ đăng nhập.'));
    h.button('Hủy').props.onPress(); h.render(); assert.equal(starts().length, 2, 'cancel closes the confirmation');
    starts()[1].props.onPress(); h.render(); h.button('Đăng xuất').props.onPress(); await h.flush();
    assert.deepEqual(revoked, ['old']); assert.equal(logouts, 0);
    starts()[0].props.onPress(); h.render(); assert.ok(h.text().includes('Đây là máy đang dùng: bạn sẽ về màn Đăng nhập.'));
    h.button('Đăng xuất').props.onPress(); await h.flush(); assert.deepEqual(revoked, ['old', 'me']); assert.equal(logouts, 1); assert.equal(closes, 1);
    console.log('PASS: Phiên đăng nhập — inline confirm, revoke other device, revoke this device logs out');
  }

  // --- Login: inline errors instead of Alert; remember-me stored; remember off clears a session found on the login screen
  {
    let removed = 0, posted = [], postReply = async () => { throw { response: { status: 401 } }; };
    const storage = store({ remember_me: 'false' });
    const h = harness('src/screens/LoginScreen.tsx', {
      '../services/MobileIdentity': { loginWithEmail: async () => ({}), loginWithGoogle: async () => null, resendVerification: async () => {}, identityError: () => 'x' },
      '../services/AccountSessions': { sessionDeviceLabel: () => 'FieldPulse · android' }, '../components/login/RegistrationPanel': 'RegistrationPanel',
      '../services/DiagnosticHelper': { clearDiagnosticData: async () => {} }, '../services/DeveloperAccessState': { applyDeveloperUser() {}, getDeveloperGeneration: () => 1 },
      'react-native': nativeMock({ Keyboard: { dismiss() {} } }), 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, 'expo-status-bar': { StatusBar: 'StatusBar' },
      axios: { __esModule: true, default: { post: async (...args) => { posted.push(args); return postReply(); } } }, '@react-native-async-storage/async-storage': storage,
      'expo-haptics': { notificationAsync() {}, NotificationFeedbackType: {} }, '../services/SocketClient': { connectSocket: () => null, disconnectSocket() {} },
      '../services/TokenStorage': { getAuthToken: async () => 'token-new', setAuthToken: async () => true, removeAuthToken: async () => { removed++; return true; } },
      '../components/login/ParticleNetwork': 'ParticleNetwork', '../components/login/LoginHeader': 'LoginHeader', '../components/login/LoginBlobs': 'LoginBlobs',
      '../components/login/LoginCard': { __esModule: true, default: 'LoginCard', form: deep() }, '../components/ui/Button': 'Button', '../theme': { theme: deep() },
      '../components/ui/ScreenReveal': 'ScreenReveal',
      // hướng H ships (owner 02/01/2027 13:16, theme/uiHuong.ts): LoginScreen hands the same state and actions to LoginExpressive
      '../theme/uiHuong': { UI_HUONG: 'h' }, '../components/look/keypad': { LoginKeypad: 'LoginKeypad' }, '../components/look/dayline': { LoginDayline: 'LoginDayline' },
      '../components/look/bloomHome': { LoginExpressive: 'LoginExpressive' },
    }, { navigation: { replace() {} } });
    await h.flush(); assert.equal(removed, 1, 'remember off: the login screen drops a leftover session');
    const card = () => h.find(n => n.type === 'LoginExpressive');
    await card().props.onLogin(); h.render();
    assert.deepEqual(plain(card().props.notice), { tone: 'danger', message: 'Vui lòng nhập đầy đủ thông tin.' }); assert.equal(posted.length, 0);
    card().props.setUsername('nv0001'); card().props.setPassword('secret-1'); h.render(); assert.equal(card().props.notice, null, 'typing clears the error');
    await card().props.onLogin(); await h.flush();
    assert.deepEqual(plain(card().props.notice), { tone: 'danger', title: 'Đăng nhập thất bại', message: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    postReply = async () => { throw { response: { status: 403 } }; }; await card().props.onLogin(); await h.flush(); assert.equal(card().props.notice.message, 'Tài khoản của bạn đã bị vô hiệu hóa.');
    postReply = async () => ({ data: { token: 'token-new', user: { id: 'u1', role: 'USER' } } }); card().props.setRememberMe(false); h.render();
    await card().props.onLogin(); await h.flush();
    assert.ok(storage.log.some(([op, k, v]) => op === 'set' && k === 'remember_me' && v === 'false'), 'remember choice stored under remember_me');
    assert.equal(card().props.isSuccess, true);
    console.log('PASS: Đăng nhập — inline empty/401/403 errors (no Alert), remember_me stored, leftover session cleared');
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
