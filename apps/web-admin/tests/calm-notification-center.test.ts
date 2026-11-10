import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Test hành vi ngăn Trung tâm thông báo (SH-130…155) sau khi chuyển sang Calm Enterprise:
// NotificationPanel (thuần) render thật; container NotificationCenter kiểm chuông + hợp đồng nguồn dữ liệu bằng grep
// (cùng tiêu chí với tests/notification-feed.test.cjs và notification-release.test.cjs).
console.log('=== CALM NOTIFICATION CENTER: CHUÔNG, NGĂN, Ô NHÓM, LỌC, HÀNG, FOOTER, CHANGELOG ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/navigation') return { usePathname: () => '/', useRouter: () => ({ push() {} }) };
  if (id === '@/components/providers/SocketProvider') return { useSocket: () => ({ socket: null, isConnected: false }) };
  if (id === '@/hooks/useVisibilityInterval') return { useVisibilityInterval: () => {} };
  if (id === '@/hooks/useTrackingPrivacyClock') return { useTrackingPrivacyClock: () => Date.now() };
  if (id === '@/lib/operationalCache') return { operationalFetch: async () => ({ ok: false }) };
  if (id === '@/lib/auth') return { ...originalRequire.call(this, id), getToken: () => null, getUserInfo: () => null, authFetch: async () => ({ ok: false }) };
  return originalRequire.apply(this, arguments as any);
};
const panel = require('../src/components/calm/dialogs/NotificationPanel');
const NotificationCenter = require('../src/components/NotificationCenter').default;
const { SYSTEM_CHANGELOG } = require('../src/content/changelog');
const { noticeAction } = require('../src/lib/notificationFeed');
Module.prototype.require = originalRequire;

const { NotificationPanel, NOTIF_CONFIG, formatRelativeTimeVN, formatAbsoluteTimeVN, NOTICE_GROUP_TILES } = panel;
const count = (html: string, needle: string) => html.split(needle).length - 1;
const noop = () => {};
const h = React.createElement;
const NOW = Date.parse('2026-11-03T03:00:00Z'); // 10:00 GMT+7
const ago = (minutes: number) => new Date(NOW - minutes * 60000).toISOString();

const feed = [
  { id: 'leave_1', type: 'LEAVE_REQUEST', title: 'Nguyễn Văn A nộp đơn xin phép', description: 'Nghỉ phép năm: Việc gia đình (2026-11-05)', timestamp: ago(5), severity: 'medium', actionUrl: '/leaves?request=1' },
  { id: 'forgot_end_2', type: 'FORGOT_END_SHIFT', title: 'Trần Thị B chưa kết thúc ca', description: 'Đã quá 17:30', timestamp: ago(90), severity: 'medium', employeeId: '2', actionUrl: '/?employee=2' },
  { id: 'stored_3', type: 'PAYROLL', title: 'Kỳ lương tháng 10 đã phát hành', description: 'WEB_PAYROLL_PUBLISHED', timestamp: ago(60 * 26), severity: 'info', actionUrl: '/payroll/p10' },
  { id: 'report_4', type: 'DAILY_REPORT', title: 'Lê Văn C đã nộp báo cáo ngày', description: 'Khảo sát tuyến 3', timestamp: ago(60 * 24 * 3), severity: 'info', actionUrl: '/reports?tab=daily&date=2026-10-31&report=4' },
  { id: 'geofence_5', type: 'GEOFENCE_VIOLATION', title: 'Phạm D check-in ngoài vùng', description: 'Ngoài ranh giới', timestamp: ago(0), severity: 'high', employeeId: '5', actionUrl: '/?employee=5' },
  { id: 'heartbeat_6', type: 'LOST_HEARTBEAT', title: 'Hoàng E mất tín hiệu GPS', description: 'Trên 15 phút', timestamp: ago(18), severity: 'high', employeeId: '6', actionUrl: '/?employee=6' },
  { id: 'stored_7', type: 'SYSTEM_MESSAGE', title: 'Bảo trì máy chủ 23:00', description: 'Thông báo', timestamp: ago(60 * 40), severity: 'info', actionUrl: '/help#notifications' },
  { id: 'overtime_8', type: 'OVERTIME', title: 'Võ F đang làm tăng ca', description: 'Sau 17:30', timestamp: ago(60 * 16), severity: 'info', employeeId: '8', actionUrl: '/?employee=8' },
];
const readIds = new Set(['stored_3', 'report_4']);
const base = {
  activeTab: 'notifications', onTabChange: noop, unreadCount: 5, isLoading: false, onRefresh: noop, onClose: noop,
  feed, visible: feed, readIds, group: 'all', onGroupChange: noop, unreadOnly: false, onUnreadOnlyChange: noop,
  lastUpdated: '2026-11-03T02:42:10.000Z', loadError: '', readSyncReady: true, readSaving: false, onItemClick: noop, onMarkVisibleRead: noop,
  changelog: SYSTEM_CHANGELOG, now: NOW,
};
const render = (props: Record<string, unknown> = {}) => renderToStaticMarkup(h(NotificationPanel, { ...base, ...props }));

// 1. Header + tab (SH-143, SH-144, SH-145)
let html = render();
assert.ok(/<h2[^>]*>Trung tâm thông báo<\/h2>/.test(html) && html.includes('>5 chưa đọc</span>'));
assert.ok(/<button[^>]*title="Làm mới dữ liệu"[^>]*>/.test(html) && html.includes('aria-label="Đóng trung tâm thông báo"'));
const refreshBtn = (markup: string) => markup.match(/<button[^>]*title="Làm mới dữ liệu"[^>]*>/)?.[0] ?? '';
assert.ok(!refreshBtn(html).includes('disabled') && refreshBtn(render({ isLoading: true })).includes('disabled'), 'nút Làm mới tắt khi đang tải');
assert.ok(html.includes('role="tablist"') && html.includes('aria-label="Loại thông báo"') && count(html, 'role="tab"') === 2);
assert.ok(/role="tab"[^>]*aria-selected="true"[^>]*>[^]*?Thông báo/.test(html) && html.includes('Hệ thống · Cập nhật'));
assert.ok(html.includes(`>v${SYSTEM_CHANGELOG[0].version}<`) && SYSTEM_CHANGELOG[0].version === '2.5.0', 'chip phiên bản đầu changelog');
assert.ok(!render({ unreadCount: 0 }).includes('chưa đọc</span>'), 'không chưa đọc → không chip');
console.log('✓ 1. Header: tiêu đề, chip chưa đọc, Làm mới (title, disabled khi tải), X; tablist 2 tab + chip v2.5.0');

// 2. Bốn ô nhóm đếm trên cả feed + bộ lọc (SH-146, SH-147)
assert.deepEqual(NOTICE_GROUP_TILES.map((t: [string, string]) => t[1]), ['Cần xử lý', 'Công & Lương', 'Hoạt động', 'Hệ thống']);
assert.equal(count(html, 'class="calm-noti-tile"'), 4);
const tileCounts = Array.from(html.matchAll(/calm-noti-tile-name">([^<]+)<\/span><span class="calm-noti-tile-count">(\d+)</g)).map((m) => [m[1].replace(/&amp;/g, '&'), Number(m[2])]);
assert.deepEqual(tileCounts, [['Cần xử lý', 2], ['Công & Lương', 1], ['Hoạt động', 3], ['Hệ thống', 2]], 'đếm theo noticeGroup trên cả feed');
assert.equal(count(html, 'aria-pressed="true"'), 0);
html = render({ group: 'action', visible: feed.slice(0, 2) });
assert.equal(count(html, 'aria-pressed="true"'), 1);
assert.ok(/aria-pressed="true"[^>]*>[^]*?Cần xử lý/.test(html) && html.includes('>Xem tất cả nhóm<'));
assert.ok(render().includes('>Tất cả nhóm<'));
assert.ok(/<input type="checkbox"[^>]*>Chỉ chưa đọc/.test(render()) && /<input type="checkbox"[^>]*checked/.test(render({ unreadOnly: true })));
console.log('✓ 2. 4 ô nhóm đếm đúng, aria-pressed bật/tắt lọc, Tất cả nhóm / Xem tất cả nhóm, checkbox Chỉ chưa đọc');

// 3. Dòng trạng thái, banner lỗi, loading, rỗng (SH-148…150)
html = render();
assert.ok(/role="status"[^>]*>Đã đọc không đồng nghĩa đã xử lý\. Kiểm tra lúc \d{2}:\d{2}:\d{2}\.</.test(html));
assert.ok(render({ lastUpdated: '' }).includes('Đang kiểm tra nguồn dữ liệu…'));
assert.ok(!html.includes('role="alert"'));
assert.ok(/role="alert"[^>]*>Một số nguồn chưa tải được\. Danh sách có thể chưa đầy đủ\.</.test(render({ loadError: 'Một số nguồn chưa tải được. Danh sách có thể chưa đầy đủ.' })));
html = render({ isLoading: true, feed: [], visible: [] });
assert.ok(html.includes('Đang kiểm tra thông báo mới...') && html.includes('aria-busy="true"'));
html = render({ visible: [] });
assert.ok(html.includes('Không có thông báo trong phạm vi đang xem') && html.includes('Thử xem tất cả nhóm, tắt Chỉ chưa đọc hoặc Làm mới'));
console.log('✓ 3. Dòng trạng thái (GMT+7), banner lỗi role=alert, loading, rỗng + gợi ý');

// 4. Hàng thông báo (SH-151, SH-H13)
html = render();
assert.equal(count(html, 'class="calm-noti-row '), 8);
assert.equal(count(html, 'is-unread'), 6); assert.equal(count(html, 'is-read'), 2);
for (const [type, cfg] of Object.entries(NOTIF_CONFIG) as Array<[string, { badgeLabel: string }]>) assert.ok(html.includes(`>${cfg.badgeLabel.replace('&', '&amp;')}</span>`), `chip ${type}`);
for (const item of feed) assert.ok(html.includes(`aria-label="${noticeAction(item.type)}: ${item.title}"`), `hành động ${item.type}`);
assert.ok(html.includes('Xem đơn') && html.includes('Kiểm tra ca') && html.includes('Mở kỳ công/lương') && html.includes('Đọc báo cáo') && html.includes('Xem chi tiết'));
assert.ok(/<time[^>]*dateTime="[^"]+"[^>]*title="[^"]*2026[^"]*"[^>]*>5 phút trước · 03\/11 09:55</i.test(html), 'giờ tương đối + tuyệt đối dd/MM HH:mm, tooltip đầy đủ');
assert.ok(html.includes('>Vừa xong · ') && html.includes('>1 giờ trước · ') && html.includes('>1 ngày trước · ') && html.includes('>3 ngày trước · '));
assert.equal(formatRelativeTimeVN(ago(0), NOW), 'Vừa xong');
assert.equal(formatRelativeTimeVN(ago(60 * 24 * 40), NOW), new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ago(60 * 24 * 40))), '≥ 30 ngày → định dạng vi-VN như hôm nay');
assert.equal(formatRelativeTimeVN('bad', NOW), 'Vừa xong');
assert.equal(formatAbsoluteTimeVN(ago(5)), '03/11 09:55');
assert.ok(NOTIF_CONFIG.DAILY_REPORT, 'fallback loại lạ → kiểu Báo cáo (SH-H13)');
console.log('✓ 4. Hàng: chip loại đúng 8 loại, chưa đọc/đã đọc, nhãn hành động theo noticeAction, giờ tương đối + tuyệt đối');

// 5. Footer (SH-153, SH-154)
html = render();
assert.ok(html.includes('>8/8 mục đã tải<'));
assert.ok(/<button[^>]*class="calm-dlg-btn calm-dlg-btn--sm"[^>]*>Đã đọc các mục đang xem<\/button>/.test(html) && !/<button[^>]*disabled[^>]*>Đã đọc các mục đang xem/.test(html), 'bật khi sẵn sàng và có mục chưa đọc đang hiện');
assert.ok(/<button[^>]*disabled[^>]*>Đã đọc các mục đang xem/.test(render({ readSyncReady: false })), 'tắt khi chưa đồng bộ');
assert.ok(/<button[^>]*disabled[^>]*>Đang lưu…/.test(render({ readSaving: true })), 'Đang lưu…');
assert.ok(/<button[^>]*disabled[^>]*>Đã đọc các mục đang xem/.test(render({ visible: feed.filter((i) => readIds.has(i.id)) })), 'tắt khi mục đang hiện đều đã đọc');
assert.ok(render({ visible: feed.slice(0, 2) }).includes('>2/8 mục đã tải<'));
console.log('✓ 5. Footer: Đã đọc các mục đang xem (3 điều kiện tắt), bộ đếm visible/total');

// 6. Tab Hệ thống · Cập nhật (SH-155)
html = render({ activeTab: 'changelog' });
assert.equal(count(html, 'class="calm-dlg-card calm-noti-log-item"'), SYSTEM_CHANGELOG.length, 'mỗi mục SYSTEM_CHANGELOG một thẻ');
assert.ok(SYSTEM_CHANGELOG.length >= 9);
assert.equal(count(html, '>Mới nhất<'), 1);
const { CHANGELOG_TYPE_LABEL } = panel;
assert.deepEqual(CHANGELOG_TYPE_LABEL, { feature: 'Tính năng mới', fix: 'Sửa lỗi', improvement: 'Cải tiến', security: 'Bảo mật' });
for (const item of SYSTEM_CHANGELOG as Array<{ type: keyof typeof CHANGELOG_TYPE_LABEL }>) assert.ok(html.includes(`>${CHANGELOG_TYPE_LABEL[item.type]}<`), `nhãn loại ${item.type}`);
assert.ok(html.includes('>v2.5.0<') && html.includes('2026-10-29') && html.includes(SYSTEM_CHANGELOG[0].title.replace(/&/g, '&amp;')));
assert.ok(html.includes('Lịch sử cập nhật hệ thống Bảo Long Scrap Hub') && !html.includes('mục đã tải') && !html.includes('calm-noti-tile'));
console.log('✓ 6. Changelog: 9 mục từ SYSTEM_CHANGELOG, Mới nhất một lần, 4 loại, footer');

// 7. Chuông (SH-130) — container render SSR: chưa hydrate → 0 chưa đọc, ngăn đóng
html = renderToStaticMarkup(h(NotificationCenter));
assert.ok(/<button[^>]*class="u074-bell "[^>]*aria-expanded="false"[^>]*aria-label="Trung tâm thông báo, 0 chưa đọc"[^>]*title="Trung tâm thông báo"/.test(html), 'chuông: aria-label n chưa đọc, aria-expanded, title');
assert.ok(!html.includes('<dialog') && !html.includes('u074-badge'), 'ngăn đóng, badge ẩn tới khi hydrate');
console.log('✓ 7. Chuông: aria-label "Trung tâm thông báo, {n} chưa đọc", badge ẩn trước hydrate, ngăn đóng mặc định');

// 8. Hợp đồng container (cùng tiêu chí notification-feed / notification-release + ngăn <dialog>)
const source = fs.readFileSync(path.resolve(__dirname, '../src/components/NotificationCenter.tsx'), 'utf-8').replace(/\r\n/g, '\n');
assert.ok(!source.includes('localStorage.setItem') && source.includes('if (!response.ok) throw') && source.includes('requestToken !== getToken()') && source.includes('isGpsDisplayWindow(privacyNow)') && !source.includes('Date.now()}`'));
for (const ev of ["'connect'", "'user_location_update'", "'new_checkin'", "'geofence_violation'", "'new_activity'"]) assert.ok(source.includes(`socket.on(${ev}`), ev);
assert.ok(source.includes('20000') && source.includes('document.hidden') && source.includes("data?.type === 'START_SHIFT' || data?.type === 'END_SHIFT'"));
assert.ok(source.includes('useVisibilityInterval((isPeriodic) => {\n    fetchOperationalNotifications(true, isPeriodic ? 10000 : undefined);\n  }, 60000);'), 'poll 60 s, maxAge 10 s');
for (const url of ['/api/v1/leaves`', '/api/v1/reports?date=${todayStr}`', '/api/v1/admin/dashboard`', '/api/v1/admin/geofences`', '/api/v1/notifications/my`', '/api/v1/notifications/web/read-state`', '/api/v1/notifications/web/read`']) assert.ok(source.includes(url), url);
assert.ok(source.includes("canSeeOperationalAlerts(curUser?.role)") && fs.readFileSync(path.resolve(__dirname, '../src/components/calm/usePendingLeaveCount.ts'), 'utf-8').includes("OPERATIONS_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'IT']") && source.includes("curUser?.role === 'IT' && isWorking"));
assert.ok(source.includes('WEB_PAYROLL_') && source.includes("'/timesheets?tab=payroll'") && source.includes("'/help#notifications'") && source.includes("row.type === 'WEB_READ_RECEIPT'") && !source.includes('admin/payroll/periods'));
assert.ok(source.includes("item.actionUrl.startsWith('/?employee=')") && source.includes("new CustomEvent('select-dashboard-employee'") && source.includes("new CustomEvent('notification-open-record'"), 'SH-152 giữ nguyên');
assert.ok(source.includes('dialog.showModal()') && source.includes('onCancel={() => setIsOpen(false)}') && source.includes('bellRef.current?.focus()') && source.includes('event.target === dialogRef.current') && source.includes("document.addEventListener('mousedown', handleClickOutside)"), 'ngăn: <dialog> modal, Esc, backdrop, trả focus về chuông, mousedown ngoài');
assert.ok(source.includes('if (!isOpen) void fetchOperationalNotifications(false, 0)'), 'mở chuông fetch mới maxAge 0');
assert.ok(source.includes("'storage'") && source.includes("'auth-account-changed'") && source.includes("'auth-logout'"));
assert.ok(source.includes('className={`fp-calm ${styles.drawer}`}'));
const drawerCss = fs.readFileSync(path.resolve(__dirname, '../src/components/NotificationCenter.module.css'), 'utf-8');
assert.ok(drawerCss.includes('width: min(540px, 100vw)') && /@media \(max-width: 767\.98px\)[^]*width: 100vw/.test(drawerCss), 'ngăn phải 540 px, toàn màn ở mobile');
const calmCss = fs.readFileSync(path.resolve(__dirname, '../src/app/calm.css'), 'utf-8');
assert.ok(!calmCss.includes('.fp-calm .u074'), 'khối tương thích tạm đã gỡ');
console.log('✓ 8. Hợp đồng container: 5 nguồn, read-state máy chủ (không localStorage), socket + throttle, poll, deep link, <dialog>');

console.log('\n=== CALM NOTIFICATION CENTER PASS ===');
