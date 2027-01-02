// Giao việc, Ngày công của tôi, Hộp thông báo (owner 04/11/2026): pure helpers + the real components rendered.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
global.__DEV__ = false;
const React = require('react');
React.default = React; // Babel's interop: hướng H's desk/desk.tsx and look/bloom.tsx read React.Children, React.Fragment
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
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }) };
  if (id === 'expo-notifications') return new Proxy({ AndroidImportance: {}, AndroidNotificationVisibility: {} }, { get: (t, k) => (k in t ? t[k] : () => undefined) });
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {}, easConfig: { projectId: 'x' } } };
  if (id === 'expo-device') return { isDevice: true };
  if (id === 'react-native-webview') return { WebView: () => null };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === 'expo-local-authentication') return { hasHardwareAsync: async () => true, isEnrolledAsync: async () => true, supportedAuthenticationTypesAsync: async () => [1], authenticateAsync: async () => ({ success: true }), AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2 } };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g') }; }
  if (id === 'expo-sqlite') return { openDatabaseAsync: async () => ({ execAsync: async () => {}, getAllAsync: async () => [], runAsync: async () => ({}) }) };
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true }) } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: AsyncStorage };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: anim };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (/(^|\/)TokenStorage$/.test(id)) return { getAuthToken: async () => 'tok' };
  if (id === '../services/SyncService') return { syncAll: async () => {} };
  if (id === '../navigation/AppNavigator') return { TEAM_ROLES: ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT'], CUSTOM_TAB_BAR_HEIGHT: 72 };
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const render = el => renderToStaticMarkup(el);
const src = f => path.join(__dirname, '../src', f);
const at = (s) => Date.parse(`${s}+07:00`);
const NOW = at('2026-11-04T10:05:00'); // Wednesday

const T = require(src('api/tasks.ts'));
const Tasks = require(src('screens/TasksScreen.tsx'));
const Detail = require(src('screens/TaskDetailScreen.tsx'));
const Assign = require(src('screens/AssignTaskScreen.tsx'));
const M = require(src('utils/myTimesheet.ts'));
const Sheet = require(src('screens/MyTimesheetScreen.tsx'));
const I = require(src('utils/inbox.ts'));
const Inbox = require(src('screens/NotificationsScreen.tsx'));
const Push = require(src('services/PushNotifications.ts'));

(async () => {
  // ---------- Giao việc: deadline choice ----------
  assert.deepEqual(T.dueFromChoice('today', '11:30', NOW), { dueAt: '2026-11-04T11:30:00+07:00' });
  assert.deepEqual(T.dueFromChoice('tomorrow', '8:05', NOW), { dueAt: '2026-11-05T08:05:00+07:00' });
  assert.deepEqual(T.dueFromChoice('none', 'x', NOW), { dueAt: null });
  assert.match(T.dueFromChoice('today', '09:00', NOW).error, /đã qua/);
  assert.match(T.dueFromChoice('today', '25:00', NOW).error, /11:30/);
  // late night in UTC is still "today" in Vietnam
  assert.equal(T.dueFromChoice('tomorrow', '07:00', at('2026-11-04T23:30:00')).dueAt, '2026-11-05T07:00:00+07:00');

  // ---------- due labels and the Đã giao filters ----------
  const task = (id, extra) => ({ id, name: `Việc ${id}`, description: null, status: 'PENDING', assignedTo: 'u', assigneeName: 'Nguyễn Thu Chi', createdAt: '2026-11-04T00:00:00Z', dueAt: null, requirePhoto: false, completedAt: null, completionNote: null, photoCount: 0, ...extra });
  assert.equal(T.dueLabel(task('a', { dueAt: '2026-11-04T11:30:00+07:00' }), NOW), 'Hạn 11:30');
  assert.equal(T.dueLabel(task('a', { dueAt: '2026-11-05T09:00:00+07:00' }), NOW), 'Hạn 09:00 05/11');
  assert.equal(T.dueLabel(task('a', { dueAt: '2026-11-04T08:00:00+07:00' }), NOW), 'Quá hạn 2 giờ');
  assert.equal(T.dueLabel(task('a', { dueAt: '2026-11-04T10:00:00+07:00' }), NOW), 'Quá hạn 5 phút');
  assert.equal(T.dueLabel(task('a', {}), NOW), 'Không có hạn');
  assert.equal(T.isOverdue(task('a', { status: 'COMPLETED', dueAt: '2026-11-04T08:00:00+07:00' }), NOW), false, 'done is never overdue');
  const list = [
    task('soon', { dueAt: '2026-11-04T15:00:00+07:00', status: 'IN_PROGRESS' }),
    task('late', { dueAt: '2026-11-04T08:00:00+07:00', assigneeName: 'Trần Bình' }),
    task('free', {}),
    task('done', { status: 'COMPLETED', completedAt: '2026-11-04T02:40:00Z', completionNote: 'Đủ hàng', photoCount: 2 }),
    task('old', { status: 'COMPLETED', completedAt: '2026-11-03T02:40:00Z' }),
  ];
  assert.deepEqual(T.filterAssigned(list, 'open', NOW).map(t => t.id), ['late', 'soon', 'free'], 'overdue first, then by deadline, no deadline last');
  assert.deepEqual(T.filterAssigned(list, 'late', NOW).map(t => t.id), ['late']);
  assert.deepEqual(T.filterAssigned(list, 'done', NOW).map(t => t.id), ['done'], 'only today (VN)');

  const board = render(h(Tasks.AssignedList, { list, now: NOW, filter: 'open', onFilter() {}, onOpen() {} }));
  assert.match(board, /aria-label="Đang làm, 3 việc"/);
  assert.match(board, /aria-label="Quá hạn, 1 việc"/);
  assert.match(board, /aria-label="Xong hôm nay, 1 việc"/);
  assert.match(board, /Trần Bình · Quá hạn 2 giờ/);
  assert.match(board, /Nguyễn Thu Chi · Hạn 15:00/);
  const doneBoard = render(h(Tasks.AssignedList, { list, now: NOW, filter: 'done', onFilter() {}, onOpen() {} }));
  assert.match(doneBoard, /Nguyễn Thu Chi · Xong 09:40 · 2 ảnh/);
  assert.match(doneBoard, /Đủ hàng/);
  assert.match(render(h(Tasks.AssignedList, { list: [], now: NOW, filter: 'late', onFilter() {}, onOpen() {} })), /Không có việc quá hạn/);
  assert.deepEqual(Tasks.ASSIGN_ROLES, ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT']);

  // staff card shows who assigned it, the deadline and the photo rule
  const card = render(h(Tasks.TaskCard, { task: { id: 't', name: 'Chụp kệ', description: null, status: 'PENDING', points: [], createdAt: '2026-11-04T00:00:00Z', createdByName: 'Tuấn', dueAt: '2099-01-01T11:30:00+07:00', requirePhoto: true }, pending: false, rejected: false, onPress() {} }));
  assert.match(card, /Tuấn giao/);
  assert.match(card, /Hạn 11:30 01\/01/);
  assert.match(card, /Cần ảnh khi xong/);
  const plainCard = render(h(Tasks.TaskCard, { task: { id: 't', name: 'Cũ', description: null, status: 'PENDING', points: [], createdAt: '2026-11-04T00:00:00Z' }, pending: false, rejected: false, onPress() {} }));
  assert.doesNotMatch(plainCard, /giao<|Cần ảnh/, 'older tasks look as before');

  // báo xong: queue (offline) only without photo/note; photo tasks need a photo
  assert.equal(Detail.completionMode(false, 0, ''), 'queue');
  assert.equal(Detail.completionMode(false, 0, ' ghi chú '), 'upload');
  assert.equal(Detail.completionMode(false, 1, ''), 'upload');
  assert.equal(Detail.completionMode(true, 0, 'có ghi chú'), 'needPhoto');
  assert.equal(Detail.completionMode(true, 2, ''), 'upload');

  // completeTask sends multipart with photos and the note
  http.calls = []; http.handler = async () => ({ data: { data: { id: 't1', status: 'COMPLETED', photoCount: 1 } } });
  const res = await T.completeTask('t1', [{ uri: 'file:///a.jpg' }], ' xong rồi ');
  assert.equal(res.status, 'COMPLETED');
  const sent = http.calls[0];
  assert.equal(sent.method, 'post');
  assert.match(sent.url, /\/api\/v1\/tasks\/t1\/complete$/);
  assert.equal(sent.config.headers['Content-Type'], 'multipart/form-data');
  await T.createTasks({ name: 'X', assigneeIds: ['a', 'b'], dueAt: null, requirePhoto: true });
  assert.deepEqual(http.calls[1].body, { name: 'X', assigneeIds: ['a', 'b'], dueAt: null, requirePhoto: true });
  assert.match(http.calls[1].url, /\/api\/v1\/tasks$/);

  // assign form: people sorted (in shift first, then name), search, labels
  const people = [
    { id: '1', fullName: 'Lê Thị Mai', trackingStatus: 'NOT_STARTED', shift: { status: 'NOT_STARTED', startTime: null, endTime: null }, department: 'Kinh doanh' },
    { id: '2', fullName: 'Phạm Quốc Huy', trackingStatus: 'LIVE', shift: { status: 'ACTIVE', startTime: '2026-11-04T00:40:00Z', endTime: null }, department: 'Kinh doanh', team: 'Rạch Giá' },
    { id: '3', fullName: 'Nguyễn Thu Chi', trackingStatus: 'LIVE', shift: { status: 'ACTIVE', startTime: '2026-11-04T00:50:00Z', endTime: null }, department: 'Kho' },
  ];
  assert.deepEqual(Assign.pickable(people, '').map(p => p.id), ['3', '2', '1']);
  assert.deepEqual(Assign.pickable(people, 'rạch').map(p => p.id), ['2']);
  assert.equal(Assign.submitLabel(1), 'Giao việc');
  assert.equal(Assign.submitLabel(3), 'Giao cho 3 người');
  const pick = render(h(Assign.PersonPick, { emp: people[1], on: true, onToggle() {} }));
  assert.match(pick, /role="checkbox"/);
  assert.match(pick, /aria-checked="true"/);
  assert.match(pick, /Phạm Quốc Huy, Đang trong ca · Kinh doanh • Rạch Giá/);

  // ---------- Ngày công của tôi ----------
  assert.deepEqual(M.monthRange(2026, 11, NOW), { startDate: '2026-11-01', endDate: '2026-11-04' }, 'current month stops today');
  assert.deepEqual(M.monthRange(2026, 10, NOW), { startDate: '2026-10-01', endDate: '2026-10-31' });
  assert.deepEqual(M.monthRange(2026, 2, NOW), { startDate: '2026-02-01', endDate: '2026-02-28' });
  assert.equal(M.monthRange(2026, 12, NOW), null, 'no future month');
  assert.deepEqual(M.shiftMonth(2026, 1, -1), { y: 2025, m: 12 });
  assert.deepEqual(M.shiftMonth(2026, 12, 1), { y: 2027, m: 1 });
  const D = (date, extra) => ({ date, checkinTime: null, checkoutTime: null, isLate: false, workHours: 0, overtimeHours: 0, leaveType: null, isForgotEndShift: false, ...extra });
  const details = [
    D('2026-11-02', { checkinTime: '07:41', checkoutTime: '17:33', workHours: 8 }),
    D('2026-11-03', { checkinTime: '08:27', isLate: true, workHours: 7.5 }),
    D('2026-11-04', { statusNote: 'Vắng không phép' }),
    D('2026-11-01', { leaveType: 'P', statusNote: 'Nghỉ phép (P)' }),
  ];
  const today = '2026-11-04';
  assert.equal(M.dayState(details[0], '2026-11-02', today), 'ok');
  assert.equal(M.dayState(details[1], '2026-11-03', today), 'late');
  assert.equal(M.dayState(details[2], '2026-11-04', today), 'absent');
  assert.equal(M.dayState(details[3], '2026-11-01', today), 'leave');
  assert.equal(M.dayState(D('2026-11-02', { checkinTime: '07:40', isForgotEndShift: true }), '2026-11-02', today), 'forgot');
  assert.equal(M.dayState(undefined, '2026-11-05', today), 'future');
  assert.equal(M.dayState(undefined, '2026-11-02', today), 'off');
  const cells = M.calendarCells(2026, 11, details, NOW);
  assert.equal(cells.filter(c => c.day === null).length, 6, '1/11/2026 is a Sunday: six blanks before it (Monday first)');
  assert.equal(cells.filter(c => c.day !== null).length, 30);
  assert.equal(cells.find(c => c.date === '2026-11-03').state, 'late');
  assert.equal(cells.find(c => c.date === '2026-11-20').state, 'future');
  assert.equal(M.initialDay(2026, 11, details, NOW), '2026-11-04');
  assert.equal(M.initialDay(2026, 10, [D('2026-10-30', { workHours: 8 }), D('2026-10-31', {})], NOW), '2026-10-30');
  assert.equal(M.dayTitle('2026-11-04'), 'Thứ Tư, 04/11');
  assert.equal(M.hours(7.5), '7,5 giờ');
  assert.equal(M.hours(0), '—');
  // Đề xuất B240: Ngày công as one day chart; the picked day is read out to screen readers.
  const Bars = require(src('components/timesheet/DayBars.tsx'));
  assert.equal(Bars.barRatio('ok', 8), 0.8); assert.equal(Bars.barRatio('late', 0), 0.18, 'a worked day never vanishes'); assert.equal(Bars.barRatio('ok', 14), 1);
  assert.equal(Bars.barRatio('leave'), 0.5); assert.equal(Bars.barRatio('future'), 0.07);
  const bars = render(h(Bars.default, { cells: [{ key: 'a', day: 1, date: '2026-12-01', state: 'ok' }, { key: 'b', day: 2, date: '2026-12-02', state: 'leave' }, { key: 'c', day: null, date: null, state: null }],
    details: [{ date: '2026-12-01', workHours: 8.5 }], selected: '2026-12-01', colors: Sheet.DAY_COLOR, onSelect() {} }));
  assert.match(bars, /aria-label="Giờ làm theo từng ngày" role="slider"/, 'one adjustable chart: a screen reader swipes between days');
  const rgb = hex => `rgba\\(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},`; // B240d: the shipped look's own day colours
  assert.match(bars, new RegExp(`height:149\\.6px;background-color:${rgb(Sheet.DAY_COLOR.ok.bg)}`), '8,5 giờ stands at 85 % of the chart in the worked colour');
  assert.match(bars, new RegExp(`height:88px;background-color:${rgb(Sheet.DAY_COLOR.leave.bg)}`), 'a leave day shows at half height in its own colour');
  const tiles = render(h(Sheet.SummaryTiles, { s: { totalWorkDays: 18, lateCount: 2, totalWorkHours: 140, totalOvertimeHours: 3.5, approvedLeaveDays: 1, unauthorizedLeaveDays: 0, forgotEndShiftDays: 1 } }));
  for (const t of ['Ngày công: 18', 'Đi trễ: 2', 'Tăng ca: 3,5h', 'Nghỉ phép: 1', 'Vắng: 0', 'Quên kết ca: 1']) assert.match(tiles, new RegExp(`aria-label="${t}"`));
  assert.match(render(h(Sheet.SummaryTiles, { s: null })), /aria-label="Ngày công: 0"/);

  // ---------- Hộp thông báo ----------
  assert.equal(I.inboxKind('SALARY_SLIP'), 'pay');
  assert.equal(I.inboxKind('TASK_DONE'), 'task');
  assert.equal(I.inboxKind('LEAVE_DECISION'), 'leave');
  assert.equal(I.inboxKind('SUPPORT_REPORT'), 'sys');
  assert.deepEqual(I.inboxDestination('SALARY_SLIP'), { screen: 'SalaryList' });
  assert.deepEqual(I.inboxDestination('TASK_DONE'), { screen: 'MainTabs', params: { screen: 'TasksTab', params: { view: 'assigned' } } });
  assert.deepEqual(I.inboxDestination('LEAVE_DECISION'), { screen: 'LeaveScreen', params: { tab: 'mine' } });
  assert.equal(I.inboxDestination('BANK'), null, 'web-only notices open nothing');
  const N = (id, ts, isRead, type = 'TASK_ASSIGNED') => ({ id, type, title: `T${id}`, body: 'b', isRead, timestamp: new Date(at(ts)).toISOString() });
  const notes = [N('1', '2026-11-04T08:12:00', false), N('2', '2026-11-03T16:30:00', true, 'SALARY_SLIP'), N('3', '2026-11-02T09:00:00', false, 'SYSTEM'), N('4', '2026-11-04T00:10:00', true)];
  assert.deepEqual(I.groupInbox(notes, false, NOW).map(g => [g.label, g.items.map(n => n.id)]), [['Hôm nay', ['1', '4']], ['Hôm qua', ['2']], ['Trước đó', ['3']]]);
  assert.deepEqual(I.groupInbox(notes, true, NOW).map(g => [g.key, g.items.map(n => n.id)]), [['today', ['1']], ['older', ['3']]]);
  assert.equal(I.inboxWhen(notes[0].timestamp, NOW), '08:12');
  assert.equal(I.inboxWhen(notes[1].timestamp, NOW), '16:30');
  assert.equal(I.inboxWhen(notes[2].timestamp, NOW), '02/11');
  const row = render(h(Inbox.InboxRow, { n: notes[0], now: NOW, first: true, onPress() {} }));
  assert.match(row, /aria-label="Chưa đọc\. T1\. b\. 08:12"/);
  assert.doesNotMatch(render(h(Inbox.InboxRow, { n: notes[1], now: NOW, first: true, onPress() {} })), /Chưa đọc/);

  // push taps open the same places
  assert.deepEqual(Push.notificationDestination({ userId: 'u', type: 'TASK_ASSIGNED' }, 'u'), { screen: 'MainTabs', params: { screen: 'TasksTab', params: { view: 'mine' } } });
  assert.deepEqual(Push.notificationDestination({ userId: 'u', type: 'LEAVE_DECISION' }, 'u'), { screen: 'LeaveScreen', params: { tab: 'mine' } });
  assert.equal(Push.notificationDestination({ userId: 'x', type: 'TASK_DONE' }, 'u'), null, 'another account: nothing');

  // routes exist and the bell opens the inbox
  const nav = fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8');
  for (const r of ['AssignTask', 'MyTimesheet', 'Notifications']) assert.match(nav, new RegExp(`<Stack.Screen name="${r}"`));
  assert.match(fs.readFileSync(src('components/home/HomeDashboard.tsx'), 'utf8'), /onNavigate\('Notifications'\)/);
  assert.match(fs.readFileSync(src('screens/ProfileScreen.tsx'), 'utf8'), /title="Ngày công của tôi"[^\n]*go\('MyTimesheet'\)/);

  // ---------- Điểm làm việc (5) ----------
  const P = require(src('utils/places.ts'));
  const Hint = require(src('components/tracking/PlaceHint.tsx'));
  const places = [
    { id: 'vp', name: 'Văn phòng Rạch Giá', centerLat: 10.0125, centerLng: 105.0809, radius: 150, polygon: null },
    { id: 'kho', name: 'Kho Châu Thành', centerLat: null, centerLng: null, radius: null, polygon: [[105.10, 10.00], [105.12, 10.00], [105.12, 10.02], [105.10, 10.02], [105.10, 10.00]] },
  ];
  assert.equal(P.placeAt(10.0126, 105.0810, places).at.id, 'vp', 'inside the circle');
  assert.equal(P.placeAt(10.01, 105.11, places).at.id, 'kho', 'inside the polygon (GeoJSON lng,lat order)');
  const out = P.placeAt(10.0125, 105.0909, places);
  assert.equal(out.at, null);
  assert.equal(out.nearest.place.id, 'vp');
  assert.ok(Math.abs(out.nearest.meters - 945) < 40, 'distance to the circle edge, about 1 km minus 150 m');
  assert.deepEqual(P.placeLine(P.placeAt(10.0126, 105.081, places), 12), { text: 'Đang ở Văn phòng Rạch Giá', tone: 'ok' });
  assert.match(P.placeLine(out, 250).text, /^Ngoài điểm làm việc · gần nhất Văn phòng Rạch Giá, 9\d0 m · GPS sai số ~250 m$/);
  assert.equal(P.distanceText(1234), '1,2 km');
  assert.equal(P.placeLine(P.placeAt(10, 105, []), 5), null, 'no places configured: say nothing');
  assert.equal(render(h(Hint.PlaceHintView, { places, location: null })), '', 'no position (GPS not allowed): nothing');
  assert.match(render(h(Hint.PlaceHintView, { places, location: { latitude: 10.0126, longitude: 105.081, accuracy: 8 } })), /Đang ở Văn phòng Rạch Giá/);
  assert.equal(fs.readFileSync(src('screens/TrackingScreen.tsx'), 'utf8').includes('<PlaceHint location={gpsAllowed ? currentLocation : null} />'), true, 'only while GPS may be read');

  // ---------- Ai chưa gửi báo cáo (6) ----------
  const Rep = require(src('screens/ReportScreen.tsx'));
  const emps = [
    { id: 'me', fullName: 'Tôi', shift: { startTime: '2026-11-04T00:30:00Z' } },
    { id: 'a', fullName: 'Trần Bình', shift: { startTime: '2026-11-04T00:45:00Z' } },
    { id: 'b', fullName: 'An Khang', shift: { startTime: '2026-11-04T01:10:00Z' } },
    { id: 'c', fullName: 'Chưa vào', shift: { startTime: null } },
    { id: 'd', fullName: 'Hôm qua', shift: { startTime: '2026-11-03T01:00:00Z' } },
  ];
  const reps = [{ userId: 'a', date: '2026-11-04T00:00:00.000Z' }, { userId: 'b', date: '2026-11-03T00:00:00.000Z' }];
  assert.deepEqual(Rep.missingReports(emps, reps, '2026-11-04', 'me'), [{ id: 'b', name: 'An Khang', since: '08:10' }]);

  // ---------- Kế toán (8; the "Kế toán nhanh" page became the Kế toán hub in Giai đoạn 3) ----------
  const F = require(src('api/finance.ts'));
  const Fin = require(src('screens/FinanceScreen.tsx'));
  assert.equal(F.vnd(248350000), '248.350.000 ₫');
  assert.equal(F.vnd('7000000', false), '7.000.000');
  assert.equal(F.signedVnd(500000), '+500.000');
  assert.equal(F.signedVnd(-120000), '−120.000');
  assert.equal(F.monthKey(NOW), '2026-11');
  assert.deepEqual(F.cashTotals([{ direction: 'IN', method: 'BANK', amount: '80000000' }, { direction: 'IN', method: 'CASH', amount: '6200000' }, { direction: 'OUT', method: 'BANK', amount: '61480000' }]), { in: 86200000, out: 61480000 });
  assert.match(F.rejectError(' abc '), /ít nhất 5 ký tự/);
  assert.equal(F.rejectError('Chưa có biên bản'), null);
  const adj = { id: 'a1', status: 'PENDING', reason: 'Bổ sung thưởng quý', requestedById: 'acct', originalNetSalary: 6500000, deltaNetSalary: 500000, proposedNetSalary: 7000000, createdAt: '2026-11-04T02:12:00Z', employeeName: 'Nguyễn Thu Chi', periodName: 'Tháng 10/2026', requesterName: 'Hà' };
  assert.equal(F.canDecide(adj, { id: 'owner', role: 'SUPER_ADMIN' }), true);
  assert.equal(F.canDecide(adj, { id: 'acct', role: 'SUPER_ADMIN' }), false, 'never your own request');
  assert.equal(F.canDecide(adj, { id: 'x', role: 'ACCOUNTANT' }), false, 'accountants do not decide');
  const owner = render(h(Fin.AdjustmentCard, { a: adj, me: { id: 'owner', role: 'SUPER_ADMIN' }, onDone() {} }));
  assert.match(owner, /Nguyễn Thu Chi · Tháng 10\/2026/);
  assert.match(owner, /\+500\.000/);
  assert.match(owner, /Thực nhận 6\.500\.000 → 7\.000\.000 · Hà lập lúc 09:12/);
  assert.match(owner, /aria-label="Duyệt điều chỉnh của Nguyễn Thu Chi"/);
  assert.match(owner, /aria-label="Từ chối điều chỉnh của Nguyễn Thu Chi"/);
  const self = render(h(Fin.AdjustmentCard, { a: adj, me: { id: 'acct', role: 'SUPER_ADMIN' }, onDone() {} }));
  assert.doesNotMatch(self, /aria-label="Duyệt/);
  assert.match(self, /không tự duyệt được/);
  assert.match(render(h(Fin.AdjustmentCard, { a: adj, me: { id: 'acct', role: 'ACCOUNTANT' }, onDone() {} })), /Chờ chủ công ty duyệt/);
  const tiles2 = render(h(Fin.MonthTiles, { cash: [{ direction: 'IN', method: 'BANK', amount: '86200000' }], open: { review: 3, adjustments: 1, payment: 2, advanceBalance: '0', overdue: 2, receivable: '34000000', payable: '12750000' } }));
  for (const t of ['Thu tháng này: 86.200.000', 'Chi tháng này: 0', 'Còn phải thu: 34.000.000', 'Còn phải trả · 2 quá hạn: 12.750.000']) assert.match(tiles2, new RegExp(`aria-label="${t} đồng"`));
  const groups = render(h(Fin.TaskGroups, { groups: [{ id: 'REVIEW', title: 'Hồ sơ chờ duyệt', hint: '', owner: '', total: 3, items: [{ id: 'e', title: 'Mua vật tư kho', amount: '4200000', action: { label: 'Xem', target: { type: 'ENTRY', id: 'e' } } }] }] }));
  assert.match(groups, /Mua vật tư kho/);
  assert.match(groups, /4\.200\.000 đ/);
  assert.match(groups, /aria-label="Xem hồ sơ: Mua vật tư kho, 4\.200\.000 đ"/, 'one button per job');
  assert.match(groups, /Còn 2 việc cùng loại/);
  assert.match(render(h(Fin.TaskGroups, { groups: [] })), /Không có việc kế toán nào đang chờ/);
  http.calls = []; http.handler = async () => ({ data: { data: { id: 'a1', status: 'REJECTED' } } });
  await F.decideAdjustment('a1', 'reject', 'Chưa có biên bản');
  assert.match(http.calls[0].url, /\/api\/v1\/admin\/payroll\/adjustments\/a1\/reject$/);
  assert.deepEqual(http.calls[0].body, { note: 'Chưa có biên bản' });
  await F.decideAdjustment('a1', 'approve');
  assert.deepEqual(http.calls[1].body, {});
  assert.match(fs.readFileSync(src('screens/ProfileScreen.tsx'), 'utf8'), /\['ACCOUNTANT', 'SUPER_ADMIN'\]\.includes\(role\) \? <Row icon=\{Landmark\} title="Kế toán"/);
  assert.match(fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8'), /<Stack.Screen name="Finance"/);

  // ---------- Bản đồ, điểm cần đến, khóa vân tay (APK 1.0.6) ----------
  const LH = require(src('utils/leafletHtml.ts'));
  const BS = String.fromCharCode(92);
  const esc = LH.safeJson({ n: '</script><b>' });
  assert.equal(esc.includes('<'), false, 'no raw < reaches the page');
  assert.equal(esc.includes(BS + 'u003c'), true);
  assert.equal(JSON.parse(esc).n, '</script><b>', 'still the same text once parsed');
  const html = LH.buildMapHtml({ markers: [{ id: 'a', lat: 10.01, lng: 105.08, label: 'Duy', color: '#0F6B45' }], places: [] });
  assert.match(html, /unpkg\.com\/leaflet@1\.9\.4\/dist\/leaflet\.js/);
  assert.match(html, /tile\.openstreetmap\.org/);
  assert.match(html, /World_Imagery/, 'same satellite layer as the web');
  assert.deepEqual(LH.initialView({ markers: [{ id: 'a', lat: 10, lng: 105, label: '', color: '' }, { id: 'b', lat: 10.1, lng: 105.1, label: '', color: '' }] }).fit.length, 2);
  assert.deepEqual(LH.initialView({}), { lat: LH.DEFAULT_CENTER.lat, lng: LH.DEFAULT_CENTER.lng, zoom: 15, fit: [] });
  assert.deepEqual(LH.parseMapMessage('{"type":"open","id":"x"}'), { type: 'open', id: 'x' });
  assert.deepEqual(LH.parseMapMessage('{"type":"pick","lat":10.5,"lng":105.2}'), { type: 'pick', lat: 10.5, lng: 105.2 });
  assert.equal(LH.parseMapMessage('{"type":"pick","lat":200,"lng":0}'), null);
  assert.equal(LH.parseMapMessage('not json'), null);
  assert.equal(LH.directionsUrl(10.5, 105.2), 'https://www.google.com/maps/dir/?api=1&destination=10.5,105.2');

  const TM = require(src('screens/TeamMapScreen.tsx'));
  const live = { id: 'l', fullName: 'Lê Thanh Duy', trackingStatus: 'LIVE', shift: { status: 'ACTIVE', startTime: '2026-11-04T00:40:00Z' }, lastLocation: { latitude: 10.01, longitude: 105.08 }, lastSeen: '2026-11-04T03:00:00Z' };
  const paused = { ...live, id: 'p', trackingStatus: 'PRIVACY_PAUSED' };
  const noLoc = { ...live, id: 'n', lastLocation: null };
  const mk = TM.teamMarkers([live, paused, noLoc]);
  assert.deepEqual(mk.map(m => m.id), ['l'], 'privacy-paused and position-less people are never drawn');
  assert.equal(mk[0].label, 'Duy');
  assert.match(mk[0].sub, /Trực tuyến · 10:00/);

  const AS = require(src('screens/AssignTaskScreen.tsx'));
  assert.deepEqual(AS.placePoint({ id: 'v', name: 'Văn phòng', centerLat: 10, centerLng: 105, radius: 100, polygon: null }), { name: 'Văn phòng', latitude: 10, longitude: 105 });
  assert.deepEqual(AS.placePoint({ id: 'k', name: 'Kho', centerLat: null, centerLng: null, radius: null, polygon: [[105, 10], [106, 10], [106, 11], [105, 11]] }), { name: 'Kho', latitude: 10.5, longitude: 105.5 });
  const p1 = { name: 'A', latitude: 10, longitude: 105 };
  assert.equal(AS.addPoint([p1], { ...p1 }).length, 1, 'no duplicates');
  assert.equal(AS.addPoint(Array.from({ length: 10 }, (_, i) => ({ name: `P${i}`, latitude: i, longitude: i })), p1).length, 10, 'max 10');
  http.calls = []; http.handler = async () => ({ data: { data: [] } });
  await T.createTasks({ name: 'Đi đại lý', assigneeIds: ['a'], dueAt: null, requirePhoto: false, points: [p1] });
  assert.deepEqual(http.calls[0].body.points, [p1]);

  const Lock = require(src('components/AppLock.tsx'));
  assert.equal(Lock.shouldRelock(true, 1000, 1000 + Lock.RELOCK_AFTER), true);
  assert.equal(Lock.shouldRelock(true, 1000, 1000 + Lock.RELOCK_AFTER - 1), false, 'short trips (camera, a call) do not lock');
  assert.equal(Lock.shouldRelock(false, 1000, 1e12), false, 'off by default');
  assert.equal(Lock.shouldRelock(true, null, 1e12), false);
  assert.deepEqual(await Lock.lockAvailable(), { ok: true, label: 'vân tay' });
  assert.match(fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8'), /<AppLockGate><TabNavigator \/><\/AppLockGate>/, 'GPS/sync bridges stay outside the lock');
  for (const r of ['TeamMap', 'MapPick']) assert.match(fs.readFileSync(src('navigation/AppNavigator.tsx'), 'utf8'), new RegExp(`<Stack.Screen name="${r}"`));
  const cfg = fs.readFileSync(path.join(__dirname, '../app.config.js'), 'utf8');
  assert.match(cfg, /version: "1\.0\.8"/);
  assert.match(cfg, /versionCode: 14/, "B240d: the 1.0.8 APK (runtime 1.0.8) carries kiểu C and the y2 icon; 1.0.7 phones got kiểu C as an update first");
  assert.match(cfg, /color: "#2337D6"/, "notification accent is the cobalt of the app mark (d3f74ae3)");
  assert.doesNotMatch(cfg, /FF986A|0E1119/, "no orange or old dark brand colours left in the app config");
  assert.match(cfg, /expo-local-authentication/);

  console.log('PASS mobile-assign-inbox: giao việc, báo xong, ngày công, hộp thông báo');
})().catch(e => { console.error(e); process.exit(1); });
