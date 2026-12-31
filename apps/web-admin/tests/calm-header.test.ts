import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

console.log('=== CALM HEADER: TIÊU ĐỀ ROUTE, TÌM KIẾM, THÔNG BÁO, MENU TÀI KHOẢN ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
let pathname = '/leaves';
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/navigation') return { usePathname: () => pathname, useRouter: () => ({ push() {} }) };
  if (id === '@/components/NotificationCenter') return { __esModule: true, default: () => React.createElement('div', { 'data-stub': 'notification-center' }) };
  if (id === '@/components/MySessionsDialog' || id === '@/components/SettingsModal' || id === '@/components/SupportModal') return { __esModule: true, default: () => null };
  if (id === '@/lib/auth') return { ...originalRequire.call(this, id), getUserInfo: () => ({ username: 'cuong', role: 'SUPER_ADMIN' }), logoutCurrentSession: async () => true };
  return originalRequire.apply(this, arguments as any);
};
const header = require('../src/components/calm/CalmHeader');
Module.prototype.require = originalRequire;
const { CalmHeader, CalmAccountMenu, getRouteTitle, ROUTE_TITLES, ACCOUNT_MENU_ITEMS, getRoleAvatarTone } = header;

const count = (html: string, needle: string) => html.split(needle).length - 1;
const render = () => renderToStaticMarkup(React.createElement(CalmHeader));

// 1. Tiêu đề route (SH-052): bảng ROUTE_TITLES giữ nguyên + fallback segment đầu rồi "Bảng điều khiển"
assert.deepEqual(ROUTE_TITLES, {
  '/': 'Bảng điều khiển',
  '/accounting': 'Kế toán nội bộ',
  '/timesheets': 'Công & Lương',
  '/payroll': 'Công & Lương',
  '/leaves': 'Đơn nghỉ phép',
  '/reports': 'Báo cáo',
  '/organization': 'Phòng ban & Đội nhóm',
  '/accounts': 'Tài khoản',
  '/employees': 'Nhân viên',
  '/audit-log': 'Nhật ký',
  '/website': 'Website',
  '/gallery': 'Thư viện ảnh',
  '/contracts': 'Hồ sơ và hợp đồng',
  '/help': 'Hướng dẫn',
  '/it-guides': 'Hướng dẫn kỹ thuật',
  '/sessions': 'Phiên đăng nhập',
  '/system-health': 'Hệ thống',
  '/reconciliation': 'Đối soát',
  '/dev': 'Dev',
});
assert.equal(getRouteTitle('/accounting/bank'), 'Kế toán nội bộ');
assert.equal(getRouteTitle('/payroll/12'), 'Công & Lương');
assert.equal(getRouteTitle('/employees/7'), 'Nhân viên');
assert.equal(getRouteTitle('/unknown/x'), 'Bảng điều khiển');
assert.equal(getRouteTitle('/'), 'Bảng điều khiển');
console.log('✓ 1. ROUTE_TITLES + getRouteTitle giữ nguyên như Header.tsx');

// 2. Render: h1 route với biểu tượng mục (bố cục làm mới 06/11/2026: bỏ nhãn "Không gian làm việc"), vai trò tiếng Việt, nút Về Trang chủ (mobile, ≠ /)
let html = render();
assert.ok(/<h1[^>]*>Đơn nghỉ phép<\/h1>/.test(html), 'h1 = tiêu đề route');
assert.equal(count(html, '<h1'), 1);
assert.ok(!html.includes('Không gian làm việc'), 'không còn nhãn phụ trên tiêu đề');
assert.ok(html.includes('class="calm-header-section-icon calm-only-desktop"'), 'biểu tượng của mục đang mở cạnh tiêu đề');
// SSR chưa chạy useEffect đọc tài khoản → vai trò mặc định ADMIN, hiển thị bằng tiếng Việt
assert.ok(html.includes('>Quản trị viên<') && !html.includes('>ADMIN<'), 'vai trò hiển thị bằng tiếng Việt');
assert.ok(/<button[^>]*title="Về Trang chủ"[^>]*aria-label="Về Trang chủ"/.test(html), 'nút Về Trang chủ');
pathname = '/';
html = render();
assert.ok(/<h1[^>]*>Bảng điều khiển<\/h1>/.test(html));
assert.ok(!html.includes('Về Trang chủ'), 'ở / không có nút Về Trang chủ');
pathname = '/leaves';
console.log('✓ 2. h1 theo route + biểu tượng mục, không nhãn phụ, vai trò tiếng Việt, nút Về Trang chủ chỉ khi ≠ /');

// 3. Tìm kiếm (SH-053/054): trên máy tính ở menu trái (calm-rail.test), header giữ nút của điện thoại; real-time tĩnh (SH-055), chuông (SH-056/130)
html = render();
assert.equal(count(html, 'aria-label="Mở tìm kiếm nhanh"'), 1, 'header còn một nút tìm kiếm (điện thoại)');
assert.ok(html.includes('title="Tìm kiếm &amp; Điều hướng (Ctrl+K)"'));
assert.ok(!html.includes('Tìm kiếm nhanh...'), 'ô tìm kiếm máy tính đã chuyển sang menu trái');
assert.ok(html.includes('title="Hệ thống Real-time đang hoạt động"'));
assert.ok(html.includes('class="ekg-monitor"') || html.includes('ekg-monitor'), 'icon EKG giữ animation hôm nay');
assert.ok(html.includes('data-stub="notification-center"'), 'NotificationCenter giữ nguyên component');
console.log('✓ 3. Nút tìm kiếm của điện thoại, chỉ báo real-time tĩnh, NotificationCenter được mount');

// 4. Nút tài khoản (SH-057)
assert.ok(/<button[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"[^>]*aria-label="Menu tài khoản"/.test(html) || /<button[^>]*aria-label="Menu tài khoản"/.test(html));
assert.ok(html.includes('aria-haspopup="menu"') && html.includes('aria-label="Menu tài khoản"') && html.includes('aria-expanded="false"'));
assert.ok(!html.includes('role="menu"'), 'menu đóng mặc định');
assert.equal(getRoleAvatarTone('SUPER_ADMIN'), 'super');
assert.equal(getRoleAvatarTone('IT'), 'it');
assert.equal(getRoleAvatarTone('ADMIN'), 'default');
assert.equal(getRoleAvatarTone('ACCOUNTANT'), 'default');
console.log('✓ 4. Nút Menu tài khoản: aria-haspopup/aria-expanded; màu avatar theo vai trò');

// 5. Menu 5 mục (thêm Mã hai lớp, B116 GĐ3) đúng nhãn + thứ tự (SH-058…061)
const menuHtml = renderToStaticMarkup(React.createElement(CalmAccountMenu, { open: true, onSelect: () => {} }));
assert.ok(menuHtml.includes('role="menu"'));
assert.equal(count(menuHtml, 'role="menuitem"'), 5);
const labels = Array.from(menuHtml.matchAll(/role="menuitem"[^>]*>(?:<svg[^]*?<\/svg>)?([^<]+)</g)).map((m) => m[1].trim().replace(/&amp;/g, '&'));
assert.deepEqual(labels, ['Cài đặt hệ thống', 'Hỗ trợ & Tài liệu', 'Thiết bị & phiên đăng nhập', 'Mã hai lớp khi đăng nhập', 'Đăng xuất']);
assert.deepEqual(ACCOUNT_MENU_ITEMS.map((i: { action: string }) => i.action), ['settings', 'support', 'sessions', 'twofactor', 'logout']);
assert.equal(renderToStaticMarkup(React.createElement(CalmAccountMenu, { open: false, onSelect: () => {} })), '', 'đóng → không render');
console.log('✓ 5. Menu tài khoản 5 mục đúng nhãn/thứ tự, không render khi đóng');

// 6. Hợp đồng hành vi (chuỗi là hành vi được ma trận khoá): logout thu hồi phiên server, sự kiện mở palette, Esc + click ngoài
const src = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/CalmHeader.tsx'), 'utf-8');
assert.ok(src.includes('logoutCurrentSession().finally(') && src.includes("window.location.href = '/login'"), 'Đăng xuất header = logoutCurrentSession().finally(location.href=/login)');
assert.equal(src.split("new CustomEvent('open-command-palette')").length - 1, 1, 'nút tìm kiếm của header phát open-command-palette');
assert.ok(src.includes("'Escape'") && src.includes("'mousedown'"), 'đóng menu bằng Esc + click ngoài');
assert.ok(src.includes('setShowSettings(true)') && src.includes('setShowSupport(true)') && src.includes('setShowSessions(true)'));
assert.ok(src.includes('<SettingsModal') && src.includes('<SupportModal') && src.includes('<MySessionsDialog'), 'ba modal được mount từ header');
assert.ok(!src.includes('md:pl-8'));
assert.ok(!src.includes('GuideEntry'));
const css = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/calm-header.css'), 'utf-8');
assert.ok(/\.calm-header\s*\{[^}]*z-index: 4000;/.test(css), 'header z-index 4000 như hôm nay');
assert.ok(/\.calm-header\s*\{[^}]*position: sticky;/.test(css));
console.log('✓ 6. Hành vi menu/logout/palette/Esc giữ nguyên; header dính z-index 4000');

console.log('\n=== CALM HEADER PASS ===');
