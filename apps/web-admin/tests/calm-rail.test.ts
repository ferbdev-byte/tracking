import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { NavItemConfig } from '../src/config/navItems';

// Test hành vi của CalmRail (thay cho test grep LucianSideRail): render thật bằng react-dom/server,
// mock module như tests/developer-route-guard.test.ts.
console.log('=== CALM RAIL: A11Y, VAI TRÒ, BADGE, NHÓM, THU GỌN ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  // lucide-react nằm ở node_modules gốc monorepo (React khác bản với react-dom/server cục bộ) → stub icon thuần
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') {
    return {
      __esModule: true,
      default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children),
    };
  }
  if (id === 'next/navigation') return { usePathname: () => '/', useRouter: () => ({ push() {} }) };
  if (id === '@/components/providers/DeveloperAccessProvider') return { useDeveloperAccess: () => false };
  if (id === '@/components/three/GfxQualitySwitch') return { __esModule: true, default: () => React.createElement('div', { 'data-stub': 'gfx' }) };
  if (id === '@/lib/operationalCache') return { operationalFetch: async () => ({ ok: false }) };
  if (id === '@/hooks/useVisibilityInterval') return { useVisibilityInterval: () => {} };
  return originalRequire.apply(this, arguments as any);
};
// navItems phải nạp SAU khi cài hook để icon trong NAV_ITEMS là stub (không phải lucide thật)
const { NAV_ITEMS, filterNavItems } = require('../src/config/navItems') as {
  NAV_ITEMS: NavItemConfig[];
  filterNavItems: (items: NavItemConfig[], role: string | null, dev: boolean) => NavItemConfig[];
};
const { CalmRailView } = require('../src/components/calm/CalmRail');
const { countPendingLeaves } = require('../src/components/calm/usePendingLeaveCount');
const railState = require('../src/components/calm/railState');
Module.prototype.require = originalRequire;

type Props = Partial<React.ComponentProps<typeof CalmRailView>>;
const noop = () => {};
const render = (props: Props) =>
  renderToStaticMarkup(
    React.createElement(CalmRailView, {
      items: filterNavItems(NAV_ITEMS, 'SUPER_ADMIN', false),
      pathname: '/leaves',
      isWide: true,
      pendingLeaveCount: 0,
      user: { username: 'cuong', role: 'SUPER_ADMIN' },
      onToggle: noop,
      onLogout: noop,
      gfxSlot: React.createElement('div', { 'data-stub': 'gfx' }),
      ...props,
    })
  );
const count = (html: string, needle: string) => html.split(needle).length - 1;

// 1. Khung + aria-label y hệt hôm nay
let html = render({});
assert.ok(html.includes('aria-label="Điều hướng chính Side Rail"'), 'aria-label rail giữ nguyên');
assert.ok(html.includes('aria-label="Menu chính"'), 'nav aria-label giữ nguyên');
assert.ok(html.includes('class="calm-rail expanded"'), 'class expanded');
assert.ok(/<a[^>]*href="\/"[^>]*class="calm-rail-brand"/.test(html), 'logo → /');
console.log('✓ 1. aria-label "Điều hướng chính Side Rail" + "Menu chính", logo về /');

// 2. aria-current="page" đúng một mục, theo quy tắc hôm nay
assert.equal(count(html, 'aria-current="page"'), 1);
assert.ok(/<a[^>]*href="\/leaves"[^>]*aria-current="page"/.test(html), '/leaves active');
html = render({ pathname: '/payroll/9' });
assert.ok(/<a[^>]*href="\/timesheets"[^>]*aria-current="page"/.test(html), '/payroll/* → Công & Lương active');
html = render({ pathname: '/accounting/bank' });
assert.ok(/<a[^>]*href="\/accounting"[^>]*aria-current="page"/.test(html), '/accounting/* → Kế toán active');
html = render({ pathname: '/' });
assert.equal(count(html, 'aria-current="page"'), 1);
assert.ok(/<a[^>]*href="\/"[^>]*class="calm-rail-item active"[^>]*aria-current="page"/.test(html), '/ chỉ active khi bằng đúng');
console.log('✓ 2. aria-current="page" duy nhất, quy tắc tiền tố + payroll/reconciliation giữ nguyên');

// 3. Nhóm theo vai trò
html = render({});
for (const g of ['Hiện trường', 'Tài chính', 'Nhân sự', 'Tổ chức', 'Hệ thống']) assert.ok(html.includes(`>${g}<`), `nhóm ${g}`);
assert.ok(!html.includes('>Nhà phát triển<'), 'SUPER_ADMIN không developer: không có nhóm Nhà phát triển');
assert.ok(html.indexOf('>Hiện trường<') < html.indexOf('>Tài chính<') && html.indexOf('>Tài chính<') < html.indexOf('>Nhân sự<'), 'thứ tự nhóm');
assert.ok(html.indexOf('href="/accounting"') < html.indexOf('href="/timesheets"'), 'Kế toán trước Công & Lương');
html = render({ items: filterNavItems(NAV_ITEMS, 'ACCOUNTANT', false), user: { username: 'kt', role: 'ACCOUNTANT' } });
// DECISIONS-2026-11-03 §2: ACCOUNTANT không có Bảng điều khiển / Thư viện ảnh → không nhóm Hiện trường; logo → /accounting
assert.ok(html.includes('>Tài chính<') && !html.includes('>Hiện trường<'));
assert.ok(/<a[^>]*href="\/accounting"[^>]*class="calm-rail-brand"/.test(html) && !html.includes('href="/"'), 'ACCOUNTANT: logo → /accounting');
for (const g of ['Nhân sự', 'Tổ chức', 'Hệ thống', 'Nhà phát triển']) assert.ok(!html.includes(`>${g}<`), `ACCOUNTANT không có nhóm ${g}`);
assert.ok(!html.includes('href="/leaves"') && !html.includes('href="/help"'));
html = render({ items: filterNavItems(NAV_ITEMS, 'IT', true) });
assert.ok(html.includes('>Nhà phát triển<') && html.includes('href="/dev"') && html.includes('href="/system-health"') && html.includes('href="/sessions"'));
assert.ok(!html.includes('href="/accounting"'), 'IT không thấy /accounting');
html = render({ items: filterNavItems(NAV_ITEMS, 'IT', false) });
assert.ok(!html.includes('href="/dev"') && !html.includes('>Nhà phát triển<'), 'IT không developer: ẩn devOnly và nhóm rỗng');
console.log('✓ 3. Nhóm hiện theo mục còn lại sau lọc vai trò; nhóm rỗng ẩn');

// 4. Badge đơn nghỉ phép
html = render({ pendingLeaveCount: 3 });
assert.ok(html.includes('aria-label="3 đơn nghỉ phép chờ duyệt"'), 'badge aria-label giữ nguyên');
assert.ok(/href="\/leaves"[^]*?aria-label="3 đơn nghỉ phép chờ duyệt">3</.test(html), 'badge nằm trong mục Đơn nghỉ phép');
html = render({ pendingLeaveCount: 120 });
assert.ok(html.includes('>99+<'), 'cap 99+');
html = render({ pendingLeaveCount: 0 });
assert.ok(!html.includes('đơn nghỉ phép chờ duyệt'), '0 → không badge');
html = render({ items: filterNavItems(NAV_ITEMS, 'IT', false), pendingLeaveCount: 5 });
assert.ok(!html.includes('đơn nghỉ phép chờ duyệt'), 'vai trò không thấy /leaves → không badge');
assert.equal(countPendingLeaves([{ status: 'PENDING' }, { status: 'APPROVED' }, { status: 'PENDING' }]), 2);
assert.equal(countPendingLeaves({ data: [{ status: 'PENDING' }] }), 1);
assert.equal(countPendingLeaves(null), 0);
console.log('✓ 4. Badge PENDING: aria-label, cap 99+, ẩn khi 0 hoặc không có quyền; đếm từ mảng / {data}');

// 5. Thu gọn / mở rộng
html = render({ isWide: true });
assert.ok(html.includes('aria-expanded="true"') && html.includes('aria-label="Thu gọn menu điều hướng"'));
assert.ok(!/<a[^>]*class="calm-rail-item[^"]*"[^>]*title=/.test(html), 'mở rộng: không tooltip title trên mục');
html = render({ isWide: false });
assert.ok(html.includes('class="calm-rail collapsed"'));
assert.ok(html.includes('aria-expanded="false"') && html.includes('aria-label="Mở rộng menu điều hướng"'));
assert.ok(/<a[^>]*href="\/leaves"[^>]*title="Đơn nghỉ phép"/.test(html), 'thu gọn: tooltip title tên mục');
assert.ok(html.includes('>Đơn nghỉ phép</span>'), 'thu gọn: nhãn vẫn còn trong DOM (sr-only) để giữ tên truy cập');
console.log('✓ 5. aria-expanded / aria-label nút Thu gọn, tooltip khi thu gọn, nhãn không mất tên truy cập');

// 6. Thứ tự: nav → GFX → toggle → footer; footer có avatar/username/role/Đăng xuất
html = render({});
const idx = (s: string) => { const i = html.indexOf(s); assert.ok(i >= 0, `thiếu ${s}`); return i; };
assert.ok(idx('class="calm-rail-nav"') < idx('data-stub="gfx"') && idx('data-stub="gfx"') < idx('class="calm-rail-toggle-section"') && idx('class="calm-rail-toggle-section"') < idx('class="calm-rail-footer"'), 'thứ tự nav → 3D → Thu gọn → footer');
assert.ok(html.includes('>cuong<') && html.includes('>Quản trị cấp cao<'), 'vai trò hiển thị bằng tiếng Việt (web restyle 06/11/2026)');
assert.ok(/<button[^>]*class="calm-rail-logout"[^>]*title="Đăng xuất"[^>]*aria-label="Đăng xuất"/.test(html) || /<button[^>]*aria-label="Đăng xuất"[^>]*class="calm-rail-logout"/.test(html), 'nút Đăng xuất');
assert.ok(html.includes('>CU<'), 'monogram từ username');
html = render({ user: null });
assert.ok(html.includes('>Admin<') && html.includes('>Quản trị viên<'), 'fallback Admin / vai trò ADMIN (hiển thị tiếng Việt)');
// Bố cục làm mới (06/11/2026): khối logo vẫn không có nút; ô tìm kiếm nhanh nằm ngay sau logo, trước menu.
const searchAt = html.indexOf('class="calm-rail-search"');
const headEnd = html.lastIndexOf('<button', searchAt);
assert.ok(searchAt > 0 && headEnd > 0 && !html.slice(0, headEnd).includes('<button'), 'khối logo không có nút');
assert.ok(searchAt < html.indexOf('class="calm-rail-nav"'), 'tìm kiếm nằm trước menu');
assert.ok(/<button[^>]*class="calm-rail-search"[^>]*aria-label="Mở tìm kiếm nhanh"[^>]*title="Tìm kiếm nhanh hoặc gõ lệnh \(Ctrl\+K\)"/.test(html) && html.includes('Ctrl K'), 'tìm kiếm nhanh của máy tính ở menu trái');
const railSearchSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/CalmRail.tsx'), 'utf-8');
assert.equal(railSearchSrc.split("new CustomEvent('open-command-palette')").length - 1, 1, 'ô tìm kiếm ở menu trái phát open-command-palette');
console.log('✓ 6. Footer avatar/username/role/Đăng xuất, fallback Admin, khối logo sạch');

// 7. Hợp đồng runtime của container (localStorage + sự kiện + poll) — chuỗi khoá là API công khai
const railSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/CalmRail.tsx'), 'utf-8');
const stateSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/railState.ts'), 'utf-8');
const pollSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/usePendingLeaveCount.ts'), 'utf-8');
assert.ok(stateSrc.includes("'fp_siderail_expanded'") && stateSrc.includes("'fp-siderail-toggle'") && stateSrc.includes("'storage'"));
assert.ok(pollSrc.includes("'leaves-updated'") && pollSrc.includes('useVisibilityInterval(') && pollSrc.includes('60000') && pollSrc.includes('10000') && pollSrc.includes('/api/v1/leaves'));
assert.ok(railSrc.includes('aria-expanded={isWide}'));
assert.ok(railSrc.includes('removeToken();') && railSrc.includes("router.push('/login')"), 'Đăng xuất rail: removeToken + router.push như hôm nay');
assert.ok(railSrc.includes('usePendingLeaveCount()') && railSrc.includes('useSyncExternalStore(subscribeSideRail'));
console.log('✓ 7. Container: fp_siderail_expanded + storage/fp-siderail-toggle, poll leaves 60 s / cache 10 s / leaves-updated, Đăng xuất giữ hành vi');

// 8. railState thuần: đọc/ghi localStorage + phát sự kiện
{
  const store = new Map<string, string>();
  const events: string[] = [];
  const g = globalThis as any;
  const prevLs = g.localStorage; const prevWin = g.window;
  g.localStorage = { getItem: (k: string) => (store.has(k) ? store.get(k)! : null), setItem: (k: string, v: string) => { store.set(k, v); } };
  g.window = { dispatchEvent: (e: any) => { events.push(e.type); return true; }, addEventListener() {}, removeEventListener() {} };
  try {
    assert.equal(railState.readSideRailExpanded(), true, 'mặc định mở');
    railState.toggleSideRailExpanded(true);
    assert.equal(store.get('fp_siderail_expanded'), 'false');
    assert.equal(railState.readSideRailExpanded(), false);
    railState.toggleSideRailExpanded(false);
    assert.equal(store.get('fp_siderail_expanded'), 'true');
    assert.deepEqual(events, ['fp-siderail-toggle', 'fp-siderail-toggle']);
  } finally { g.localStorage = prevLs; g.window = prevWin; }
}
console.log('✓ 8. railState: mặc định mở, toggle ghi localStorage và phát fp-siderail-toggle');

// 9. CSS: z-index 3000, 240/76 px (bố cục làm mới 06/11/2026; trước là 232), focus ring, icon xoay khi thu gọn, ẩn dưới md
const css = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/calm-rail.css'), 'utf-8');
const z = css.match(/\.calm-rail\s*\{[^}]*z-index:\s*(\d+);/);
assert.ok(z && parseInt(z[1], 10) === 3000, 'z-index rail = 3000');
assert.ok(css.includes('--calm-rail-expanded: 240px') && css.includes('--calm-rail-collapsed: 76px'));
assert.ok(css.includes('.calm-rail-toggle:focus-visible') && css.includes('outline: 2px solid var(--calm-focus);'));
assert.ok(css.includes('.calm-rail.collapsed .calm-rail-toggle-icon') && css.includes('transform: rotate(180deg);'));
assert.ok(/max-width:\s*767\.98px\)\s*\{\s*\.calm-rail\s*\{\s*display:\s*none !important/.test(css), 'ẩn rail dưới 768px');
assert.ok(!css.includes('right: -13px'));
console.log('✓ 9. CSS: z-index 3000, 232/76 px, focus-visible, rotate(180deg), ẩn mobile');

console.log('\n=== CALM RAIL PASS ===');
