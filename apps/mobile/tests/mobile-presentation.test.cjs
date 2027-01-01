// Render real presentation components without starting Expo, GPS, storage or APIs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if(id==='react-native-svg') return { __esModule: true, default: ({width,height,viewBox,children}) => React.createElement('svg',{width,height,viewBox},children), Path: props => React.createElement('path',props), Circle: props => React.createElement('circle',{ cx: props.cx, cy: props.cy, r: props.r }), G: ({ children }) => React.createElement('g',null,children),
    Defs: ({ children }) => React.createElement('defs',null,children), LinearGradient: ({ id, children }) => React.createElement('linearGradient',{ id },children), Stop: props => React.createElement('stop',{ offset: props.offset }) };
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), SafeAreaView: RN.View };
  if (id === 'expo-location') return { Accuracy: { Balanced: 3 }, getForegroundPermissionsAsync: async () => ({ granted: false }), getLastKnownPositionAsync: async () => null };
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {} } };
  if (id === 'expo-notifications') return new Proxy({}, { get: () => async () => undefined });
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  return original.call(this, id, parent, main);
};
const Home = require('../src/components/home/HomeDashboard.tsx').default;
const Instrument = require('../src/components/tracking/TrackingInstrument.tsx').default;
const ShiftStart = require('../src/components/tracking/ShiftStartPanel.tsx').default;
const LoginHeader = require('../src/components/login/LoginHeader.tsx').default;
const h = React.createElement;
const base = { name: 'Nhân viên minh họa', status: 'NO_SHIFT', elapsed: '00h 00m', online: true, pending: 0,
  locationPermission: true, loading: false, canStart: true, salaryUnread: false, payrollUnread: false,
  showStaff: false, notices: [], todos: [], onStart() {}, onRefresh() {}, onNavigate() {} };
function render(props) { return renderToStaticMarkup(h(Home, { ...base, ...props })); }
assert.match(render(), /Bắt đầu ca/);
assert.doesNotMatch(render(), /08:00 - 17:30|👋/, 'no hard-coded office hours, no emoji');
// The hours note is folded behind "Giờ làm và GPS" (less text in the attendance card); its wording is unchanged in the source.
assert.match(render(), /Giờ làm và GPS/);
assert.match(fs.readFileSync(path.join(__dirname, '../src/components/home/HomeDashboard.tsx'), 'utf8'), /\{rulesOpen && <Text style=\{(?:s\.rulesNote|\[s\.rulesNote, bs\?\.muted\])\}>Vào ca \{SHIFT_HOURS\.admission\} · GPS ghi \{SHIFT_HOURS\.morning\} và \{SHIFT_HOURS\.afternoon\}/);
// Ideas 1–4: ring, contextual action, timeline, route and week tiles.
assert.match(render({ status: 'ACTIVE', elapsed: '02h 18m' }), /Check-in ảnh tại điểm/);
assert.match(render({ status: 'ON_BREAK' }), /Mở Ca làm để tiếp tục/);
assert.match(render({ timeline: [] }), /Chưa có hoạt động hôm nay/);
assert.match(render({ timeline: [{ at: Date.parse('2026-11-04T07:42:00+07:00'), kind: 'start', title: 'Vào ca' }] }), /07:42, Vào ca/);
assert.match(render(), /Chưa có lộ trình hôm nay/);
assert.match(render({ route: { km: 18.4, count: 40, path: 'M0 0 L10 10', start: { x: 0, y: 0 }, end: { x: 10, y: 10 }, marks: [] }, routeCheckins: 3 }), /Lộ trình hôm nay 18,4 km, 3 check-in/);
assert.match(render(), /Tuần này đã vào ca \d trên \d ngày/);
assert.match(render(), /Lối tắt của bạn/);
assert.doesNotMatch(render(), /PHIÊN LÀM VIỆC \/ 01|Bắt nhịp\./);
assert.doesNotMatch(render(), /DIAGNOSTIC|DiagnosticModal|Nhân sự/);
assert.match(render({ status: 'ACTIVE', elapsed: '02h 18m' }), /02h 18m/);
assert.match(render({ status: 'ON_BREAK' }), /Tạm nghỉ/);
assert.match(render({ online: false, pending: 4 }), /Ngoại tuyến/);
assert.match(render({ pending: 4 }), /4 mục đang chờ đồng bộ/);
assert.match(render({ canStart: false }), /aria-disabled="true"/);
assert.match(render({ canStart: false }), /Chỉ được bắt đầu ca từ 07:30 đến 08:15/);
assert.match(render({ status: 'OVERTIME' }), /Tăng ca/); assert.match(render({ status: 'OVERTIME' }), /GPS ghi tới 22:00/);
assert.match(render({ status: 'ENDED' }), /Đã kết thúc/); assert.match(render({ status: 'ENDED' }), /Xem lịch sử check-in &amp; ca/);
assert.match(render({ status: 'ACTIVE' }), /Mở Ca làm/); assert.doesNotMatch(render({ status: 'ACTIVE' }), />Bắt đầu ca</);
assert.match(render({ locationPermission: false }), /Chưa có quyền vị trí/);
// B192d kịch bản 07/08/11: the GPS chip never says "Đang ghi" when the phone cannot record, and says why.
const nine = Date.parse('2026-11-03T09:00:00+07:00');
assert.match(render({ status: 'ACTIVE', now: nine }), /GPS: Đang ghi/);
assert.match(render({ status: 'ACTIVE', now: nine, locationPermission: false }), /GPS: Không ghi được/);
assert.match(render({ status: 'ACTIVE', now: nine, locationPermission: false }), /Chưa có quyền vị trí nên GPS không ghi được/);
assert.match(render({ status: 'ACTIVE', now: nine, locationServices: false }), /GPS: Không ghi được/);
assert.doesNotMatch(render({ status: 'ACTIVE', now: nine, locationServices: false }), /GPS: Đang ghi/);
assert.match(render({ status: 'ACTIVE', now: nine, locationServices: false }), /Vị trí trên máy đang tắt nên GPS không ghi được/);
assert.match(render({ clockSkewMs: 2 * 3600000 + 4 * 60000 }), /Giờ trên máy đang nhanh 2 giờ 4 phút/);
assert.doesNotMatch(render({ clockSkewMs: null }), /Giờ trên máy đang/);
assert.match(render({ todos: null }), /Đang tải việc hôm nay/);
assert.match(render({ todos: [], todoError: true, onRetryTodos() {} }), /Chưa tải được việc hôm nay/);
assert.match(render(), /Không có việc nào đang chờ bạn hôm nay/);
assert.match(render({ todos: [{ key: 'report', count: 1, tone: 'warn', title: 'Báo cáo ngày chưa gửi', sub: 'Hạn trong hôm nay', route: 'ReportScreen' }] }), /Báo cáo ngày chưa gửi, 1/);
assert.match(render({ noticeError: { response: { status: 500 } }, onRetryNotices() {} }), /Chưa tải được thông báo lương và bảng công/);
assert.doesNotMatch(render({ noticeError: { response: { status: 500 } } }), /Mọi thứ đã sẵn sàng/, 'a load error is never shown as empty');
assert.match(render({ salaryUnread: true }), /Phiếu lương, có phiếu mới chưa xem/);
assert.match(render({ showStaff: true }), /Nhân sự/);
assert.match(render({ notices: [{ id: 'example', title: 'Thông báo minh họa', onPress() {} }] }), /Thông báo minh họa/);
// Direction A blocks (owner 04/11/2026).
const nov = Date.parse('2026-11-03T09:00:00+07:00');
assert.match(render({ now: nov }), /Tháng 11 của bạn/);
assert.match(render({ now: nov }), /Công chuẩn tháng 11: 26 công, 30 ngày trừ 4/);
assert.match(render({ now: nov }), /Ngày nghỉ: 4 Chủ nhật, ngày 1, 8, 15, 22/);
assert.match(render({ salary: { month: 10, year: 2026, net: 8500000 } }), /số tiền đang ẩn/, 'salary hidden by default');
assert.doesNotMatch(render({ salary: { month: 10, year: 2026, net: 8500000 } }), /8\.500\.000/);
assert.match(render({ salary: { month: 10, year: 2026, net: 8500000 } }), /Hiện số tiền/);
assert.match(render({ salary: null }), /Chưa có/);
assert.match(render({ payError: true }), /Chưa tải được/, 'a failed slip load is not shown as "Chưa có"');
assert.doesNotMatch(render({ payError: true }), />Chưa có</);
assert.match(render({ unreadCount: 2 }), /2 thông báo chưa đọc/);
assert.match(render({ status: 'ACTIVE', now: nov, shiftStart: Date.parse('2026-11-03T07:42:00+07:00'), breakMinutes: 25, pointsToday: 214, pending: 2 }), /Vào ca 07:42/);
assert.match(render({ status: 'ACTIVE', now: nov, shiftStart: Date.parse('2026-11-03T07:42:00+07:00'), breakMinutes: 25 }), /Tạm rời 25 phút/);
assert.match(render({ status: 'ACTIVE', now: nov, pointsToday: 214 }), />214</);
assert.match(render({ status: 'ACTIVE', now: nov, elapsed: '01h 30m' }), /Ca hôm nay: đã làm 01h 30m, còn 8h 30m\. Vòng tính từ 07:30 tới 17:30/);
assert.match(render({ status: 'ACTIVE', now: nov }), />Đang ghi</);
assert.doesNotMatch(render(), /Đội hôm nay/, 'staff never sees the team block');
const teamBlock = render({ team: { total: 18, checkedIn: 12, notCheckedIn: 6, stale: 1 } });
assert.match(teamBlock, /aria-label="Đội hôm nay: 12 trên 18 đã vào ca, tín hiệu cũ 1, chưa vào ca 6"/, 'same stacked bar as the Đội tab');
assert.match(teamBlock, /Tín hiệu tốt 11[\s\S]*Tín hiệu cũ 1[\s\S]*Chưa vào ca 6/);
assert.match(render({ teamError: true, onRetryTeam() {} }), /Chưa tải được số liệu đội/);
const paused = renderToStaticMarkup(h(Instrument, { elapsed: '02:18:42', status: 'ON_BREAK', location: { latitude: 0, longitude: 0, accuracy: 12 }, collecting: false, online: false, motion: false, onSync() {} }));
assert.match(paused, /Tạm dừng ghi vị trí/);
assert.doesNotMatch(paused, /Có tín hiệu vị trí/);
assert.match(paused, /Ngoại tuyến/);
assert.doesNotMatch(paused, /live-pulse-ring/, 'paused GPS is a still dot, never a live pulse');
const waiting = renderToStaticMarkup(h(Instrument, { elapsed: '00:00:00', status: 'ACTIVE', location: null, collecting: true, online: true, motion: false, onSync() {} }));
assert.match(waiting, /Đang chờ tín hiệu/);
assert.match(waiting, /Chưa ghi nhận/);
const overtime = renderToStaticMarkup(h(Instrument, { elapsed: '10:46:10', status: 'OVERTIME', location: { latitude: 10.0123, longitude: 105.0912, accuracy: 12 }, collecting: true, online: true, onSync() {}, syncNote: { text: 'Đã yêu cầu đồng bộ.', tone: 'info' } }));
assert.match(overtime, /Có tín hiệu vị trí/, 'overtime after 17:30 is not shown as paused when GPS is collecting');
assert.match(overtime, /live-pulse-ring/, 'GPS collecting with a fix shows the live sign');
assert.match(overtime, /Ca tăng ca của bạn/); assert.match(overtime, /Đã yêu cầu đồng bộ/);
const stopped = renderToStaticMarkup(h(Instrument, { elapsed: '08:38:00', status: 'ACTIVE', location: { latitude: 10, longitude: 105, accuracy: 9 }, collecting: false, online: true, onSync() {} }));
assert.match(stopped, /Tạm dừng ghi vị trí/, 'outside the GPS window the instrument says paused');
// Đề xuất B240 (Theo dõi): the pinned stub says how the phone moves, carries the time worked and ends the shift by sliding
// (kiểu D · B270: by holding, with the day ring beside the time).
const ShiftAction = require('../src/components/tracking/ShiftAction.tsx');
const RouteSheet = require('../src/components/tracking/RouteSheet.tsx').default;
assert.equal(ShiftAction.motionLine(3.4), 'Đang di chuyển · 12 km/h');
assert.equal(ShiftAction.motionLine(0.2), 'Đang đứng yên');
assert.equal(ShiftAction.motionLine(null), ''); assert.equal(ShiftAction.motionLine(-1), '', 'Android reports -1 when it has no speed');
const stubProps = { status: 'ACTIVE', elapsed: '02:18:31', speed: 3.4, paused: false, locked: false, ending: false, resumeOpen: true, resuming: false, insetBottom: 0, onEnd() {}, onConfirmEnd() {}, onResume() {} };
const inShiftStub = renderToStaticMarkup(h(ShiftAction.default, stubProps));
assert.match(inShiftStub, /Đang trong ca · Đang di chuyển · 12 km\/h/); assert.match(inShiftStub, />Giữ để kết thúc ca</);
assert.match(inShiftStub, /aria-label="Kết thúc ca"/); assert.match(inShiftStub, /<path d="M[\d.]+ [\d.]+ A/, 'the day ring is drawn beside the time');
assert.match(inShiftStub, /aria-label="Thời gian làm việc 02:18:31"/); assert.match(inShiftStub, />02:18<[\s\S]*>:31</);
assert.match(renderToStaticMarkup(h(ShiftAction.default, { ...stubProps, ending: true, endingLabel: 'Đang gửi' })), /aria-disabled="true"[\s\S]*>Đang gửi</, 'while the shift is ending the hold is off and says the step');
const breakStub = renderToStaticMarkup(h(ShiftAction.default, { ...stubProps, status: 'ON_BREAK', resumeOpen: false }));
assert.match(breakStub, /Đang tạm nghỉ/); assert.match(breakStub, /Tiếp tục làm việc/); assert.doesNotMatch(breakStub, /để kết thúc ca/);
assert.doesNotMatch(renderToStaticMarkup(h(ShiftAction.default, { ...stubProps, locked: true })), /để kết thúc ca/, 'after the cut-off the stub only shows the time');
assert.match(renderToStaticMarkup(h(ShiftAction.default, { ...stubProps, paused: true })), /Đang trong ca · Tạm dừng ghi vị trí/);
assert.match(renderToStaticMarkup(h(RouteSheet, { points: [], live: true, paused: false })), /Chưa có lộ trình hôm nay[\s\S]*Lộ trình hiện khi GPS ghi trong ca/);
const login = renderToStaticMarkup(h(LoginHeader));
assert.match(login, /Chào ngày mới/);
assert.doesNotMatch(login, /data-testid="orbit-motion"/, 'login must not put a location illustration over its title');
// The card shows the clock. Render it at a fixed time of day: at 08:00 sharp the clock's own text holds "08:00" and the check below failed.
const realNow = Date.now;
Date.now = () => Date.parse('2026-11-03T09:00:00+07:00');
const idle = renderToStaticMarkup(h(ShiftStart, { loading: false, loadingStep: '', allowTrackingWithoutShift: false, motion: false, bottomInset: 0, onStart() {} }));
Date.now = realNow;
assert.match(idle, /Bắt đầu ca làm/);
assert.match(idle, /Hệ thống định vị hiện đang tắt/);
assert.doesNotMatch(idle, /08:00/, 'privacy card uses the real hours');
for (const text of [/07:30–08:15/, /07:30–11:30, 13:00–17:30/, /11:30–13:00/, /17:00–17:29, GPS ghi tới 22:00/]) assert.match(idle, text);
const blocked = renderToStaticMarkup(h(ShiftStart, { loading: false, loadingStep: '', allowTrackingWithoutShift: false, canStart: false, ended: true, onHistory() {}, bottomInset: 0, onStart() {} }));
assert.match(blocked, /aria-disabled="true"/); assert.match(blocked, /Chỉ được bắt đầu ca từ 07:30 đến 08:15/);
assert.match(blocked, /Ca gần nhất đã kết thúc/); assert.match(blocked, /Xem lịch sử check-in &amp; ca/);
const exempt = renderToStaticMarkup(h(ShiftStart, { loading: true, loadingStep: 'Đang chuẩn bị', allowTrackingWithoutShift: true, motion: false, bottomInset: 0, onStart() {} }));
assert.match(exempt, /aria-disabled="true"/);
assert.match(exempt, /theo dõi không cần ca: hệ thống tự động theo dõi vị trí trong 07:30–11:30 và 13:00–17:30/);
// B251 L1: an open shift with background GPS off shows one red card with the one button that fixes it, on the full Hôm nay
// and on the slimmed one (HomeGon, the real app since B240f); on a break GPS is meant to be off, so no card.
assert.match(render({ status: 'ACTIVE', gpsProblem: 'stopped' }), /GPS chưa chạy trong ca[\s\S]*Bật lại GPS/);
assert.doesNotMatch(render({ status: 'ON_BREAK', gpsProblem: 'stopped' }), /GPS chưa chạy trong ca/);
const denied = render({ status: 'ACTIVE', gpsProblem: 'permission', locationPermission: false });
assert.match(denied, /Mở cài đặt/);
assert.doesNotMatch(denied, /Chưa có quyền vị trí/, 'one card, not the card and the yellow note');
const Gon = require('../src/components/home/HomeGon.tsx').default;
const gon = (props) => renderToStaticMarkup(h(Gon, { name: 'Nhân viên minh họa', status: 'ACTIVE', elapsed: '01h 00m', hours: '08:00 – 17:30', online: true, pending: 0, gpsOff: false, tasks: [], todos: [], stub: true, onNavigate() {}, ...props }));
assert.match(gon({ gpsProblem: 'services', gpsOff: true }), /GPS chưa chạy trong ca[\s\S]*Bật vị trí/);
assert.doesNotMatch(gon({ gpsProblem: 'services', gpsOff: true }), /Chạm để bật/, 'the red card takes the place of the yellow line');
assert.doesNotMatch(gon({ gpsProblem: null }), /GPS chưa chạy trong ca/);
assert.doesNotMatch(gon({ status: 'ENDED', gpsProblem: 'stopped' }), /GPS chưa chạy trong ca/);
Module._load = original;
console.log('PASS: real mobile presentation states, notices, permissions and offline UI');
