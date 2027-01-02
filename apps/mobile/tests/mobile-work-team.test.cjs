// Mảng 03 (Công việc, nghỉ phép + duyệt, báo cáo ngày, Đội, danh bạ): queue rejection handling with a
// real SQLite (node:sqlite), leave-decision payloads, VN dates, team status labels, directory shape —
// rendered with react-native-web, without Expo, GPS, storage or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');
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

// --- Controllable fakes
const store = new Map();
const AsyncStorage = { getItem: async k => (store.has(k) ? store.get(k) : null), setItem: async (k, v) => { store.set(k, String(v)); }, removeItem: async k => { store.delete(k); } };
const net = { connected: true };
const http = { calls: [], handler: async () => ({ data: {} }) };
const call = method => async (url, ...rest) => { http.calls.push({ method, url, body: method === 'get' ? undefined : rest[0], config: method === 'get' ? rest[0] : rest[1] }); return http.handler(method, url, rest); };
const axios = { get: call('get'), put: call('put'), post: call('post') };
let sqlite;
const fakeSqlite = { openDatabaseAsync: async () => {
  sqlite = new DatabaseSync(':memory:');
  return { execAsync: async s => sqlite.exec(s), getAllAsync: async (s, ...a) => sqlite.prepare(s).all(...a), runAsync: async (s, ...a) => sqlite.prepare(s).run(...a) };
} };
const anim = { duration() { return anim; }, delay() { return anim; } };

Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g') }; }
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-image-picker') return { requestCameraPermissionsAsync: async () => ({ granted: true }), launchCameraAsync: async () => ({ canceled: true }) };
  if (id === 'expo-sqlite') return fakeSqlite;
  if (id === 'axios') return { __esModule: true, default: axios };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: net.connected }) } };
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
const Q = require(src('services/TaskQueue.ts'));
const Tasks = require(src('screens/TasksScreen.tsx'));
const TaskDetail = require(src('screens/TaskDetailScreen.tsx')).default;
const Leave = require(src('screens/LeaveScreen.tsx'));
const Report = require(src('screens/ReportScreen.tsx'));
const Team = require(src('screens/ManagerDashboardScreen.tsx'));
const Staff = require(src('screens/StaffScreen.tsx'));
const DP = require(src('components/DatePickerModal.tsx'));
const nav = { navigate() {}, goBack() {} };

(async () => {
  // ================= MW-024 / MW-095: refused task updates are recorded, not silently dropped =================
  const err = (status, error) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data: error ? { error } : {} } });
  const rows = () => sqlite.prepare('SELECT userId, type, targetId, status FROM task_updates ORDER BY id').all().map(r => ({ ...r }));
  await Q.initTaskQueue();
  sqlite.exec('DELETE FROM task_updates');
  await Q.queueTaskUpdate('TASK', 't1', 'COMPLETED', 'u1');
  await Q.queueTaskUpdate('POINT', 'p1', 'COMPLETED', 'u1');
  await Q.queueTaskUpdate('TASK', 't9', 'IN_PROGRESS', null); // legacy NULL owner: never sent (MW-027)
  http.calls = [];
  http.handler = async (m, url) => { if (url.endsWith('/tasks/t1/status')) throw err(403, 'Forbidden'); return { data: {} }; };
  await Q.syncTaskUpdates('u1');
  assert.deepEqual(http.calls.map(c => [c.method, c.url.replace(/^.*\/api\/v1/, ''), c.body]), [
    ['put', '/tasks/t1/status', { status: 'COMPLETED' }],
    ['put', '/tasks/points/p1/status', { status: 'COMPLETED' }],
  ], 'FIFO continues past a refused item; API and payload unchanged');
  assert.deepEqual(rows(), [{ userId: null, type: 'TASK', targetId: 't9', status: 'IN_PROGRESS' }], 'refused + sent items leave the queue; NULL-owner item stays');
  let rejected = await Q.getRejectedTaskUpdates('u1');
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].httpStatus, 403);
  assert.equal(rejected[0].reason, 'Nhiệm vụ không còn được giao cho bạn');
  assert.equal(rejected[0].serverMessage, 'Forbidden');
  assert.equal(rejected[0].type, 'TASK');
  assert.equal(rejected[0].targetId, 't1');
  assert.equal(rejected[0].status, 'COMPLETED');
  assert.ok(rejected[0].timestamp && rejected[0].rejectedAt, 'keeps when it was pressed and when it was refused');
  assert.deepEqual(await Q.getRejectedTaskUpdates('u2'), [], 'rejected list is per user');

  for (const [code, reason] of [[400, 'Dữ liệu không hợp lệ'], [404, 'Nhiệm vụ hoặc điểm đến không còn trên máy chủ'], [409, 'Trạng thái đã được đổi trên máy chủ']]) {
    await Q.queueTaskUpdate('TASK', `t${code}`, 'IN_PROGRESS', 'u1');
    http.handler = async () => { throw err(code); };
    await Q.syncTaskUpdates('u1');
    const last = (await Q.getRejectedTaskUpdates('u1')).at(-1);
    assert.equal(last.httpStatus, code);
    assert.equal(last.reason, reason);
  }
  // Network / 5xx / 401 stay queued and stop the run (behaviour unchanged).
  for (const failure of [err(500), err(401), Object.assign(new Error('Network Error'), {})]) {
    sqlite.exec("DELETE FROM task_updates WHERE userId = 'u1'");
    await Q.queueTaskUpdate('TASK', 'tA', 'COMPLETED', 'u1');
    await Q.queueTaskUpdate('TASK', 'tB', 'COMPLETED', 'u1');
    const before = (await Q.getRejectedTaskUpdates('u1')).length;
    http.calls = [];
    http.handler = async () => { throw failure; };
    await Q.syncTaskUpdates('u1');
    assert.equal(http.calls.length, 1, 'stops at the first transient failure');
    assert.deepEqual((await Q.listPendingTaskUpdates('u1')).map(u => u.targetId), ['tA', 'tB'], 'transient failures keep both items');
    assert.equal((await Q.getRejectedTaskUpdates('u1')).length, before, 'transient failures are not "refused"');
  }
  sqlite.exec("DELETE FROM task_updates WHERE userId = 'u1'");
  // Retry puts it back in the queue and sends it; dismiss forgets it.
  rejected = await Q.getRejectedTaskUpdates('u1');
  http.calls = [];
  http.handler = async () => ({ data: {} });
  await Q.retryRejectedTaskUpdate('u1', rejected[0].id);
  assert.deepEqual(http.calls.map(c => [c.url.replace(/^.*\/api\/v1/, ''), c.body]), [['/tasks/t1/status', { status: 'COMPLETED' }]]);
  assert.deepEqual(await Q.listPendingTaskUpdates('u1'), []);
  assert.ok(!(await Q.getRejectedTaskUpdates('u1')).some(r => r.id === rejected[0].id));
  const remaining = await Q.getRejectedTaskUpdates('u1');
  await Q.dismissRejectedTaskUpdate('u1', remaining[0].id);
  assert.equal((await Q.getRejectedTaskUpdates('u1')).length, remaining.length - 1);
  assert.deepEqual((await Q.listPendingTaskUpdates(null)), [], 'pending list is per owner');

  // ================= MW-007 / MW-008: network then cache, now telling where the list came from =================
  store.clear();
  http.handler = async () => ({ data: [{ id: 't1', name: 'A', description: null, status: 'PENDING', points: [], createdAt: '2026-11-02T03:00:00Z' }] });
  let load = await Q.loadTasks('u1');
  assert.equal(load.fromCache, false);
  assert.equal(load.tasks.length, 1);
  assert.ok(store.has('@tasks_cache_u1'), 'cache key unchanged');
  http.handler = async () => { throw err(500); };
  load = await Q.loadTasks('u1');
  assert.equal(load.fromCache, true, 'API failure falls back to cache');
  assert.equal(load.tasks.length, 1);
  assert.ok(load.error);
  assert.deepEqual(await Q.fetchTasks('u1'), load.tasks, 'fetchTasks keeps its old contract');
  net.connected = false;
  load = await Q.loadTasks('nobody');
  assert.deepEqual([load.tasks, load.fromCache, load.offline], [[], false, true], 'offline without cache is not "empty"');
  net.connected = true;

  // ================= NV1 (B258): Kế toán takes no tasks (B240f: no Việc tab), so the app does not ask the server =================
  const sent = http.calls.length;
  http.handler = async () => { throw err(403, 'Forbidden: Outside of allowed scope or missing permission'); };
  store.set('user', JSON.stringify({ id: 'k1', role: 'ACCOUNTANT' }));
  load = await Q.loadTasks('k1');
  assert.deepEqual([load.tasks, load.fromCache, load.offline, load.error], [[], false, false, undefined], 'the accountant: no tasks, no error, no cached list');
  assert.equal(http.calls.slice(sent).filter(c => /\/api\/v1\/tasks\//.test(c.url)).length, 0, 'GET /tasks/<id> always answered 403 for the accountant');
  http.handler = async () => ({ data: [] });
  store.set('user', JSON.stringify({ id: 'o1', role: 'SUPER_ADMIN' }));
  await Q.loadTasks('o1');
  assert.equal(http.calls.slice(sent).filter(c => /\/api\/v1\/tasks\/o1$/.test(c.url)).length, 1, 'the owner (also kế toán) still reads their tasks');
  store.delete('user');
  const G = require(src('navigation/roleGroups.ts'));
  assert.deepEqual(['ACCOUNTANT', 'accountant', 'SUPER_ADMIN', 'MANAGER', 'OFFICE', 'USER', null].map(G.takesTasks), [false, false, true, true, true, true, true]);
  assert.match(fs.readFileSync(src('screens/AssignTaskScreen.tsx'), 'utf8'), /Kế toán không nhận việc trên app/, 'the assign form says why the accountant is not in the list');
  assert.doesNotMatch(fs.readFileSync(src('screens/ProfileScreen.tsx'), 'utf8'), /go\('TasksTab'\)/, 'Tôi has no Công việc row for the accountant');

  // ================= Task presentation =================
  const task = { id: 't1', name: 'Khảo sát tuyến', description: 'Mô tả', status: 'PENDING', createdAt: '2026-11-02T03:00:00Z',
    points: [{ id: 'p1', name: 'Điểm A', latitude: 10.1234567, longitude: 106.7, order: 1, status: 'PENDING' }, { id: 'p2', name: 'Điểm B', latitude: null, longitude: null, order: 2, status: 'COMPLETED' }] };
  const overlaid = Tasks.applyPendingUpdates([task], [{ type: 'TASK', targetId: 't1', status: 'IN_PROGRESS', timestamp: '' }, { type: 'POINT', targetId: 'p1', status: 'COMPLETED', timestamp: '' }]);
  assert.equal(overlaid[0].status, 'IN_PROGRESS', 'queued update is not rolled back by a reload');
  assert.deepEqual(overlaid[0].points.map(p => p.status), ['COMPLETED', 'COMPLETED']);
  assert.equal(task.status, 'PENDING', 'overlay does not mutate the cache copy');
  const many = [{ ...task, id: 'a', status: 'PENDING' }, { ...task, id: 'b', status: 'IN_PROGRESS' }, { ...task, id: 'c', status: 'COMPLETED' }, { ...task, id: 'd', status: 'WHATEVER' }];
  assert.deepEqual(Tasks.filterTasks(many, 'PENDING').map(t => t.id), ['a', 'd']);
  assert.deepEqual(Tasks.filterTasks(many, 'IN_PROGRESS').map(t => t.id), ['b']);
  assert.equal(Tasks.filterTasks(many, 'ALL').length, 4);
  assert.equal(Tasks.taskStatus('IN_PROGRESS').label, 'Đang thực hiện', 'one label in list and detail');
  assert.equal(Tasks.updateActionLabel({ type: 'TASK', status: 'COMPLETED' }), 'Hoàn thành việc');
  assert.equal(Tasks.updateActionLabel({ type: 'POINT', status: 'COMPLETED' }), 'Đánh dấu đã đến');
  // B270-2: the list's first plate is the open task with the earliest deadline, else the first open one; a done task never leads
  assert.equal(Tasks.leadTask([{ ...task, id: 'a' }, { ...task, id: 'b', dueAt: '2026-11-04T15:00:00+07:00' }, { ...task, id: 'c', dueAt: '2026-11-04T08:00:00+07:00' }, { ...task, id: 'd', status: 'COMPLETED', dueAt: '2026-11-01T08:00:00+07:00' }]).id, 'c');
  assert.equal(Tasks.leadTask([{ ...task, id: 'c', status: 'COMPLETED' }, { ...task, id: 'a' }]).id, 'a');
  assert.equal(Tasks.leadTask([{ ...task, id: 'c', status: 'COMPLETED' }]), null);
  const card = render(h(Tasks.TaskCard, { task: overlaid[0], pending: true, rejected: true, onPress() {} }));
  assert.match(card, /Đang thực hiện/);
  assert.match(card, /2\/2 điểm hẹn/);
  assert.match(card, /Tạo 02\/11\/2026/);
  assert.match(card, />Chờ đồng bộ</);
  assert.match(card, />Bị từ chối</);
  assert.match(card, /aria-label="Nhiệm vụ: Khảo sát tuyến, Đang thực hiện, 2\/2 điểm hẹn, chờ đồng bộ, bị từ chối"/);
  const rej = render(h(Tasks.RejectedUpdateCard, { item: { id: 'x', type: 'TASK', targetId: 't1', status: 'COMPLETED', timestamp: '2026-11-03T01:47:00Z', rejectedAt: '2026-11-03T02:40:00Z', httpStatus: 403, reason: 'Nhiệm vụ không còn được giao cho bạn' }, taskName: 'Khảo sát tuyến', onRetry() {}, onDismiss() {} }));
  assert.match(rej, /role="alert"/);
  assert.match(rej, /Máy chủ từ chối &quot;Hoàn thành việc&quot; · Khảo sát tuyến/);
  assert.match(rej, /Máy chủ trả 403 · Nhiệm vụ không còn được giao cho bạn/);
  assert.match(rej, /08:47/, 'pressed-at time in VN time');
  assert.match(rej, />Thử lại</);
  assert.match(rej, />Bỏ</);
  assert.match(rej, /gỡ khỏi hàng đợi/);
  const tasksScreen = render(h(Tasks.default, { navigation: nav }));
  assert.match(tasksScreen, /Đang tải nhiệm vụ…/, 'first paint is a loading state, not "Chưa có nhiệm vụ"');
  assert.doesNotMatch(tasksScreen, /Chưa có nhiệm vụ/);
  assert.match(tasksScreen, /aria-label="Làm mới danh sách nhiệm vụ"/);
  const detail = render(h(TaskDetail, { route: { params: { task, userId: 'u1' } }, navigation: nav }));
  assert.match(detail, /Chi tiết công việc/);
  assert.match(detail, /aria-label="Bắt đầu làm nhiệm vụ"/);
  assert.match(detail, /aria-label="Đánh dấu đã đến điểm Điểm A"/);
  assert.doesNotMatch(detail, /aria-label="Đánh dấu đã đến điểm Điểm B"/, 'reached point has no button');
  assert.match(detail, /10\.12346, 106\.70000/);
  assert.match(detail, /—, —/, 'a point without coordinates does not crash');
  assert.match(detail, /Các điểm cần đến \(2\)/);
  const doneDetail = render(h(TaskDetail, { route: { params: { task: { ...task, status: 'COMPLETED', points: [] }, userId: 'u1' } }, navigation: nav }));
  // B240f (UI_GON on for every role): a done task drops the technical line and the empty "Các điểm cần đến" section
  assert.match(doneDetail, /Nhiệm vụ đã hoàn thành/);
  assert.doesNotMatch(doneDetail, /Không có thao tác lùi trạng thái|Nhiệm vụ này không có điểm cần đến/);
  assert.doesNotMatch(doneDetail, /Bắt đầu làm nhiệm vụ|Hoàn thành nhiệm vụ/);
  assert.match(render(h(TaskDetail, { route: { params: { task: { ...task, status: 'IN_PROGRESS' } } }, navigation: nav })), /aria-label="Hoàn thành nhiệm vụ"/);

  // ================= Leave: own list, approval queue, payloads (MW-041…051) =================
  const leaves = [
    { id: 'l1', userId: 'me', status: 'PENDING', type: 'ANNUAL', startDate: '2026-11-05T00:00:00.000Z', endDate: '2026-11-06T00:00:00.000Z', reason: 'Việc nhà' },
    { id: 'l2', userId: 'a', status: 'PENDING', type: 'SICK', startDate: '2026-11-07T00:00:00.000Z', endDate: '2026-11-07T00:00:00.000Z', reason: 'Ốm', user: { fullName: 'Nguyễn A', employeeCode: 'NV01' }, createdAt: '2026-11-03T01:05:00Z' },
    { id: 'l3', userId: 'b', status: 'APPROVED', type: 'UNPAID', startDate: '2026-11-01T00:00:00.000Z', endDate: '2026-11-01T00:00:00.000Z', reason: 'x' },
    { id: 'l4', userId: 'me', status: 'REJECTED', type: 'OTHER', startDate: '2026-10-01T00:00:00.000Z', endDate: '2026-10-02T00:00:00.000Z', reason: 'y', rejectReason: 'Thiếu người' },
  ];
  assert.deepEqual(Leave.myLeaves(leaves, 'me').map(l => l.id), ['l1', 'l4'], '"Đơn của tôi" never lists other people (MW-051)');
  assert.deepEqual(Leave.approvalQueue(leaves, 'me').map(l => l.id), ['l2'], 'queue: others, PENDING only, never self');
  assert.deepEqual(Leave.approvalQueue(leaves, null), [], 'unknown viewer gets no queue');
  for (const r of ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT', 'manager']) assert.ok(Leave.isApproverRole(r), r);
  for (const r of ['USER', 'EMPLOYEE', 'ACCOUNTANT', 'STAFF', null]) assert.ok(!Leave.isApproverRole(r), String(r));
  http.calls = [];
  http.handler = async (m, url) => (url.endsWith('/bulk-decision') ? { data: { data: { successIds: ['l2'], errors: [{ id: 'l1', reason: 'Không thể duyệt hoặc từ chối đơn xin phép của chính mình' }] } } } : { data: { data: {} } });
  assert.deepEqual(await Leave.submitLeaveDecision({ status: 'APPROVED', ids: ['l2'], bulk: false }, ''), { successIds: ['l2'], errors: [] });
  await Leave.submitLeaveDecision({ status: 'REJECTED', ids: ['l2'], bulk: false }, 'Thiếu người');
  const bulk = await Leave.submitLeaveDecision({ status: 'REJECTED', ids: ['l2', 'l1'], bulk: true }, 'Trùng lịch');
  await Leave.submitLeaveDecision({ status: 'APPROVED', ids: ['l2'], bulk: true }, '');
  assert.deepEqual(http.calls.map(c => [c.method, c.url.replace(/^.*\/api\/v1/, ''), JSON.parse(JSON.stringify(c.body))]), [
    ['put', '/leaves/l2/status', { status: 'APPROVED' }],
    ['put', '/leaves/l2/status', { status: 'REJECTED', rejectReason: 'Thiếu người' }],
    ['post', '/leaves/bulk-decision', { ids: ['l2', 'l1'], status: 'REJECTED', rejectReason: 'Trùng lịch' }],
    ['post', '/leaves/bulk-decision', { ids: ['l2'], status: 'APPROVED' }],
  ], 'same endpoints and payloads as web-admin /leaves');
  assert.ok(http.calls.every(c => c.config.headers.Authorization === 'Bearer tok'));
  assert.deepEqual(bulk.errors.map(e => e.id), ['l1']);
  assert.deepEqual(Leave.bulkResultMessage('APPROVED', 2, ['a', 'b'], []), { message: 'Đã duyệt thành công 2 đơn', type: 'success' });
  assert.equal(Leave.bulkResultMessage('REJECTED', 2, [], [{ id: 'x', reason: 'R' }, { id: 'y', reason: 'S' }]).type, 'danger');
  assert.match(Leave.bulkResultMessage('APPROVED', 3, ['a'], [{ id: 'b', reason: 'Không thể duyệt hoặc từ chối đơn xin phép của chính mình' }]).message, /1\/3 đơn.*chính mình/);
  assert.equal(Leave.BULK_LIMIT, 50);
  const own = render(h(Leave.LeaveCard, { item: leaves[0], onCancel() {} }));
  assert.match(own, /Nghỉ</);
  assert.match(own, /Từ 05\/11\/2026 — Đến 06\/11\/2026/, 'dd/mm/yyyy, not a cut ISO string');
  assert.match(own, /aria-label="Hủy đơn xin nghỉ phép"/);
  // B270-2: a request is one entry of a line of days, led by its first day and how many days it covers, the state in words
  assert.match(own, />05\/11<[\s\S]*>2 ngày<[\s\S]*>Chờ duyệt</);
  assert.equal(Leave.leaveDays(leaves[0]), 2);
  assert.equal(Leave.leaveDays({ startDate: '2026-11-05', endDate: '2026-11-05' }), 1);
  assert.equal(Leave.leaveDays({ startDate: 'x', endDate: null }), 0, 'an unreadable date shows no count');
  const refused = render(h(Leave.LeaveCard, { item: leaves[3], onCancel() {} }));
  assert.match(refused, /Từ chối: Thiếu người/);
  assert.doesNotMatch(refused, /Hủy đơn xin nghỉ/, 'only PENDING can be cancelled');
  const ap = render(h(Leave.ApprovalCard, { item: leaves[1], selected: true, onToggle() {}, onApprove() {}, onReject() {} }));
  assert.match(ap, /Nguyễn A/);
  assert.match(ap, /Mã NV: NV01/);
  assert.match(ap, /role="checkbox"[^>]*aria-checked="true"|aria-checked="true"[^>]*role="checkbox"/);
  assert.match(ap, /aria-label="Duyệt đơn của Nguyễn A"/);
  assert.match(ap, /aria-label="Từ chối đơn của Nguyễn A"/);
  assert.match(ap, /Gửi 08:05/);
  const leaveScreen = render(h(Leave.default, { navigation: nav, route: { params: {} } }));
  assert.match(leaveScreen, /Nghỉ phép/);
  assert.match(leaveScreen, /aria-label="Tạo đơn xin nghỉ mới"/);
  assert.match(leaveScreen, /aria-label="Quay lại"/);
  assert.match(leaveScreen, /Đang tải đơn nghỉ…/);
  assert.doesNotMatch(leaveScreen, /Chưa có đơn xin phép/);
  const leaveSrc = fs.readFileSync(src('screens/LeaveScreen.tsx'), 'utf8');
  assert.doesNotMatch(leaveSrc, /Alert\.alert/, 'no repeating dialogs from the 20 s poll (MW-042)');
  assert.match(leaveSrc, /setInterval\([\s\S]*?20000\)/, 'polling every 20 s kept');

  // ================= Dates in Vietnam time; report not overwritten while typing (MW-054, MW-060) =================
  assert.equal(DP.vnDateKey('2026-11-03T16:59:00Z'), '2026-11-03');
  assert.equal(DP.vnDateKey('2026-11-03T17:00:00Z'), '2026-11-04', 'VN day starts at 17:00 UTC');
  assert.equal(DP.formatVnTime('2026-11-03T01:05:00Z', '2026-11-03T07:00:00Z'), '08:05');
  assert.equal(DP.formatVnTime('2026-11-02T10:31:00Z', '2026-11-03T07:00:00Z'), '17:31 02/11');
  assert.equal(DP.formatVnTime(null), 'Chưa có');
  assert.equal(DP.formatVnTime('not a date'), 'Chưa có');
  assert.equal(DP.formatVnWeekday('2026-11-03'), 'Thứ Ba, 03/11/2026');
  assert.equal(DP.formatDay('2026-11-05T00:00:00.000Z'), '05/11/2026');
  assert.equal(DP.formatVnDate('2026-11-02T18:00:00Z'), '03/11/2026');
  const reports = [
    { id: 'r1', userId: 'other', date: '2026-11-04T00:00:00.000Z', content: 'Của người khác' },
    { id: 'r2', userId: 'me', date: '2026-11-03T00:00:00.000Z', content: 'Hôm qua' },
    { id: 'r3', userId: 'me', date: '2026-11-04T00:00:00.000Z', content: 'Hôm nay' },
  ];
  const at0130VN = Date.parse('2026-11-03T18:30:00Z'); // 01:30 on 04/11 in Vietnam, still 03/11 in UTC
  assert.equal(Report.findTodayReport(reports, 'me', at0130VN).id, 'r3', 'today = VN day');
  assert.equal(Report.findTodayReport(reports.slice(0, 2), 'me', at0130VN), null, 'never another person\'s report');
  assert.equal(Report.findTodayReport(reports, null, at0130VN), null);
  assert.equal(Report.nextDraft('đang gõ dở', true, { content: 'bản server' }), 'đang gõ dở', 'poll never overwrites typing');
  assert.equal(Report.nextDraft('', false, { content: 'bản server' }), 'bản server', 'saved report fills an untouched box');
  assert.equal(Report.nextDraft('giữ', false, null), 'giữ');
  const reportScreen = render(h(Report.default, { navigation: nav }));
  assert.match(reportScreen, /Báo cáo hôm nay/);
  assert.match(reportScreen, new RegExp(`${DP.formatVnWeekday(DP.vnDateKey())} · giờ Việt Nam`));
  assert.match(reportScreen, />Chưa gửi</);
  assert.match(reportScreen, /Lưu báo cáo hôm nay/);
  assert.match(reportScreen, /aria-label="Nội dung báo cáo hôm nay"/);
  assert.match(reportScreen, /Đang tải báo cáo…/);
  assert.doesNotMatch(fs.readFileSync(src('screens/ReportScreen.tsx'), 'utf8'), /Alert\.alert|toISOString\(\)\.split/, 'no repeating dialogs, no UTC "today"');

  // ================= Đội: real status labels, privacy separate, VN check-in time (MW-073, 077, 078) =================
  const labels = {
    LIVE: 'Trực tuyến', RECENT: 'Vừa cập nhật', GPS_STALE_HEARTBEAT_RECENT: 'Thiết bị vẫn gửi tín hiệu', STALE: 'Tín hiệu cũ',
    NOT_TRACKING: 'Chưa có tín hiệu GPS', GPS_PENDING: 'Chờ điểm GPS mới', PRIVACY_PAUSED: 'Tạm dừng để bảo vệ riêng tư',
    AFTERNOON_PENDING: 'Chưa xác nhận làm việc', NOT_STARTED: 'Chưa bắt đầu ca',
  };
  for (const [status, label] of Object.entries(labels)) {
    assert.equal(Team.employeeStatusChip({ trackingStatus: status, trackingStatusLabel: '', isLocationStale: false }).label, label, `fallback label ${status}`);
    assert.equal(Team.employeeStatusChip({ trackingStatus: status, trackingStatusLabel: label, isLocationStale: false }).label, label, `server label ${status}`);
  }
  assert.deepEqual(Team.employeeStatusChip({ trackingStatus: 'OFFLINE', trackingStatusLabel: 'Đã kết thúc ca', isLocationStale: false }), { label: 'Đã kết thúc ca', tone: 'mute' });
  assert.equal(Team.employeeStatusChip({ trackingStatus: 'OFFLINE', trackingStatusLabel: 'Mất tín hiệu', isLocationStale: true }).tone, 'danger');
  for (const s of ['PRIVACY_PAUSED', 'AFTERNOON_PENDING', 'GPS_PENDING']) {
    assert.ok(Team.isPrivacyHidden({ trackingStatus: s }));
    assert.notEqual(Team.employeeStatusChip({ trackingStatus: s, trackingStatusLabel: '' }).label, 'Chưa bắt đầu ca', 'privacy is not "Chưa vào ca"');
  }
  assert.ok(!Team.isPrivacyHidden({ trackingStatus: 'NOT_STARTED' }));
  const emp = { id: 'e1', name: 'Lê B', username: 'leb', fullName: 'Lê B', department: 'Kho', team: 'Ca sáng', trackingStatus: 'PRIVACY_PAUSED', trackingStatusLabel: 'Tạm dừng để bảo vệ riêng tư', isLocationStale: false, secondsSinceLastGps: null, status: 'OFFLINE', checkinCountToday: 2, lastCheckinTime: '2026-11-03T01:05:00Z' };
  assert.deepEqual(Team.filterEmployees([emp], 'kho').length, 1);
  assert.deepEqual(Team.filterEmployees([emp], 'zzz').length, 0);
  // Hướng B: compact person rows inside collapsible groups.
  const onShift = { status: 'ACTIVE', startTime: '2026-11-04T00:40:00Z' };
  const row = render(h(Team.PersonRow, { emp: { ...emp, shift: onShift }, onPress() {} }));
  assert.match(row, /Lê B/);
  assert.match(row, /2 check-in/);
  assert.match(row, /Vị trí tạm ẩn/, 'in a shift but outside GPS hours');
  assert.match(row, /Kho • Ca sáng/);
  assert.doesNotMatch(row, /2026-11-03T01:05/, 'never the raw ISO string');
  assert.doesNotMatch(render(h(Team.PersonRow, { emp, onPress() {} })), /Vị trí tạm ẩn/, 'out of a shift: not "hidden" (after 17:30)');
  const closed = render(h(Team.TeamGroupRow, { section: 'working', people: [emp], open: false, onToggle() {}, onOpen() {} }));
  assert.match(closed, /aria-label="Đang làm, 1 người"/);
  assert.match(closed, /aria-expanded="false"/);
  assert.doesNotMatch(closed, /Lê B/, 'collapsed by default');
  assert.match(render(h(Team.TeamGroupRow, { section: 'ended', people: [emp], open: true, onToggle() {}, onOpen() {} })), /Đã về[\s\S]*Lê B/);
  // "N người cần gọi" with a Gọi button each, and the one-line summary.
  const calls = render(h(Team.NeedsCall, { items: [{ id: 'b', kind: 'lost', name: 'Trần Bình', text: 'Mất tín hiệu 42 phút', phone: '0912345678' }, { id: 'c', kind: 'late', name: 'Võ C', text: 'Quá 08:15 chưa vào ca', phone: null }], list: [{ ...emp, trackingStatus: 'LIVE', shift: onShift }, emp], onCall() {}, onOpen() {} }));
  assert.match(calls, /2 người cần gọi/);
  assert.match(calls, /aria-label="Gọi Trần Bình"/);
  assert.match(calls, /Chưa có số/, 'no phone: no call button');
  assert.match(calls, /1\/2 đang trong ca · 4 lượt check-in/);
  assert.match(render(h(Team.NeedsCall, { items: [], list: [emp], onCall() {}, onOpen() {} })), /Không có ai cần gọi/);
  const teamScreen = render(h(Team.default, { navigation: nav }));
  for (const text of ['Đội', 'Đơn nghỉ chờ duyệt', 'Nghỉ phép của tôi', 'Báo cáo ngày', 'Giám sát', 'Danh bạ']) assert.match(teamScreen, new RegExp(text));
  assert.match(teamScreen, /aria-label="Làm mới dữ liệu giám sát"/);
  assert.match(teamScreen, /role="tablist"/);
  assert.match(teamScreen, /GPS tạm ẩn trước 07:30, 11:30–13:00 và sau 17:30/);
  const teamSrc = fs.readFileSync(src('screens/ManagerDashboardScreen.tsx'), 'utf8');
  assert.match(teamSrc, /go\('LeaveScreen', \{ tab: 'approve' \}\)/, 'Đơn nghỉ chờ duyệt opens the approval queue');
  assert.match(teamSrc, /go\('LeaveScreen', \{ tab: 'mine' \}\)/);
  assert.match(teamSrc, /go\('ReportScreen'\)/);
  assert.match(fs.readFileSync(src('components/team/EmployeeDetail.tsx'), 'utf8'), /hidden \? <Text style=\{s\.hint\}>Đang tạm dừng để bảo vệ riêng tư nên lộ trình được ẩn/, 'route hidden while privacy-paused (ý 5)');
  assert.match(leaveSrc, /route\?\.params\?\.tab === 'approve'/, 'leave screen honours the tab param');

  // ================= Danh bạ: response shape and role labels (MW-082, 086, 087) =================
  const people = [{ id: 'p1', fullName: 'Trần C', employeeCode: 'nv02', phone: '0901', role: 'USER', rbacRole: { id: 'r', name: 'MANAGER' } }];
  assert.deepEqual(Staff.staffFromResponse(people), people, 'the API returns the array itself');
  assert.deepEqual(Staff.staffFromResponse({ data: people }), people);
  assert.deepEqual(Staff.staffFromResponse({ error: 'x' }), []);
  const role = p => Staff.staffRoleLabel(p);
  assert.equal(role(people[0]), 'Quản lý', 'rbacRole.name wins over legacy role');
  assert.equal(role({ role: 'USER', roleName: 'ADMIN' }), 'Quản trị viên', 'flattened roleName from /admin/employees');
  assert.equal(role({ role: 'USER', rbacRole: { name: 'EMPLOYEE' } }), 'Nhân viên');
  assert.equal(role({ role: 'SUPER_ADMIN' }), 'Chủ công ty');
  assert.equal(role({ role: 'IT' }), 'IT');
  assert.equal(role({ rbacRole: { name: 'ACCOUNTANT' } }), 'Kế toán');
  assert.equal(role({ role: 'manager' }), 'Quản lý', 'case-insensitive (the old code compared lowercase only)');
  assert.equal(role({}), 'Nhân viên');
  const list = [people[0], { id: 'p2', fullName: 'Phạm D', employeeCode: 'NV03', phone: '0912' }];
  assert.deepEqual(Staff.filterStaff(list, 'trần').map(p => p.id), ['p1']);
  assert.deepEqual(Staff.filterStaff(list, 'NV03').map(p => p.id), ['p2']);
  assert.deepEqual(Staff.filterStaff(list, '0912').map(p => p.id), ['p2']);
  assert.equal(Staff.filterStaff(list, '  ').length, 2);
  const staffCard = render(h(Staff.StaffCard, { item: people[0], onCall() {} }));
  assert.match(staffCard, /Trần C/);
  assert.match(staffCard, /Mã NV: NV02/);
  assert.match(staffCard, />Quản lý</);
  assert.match(staffCard, /aria-label="Gọi điện thoại cho Trần C"/);
  assert.match(render(h(Staff.StaffCard, { item: { id: 'x' }, onCall() {} })), /Chưa cập nhật[\s\S]*Chưa có mã[\s\S]*Không có SĐT/);
  const staffScreen = render(h(Staff.default, { navigation: nav }));
  assert.match(staffScreen, /Danh bạ nhân sự/);
  assert.match(staffScreen, /placeholder="Tìm theo tên, mã NV, SĐT..."/);
  assert.match(staffScreen, /Đang tải danh bạ…/);
  assert.doesNotMatch(staffScreen, /Không tìm thấy nhân viên/, 'loading is not "empty"');
  assert.doesNotMatch(fs.readFileSync(src('screens/StaffScreen.tsx'), 'utf8'), /response\.data\.data/);

  // ================= Date picker (MW-033…035) =================
  assert.equal(render(h(DP.default, { visible: false, onClose() {}, onSelect() {} })), '');
  const cal = render(h(DP.default, { visible: true, inline: true, label: 'Đến ngày', minDate: '2026-11-10', onClose() {}, onSelect() {} }));
  assert.match(cal, /Chọn ngày · Đến ngày/);
  assert.match(cal, /Tháng 11, 2026/);
  assert.match(cal, /aria-label="Tháng trước"/);
  assert.match(cal, /aria-label="Tháng sau"/);
  assert.match(cal, /aria-label="Ngày 9 tháng 11 năm 2026, không chọn được"/);
  assert.match(cal, /aria-label="Ngày 10 tháng 11 năm 2026"/);
  assert.doesNotMatch(cal, /aria-label="Ngày 10 tháng 11 năm 2026, không chọn được"/);
  assert.match(cal, /T2[\s\S]*CN/);

  // ================= Calm tokens only in the redesigned files =================
  for (const f of ['screens/TasksScreen.tsx', 'screens/TaskDetailScreen.tsx', 'screens/LeaveScreen.tsx', 'screens/ReportScreen.tsx', 'screens/ManagerDashboardScreen.tsx', 'screens/StaffScreen.tsx', 'components/DatePickerModal.tsx']) {
    const text = fs.readFileSync(src(f), 'utf8');
    assert.doesNotMatch(text, /['"]#[0-9a-fA-F]{3,8}['"]|rgba?\(/, `${f} uses theme tokens only`);
    assert.doesNotMatch(text, /LinearGradient|CUSTOM_TAB_BAR_HEIGHT/, `${f}: no gradients; tab-bar height from theme`);
  }

  console.log('PASS mobile-work-team: rejected task updates, leave approvals, VN dates, team statuses, directory');
})().catch(e => { console.error(e); process.exit(1); });
