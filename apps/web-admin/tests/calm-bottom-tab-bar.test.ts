import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { NavItemConfig } from '../src/config/navItems';

console.log('=== CALM BOTTOM TAB BAR: 4 TAB + THÊM THEO VAI TRÒ, SHEET, BADGE ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') {
    return {
      __esModule: true,
      default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children),
    };
  }
  if (id === 'next/navigation') return { usePathname: () => '/', useRouter: () => ({ push() {} }) };
  if (id === '@/components/providers/DeveloperAccessProvider') return { useDeveloperAccess: () => false };
  if (id === '@/lib/operationalCache') return { operationalFetch: async () => ({ ok: false }) };
  if (id === '@/hooks/useVisibilityInterval') return { useVisibilityInterval: () => {} };
  return originalRequire.apply(this, arguments as any);
};
// navItems phải nạp SAU khi cài hook để icon trong NAV_ITEMS là stub (không phải lucide thật)
const { NAV_ITEMS, filterNavItems } = require('../src/config/navItems') as {
  NAV_ITEMS: NavItemConfig[];
  filterNavItems: (items: NavItemConfig[], role: string | null, dev: boolean) => NavItemConfig[];
};
const { CalmBottomTabBarView, MAX_PRIMARY_TABS } = require('../src/components/calm/CalmBottomTabBar');
Module.prototype.require = originalRequire;

const noop = () => {};
const render = (props: Record<string, unknown>) =>
  renderToStaticMarkup(
    React.createElement(CalmBottomTabBarView, {
      items: filterNavItems(NAV_ITEMS, 'SUPER_ADMIN', false),
      pathname: '/',
      pendingLeaveCount: 0,
      isSheetOpen: false,
      onToggleSheet: noop,
      onCloseSheet: noop,
      onLogout: noop,
      ...props,
    })
  );
const count = (html: string, needle: string) => html.split(needle).length - 1;
const tabLabels = (html: string) => Array.from(html.matchAll(/class="calm-tab-label">([^<]+)</g)).map((m) => m[1].replace(/&amp;/g, '&'));

assert.equal(MAX_PRIMARY_TABS, 4);

// 1. Khung tablist + aria-label hôm nay
let html = render({});
assert.ok(html.includes('aria-label="Điều hướng dưới cùng thiết bị di động"'));
assert.ok(html.includes('role="tablist"'));
assert.ok(!html.includes('disabled') && !html.includes('pointer-events: none'), 'không có cờ vô hiệu hoá');
console.log('✓ 1. nav aria-label + role="tablist", không disabled');

// 2. 4 tab đầu + "Thêm" theo vai trò (thứ tự TARGET-IA §3)
assert.deepEqual(tabLabels(html), ['Bảng điều khiển', 'Kế toán', 'Công & Lương', 'Đơn nghỉ phép', 'Thêm']);
assert.equal(count(html, 'role="tab"'), 5, 'SUPER_ADMIN: 4 tab + Thêm');
assert.ok(/<button[^>]*role="tab"[^>]*aria-haspopup="dialog"/.test(html) || /<button[^>]*aria-haspopup="dialog"[^>]*role="tab"/.test(html), 'Thêm là button role=tab aria-haspopup=dialog');
assert.ok(html.includes('aria-expanded="false"'));
html = render({ items: filterNavItems(NAV_ITEMS, 'ADMIN', false) });
assert.deepEqual(tabLabels(html), ['Bảng điều khiển', 'Công & Lương', 'Đơn nghỉ phép', 'Báo cáo', 'Thêm']);
html = render({ items: filterNavItems(NAV_ITEMS, 'ACCOUNTANT', false) });
assert.deepEqual(tabLabels(html), ['Kế toán', 'Công & Lương'], 'ACCOUNTANT: không Bảng điều khiển / Thư viện ảnh (DECISIONS-2026-11-03 §2)');
assert.equal(count(html, 'role="tab"'), 2, 'ACCOUNTANT: ≤ 4 mục → không có Thêm');
assert.ok(!html.includes('aria-haspopup="dialog"') && !html.includes('Đăng xuất'), 'ACCOUNTANT không có Thêm → không có Đăng xuất trong thanh');
html = render({ items: filterNavItems(NAV_ITEMS, 'IT', false) });
assert.deepEqual(tabLabels(html), ['Bảng điều khiển', 'Công & Lương', 'Nhật ký', 'Thư viện ảnh', 'Thêm']);
html = render({ items: filterNavItems(NAV_ITEMS, 'IT', true), isSheetOpen: true });
assert.deepEqual(tabLabels(html), ['Bảng điều khiển', 'Công & Lương', 'Nhật ký', 'Thư viện ảnh', 'Thêm'], 'IT+dev: Dev vào Thêm');
for (const href of ['/help', '/dev', '/system-health', '/sessions']) assert.ok(new RegExp(`<a[^>]*href="${href}"[^>]*class="calm-sheet-item`).test(html), `sheet IT+dev có ${href}`);
console.log('✓ 2. Bộ 4 tab + Thêm đúng cho SUPER_ADMIN / ADMIN / ACCOUNTANT / IT / IT+dev');

// 3. Mục đang mở: tab bằng đúng path (+ payroll/reconciliation → Công & Lương); Thêm sáng khi path bằng đúng mục phụ
html = render({ pathname: '/reconciliation' });
assert.ok(/<a[^>]*href="\/timesheets"[^>]*aria-selected="true"/.test(html));
assert.equal(count(html, 'aria-selected="true"'), 1);
html = render({ pathname: '/accounts' });
assert.ok(/<button[^>]*aria-selected="true"/.test(html), 'Thêm active khi path là mục phụ');
assert.ok(!/<a[^>]*aria-selected="true"/.test(html));
html = render({ pathname: '/accounting/bank' });
assert.equal(count(html, 'aria-selected="true"'), 0, 'tab so khớp bằng đúng như hôm nay');
console.log('✓ 3. aria-selected theo quy tắc hôm nay; Thêm sáng khi path bằng đúng mục phụ');

// 4. Badge đơn nghỉ phép khi mục nằm trong 4 tab
html = render({ pendingLeaveCount: 3 });
assert.ok(/href="\/leaves"[^]*?aria-label="3 đơn nghỉ phép chờ duyệt"/.test(html));
html = render({ pendingLeaveCount: 150 });
assert.ok(html.includes('>99+<'));
html = render({ items: filterNavItems(NAV_ITEMS, 'ACCOUNTANT', false), pendingLeaveCount: 3 });
assert.ok(!html.includes('đơn nghỉ phép'), 'không có tab Đơn nghỉ phép → không badge');
console.log('✓ 4. Badge PENDING trên tab Đơn nghỉ phép, cap 99+');

// 5. Sheet "Thêm"
html = render({ isSheetOpen: false });
assert.ok(!html.includes('role="dialog"'), 'đóng: không render sheet');
html = render({ isSheetOpen: true });
assert.ok(html.includes('aria-expanded="true"'));
assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('aria-label="Danh mục chức năng mở rộng"'));
assert.ok(html.includes('>Chức năng khác<'));
assert.ok(html.includes('aria-label="Đóng bảng chức năng"'));
assert.ok(html.includes('class="calm-sheet-backdrop"') && html.includes('aria-hidden="true"'));
for (const href of ['/reports', '/organization', '/accounts', '/audit-log', '/gallery', '/help']) assert.ok(new RegExp(`<a[^>]*href="${href}"[^>]*class="calm-sheet-item`).test(html), `sheet có ${href}`);
assert.ok(/<button[^>]*class="calm-sheet-logout"[^>]*>[^]*?Đăng xuất/.test(html), 'Đăng xuất trong sheet');
html = render({ isSheetOpen: true, pathname: '/accounts' });
assert.ok(/<a[^>]*href="\/accounts"[^>]*class="calm-sheet-item active"[^>]*aria-current="page"/.test(html) || /<a[^>]*href="\/accounts"[^>]*aria-current="page"/.test(html), 'mục phụ đang mở');
html = render({ items: filterNavItems(NAV_ITEMS, 'ACCOUNTANT', false), isSheetOpen: true });
assert.ok(!html.includes('role="dialog"'), 'không có mục phụ → không bao giờ có sheet');
console.log('✓ 5. Sheet role=dialog/aria-modal/aria-label, tiêu đề, nút đóng, lưới mục phụ, Đăng xuất');

// 6. Hợp đồng container + CSS (z-index giữ 3000/3100/3200, ẩn ≥ md)
const tsx = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/CalmBottomTabBar.tsx'), 'utf-8');
assert.ok(tsx.includes('setIsSheetOpen((prev) => !prev)'), 'nút Thêm toggle sheet');
assert.ok(tsx.includes('removeToken();') && tsx.includes("router.push('/login')"), 'Đăng xuất sheet: removeToken + router.push như hôm nay');
assert.ok(tsx.includes('usePendingLeaveCount()') && tsx.includes('filterNavItems(NAV_ITEMS'));
const css = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/calm-tabbar.css'), 'utf-8');
assert.ok(/\.calm-tabbar-wrapper\s*\{[^}]*z-index: 3000;/.test(css), 'tabbar z-index 3000');
assert.ok(/\.calm-sheet-backdrop\s*\{[^}]*z-index: 3100;/.test(css), 'backdrop z-index 3100');
assert.ok(/\.calm-sheet\s*\{[^}]*z-index: 3200;/.test(css), 'sheet z-index 3200');
assert.ok(/min-width:\s*768px\)\s*\{[^}]*\.calm-tabbar-wrapper[^}]*display:\s*none !important/.test(css), 'ẩn từ md');
assert.ok(css.includes('env(safe-area-inset-bottom'));
console.log('✓ 6. Container toggle/logout giữ hành vi; CSS z-index 3000/3100/3200, ẩn ≥ 768px, safe-area');

console.log('\n=== CALM BOTTOM TAB BAR PASS ===');
