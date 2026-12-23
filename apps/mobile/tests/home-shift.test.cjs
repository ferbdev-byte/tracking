// Mảng 02 (Hôm nay, Ca làm, Lịch sử): logic thuần của màn + luồng "Bắt đầu ca" từ Hôm nay. Không chạy Expo/GPS/mạng.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const React = require('react');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
const stub = new Proxy({}, { get: (_, key) => key === '__esModule' ? true : key === 'default' ? stub : async () => [] });
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'react-native-svg') return { __esModule: true, default: () => null, Path: () => null };
  if (['expo-haptics', 'expo-location', 'expo-notifications', 'axios', '@react-native-community/netinfo', '../api/payroll', '@react-native-async-storage/async-storage'].includes(id)) return stub;
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {} } };
  if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: RN.View };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === '../navigation/AppNavigator') return { CUSTOM_TAB_BAR_HEIGHT: 72 };
  if (/^\.\.?\/services\/(?!ShiftPrivacy|DeveloperGpsPrivacyState)/.test(id) || /^\.\/(LocationQueue|CheckinQueue|AttendanceQueue|TokenStorage|TaskQueue)$/.test(id)) return stub;
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  return original.call(this, id, parent, main);
};
const home = require('../src/screens/HomeScreen.tsx');
const history = require('../src/screens/CheckinHistoryScreen.tsx');
const { shiftChips } = require('../src/components/tracking/ShiftStatusChips.tsx');
Module._load = original;
const at = t => Date.parse(`2026-11-03T${t}+07:00`);

// MT-005: "HHh MMm", chặn 17:30 (tăng ca 22:00), trừ tạm rời ca.
assert.equal(home.elapsedLabel(at('07:45:00'), at('10:00:00'), false), '02h 15m');
assert.equal(home.elapsedLabel(at('07:45:00'), at('19:00:00'), false), '09h 45m', 'regular shift capped at 17:30');
assert.equal(home.elapsedLabel(at('07:45:00'), at('19:00:00'), true), '11h 15m', 'overtime counts until now');
assert.equal(home.elapsedLabel(at('07:45:00'), at('23:00:00'), true), '14h 15m', 'overtime capped at 22:00');
assert.equal(home.elapsedLabel(at('07:45:00'), at('10:00:00'), false, [{ startTime: new Date(at('09:00:00')).toISOString(), endTime: new Date(at('09:30:00')).toISOString() }]), '01h 45m');
assert.equal(home.elapsedLabel(at('07:45:00'), at('10:00:00'), false, [{ startTime: new Date(at('09:30:00')).toISOString(), endTime: null }]), '01h 45m', 'open break counts until now');

// "Việc hôm nay" (đề xuất đã duyệt).
const me = { id: 'u1', role: 'USER' };
const leaves = [{ userId: 'u1', status: 'PENDING', startDate: '2026-11-05' }, { userId: 'u2', status: 'PENDING', startDate: '2026-11-06' }, { userId: 'u1', status: 'APPROVED' }];
let todos = home.buildTodos(me, { reports: [], leaves, tasks: [{ status: 'PENDING' }, { status: 'IN_PROGRESS' }, { status: 'COMPLETED' }] }, at('09:00:00'));
assert.deepEqual(todos.map(t => [t.key, t.count, t.route]), [['report', 1, 'ReportScreen'], ['leave', 1, 'LeaveScreen'], ['tasks', 2, 'TasksTab']]);
assert.ok(!todos.some(t => t.key === 'approve'), 'staff never sees approvals');
todos = home.buildTodos({ id: 'u1', role: 'MANAGER' }, { reports: [{ userId: 'u1', date: '2026-11-03T00:00:00.000Z' }], leaves, tasks: [] }, at('06:30:00'));
assert.deepEqual(todos.map(t => [t.key, t.count]), [['leave', 1], ['approve', 1]], 'report sent today (VN date, even before 07:00), manager approvals counted');
assert.ok(home.buildTodos(me, { reports: [{ userId: 'u1', date: '2026-11-02T00:00:00.000Z' }] }, at('09:00:00')).some(t => t.key === 'report'), "yesterday's report does not count");
assert.deepEqual(home.buildTodos(me, { reports: null, leaves: null, tasks: null }), [], '403 / failed sources add no rows');

// Thẻ thông báo lương mở đúng phiếu ở màn Lương.
assert.deepEqual(home.noticeTarget('salary', { id: 'n1', title: 'Lương đã về', body: 'Lương tháng 10/2026 đã về' }), { month: 10, year: 2026, notificationId: 'n1' });
assert.deepEqual(home.noticeTarget('payroll', { id: 'n2', title: 'Bảng công đã có', body: 'Bảng công tháng 9/2026 đã có' }), { tab: 'payroll', month: 9, year: 2026, notificationId: 'n2' });
assert.deepEqual(home.noticeTarget('payroll', { id: 'n3', data: { slipId: 's9' } }), { tab: 'payroll', slipId: 's9', notificationId: 'n3' });
const homeSource = fs.readFileSync(path.join(__dirname, '../src/screens/HomeScreen.tsx'), 'utf8');
assert.match(homeSource, /navigation\.navigate\('SalaryList', noticeTarget\(kind, notice\)\)/);
assert.match(homeSource, /navigation\.navigate\("TrackingTab", \{ startShift: Date\.now\(\) \}\)/, 'Bắt đầu ca on Hôm nay hands off to the real start flow');
assert.doesNotMatch(homeSource, /setTimeout\(\(\) => \{\s*if \(!isMounted\.current\) return;\s*setCheckinStage/, 'no fake check-in animation');

// MT-007: TrackingScreen consumes the request once, only when idle, and runs handleStartShift itself.
const tracking = fs.readFileSync(path.join(__dirname, '../src/screens/TrackingScreen.tsx'), 'utf8');
const from = tracking.lastIndexOf('useEffect(() => {', tracking.indexOf('const requested = Number(route?.params?.startShift);'));
const effect = tracking.slice(from, tracking.indexOf('}, [route?.params?.startShift, user?.id]);', from)) + '});';
function runStart(params, extra = {}) {
  const calls = { start: 0, cleared: 0 };
  const ctx = { useEffect: fn => fn(), Number, Date, route: { params }, user: { id: 'u1' }, startRequestRef: { current: null }, navigation: { setParams: () => calls.cleared++ }, shiftStatus: 'NO_SHIFT', isShiftLoading: false, handleStartShift: async () => { calls.start++; }, ...extra };
  vm.runInNewContext(ts.transpileModule(effect, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, ctx);
  return { calls, ctx };
}
assert.equal(runStart({ startShift: Date.now() }).calls.start, 1);
assert.equal(runStart({ startShift: Date.now() }).calls.cleared, 1, 'param cleared so it never re-runs');
assert.equal(runStart({ startShift: Date.now() }, { shiftStatus: 'ACTIVE' }).calls.start, 0, 'never restarts an open shift');
assert.equal(runStart({ startShift: Date.now() - 120000 }).calls.start, 0, 'stale request ignored');
assert.equal(runStart({ startShift: Date.now() }, { user: null }).calls.start, 0, 'waits for the stored user');
assert.equal(runStart({}).calls.start, 0);
// Overtime button calls the existing API and stores the overtime mark that drives GPS to 22:00.
assert.match(tracking, /axios\.post\(`\$\{API_URL\}\/api\/v1\/attendance\/overtime\/start`/);
assert.match(tracking, /AsyncStorage\.setItem\(ATTENDANCE_OVERTIME_START_KEY, otStart\)/);
assert.match(tracking, /shiftStatus === "ACTIVE" && overtimeRegistrationOpen\(Date\.now\(\)\)/);
assert.match(tracking, /navigation\.navigate\("CheckinHistory", \{ from: "shift" \}\)/, 'history entry from Ca làm');
assert.doesNotMatch(tracking, /08:00 - 17:30|⚡/);
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../src/services/BackgroundTasks.ts'), 'utf8'), /08:00 - 17:30/);

// MT-062: check-in without GPS never crashes the history.
const rows = [
  { id: 1, latitude: null, longitude: null, locationUnavailable: 1, deviceTime: '2026-11-03T02:41:00.000Z', synced: 0 },
  { id: 2, latitude: 10.0123, longitude: 105.0912, deviceTime: '2026-11-03T01:20:00.000Z', synced: 1, imageUri: 'file:///a.jpg' },
  { id: 3, latitude: 0, longitude: 0, deviceTime: '2026-11-02T03:05:00.000Z', synced: -1, type: 'OVERTIME' },
  { id: 4, deviceTime: 'not-a-date' },
];
assert.equal(history.positionLabel(rows[0]), 'Không có vị trí GPS');
assert.equal(history.positionLabel(rows[1]), '10.01230, 105.09120');
assert.equal(history.positionLabel(rows[2]), 'Không có vị trí GPS', '0,0 fallback rows are not real positions');
assert.deepEqual(history.syncState(-1), ['Lỗi đồng bộ', 'danger']);
const days = history.groupHistory(rows, [{ type: 'START', deviceTime: '2026-11-03T00:52:00.000Z' }, { type: 'START', deviceTime: '2026-11-02T00:48:00.000Z' }, { type: 'END', deviceTime: '2026-11-02T10:30:00.000Z' }], at('10:00:00'));
assert.equal(days.length, 2); assert.deepEqual(days[0].checkins.map(r => r.id), [1, 2], 'newest first, VN day');
assert.equal(days[0].shift.chip, 'Trong ca'); assert.equal(days[1].shift.chip, 'Đã kết thúc');
const historySource = fs.readFileSync(path.join(__dirname, '../src/screens/CheckinHistoryScreen.tsx'), 'utf8');
assert.doesNotMatch(historySource, /item\.latitude\.toFixed|item\.longitude\.toFixed/, 'no unguarded coordinate formatting');

// Chip trạng thái GPS / đồng bộ / riêng tư.
const chips = (o) => shiftChips({ status: 'ACTIVE', now: at('09:30:00'), overtimeStart: null, collecting: true, devPaused: false, shiftless: false, hasLocation: true, online: true, pending: 0, ...o }).map(c => c.label);
assert.deepEqual(chips({}), ['GPS đang ghi', 'Đã đồng bộ', 'Trong khung giờ riêng tư']);
assert.deepEqual(chips({ status: 'OVERTIME', now: at('19:40:00'), overtimeStart: at('17:05:00') }), ['GPS đang ghi · tăng ca tới 22:00', 'Đã đồng bộ', 'Tăng ca · khung GPS tới 22:00']);
assert.deepEqual(chips({ status: 'NO_SHIFT', shiftless: true }).slice(0, 1), ['GPS đang ghi · không cần ca']);
assert.deepEqual(chips({ status: 'NO_SHIFT', collecting: false }).slice(0, 1), ['GPS tắt · chưa vào ca']);
assert.deepEqual(chips({ status: 'ENDED', collecting: false, now: at('18:00:00') }), ['GPS tắt · ca đã kết thúc', 'Đã đồng bộ', 'Ngoài khung giờ riêng tư (07:30–11:30, 13:00–17:30)']);
assert.deepEqual(chips({ status: 'ON_BREAK', collecting: false, now: at('12:00:00') }), ['GPS tạm dừng · nghỉ trưa', 'Đã đồng bộ', 'Nghỉ trưa 11:30–13:00']);
assert.deepEqual(chips({ status: 'ON_BREAK', collecting: false }).slice(0, 1), ['GPS tạm dừng · tạm rời ca']);
assert.deepEqual(chips({ collecting: false, now: at('13:05:00') }).slice(0, 1), ['GPS tắt · chờ xác nhận chiều']);
assert.deepEqual(chips({ collecting: false, now: at('17:32:00') }).slice(0, 1), ['GPS đã dừng lúc 17:30']);
assert.deepEqual(chips({ collecting: false, devPaused: true }).slice(0, 1), ['GPS tạm dừng (Phòng kỹ thuật)']);
assert.deepEqual(chips({ hasLocation: false }).slice(0, 1), ['Đang chờ tín hiệu GPS']);
assert.deepEqual(chips({ online: false, pending: 3 })[1], 'Ngoại tuyến · 3 mục chờ đồng bộ');
assert.deepEqual(chips({ pending: 2 })[1], '2 mục chờ đồng bộ');
// Direction A Hôm nay (owner 04/11/2026): month rule, day progress, GPS state on the hero.
const dash = require('../src/components/home/HomeDashboard.tsx');
assert.deepEqual(dash.monthRule(at('09:00:00')), { year: 2026, month: 11, days: 30, standard: 26, sundays: [1, 8, 15, 22] }, '30 days − 4; first 4 Sundays of 11/2026');
assert.equal(dash.monthRule(Date.parse('2026-12-15T09:00:00+07:00')).standard, 27, '31 days → 27');
assert.equal(dash.monthRule(Date.parse('2026-11-30T23:30:00+07:00')).month, 11, 'VN date, not UTC');
assert.equal(dash.dayProgress('NO_SHIFT', at('09:00:00'), false).pct, 0);
assert.equal(dash.dayProgress('ACTIVE', at('12:30:00'), false).pct, 50, '07:30→17:30: 12:30 is half way');
assert.equal(dash.dayProgress('ACTIVE', at('19:00:00'), false).pct, 100, 'capped at 17:30');
assert.deepEqual(dash.dayProgress('ACTIVE', at('09:00:00'), false).marks.map(m => [m.label, m.at]), [['07:30', 0], ['11:30', 40], ['13:00', 55], ['17:30', 100]]);
assert.deepEqual(dash.dayProgress('OVERTIME', at('19:00:00'), true).marks.map(m => m.label), ['07:30', '11:30', '13:00', '17:30', '22:00']);
assert.equal(dash.dayProgress('ENDED', at('18:00:00'), false).pct, 100);
assert.equal(dash.gpsState('ACTIVE', at('09:00:00'), null), 'Đang ghi');
assert.equal(dash.gpsState('ACTIVE', at('12:00:00'), null), 'Ngoài khung giờ', 'lunch break is outside the GPS window');
assert.equal(dash.gpsState('OVERTIME', at('19:40:00'), at('17:05:00')), 'Tới 22:00');
assert.equal(dash.gpsState('ON_BREAK', at('09:00:00'), null), 'Tạm dừng');
assert.equal(dash.gpsState('NO_SHIFT', at('09:00:00'), null), 'Chưa bật');
assert.equal(dash.gpsState('NO_SHIFT', at('09:00:00'), null, true), 'Đang ghi', 'shiftless users record without a shift');
assert.equal(dash.gpsState('ENDED', at('18:00:00'), null), 'Đã tắt');
// B192d kịch bản 07/08: tắt vị trí hay thiếu quyền thì không ghi "Đang ghi".
assert.equal(dash.gpsState('ACTIVE', at('09:00:00'), null, false, { permission: false }), 'Không ghi được');
assert.equal(dash.gpsState('ACTIVE', at('09:00:00'), null, false, { locationOn: false }), 'Không ghi được');
assert.equal(dash.gpsState('OVERTIME', at('19:40:00'), at('17:05:00'), false, { locationOn: false }), 'Không ghi được');
assert.equal(dash.gpsState('NO_SHIFT', at('09:00:00'), null, true, { permission: false }), 'Không ghi được');
assert.equal(dash.gpsState('ACTIVE', at('09:00:00'), null, false, { permission: true, locationOn: true }), 'Đang ghi');
assert.equal(dash.gpsState('ACTIVE', at('12:00:00'), null, false, { permission: false }), 'Ngoài khung giờ', 'outside the window nothing should record anyway');
assert.equal(dash.gpsState('ON_BREAK', at('09:00:00'), null, false, { locationOn: false }), 'Tạm dừng');
assert.match(homeSource, /Location\.hasServicesEnabledAsync\(\)/, 'Hôm nay reads the location switch');
assert.match(homeSource, /countLocationsSince\(currentUser\.id, new Date\(privacyDay\(\)\)\.toISOString\(\)\)/, 'points today read from the local queue');
assert.match(homeSource, /api\/v1\/admin\/dashboard/, 'Đội hôm nay uses the Đội tab endpoint');
console.log('PASS: Hôm nay start hand-off, elapsed caps, Việc hôm nay, payroll notice targets, overtime wiring, no-GPS history, GPS/sync/privacy chips');
