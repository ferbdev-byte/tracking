import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mảng 05 (SYS) + gallery/help/login: logic thuần tách ra *Logic.ts và render thật (react-dom/server) với mock module
// như tests/calm-rail.test.ts. Kiểm cùng tiêu chí ma trận 05 / 01 (nhãn, aria, quy tắc vai trò, ngưỡng, định dạng).
console.log('=== CALM SYS: LOGIC + RENDER ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
let devAllowed = false;
let pathname = '/';
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: String(href), ...rest }, children) };
  if (id === 'next/navigation') return { usePathname: () => pathname, useRouter: () => ({ push() {} }) };
  if (id === 'next/image') return { __esModule: true, default: (p: any) => React.createElement('img', { src: p.src, alt: p.alt }) };
  if (id === 'next/dynamic') return { __esModule: true, default: () => () => React.createElement('div', { 'data-stub': 'globe' }) };
  if (id === 'gsap') return { __esModule: true, default: { fromTo() {}, to() {}, ticker: { add() {}, remove() {} }, quickTo: () => () => {}, context: () => ({ revert() {} }), timeline: () => ({ to() { return this; } }) } };
  if (id.endsWith('lib/auth')) return { getUserInfo: () => null, authFetch: async () => ({ ok: false }), canViewHelp: (r?: string) => r === 'SUPER_ADMIN' || r === 'IT', setToken() {} };
  if (id === '@/lib/reportReview') return { reportSearchText: (s: string) => s.toLowerCase() };
  if (id === '@/hooks/useSurfaceMotion') return { useSurfaceMotion: () => {} };
  if (id === '@/hooks/useVisibilityInterval') return { useVisibilityInterval: () => {} };
  if (id === '@/components/providers/ToastProvider') return { useToast: () => ({ showToast() {} }) };
  if (id === '@/components/providers/DeveloperAccessProvider' || id === './providers/DeveloperAccessProvider') return { useDeveloperAccess: () => devAllowed, useDeveloperChecked: () => true, devFetch: async () => ({ ok: false, status: 500, json: async () => ({}) }) };
  if (id.endsWith('fx/ScrambleText')) return { __esModule: true, default: ({ text }: any) => React.createElement('span', null, text) };
  if (id.endsWith('three/hooks/useGfxQuality')) return { useGfxQuality: () => ({ tier: 'off', isEnabled: false, isLow: false, isHigh: false }) };
  if (id.endsWith('three/hooks/useReducedMotion')) return { useReducedMotion: () => false };
  return originalRequire.apply(this, arguments as any);
};
const audit = require('../src/components/calm/sys/auditLogic');
const sessions = require('../src/components/calm/sys/sessionsLogic');
const health = require('../src/components/calm/sys/systemHealthLogic');
const dev = require('../src/components/calm/sys/devLogic');
const help = require('../src/components/calm/sys/helpLogic');
const AuditLogDetailDrawer = require('../src/components/AuditLogDetailDrawer').default;
const Boundary = require('../src/components/DeveloperRouteBoundary').default;
const SystemHealthCharts = require('../src/components/system-health/SystemHealthCharts').default;
const AuditLogPage = require('../src/app/audit-log/page').default;
const SessionsPage = require('../src/app/sessions/page').default;
const SystemHealthPage = require('../src/app/system-health/page').default;
const DevPage = require('../src/app/dev/page').default;
const GalleryPage = require('../src/app/gallery/page').default;
const HelpPage = require('../src/app/help/page').default;
const LoginPage = require('../src/app/login/page').default;
const { LucianFieldProofModal } = require('../src/components/ui/LucianFieldProofModal');
Module.prototype.require = originalRequire;

const render = (C: any, props: any = {}) => renderToStaticMarkup(React.createElement(C, props));

// 1. SY-022 / SY-023: tuỳ chọn Loại thao tác theo vai trò, lọc actor IT
const values = (role?: string) => audit.getActionOptionsByRole(role).map((o: any) => o.value);
assert.deepEqual(values('ADMIN'), ['ALL', 'LEAVE_APPROVE', 'LEAVE_REJECT', 'LEAVE_BULK_APPROVED', 'LEAVE_BULK_REJECTED', 'GEOFENCE_CREATE', 'GEOFENCE_UPDATE', 'GEOFENCE_DELETE',
  // B116 GĐ3 việc 5: phòng, đội, việc, báo cáo ngày
  'DEPARTMENT_CREATE', 'DEPARTMENT_UPDATE', 'DEPARTMENT_DELETE', 'TEAM_CREATE', 'TEAM_UPDATE', 'TEAM_DELETE', 'TASK_ASSIGN', 'TASK_STATUS', 'DAILY_REPORT_SAVE']);
assert.ok(values('SUPER_ADMIN').includes('USER_DELETE') && !values('SUPER_ADMIN').includes('USER_PASSWORD_RESET'));
assert.ok(values('IT').includes('USER_PASSWORD_RESET') && values('IT').length === 31);
// B116: đăng nhập và đổi cài đặt chỉ SUPER_ADMIN và IT lọc được, ADMIN không
for (const a of ['AUTH_LOGIN', 'AUTH_LOGIN_FAILED', 'SETTINGS_UPDATE', 'AUTH_TOTP_FAILED', 'AUTH_TOTP_ENABLE', 'AUTH_TOTP_DISABLE', 'AUTH_TOTP_RECOVERY_RENEW', 'AUTH_TOTP_RESET']) {
  assert.ok(values('SUPER_ADMIN').includes(a) && values('IT').includes(a) && !values('ADMIN').includes(a));
  assert.notEqual(audit.actionPresentation(a).tone, 'mute');
}
const accs = [{ id: '1', username: 'a', role: 'IT' }, { id: '2', username: 'b', role: 'ADMIN' }];
assert.deepEqual(audit.filterActorAccounts(accs, 'SUPER_ADMIN').map((a: any) => a.id), ['2']);
assert.deepEqual(audit.filterActorAccounts(accs, 'IT').map((a: any) => a.id), ['1', '2']);
assert.equal(audit.actorOptionLabel({ id: '2', username: 'b', fullName: 'Bê' }), 'Bê (@b)');
assert.equal(audit.actorOptionLabel({ id: '2', username: 'b' }), '@b');
console.log('✓ 1. Loại thao tác theo vai trò (ADMIN 17, SUPER_ADMIN không PASSWORD_RESET, IT 14); actor IT ẩn với người xem không IT');

// 2. SY-016…019, SY-026, SY-027: preset, 90 ngày, tham số truy vấn
const now = new Date(2026, 10, 3, 9, 0, 0);
assert.deepEqual(audit.presetRange('today', now), { from: '2026-11-03', to: '2026-11-03' });
assert.deepEqual(audit.presetRange('7days', now), { from: '2026-10-27', to: '2026-11-03' });
assert.deepEqual(audit.presetRange('30days', now), { from: '2026-10-04', to: '2026-11-03' });
assert.equal(audit.presetRange('custom', now), null);
assert.equal(audit.exceedsMaxRange('2026-07-01', '2026-11-03'), true);
assert.equal(audit.exceedsMaxRange('2026-08-05', '2026-11-03'), false, 'đúng 90 ngày không vượt');
assert.equal(audit.exceedsMaxRange('abc', '2026-11-03'), false, 'ngày hỏng không chặn client');
assert.equal(audit.exceedsMaxRange('2026-11-03', '2026-10-01'), false, 'from > to không kiểm client');
assert.equal(audit.buildAuditQuery({ fromDate: 'a', toDate: 'b', selectedAction: 'ALL', selectedActorId: 'ALL' }).toString(), 'from=a&to=b&limit=20');
assert.equal(audit.buildAuditQuery({ fromDate: 'a', toDate: 'b', selectedAction: 'USER_LOCK', selectedActorId: 'u1', cursor: 'c9' }).toString(), 'from=a&to=b&limit=20&action=USER_LOCK&actorId=u1&cursor=c9');
assert.equal(audit.hasActiveFilters('ALL', 'ALL', '7days'), false);
assert.equal(audit.hasActiveFilters('ALL', 'ALL', 'today'), true);
assert.deepEqual(audit.actionPresentation('USER_LOCK'), { label: 'Khóa tài khoản', tone: 'warn' });
assert.deepEqual(audit.actionPresentation('DEV_VIEW'), { label: 'DEV_VIEW', tone: 'mute' });
assert.equal(audit.formatDateTimeVN('bad-date'), 'bad-date');
assert.match(audit.formatDateTimeVN('2026-11-03T02:03:04Z'), /03\/11\/2026/);
assert.equal(audit.canViewAuditLog('ACCOUNTANT'), false);
const chips = audit.buildFilterSuggestions({ selectedAction: 'USER_LOCK', selectedActorId: '2', datePreset: 'today', fromDate: 'x', toDate: 'y', role: 'IT', accounts: accs, onClearAction() {}, onClearActor() {}, onResetDate() {} });
assert.deepEqual(chips.map((c: any) => c.label), ['Hành động: Khóa tài khoản', 'Người thực hiện: @b', 'Khoảng ngày: x ~ y']);
console.log('✓ 2. Preset ngày theo trình duyệt, ngưỡng 90 ngày, tham số limit=20/action/actorId/cursor, chip SY-025 vẫn tính');

// 3. Drawer chi tiết (SY-040…SY-049)
const log = { id: 'log-1', action: 'USER_LOCK', resourceType: 'User', resourceId: 'res-1', timestamp: '2026-11-03T01:00:00Z', ipAddress: '10.0.0.1', metadata: { isActive: false }, summary: 'Khóa @x', actor: { id: 'u', username: 'cuong', fullName: 'Cường', role: 'IT' } };
let html = render(AuditLogDetailDrawer, { isOpen: true, onClose() {}, log });
for (const s of ['role="dialog"', 'aria-modal="true"', 'Chi tiết nhật ký thao tác', 'Log ID: log-1', 'Hành động thực hiện', 'Khóa tài khoản', 'Mã sự kiện', 'USER_LOCK', 'Tóm tắt thao tác', 'Khóa @x', 'Thời gian (Giờ VN)', 'Địa chỉ IP', '10.0.0.1', 'Loại tài nguyên', 'Mã đối tượng', 'res-1', 'Người thực hiện', '@cuong', 'Dữ liệu chi tiết (Metadata JSON)', 'aria-label="Đóng chi tiết nhật ký"', '>Đóng</button>']) assert.ok(html.includes(s), `drawer thiếu ${s}`);
html = render(AuditLogDetailDrawer, { isOpen: true, onClose() {}, log: { ...log, ipAddress: null, metadata: null, resourceId: null, actor: null, summary: '' } });
assert.ok(!html.includes('Địa chỉ IP') && !html.includes('Metadata JSON') && !html.includes('Tóm tắt thao tác'), 'ẩn IP/metadata/tóm tắt khi rỗng');
assert.ok(html.includes('N/A') && html.includes('Hệ thống hoặc người dùng đã bị xóa'));
assert.equal(render(AuditLogDetailDrawer, { isOpen: false, onClose() {}, log }), '');
console.log('✓ 3. Drawer: dialog, Log ID, chip hành động, mã sự kiện, thẻ thông tin theo điều kiện, actor null, metadata chỉ khi có');

// 4. Trang Nhật ký (SSR ban đầu): tiêu đề, bộ lọc, aria, bảng, khung xương
html = render(AuditLogPage);
for (const s of ['Nhật ký thao tác (Audit Log)', 'Theo dõi và tra cứu toàn bộ hoạt động quản trị trong tổ chức', 'Bộ lọc tra cứu', 'aria-label="Lọc theo loại thao tác"', 'aria-label="Lọc theo người thực hiện"', 'Tất cả người thực hiện', 'Từ ngày (Giờ VN)', 'Đến ngày (Tối đa 90 ngày)', '>Hôm nay</button>', '>7 ngày qua</button>', '>30 ngày qua</button>', '>Tùy chọn</button>', 'type="date"', '>Thời gian</th>', '>Địa chỉ IP</th>', '>Chi tiết</th>', 'aria-busy="true"']) assert.ok(html.includes(s), `audit thiếu ${s}`);
assert.ok(/aria-pressed="true"[^>]*>7 ngày qua/.test(html) || /<button[^>]*aria-pressed="true"[^>]*>7 ngày qua<\/button>/.test(html), 'preset mặc định 7 ngày qua');
assert.ok(!html.includes('Lưu ý: Bạn đang xem bản rút gọn'), 'chưa có userInfo → chưa có banner');
assert.ok(!html.includes('fp-legacy'));
console.log('✓ 4. /audit-log: tiêu đề, 4 preset (7 ngày mặc định), 2 ô ngày, 2 select có aria-label, 6 cột, skeleton');

// 5. Sessions logic (SY-070, SY-071, SY-077, SY-079, SY-081, SY-082)
const mk = (o: any) => ({ id: o.id || 'x', username: 'user', fullName: null, employeeCode: null, role: 'EMPLOYEE', department: null, avatarUrl: null, sessionsRevokedAt: null, isSocketConnected: false, socketCount: 0, activeShift: null, lastLocation: null, isSelf: false, isTargetIt: false, ...o });
const list = [mk({ id: '1', username: 'anna', fullName: 'Anna Lê', isSocketConnected: true }), mk({ id: '2', username: 'bob', employeeCode: 'NV-01', activeShift: { id: 's', startTime: '2026-11-03T01:00:00Z', lastHeartbeatAt: null } }), mk({ id: '3', username: 'cy', department: 'Kho', role: 'IT' })];
assert.deepEqual(sessions.filterSessions(list, '', 'ALL').map((s: any) => s.id), ['1', '2', '3']);
assert.deepEqual(sessions.filterSessions(list, 'LÊ', 'ALL').map((s: any) => s.id), ['1']);
assert.deepEqual(sessions.filterSessions(list, 'nv-01', 'ALL').map((s: any) => s.id), ['2']);
assert.deepEqual(sessions.filterSessions(list, 'kho', 'ALL').map((s: any) => s.id), ['3']);
assert.deepEqual(sessions.filterSessions(list, 'it', 'ALL').map((s: any) => s.id), ['3']);
assert.deepEqual(sessions.filterSessions(list, '', 'ONLINE').map((s: any) => s.id), ['1']);
assert.deepEqual(sessions.filterSessions(list, '', 'ACTIVE_SHIFT').map((s: any) => s.id), ['2']);
assert.equal(sessions.countActiveShift(list), 1);
assert.equal(sessions.formatSessionDateTime(null), '-');
assert.equal(sessions.formatSessionDateTime('bad'), '-');
assert.match(sessions.formatSessionDateTime('2026-11-03T01:02:03Z'), /^\d{2}:\d{2}:\d{2} \d{2}[/-]\d{2}$/);
assert.deepEqual(['IT', 'SUPER_ADMIN', 'ADMIN', 'MANAGER', 'EMPLOYEE'].map(sessions.roleTone), ['danger', 'info', 'warn', 'ok', 'mute']);
assert.equal(sessions.canRevokeSession({ isSelf: true, isTargetIt: false }), false);
assert.equal(sessions.canRevokeSession({ isSelf: false, isTargetIt: true }), false);
assert.equal(sessions.canRevokeSession({ isSelf: false, isTargetIt: false }), true);
assert.equal(sessions.sessionsEmptyCopy(false).title, 'Chưa có phiên làm việc nào');
assert.equal(sessions.sessionsEmptyCopy(true).title, 'Không tìm thấy người dùng phù hợp');
html = render(SessionsPage);
for (const s of ['Quản lý phiên đăng nhập', 'IT Exclusive', 'aria-label="Làm mới dữ liệu phiên"', 'Tổng tài khoản hoạt động', 'Đang trực tuyến (Socket)', 'Đang trong ca làm việc', 'placeholder="Tìm theo tên, @username, mã NV, phòng ban..."', 'Tất cả (0)', 'Trực tuyến (0)', 'Trong ca (0)', 'aria-busy="true"']) assert.ok(html.includes(s), `sessions thiếu ${s}`);
console.log('✓ 5. /sessions: lọc tìm kiếm 5 trường + pill, tông vai trò, canRevoke, định dạng giờ, SSR khung xương + 3 ô thống kê');

// 6. System health logic (SY-105, SY-106, SY-108…SY-114)
assert.equal(health.formatUptime(0), '0 giây');
assert.equal(health.formatUptime(3661), '1 giờ 1 phút 1 giây');
assert.equal(health.formatUptime(90061), '1 ngày 1 giờ 1 phút 1 giây');
assert.equal(health.formatNumber(null), 'chưa có ước lượng');
assert.equal(health.formatNumber(-1), 'chưa có ước lượng');
assert.equal(health.formatNumber(1234567), new Intl.NumberFormat('vi-VN').format(1234567));
assert.equal(health.isHighRam({ memory: { systemUsagePercent: 81 } }), true);
assert.equal(health.isHighRam({ memory: { systemUsagePercent: 80 } }), false);
assert.equal(health.isHighDbLatency({ database: { avgLatencyMs: 801 } }), true);
assert.equal(health.isHighDbLatency({ database: null }), false);
assert.deepEqual([0, 301, 801].map(health.latencyTone), ['ok', 'warn', 'danger']);
assert.deepEqual(health.dbCardTone({ database: { avgLatencyMs: 350 } }), 'warn');
const routes = Array.from({ length: 8 }, (_, i) => ({ routePattern: `/api/v1/route-number-${i}/x`, totalRequests: i, errors5xx: 0, p50: 1, p95: 2 }));
const rc = health.buildRouteChartData(routes);
assert.equal(rc.length, 6);
assert.equal(rc[0].name, routes[0].routePattern.slice(-18));
assert.equal(health.buildRouteChartData([{ routePattern: '/short', totalRequests: 1, errors5xx: 0, p50: 1, p95: 2 }])[0].name, '/short');
assert.deepEqual(health.buildCacheChartData(undefined), []);
assert.deepEqual(health.buildCacheChartData({ authUserCache: { hits: 9, misses: 1, hitRatio: 0.9 }, permissionCache: {}, reportSummaryCache: {} })[0], { name: 'Auth User', hits: 9, misses: 1, ratio: '90.0%' });
assert.equal(health.barWidth(0, 10), '0%'); assert.equal(health.barWidth(10, 10), '100%'); assert.equal(health.barWidth(1, 1000), '2%');
assert.equal(health.commitLabel('abcdef1234'), 'abcdef1'); assert.equal(health.commitLabel(''), 'dev');
assert.equal(health.memoryUsedMB({ memory: { systemTotalMB: 100, systemFreeMB: 40 } }), 60);
html = render(SystemHealthCharts, { loading: false, totalRequests: 5, routeChartData: rc, cacheChartData: health.buildCacheChartData({ authUserCache: { hits: 9, misses: 1, hitRatio: 0.9 }, permissionCache: {}, reportSummaryCache: {} }) });
assert.ok(html.includes('Độ trễ API Routes (p50 / p95 ms)') && html.includes('Tổng requests') && html.includes('>5<') && html.includes('Hiệu suất Bộ nhớ đệm (Cache)') && html.includes('9 / 1'));
html = render(SystemHealthCharts, { loading: false, totalRequests: 0, routeChartData: [], cacheChartData: [] });
assert.ok(html.includes('Chưa có dữ liệu gọi API để vẽ biểu đồ') && html.includes('Chưa có dữ liệu cache'));
html = render(SystemHealthPage);
for (const s of ['Giám sát hệ thống (System Health)', 'Chỉ dành cho IT', 'aria-pressed="false"', 'Tự động làm mới (30s): TẮT', 'Làm mới ngay', 'Ghi chú hệ thống:', 'Cơ sở dữ liệu', 'Bộ nhớ hệ thống', 'Thời gian chạy (Uptime)', 'Kết nối thời gian thực', 'Thống kê Hiệu năng API theo Route', '20 Lỗi 5xx Gần Nhất (Vòng đệm RAM)', 'Giới hạn tối đa 50 routes', 'Dữ liệu Location (Tọa độ)', 'Ước lượng pg_class (cache 5p)']) assert.ok(html.includes(s), `health thiếu ${s}`);
console.log('✓ 6. /system-health: formatUptime/formatNumber, ngưỡng 80 % / 800 ms / 300 ms, top 6 route + nhãn 18 ký tự, cache, biểu đồ div + rỗng, SSR nhãn');

// 7. Dev logic (SY-134…SY-140) + trang trả null khi không có cờ (SY-129) + boundary (SY-009)
const ov = { uptimeSeconds: 10, socket: { connectedSockets: 2 }, memory: { rssMB: 300 }, cron: { lastAutoCheckout: null }, locationLatency: { p50Ms: null, p95Ms: null, sampleCount: 0, clockSkewCount: 0 }, metrics: { routes: [{ routePattern: '/api/v1/location/batch', totalRequests: 3, errors4xx: 1, errors5xx: 0, p95: 12 }, { routePattern: '/other', totalRequests: 1, errors4xx: 0, errors5xx: 0, p95: 1 }] } };
assert.deepEqual(dev.devStats(ov).map((s: any) => s.value), [10, 2, 300, 'Chưa có mẫu']);
assert.equal(dev.cronText(ov), 'Chưa có kết quả');
assert.equal(dev.cronText({ ...ov, cron: { lastAutoCheckout: { status: 'ok', updatedCount: 3, timestamp: 'T' } } }), 'ok · 3 ca · T');
assert.equal(dev.locationBatchRows(ov).length, 1);
const snap = { deviceId: 'abcdefgh-1234', receivedAt: 'R', payload: { appVersion: '1', runtimeVersion: null, updateId: null, pending: 2, quarantined: 1, lastSyncAt: null, lastErrorStatus: null, backgroundRunning: true, taskReceived: 200, dropped: { ACCURACY: 10, SPEED: 1 } } };
assert.equal(dev.dropSummary(snap), 'ACCURACY: 10 (5.0%) · SPEED: 1 (0.5%)');
assert.equal(dev.dropSummary({ ...snap, payload: { ...snap.payload, dropped: {} } }), 'Không có điểm bỏ trong mẫu');
assert.equal(dev.dropSummary({ ...snap, payload: { ...snap.payload, taskReceived: null } }), 'ACCURACY: 10 · SPEED: 1');
assert.equal(dev.snapshotLine(snap), 'R · pending 2 · cách ly 1 · OTA embedded');
devAllowed = false;
assert.equal(render(DevPage), '', '/dev trả null khi chưa có cờ developer');
pathname = '/dev';
html = render(Boundary, { children: React.createElement('div', null, 'PRIVATE') });
assert.ok(!html.includes('PRIVATE') && html.includes('<p role="status"') && html.includes('Trang này yêu cầu quyền nhà phát triển đã xác minh.') && html.includes('href="/"'), 'boundary chặn + thông điệp nguyên văn');
assert.ok(render(Boundary, { children: React.createElement('div', null, 'PRIVATE') }).includes('PRIVATE') === false);
pathname = '/reports';
assert.ok(render(Boundary, { children: React.createElement('div', null, 'PRIVATE') }).includes('PRIVATE'), 'route thường không bị chặn');
pathname = '/dev';
devAllowed = true;
html = render(DevPage);
for (const s of ['Dev · Chẩn đoán hệ thống', 'Snapshot chỉ từ thiết bị dev, lưu 7 ngày', 'href="/system-health"', 'href="/sessions"', 'Sức khỏe server', 'Phiên hoạt động', 'Thiết bị dev', 'Chưa có snapshot. Mở modal chẩn đoán trên thiết bị dev để gửi.', 'Snapshot mới nhất của thiết bị dev', '>Lịch sử</th>']) assert.ok(html.includes(s), `dev thiếu ${s}`);
assert.ok(!html.includes('Quyền riêng tư GPS') && !html.includes('Cờ môi trường'), 'không ship mục ĐỀ XUẤT');
console.log('✓ 7. /dev: 4 ô số liệu, cron, /location/batch, % điểm bỏ, null khi không có cờ, boundary nguyên văn, bảng 8 cột');

// 8. Help logic (SH-272, SH-277, SH-281)
const norm = (s: string) => s.toLowerCase();
const chapters = [
  { id: 'a', title: 'Alpha', iconName: 'X', href: '/a', sections: [{ id: 'a-steps', title: 'Bước A', summary: 'tóm tắt', steps: [{ title: 'Bấm', desc: 'mô tả' }], notes: ['ghi chú'], warnings: ['cảnh báo'] }] },
  { id: 'sys', title: 'Hệ thống', iconName: 'X', itOnly: true, sections: [{ id: 'sys-steps', title: 'S', summary: '', steps: [] }] },
];
assert.deepEqual(help.chaptersForRole(chapters, 'SUPER_ADMIN').map((c: any) => c.id), ['a']);
assert.deepEqual(help.chaptersForRole(chapters, 'IT').map((c: any) => c.id), ['a', 'sys']);
assert.equal(help.filterHelpChapters(chapters, '', norm).length, 2);
assert.equal(help.filterHelpChapters(chapters, 'GHI CHÚ', norm).length, 1);
assert.equal(help.filterHelpChapters(chapters, 'cảnh', norm)[0].id, 'a');
assert.equal(help.filterHelpChapters(chapters, 'khongco', norm).length, 0);
assert.equal(help.countSections(chapters), 2);
assert.deepEqual(help.resolveHashTarget(chapters, '#a'), { baseId: 'a', isSection: false, parentChapterId: 'a' });
assert.deepEqual(help.resolveHashTarget(chapters, '#sec-a-steps'), { baseId: 'a-steps', isSection: true, parentChapterId: 'a' });
assert.deepEqual(help.resolveHashTarget(chapters, '#a-steps'), { baseId: 'a-steps', isSection: true, parentChapterId: 'a' });
assert.equal(help.resolveHashTarget(chapters, ''), null);
assert.deepEqual(help.initialExpanded(chapters), { a: true, sys: false });
html = render(HelpPage);
assert.ok(html.includes('Đang xác thực quyền truy cập...') && html.includes('role="status"'), 'help chặn toàn trang khi đang kiểm tra quyền');
console.log('✓ 8. /help: chương itOnly chỉ IT, tìm khớp ghi chú/cảnh báo, deep link #id / #sec-id, chương đầu mở, SSR = đang xác thực');

// 9. Gallery (SH-260) + modal chứng thực (SH-251)
html = render(GalleryPage);
assert.ok(html.includes('Đang tải danh sách nhân viên…') && html.includes('aria-busy="true"'));
html = render(LucianFieldProofModal, { isOpen: true, onClose() {}, data: { employeeName: 'An', employeeCode: 'nv01', photoUrl: 'https://x/p.jpg', latitude: 10.1, longitude: 106.2, accuracy: 12.4, deviceTime: '2026-11-03T01:00:00Z' } });
for (const s of ['role="dialog"', 'Chứng thực Hiện trường 3 Yếu tố', 'An (NV01)', '>Hợp lệ<', '1. Tọa độ GPS', '10.10000, 106.20000', 'Độ chính xác: ±12m', 'href="https://www.google.com/maps/search/?api=1&amp;query=10.1,106.2"', 'target="_blank"', 'rel="noopener noreferrer"', '2. Thời gian', '>Đúng giờ<', '3. Ảnh hiện trường', 'Đã tải ảnh chụp', 'src="https://x/p.jpg"', 'aria-label="Đóng chứng thực"', '>Đóng</button>']) assert.ok(html.includes(s), `proof thiếu ${s}`);
assert.ok(render(LucianFieldProofModal, { isOpen: true, onClose() {}, data: { employeeName: 'An', photoUrl: 'u', isLate: true } }).includes('>Đi trễ<'));
assert.equal(render(LucianFieldProofModal, { isOpen: false, onClose() {}, data: null }), '');
console.log('✓ 9. /gallery: trạng thái tải roster; modal chứng thực: 3 thẻ, link Google Maps tab mới, Đúng giờ / Đi trễ, Đóng');

// 10. Login (SH-031…SH-035, SH-043, SH-044): form noValidate, ô nhập, nút mắt, ghi nhớ mặc định bật, nút, footer, pill
html = render(LoginPage);
for (const s of ["class=\"fp-calm calm-login\"", 'noValidate=""', 'id="username"', 'autoComplete="username"', 'placeholder="username"', 'id="password"', 'type="password"', 'autoComplete="current-password"', 'aria-label="Hiện mật khẩu"', 'aria-pressed="false"', 'id="login-remember-me"', 'type="checkbox"', 'checked=""', 'Ghi nhớ đăng nhập', 'id="login-submit"', '>Đăng nhập</span>', 'Bảo Long Scrap Hub · Chỉ dành cho Quản trị viên', 'HỆ THỐNG ĐANG HOẠT ĐỘNG', 'Chấm công, kế toán, lương và website của Bảo Long Scrap, trong một hệ thống.', '>Bảo Long Scrap Hub<', 'TRUNG TÂM QUẢN TRỊ', 'data-stub="globe"']) assert.ok(html.includes(s), `login thiếu ${s}`);
assert.ok(!html.includes('role="alert"'), 'không có banner lỗi ban đầu');
assert.ok(!html.includes('fp-legacy'));
console.log('✓ 10. /login: form noValidate, username/password + autocomplete, nút mắt aria, ghi nhớ mặc định bật, nút Đăng nhập, footer, panel phải, địa cầu');

console.log('\n=== CALM SYS PASS ===');
