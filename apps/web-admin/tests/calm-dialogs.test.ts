import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Test hành vi cho hộp thoại khung chung (mảng 01: SH-SET, SH-SUP, SH-CMD, SH-GFX, ConfirmModal, toast, undo):
// render thật bằng react-dom/server + mock module như tests/calm-header.test.ts; hợp đồng runtime (API, phím tắt, timer)
// kiểm bằng grep nguồn vì không có jsdom.
console.log('=== CALM DIALOGS: CÀI ĐẶT, HỖ TRỢ, PHIÊN, XÁC NHẬN, TOAST, HOÀN TÁC, BẢNG LỆNH, 3D ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
let developer = false;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') {
    return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children) };
  }
  if (id === 'next/navigation') return { usePathname: () => '/', useRouter: () => ({ push() {} }) };
  if (id === 'next/dynamic') return { __esModule: true, default: () => () => null };
  if (id === './providers/DeveloperAccessProvider' || id === '@/components/providers/DeveloperAccessProvider') return { useDeveloperAccess: () => developer, devFetch: async () => ({ ok: false, status: 404 }) };
  if (id === '@/components/providers/SocketProvider') return { useSocket: () => ({ socket: null, isConnected: false }) };
  if (id === '@/components/providers/ToastProvider') return { useToast: () => ({ showToast() {} }) };
  if (id === '@/hooks/useVisibilityInterval') return { useVisibilityInterval: () => {} };
  if (id === '@/lib/operationalCache') return { operationalFetch: async () => ({ ok: false }), invalidateOperationalCache() {} };
  if (id === '@/lib/auth' || id === '../../lib/auth') return { ...originalRequire.call(this, id), getToken: () => null, getUserInfo: () => ({ username: 'cuong', role: 'SUPER_ADMIN' }), authFetch: async () => ({ ok: false, status: 404, json: async () => ({}) }) };
  return originalRequire.apply(this, arguments as any);
};
const { SettingsModalView, SETTINGS_TABS, formatUptime, saveError } = require('../src/components/SettingsModal');
const { SupportModalView } = require('../src/components/SupportModal');
const MySessionsDialog = require('../src/components/MySessionsDialog').default;
const ConfirmModal = require('../src/components/ConfirmModal').default;
const StackingToast = require('../src/components/ui/LucianStackingToast');
const { UndoSnackbarProvider } = require('../src/components/ui/LucianUndoSnackbar');
const { CommandPaletteView, filterCommands, groupCommands } = require('../src/components/navigation/LucianCommandPalette');
const GfxQualitySwitch = require('../src/components/three/GfxQualitySwitch').default;
Module.prototype.require = originalRequire;

const src = (p: string) => fs.readFileSync(path.resolve(__dirname, '../src', p), 'utf-8').replace(/\r\n/g, '\n');
const count = (html: string, needle: string) => html.split(needle).length - 1;
const noop = () => {};
const h = React.createElement;

// ── 1. SettingsModal (SH-170…183) ─────────────────────────────────────────────────────────────
const baseSettings = { 'company.name': 'Bảo Long Scrap Hub', 'system.timezone': 'Asia/Ho_Chi_Minh', 'maps.geofenceAlerts': true, 'maps.provider': 'ArcGIS Hybrid & OSM' };
const renderSettings = (props: Record<string, unknown>) =>
  renderToStaticMarkup(h(SettingsModalView, { isDeveloper: false, activeTab: 'general', onTabChange: noop, settings: baseSettings, onChange: noop, isSaving: false, onSave: noop, onClose: noop, healthData: null, healthLoading: false, healthError: null, onRefreshHealth: noop, ...props }));

let html = renderSettings({});
assert.deepEqual(SETTINGS_TABS.map((t: { id: string; label: string }) => [t.id, t.label]), [['general', 'Cơ bản'], ['maps', 'Bản đồ & Geofence'], ['notifications', 'Thông báo'], ['security', 'Bảo mật & Phiên'], ['system', 'Máy chủ']]);
assert.ok(/<h2[^>]*>Cài đặt hệ thống<\/h2>/.test(html));
assert.ok(html.includes('role="tablist"') && html.includes('aria-label="Nhóm cài đặt"'));
assert.equal(count(html, 'role="tab"'), 4, 'không phải developer → 4 tab, không có Máy chủ');
assert.ok(!html.includes('Máy chủ'));
assert.ok(html.includes('aria-label="Đóng cài đặt"'));
assert.ok(html.includes('Tên Công Ty / Tổ Chức') && html.includes('value="Bảo Long Scrap Hub"'));
assert.ok(html.includes('Múi giờ hệ thống') && html.includes('Việt Nam (GMT+7 - Asia/Ho_Chi_Minh)') && html.includes('Cố định nghiệp vụ'));
assert.ok(html.includes('08:00 - 11:30, 13:00 - 17:30, ngưỡng trễ 08:15'));
assert.ok(html.includes('role="radiogroup"') && html.includes('aria-label="Chất lượng hiệu ứng 3D"'), 'tab Cơ bản nhúng bộ chọn 3D (SH-176)');
assert.ok(html.includes('>Đóng<') && html.includes('>Lưu thay đổi<'));
assert.ok(renderSettings({ isSaving: true }).includes('>Đang lưu...<'));
console.log('✓ 1a. Cài đặt: tiêu đề, 4 tab theo vai trò thường, tab Cơ bản (tên công ty, múi giờ cố định, 3D), footer Đóng / Lưu thay đổi');

html = renderSettings({ isDeveloper: true, activeTab: 'system' });
assert.equal(count(html, 'role="tab"'), 5, 'developer → thêm tab Máy chủ');
assert.ok(html.includes('Máy chủ') && html.includes('Giám sát Máy chủ (Đo thật từ API)') && html.includes('Đang tải thông số máy chủ...'));
html = renderSettings({ isDeveloper: true, activeTab: 'system', healthError: 'Không thể lấy chỉ số máy chủ (yêu cầu quyền quản trị).' });
assert.ok(/role="alert"[^>]*>Không thể lấy chỉ số máy chủ/.test(html));
html = renderSettings({ isDeveloper: true, activeTab: 'system', healthData: { uptimeSeconds: 273120, nodeVersion: 'v20', platform: 'linux', cpu: { cores: 8, loadAvg: [0.5], usagePercent: 12 }, memory: { heapUsedMB: 180, heapTotalMB: 400, systemUsagePercent: 40 }, database: { status: 'healthy', latencyMs: 6 }, version: { commit: 'abc1234def56' }, cron: { lastAutoCheckout: null, scheduledTime: '17:30' }, rateLimit: { windowMinutes: 15, maxRequests: 400 }, cache: { provider: 'redis', redisConnected: true } } });
assert.ok(html.includes('CPU Load (8 Cores)') && html.includes('RAM Heap / System') && html.includes('Độ trễ Database') && html.includes('PostgreSQL Kết nối tốt'));
assert.ok(html.includes('Thông tin Tiến trình &amp; Lịch trình') && html.includes('3d 3h 52m') && html.includes('abc1234def') && html.includes('400 req / 15m') && html.includes('Chưa kích hoạt trong phiên này'));
assert.equal(formatUptime(273120), '3d 3h 52m');
assert.ok(renderSettings({ isDeveloper: false, activeTab: 'system' }).includes('Giám sát Máy chủ') === false, 'không developer → không render nội dung tab Máy chủ');
console.log('✓ 1b. Tab Máy chủ chỉ developer: loading / lỗi / thẻ CPU-RAM-DB + khối tiến trình');

html = renderSettings({ activeTab: 'maps' });
assert.ok(/role="switch"[^>]*aria-checked="true"/.test(html) && html.includes('Bật cảnh báo Geofence Real-time') && html.includes('ArcGIS / OSM (Mặc định)'));
assert.ok(/role="switch"[^>]*aria-checked="false"/.test(renderSettings({ activeTab: 'maps', settings: { ...baseSettings, 'maps.geofenceAlerts': false } })));
html = renderSettings({ activeTab: 'notifications' });
assert.ok(html.includes('Push Notifications (Expo Mobile)') && html.includes('>Tự động<') && html.includes('Theo quyền thiết bị'));
assert.ok(!html.includes('Email Báo Cáo Tuần'), 'B116 GĐ3: no switch for a weekly email the server never sends');
html = renderSettings({ activeTab: 'security' });
assert.ok(html.includes('Mã hai lớp (ứng dụng xác thực)') && !html.includes('Bắt buộc Xác thực 2 Lớp (2FA)') && html.includes('Thu hồi từng phiên'));
assert.ok(!html.includes('Đăng xuất hàng loạt') && !html.includes('JWT không trạng thái'), 'B116 GĐ3: the disabled force-logout row (wrong since sessions exist) is hidden');
console.log('✓ 1c. Tab Bản đồ (switch geofence), Thông báo, Bảo mật (mã hai lớp tự bật, thu hồi từng phiên)');

const settingsSrc = src('components/SettingsModal.tsx');
assert.ok(settingsSrc.includes('/api/v1/admin/settings`)') && settingsSrc.includes("method: 'PUT'") && settingsSrc.includes('body: JSON.stringify(settings)'), 'GET/PUT /admin/settings toàn bộ object');
// B116 GĐ3: a refused save (403, wrong value) shows why and keeps the window open; before, it closed as if saved.
assert.ok(/if \(!res\.ok\) \{[\s\S]*alert\(saveError\(res\.status, body\?\.error\)\);\s*return;\s*\}\s*onClose\(\);/.test(settingsSrc), 'only a saved form closes');
assert.equal(saveError(403, 'Cài đặt kế toán chỉ đổi ở mục Kế toán, Thiết lập.'), 'Lưu cài đặt thất bại: Cài đặt kế toán chỉ đổi ở mục Kế toán, Thiết lập.');
assert.match(saveError(403, 'Forbidden'), /không được đổi cài đặt hệ thống/);
assert.match(saveError(500, 'Internal server error'), /Thử lại sau/);
assert.ok(!/'system\.timezone':|'maps\.provider':|'company\.name': BRANDING/.test(settingsSrc), 'the form saves only keys the server reads, never the default name');
assert.ok(renderSettings({ settings: { 'maps.geofenceAlerts': true } }).includes('placeholder="Bảo Long Scrap'), 'no name yet: placeholder, not a value to save');
assert.ok(settingsSrc.includes("socket.on('settings:updated'") && settingsSrc.includes('useVisibilityInterval(fetchHealthMetrics, 10000'));
assert.ok(settingsSrc.includes('/api/v1/admin/system/health') && settingsSrc.includes("tab.id !== 'system' || isDeveloper"));
assert.ok(settingsSrc.indexOf('if (!open || !mounted) return null;') > settingsSrc.lastIndexOf('useVisibilityInterval(') && !settingsSrc.includes('useGSAP'), 'SH-183: mọi hook trước return null, không còn GSAP');
assert.ok(!settingsSrc.includes("'Escape'"), 'không Esc (SH-172)');
assert.ok(settingsSrc.includes('className="fp-calm calm-dlg-root"'), 'portal mang class fp-calm để đọc token sáng');
console.log('✓ 1d. Hợp đồng: GET/PUT, socket, poll 10 s, tab Máy chủ lọc theo developer, thứ tự hook, không Esc');

// ── 2. SupportModal (SH-200…203) ──────────────────────────────────────────────────────────────
html = renderToStaticMarkup(h(SupportModalView, { onClose: noop, supportEmail: '' }));
assert.ok(/<h2[^>]*>Hỗ trợ &amp; Tài liệu<\/h2>/.test(html) && html.includes('Trung tâm trợ giúp Bảo Long Scrap Hub'));
assert.ok(html.includes('aria-label="Đóng hỗ trợ"'));
assert.ok(/<a[^>]*href="\/help"[^>]*>/.test(html) && html.includes('Tài liệu hướng dẫn nội bộ'), 'thẻ /help (không gate vai trò — SH-201 giữ nguyên)');
assert.ok(html.includes('Hệ thống Bảo Long Scrap Hub') && html.includes('v2.4.0') && html.includes('Asia/Ho_Chi_Minh'));
assert.ok(!html.includes('mailto:'), 'không có email → ẩn thẻ hỗ trợ');
html = renderToStaticMarkup(h(SupportModalView, { onClose: noop, supportEmail: 'it@example.test' }));
assert.ok(html.includes('href="mailto:it@example.test"') && html.includes('Kênh Hỗ trợ Kỹ thuật'));
const supportSrc = src('components/SupportModal.tsx');
assert.ok(supportSrc.includes('href="/help" onClick={onClose}') && !supportSrc.includes("'Escape'") && supportSrc.includes('className="calm-dlg-backdrop" onClick={onClose}'));
console.log('✓ 2. Hỗ trợ: tiêu đề, link /help đóng modal, thẻ phiên bản, thẻ mail theo env, nền đóng / không Esc');

// ── 3. MySessionsDialog (SH-230…233) ──────────────────────────────────────────────────────────
html = renderToStaticMarkup(h(MySessionsDialog, { open: false, onClose: noop }));
assert.ok(html.startsWith('<dialog') && html.includes('aria-labelledby="my-sessions-title"'));
assert.ok(html.includes('Thiết bị &amp; phiên đăng nhập') && html.includes('>Tải lại<') && html.includes('aria-label="Đóng danh sách phiên"'));
assert.ok(html.includes('Chỉ phiên của bạn, tối đa 50 phiên còn hạn') && html.includes('Chưa có phiên được ghi nhận.'));
const sesSrc = src('components/MySessionsDialog.tsx');
assert.ok(sesSrc.includes('/api/v1/auth/me/sessions') && sesSrc.includes("method: 'DELETE'") && sesSrc.includes('token === getToken()') && sesSrc.includes('controller.abort()'));
assert.ok(sesSrc.includes('Xác nhận đăng xuất phiên này') && sesSrc.includes('Đăng xuất phiên này') && sesSrc.includes('row.isCurrent) { await logoutCurrentSession(); window.location.href = \'/login\'; }'));
assert.ok(sesSrc.includes('onCancel={onClose}') && sesSrc.includes('Chưa tải được phiên. Vui lòng thử lại.') && sesSrc.includes('Chưa xác nhận thu hồi.'));
console.log('✓ 3. Thiết bị & phiên: <dialog>, Tải lại / Đóng, GET + DELETE, guard token, thu hồi 2 bước, Máy này → logout');

// ── 4. ConfirmModal (SH-240) ───────────────────────────────────────────────────────────────────
assert.equal(renderToStaticMarkup(h(ConfirmModal, { open: false, title: 'A', message: 'B', onConfirm: noop, onCancel: noop })), '');
html = renderToStaticMarkup(h(ConfirmModal, { open: true, title: 'Duyệt đơn?', message: 'Nội dung', onConfirm: noop, onCancel: noop }));
assert.ok(html.startsWith('<div class="fp-calm calm-dlg-root"'), 'root mang fp-calm (dùng trong trang .fp-legacy vẫn sáng)');
assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('Duyệt đơn?') && html.includes('Nội dung'));
assert.ok(html.includes('>Hủy<') && html.includes('>Xác nhận<') && !html.includes('<input') && !html.includes('calm-dlg--danger'));
assert.ok(!/<button[^>]*disabled[^>]*>Xác nhận<\/button>/.test(html), 'không requireMatch → nút xác nhận bật');
assert.ok(html.includes('aria-label="Đóng hộp xác nhận"'));
html = renderToStaticMarkup(h(ConfirmModal, { open: true, title: 'Xóa?', message: 'X', onConfirm: noop, onCancel: noop, isDestructive: true, requireMatch: 'XOA', confirmText: 'Xác nhận xóa', cancelText: 'Bỏ' }));
assert.ok(html.includes('calm-dlg--danger') && html.includes('calm-dlg-btn--danger'));
assert.ok(/Nhập <b[^>]*>XOA<\/b> để xác nhận/.test(html) && html.includes('placeholder="XOA"'));
assert.ok(/<button[^>]*disabled[^>]*>Xác nhận xóa<\/button>/.test(html) && html.includes('>Bỏ<'), 'requireMatch chưa khớp → nút xác nhận tắt');
const cfmSrc = src('components/ConfirmModal.tsx');
assert.ok(cfmSrc.includes('onConfirm();\n                onCancel();'), 'confirm chạy onConfirm rồi onCancel');
assert.ok(cfmSrc.includes('matchInput === requireMatch') && cfmSrc.includes("setMatchInput('')"), 'khớp chính xác, đặt lại khi mở');
assert.ok(!cfmSrc.includes("'Escape'") && !cfmSrc.includes('calm-dlg-backdrop'), 'nền và Esc không đóng');
console.log('✓ 4. ConfirmModal: mặc định Hủy / Xác nhận, requireMatch tắt nút tới khi khớp, destructive đỏ, nền/Esc không đóng');

// ── 5. Toast xếp chồng (SH-004…010) ────────────────────────────────────────────────────────────
const toasts = [
  { id: 't1', type: 'error', message: 'Lỗi máy chủ', actionLabel: 'Thử lại', onAction: noop },
  { id: 't2', type: 'success', message: 'Đã lưu' },
  { id: 't3', type: 'info', message: 'Đang làm mới dữ liệu toàn hệ thống...' },
  { id: 't4', type: 'loading', message: 'Chờ' },
  { id: 't5', type: 'info', message: 'Thứ năm', title: 'Tiêu đề riêng' },
];
html = renderToStaticMarkup(h(StackingToast.default, { toasts, onDismiss: noop }));
assert.ok(html.startsWith('<div class="fp-calm u070-zone"') && html.includes('role="region"') && html.includes('aria-label="Thông báo hệ thống"'));
assert.equal(count(html, 'role="alert"'), 1, 'error → role=alert');
assert.equal(count(html, 'role="status"'), 4, 'còn lại role=status');
for (const title of ['Thành công', 'Đã xảy ra lỗi', 'Thông báo', 'Đang xử lý...', 'Tiêu đề riêng']) assert.ok(html.includes(`<b>${title}</b>`), title);
assert.equal(count(html, 'aria-label="Đóng thông báo"'), 5);
assert.ok(/<button[^>]*class="u070-act"[^>]*>Thử lại<\/button>/.test(html), 'nút hành động actionLabel');
assert.equal(count(html, 'class="u070-bar"'), 4, 'loading không có thanh đếm ngược');
assert.equal(count(html, '--o:0'), 1, 'toast thứ 5 ẩn (tối đa 4 hiển thị)');
assert.ok(html.includes('--y:-14px') && html.includes('--y:-42px'), 'xếp chồng khi thu gọn');
assert.equal(renderToStaticMarkup(h(StackingToast.default, { toasts: [], onDismiss: noop })), '');
const toastSrc = src('components/ui/LucianStackingToast.tsx');
assert.ok(toastSrc.includes('t.durationMs || 4500') && toastSrc.includes("t.type === 'loading' ? Infinity") && toastSrc.includes('Math.abs(dx) > 90') && toastSrc.includes('-(i * 76)') && toastSrc.includes("toast.type === 'error' ? 'alert' : 'status'"));
assert.ok(toastSrc.includes('toast.onAction?.();\n                  onDismiss(toast.id);'), 'nút hành động chạy rồi đóng');
assert.ok(toastSrc.includes("if (e.pointerType === 'mouse') setIsOpen(true)"), 'hover chuột mở rộng (chạm không tạm dừng)');
console.log('✓ 5. Toast: vùng aria-label, alert/status, tiêu đề mặc định 4 loại, nút Đóng, hành động, tối đa 4, 4500 ms / vuốt 90 px / 76 px');

// ── 6. Undo snackbar (SH-011) ───────────────────────────────────────────────────────────────────
html = renderToStaticMarkup(h(UndoSnackbarProvider, null, h('span', null, 'child')));
assert.equal(html, '<span>child</span>', 'host không mount khi idle');
const undoSrc = src('components/ui/LucianUndoSnackbar.tsx');
assert.ok(undoSrc.includes('(isOpen || activeAction) &&'), 'host có điều kiện (bottom-tab-bar.test giữ chuỗi này)');
assert.ok(undoSrc.includes('activeAction.durationMs || 5000') && undoSrc.includes('aria-label="Hoàn tác thao tác"') && undoSrc.includes('Hoàn tác\n') && undoSrc.includes('actionRef.current.onCommit();'));
assert.ok(undoSrc.includes('className="fp-calm u071-snack-host"'));
const css071 = src('components/ui/lucian-071.css');
assert.ok(css071.includes('pointer-events: none;') && css071.includes('visibility: hidden;') && css071.includes('.u071-snack.is-open') && css071.includes('pointer-events: auto;') && css071.includes('visibility: visible;'));
console.log('✓ 6. Undo snackbar: không mount khi idle, 5000 ms, Hoàn tác (aria-label), trigger mới commit cái cũ, CSS ẩn không nuốt click');

// ── 7. Bảng lệnh (SH-100…122) ───────────────────────────────────────────────────────────────────
const Icon = () => h('svg');
const cmd = (id: string, category: string, title: string, subtitle?: string, keywords: string[] = []) => ({ id, category, title, subtitle, icon: Icon, keywords, action: noop });
const all = [
  cmd('nav-dashboard', 'NAVIGATION', 'Bảng điều khiển', 'Tổng quan giám sát GPS và chấm công', ['bảng điều khiển', '']),
  cmd('nav-reconciliation', 'NAVIGATION', 'Công & Lương', 'Bảng công tháng, cần kiểm tra và phát hành lương', ['công & lương', 'timesheets']),
  ...Array.from({ length: 12 }, (_, i) => cmd(`emp-${i}`, 'EMPLOYEES', `Nhân viên ${i} (NV00${i})`, 'Phòng ban: Kỹ thuật', [`nhân viên ${i}`])),
  cmd('action-theme', 'ACTIONS', 'Đổi giao diện Sáng / Tối', 'Chuyển đổi theme Light / Dark Mode', ['theme', 'dark', 'light', 'sang', 'toi']),
  cmd('action-refresh', 'ACTIONS', 'Làm mới dữ liệu', 'Tải lại toàn bộ dữ liệu mới nhất từ máy chủ', ['refresh', 'lam moi', 'reload', 'sync']),
  cmd('action-notifications', 'ACTIONS', 'Xem thông báo mới', 'Mở trung tâm thông báo và cảnh báo', ['thong bao', 'notification', 'chuong', 'tin nhan']),
  cmd('action-logout', 'ACTIONS', 'Đăng xuất tài khoản', 'Thoát phiên làm việc an toàn', ['dang xuat', 'logout', 'thoat']),
];
assert.equal(filterCommands(all, '').length, all.length);
assert.deepEqual(filterCommands(all, 'lam moi').map((c: { id: string }) => c.id), ['action-refresh'], 'từ khoá không dấu');
assert.deepEqual(filterCommands(all, 'CÔNG & LƯƠNG').map((c: { id: string }) => c.id), ['nav-reconciliation'], 'không phân biệt hoa thường trên title');
assert.deepEqual(filterCommands(all, 'thoát phiên').map((c: { id: string }) => c.id), ['action-logout'], 'khớp subtitle');
assert.equal(filterCommands(all, 'abc').length, 0);
const grouped = groupCommands(all);
assert.equal(grouped.nav.length, 2); assert.equal(grouped.emp.length, 10, 'tối đa 10 nhân viên'); assert.equal(grouped.act.length, 4);
const renderPalette = (props: Record<string, unknown>) =>
  renderToStaticMarkup(h(CommandPaletteView, { searchQuery: '', onQueryChange: noop, grouped, resultCount: all.length, selectedIndex: 0, onClose: noop, ...props }));
html = renderPalette({});
assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('aria-label="Thanh tìm kiếm và điều hướng nhanh"'));
assert.ok(html.includes('placeholder="Tìm chức năng, nhân viên hoặc hành động... (Esc để đóng)"') && html.includes('>ESC<'));
assert.ok(html.includes('Điều hướng trang') && html.includes('Nhân viên hiện trường') && html.includes('Hành động an toàn'));
assert.equal(count(html, 'role="option"'), 16, '2 nav + 10 nhân viên + 4 hành động');
assert.equal(count(html, 'aria-selected="true"'), 1);
assert.ok(/aria-selected="true"[^>]*>[^]*?Bảng điều khiển/.test(html), 'mục đầu được chọn');
assert.ok(html.includes('Chọn mục') && html.includes('>Mở<') === false && html.includes(' Mở</span>') && html.includes(' Đóng</span>') && html.includes('Bảo Long Scrap Hub Quick Command'));
html = renderPalette({ selectedIndex: 2 });
assert.ok(/aria-selected="true"[^>]*>[^]*?Nhân viên 0 \(NV000\)/.test(html), 'chỉ số chọn chạy liên tục qua các nhóm');
html = renderPalette({ searchQuery: 'abc', grouped: { nav: [], emp: [], act: [] }, resultCount: 0 });
assert.ok(html.includes('Không tìm thấy kết quả phù hợp cho &quot;abc&quot;') && !html.includes('role="option"'));
const paletteSrc = src('components/navigation/LucianCommandPalette.tsx');
assert.ok(paletteSrc.includes("e.key.toLowerCase() === 'k'") && paletteSrc.includes('e.preventDefault()') && paletteSrc.includes("'open-command-palette'") && paletteSrc.includes("e.key === 'Escape' && isOpen"), 'Ctrl/Cmd+K, Esc, sự kiện mở');
assert.ok(paletteSrc.includes('/api/v1/employees`') && paletteSrc.includes('30000'), 'SH-118 giữ nguyên (route không tồn tại, 404 nuốt)');
assert.ok(paletteSrc.includes("localStorage.setItem('fp_theme'") && paletteSrc.includes("classList.add('dark')"), 'SH-119 giữ nguyên');
assert.ok(paletteSrc.includes('invalidateOperationalCache();') && paletteSrc.includes("new CustomEvent('refresh-data')") && paletteSrc.includes("new CustomEvent('leaves-updated')") && paletteSrc.includes('Đang làm mới dữ liệu toàn hệ thống...'), 'SH-120 giữ nguyên');
assert.ok(paletteSrc.includes("new CustomEvent('open-notifications-dropdown')"), 'SH-121 giữ nguyên');
assert.ok(paletteSrc.includes("removeToken();\n    router.push('/login');"), 'SH-122 giữ nguyên');
assert.ok(paletteSrc.includes("new CustomEvent('select-dashboard-employee'") && paletteSrc.includes('}, 150);'));
assert.ok(paletteSrc.includes("from '@/config/navItems'") && !paletteSrc.includes('navConfigs'));
assert.ok(paletteSrc.includes("e.key === 'ArrowDown'") && paletteSrc.includes("e.key === 'ArrowUp'") && paletteSrc.includes("e.key === 'Enter'") && paletteSrc.includes("scrollIntoView({ block: 'nearest' })") && paletteSrc.includes('inputRef.current?.focus(), 50'));
console.log('✓ 7. Bảng lệnh: dialog + ô tìm + ESC, 3 nhóm, chọn/rỗng/footer, lọc không dấu, tối đa 10 nhân viên, 4 lệnh hành động giữ nguyên');

// ── 8. GfxQualitySwitch — lưới đầy đủ trong Cài đặt (SH-176 / SH-300) ─────────────────────────
html = renderToStaticMarkup(h(GfxQualitySwitch, {}));
assert.ok(html.includes('Hiệu ứng 3D') && html.includes('role="radiogroup"') && html.includes('aria-label="Chất lượng hiệu ứng 3D"'));
assert.equal(count(html, 'role="radio"'), 4);
assert.equal(count(html, 'aria-checked="true"'), 1);
assert.ok(/aria-checked="true"[^>]*title="Tự điều chỉnh theo máy"/.test(html), 'mặc định Tự động (auto)');
for (const label of ['Tự động', 'Cao', 'Thấp', 'Tắt']) assert.ok(html.includes(label), label);
assert.ok(html.includes('Mức: high'), 'chip mức (SSR: high)');
assert.ok(html.includes('*Tự động dừng render khi ẩn tab hoặc canvas ngoài màn hình.'));
const gfxSrc = src('components/three/GfxQualitySwitch.tsx');
assert.ok(gfxSrc.includes("state.tier === 'off' ? 'Đã tắt' : `Mức: ${state.tier}`") && gfxSrc.includes('onClick={() => setSetting(opt.id)}'));
assert.ok(gfxSrc.includes('aria-haspopup="menu"') && gfxSrc.includes("e.key === 'Escape'") && gfxSrc.includes('triggerButtonRef.current?.focus()'), 'nhánh compact (popover rail) giữ nguyên');
console.log('✓ 8. Bộ chọn 3D trong Cài đặt: radiogroup 4 lựa chọn, chip mức, ghi chú; popover rail không đổi');

console.log('\n=== CALM DIALOGS PASS ===');
