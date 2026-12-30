import assert from 'node:assert/strict';
import {
  NAV_ITEMS,
  NAV_GROUPS,
  filterNavItems,
  groupNavItems,
  getPaletteNavItems,
  isRailItemActive,
  isTabItemActive,
} from '../src/config/navItems';

// Danh sách điều hướng dùng chung (rail, tab bar, bảng lệnh). Mảng vai trò từng mục phải đúng như
// LucianSideRail.tsx hôm nay; chỉ thứ tự (TARGET-IA §3) và nhóm là mới.
console.log('=== NAV_ITEMS: THỨ TỰ, VAI TRÒ, NHÓM, LỌC ===\n');

const hrefs = NAV_ITEMS.map((item) => item.href);
assert.deepEqual(hrefs, [
  '/',
  '/accounting',
  '/timesheets',
  '/leaves',
  '/reports',
  '/organization',
  '/accounts',
  '/website',
  '/audit-log',
  '/gallery',
  '/contracts',
  '/help',
  '/it-guides',
  '/dev',
  '/system-health',
  '/sessions',
]);
assert.equal(new Set(hrefs).size, hrefs.length, 'href không trùng');
console.log('✓ 1. Thứ tự 16 mục đúng TARGET-IA §3 (+ Hướng dẫn kỹ thuật chỉ IT 09/11/2026, + Website chỉ SUPER_ADMIN 10/11/2026, + Hồ sơ và hợp đồng 31/12/2026)');

const byHref = Object.fromEntries(NAV_ITEMS.map((item) => [item.href, item]));
const expectedRoles: Record<string, string[] | undefined> = {
  '/': ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'], // DECISIONS-2026-11-03 §2: bỏ ACCOUNTANT
  '/accounting': ['ACCOUNTANT', 'SUPER_ADMIN'],
  '/timesheets': undefined,
  '/leaves': ['SUPER_ADMIN', 'ADMIN', 'MANAGER'],
  '/reports': ['SUPER_ADMIN', 'ADMIN', 'MANAGER'],
  '/organization': ['SUPER_ADMIN', 'ADMIN'],
  '/accounts': ['SUPER_ADMIN', 'ADMIN'],
  '/website': ['SUPER_ADMIN'], // quản trị web công khai: chỉ SUPER_ADMIN (API cũng trả 403 cho vai trò khác)
  '/audit-log': ['IT', 'SUPER_ADMIN', 'ADMIN'],
  '/gallery': ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'], // DECISIONS-2026-11-03 §2: bỏ ACCOUNTANT
  '/contracts': ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'], // B266: Kế toán không xem
  '/help': ['SUPER_ADMIN', 'IT'],
  '/it-guides': ['IT'],
  '/dev': undefined,
  '/system-health': ['IT'],
  '/sessions': ['IT'],
};
for (const [href, roles] of Object.entries(expectedRoles)) {
  assert.deepEqual(byHref[href].roles, roles, `roles của ${href}`);
}
assert.ok(!byHref['/accounting'].roles!.includes('IT'), '/accounting không có IT');
assert.equal(byHref['/leaves'].badgeKey, 'leaves');
for (const href of ['/dev', '/system-health', '/sessions']) assert.equal(byHref[href].devOnly, true, `${href} devOnly`);
for (const href of hrefs.filter((h) => !['/dev', '/system-health', '/sessions'].includes(h))) assert.ok(!byHref[href].devOnly, `${href} không devOnly`);
console.log('✓ 2. Mảng vai trò / devOnly / badgeKey từng mục giữ nguyên như hôm nay');

const expectedGroups: Record<string, string> = {
  '/': 'Hiện trường',
  '/gallery': 'Hiện trường',
  '/accounting': 'Tài chính',
  '/timesheets': 'Tài chính',
  '/leaves': 'Nhân sự',
  '/reports': 'Nhân sự',
  '/organization': 'Tổ chức',
  '/accounts': 'Tổ chức',
  '/website': 'Tổ chức',
  '/contracts': 'Tổ chức',
  '/audit-log': 'Hệ thống',
  '/help': 'Hệ thống',
  '/it-guides': 'Hệ thống',
  '/dev': 'Nhà phát triển',
  '/system-health': 'Nhà phát triển',
  '/sessions': 'Nhà phát triển',
};
for (const [href, group] of Object.entries(expectedGroups)) assert.equal(byHref[href].group, group, `group của ${href}`);
assert.deepEqual([...NAV_GROUPS], ['Hiện trường', 'Tài chính', 'Nhân sự', 'Tổ chức', 'Hệ thống', 'Nhà phát triển']);
console.log('✓ 3. Nhóm 6 mục đúng prototype Shell.dc.html');

const visible = (role: string | null, dev: boolean) => filterNavItems(NAV_ITEMS, role, dev).map((i) => i.href);
assert.deepEqual(visible('SUPER_ADMIN', false), ['/', '/accounting', '/timesheets', '/leaves', '/reports', '/organization', '/accounts', '/website', '/audit-log', '/gallery', '/contracts', '/help']);
assert.deepEqual(visible('ADMIN', false), ['/', '/timesheets', '/leaves', '/reports', '/organization', '/accounts', '/audit-log', '/gallery', '/contracts']);
assert.deepEqual(visible('ACCOUNTANT', false), ['/accounting', '/timesheets'], 'ACCOUNTANT chỉ còn Kế toán + Công & Lương');
assert.deepEqual(visible('IT', false), ['/', '/timesheets', '/audit-log', '/gallery', '/contracts', '/help', '/it-guides']);
// EMPLOYEE không đăng nhập được web (lib/auth.ts isAuthenticated, trang đăng nhập): không hiện mục nào. MANAGER (B266, 31/12/2026)
// chỉ mở được Hồ sơ và hợp đồng, kể cả không thấy Báo cáo. Mảng roles ở trên vẫn giữ MANAGER cho lúc mở hết quyền web.
for (const role of ['EMPLOYEE', 'USER']) for (const dev of [false, true]) assert.deepEqual(visible(role, dev), [], `${role} dev=${dev} không thấy mục nào`);
for (const dev of [false, true]) assert.deepEqual(visible('MANAGER', dev), ['/contracts'], `MANAGER dev=${dev} chỉ thấy Hồ sơ và hợp đồng`);
assert.deepEqual(visible(null, false), ['/timesheets'], 'chưa hydrate: chỉ mục không gắn vai trò');
assert.deepEqual(visible('SUPER_ADMIN', true), ['/', '/accounting', '/timesheets', '/leaves', '/reports', '/organization', '/accounts', '/website', '/audit-log', '/gallery', '/contracts', '/help', '/dev']);
assert.deepEqual(visible('ADMIN', true), ['/', '/timesheets', '/leaves', '/reports', '/organization', '/accounts', '/audit-log', '/gallery', '/contracts', '/dev']);
assert.deepEqual(visible('ACCOUNTANT', true), ['/accounting', '/timesheets', '/dev']);
for (const dev of [false, true]) for (const href of ['/', '/gallery']) assert.ok(!visible('ACCOUNTANT', dev).includes(href), `ACCOUNTANT dev=${dev} không thấy ${href}`);
assert.deepEqual(visible('IT', true), ['/', '/timesheets', '/audit-log', '/gallery', '/contracts', '/help', '/it-guides', '/dev', '/system-health', '/sessions']);
for (const role of ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTANT', 'MANAGER', 'EMPLOYEE']) for (const dev of [false, true]) assert.ok(!visible(role, dev).includes('/it-guides'), `${role} dev=${dev} không thấy /it-guides (chỉ IT)`);
for (const role of ['IT', 'ADMIN', 'ACCOUNTANT', 'MANAGER', 'EMPLOYEE']) for (const dev of [false, true]) assert.ok(!visible(role, dev).includes('/website'), `${role} dev=${dev} không thấy /website (chỉ SUPER_ADMIN)`);
for (const role of ['IT', 'ADMIN', 'MANAGER', 'EMPLOYEE']) for (const dev of [false, true]) assert.ok(!visible(role, dev).includes('/accounting'), `${role} dev=${dev} không thấy /accounting`);
for (const role of ['ADMIN', 'ACCOUNTANT', 'MANAGER']) assert.ok(!visible(role, true).includes('/help'), `${role} không thấy /help (canViewHelp)`);
console.log('✓ 4. Lọc 5 vai trò × developer đúng quy tắc hôm nay (devOnly, /help = canViewHelp, roles)');

const grouped = groupNavItems(filterNavItems(NAV_ITEMS, 'SUPER_ADMIN', false));
assert.deepEqual(grouped.map((g) => g.group), ['Hiện trường', 'Tài chính', 'Nhân sự', 'Tổ chức', 'Hệ thống']);
assert.deepEqual(grouped[0].items.map((i) => i.href), ['/', '/gallery']);
assert.deepEqual(grouped[1].items.map((i) => i.href), ['/accounting', '/timesheets']);
assert.deepEqual(grouped[3].items.map((i) => i.href), ['/organization', '/accounts', '/website', '/contracts'], 'Website và Hồ sơ và hợp đồng nằm trong nhóm Tổ chức');
const groupedAcc = groupNavItems(filterNavItems(NAV_ITEMS, 'ACCOUNTANT', false));
assert.deepEqual(groupedAcc.map((g) => g.group), ['Tài chính'], 'nhóm rỗng (Hiện trường) bị ẩn');
const groupedDev = groupNavItems(filterNavItems(NAV_ITEMS, 'IT', true));
assert.deepEqual(groupedDev[groupedDev.length - 1].items.map((i) => i.href), ['/dev', '/system-health', '/sessions']);
console.log('✓ 5. groupNavItems: thứ tự nhóm cố định, nhóm rỗng không hiện');

// Bảng lệnh giữ đúng thứ tự + id + tiêu đề + mô tả như LucianCommandPalette hôm nay (SH-105…117).
const palette = getPaletteNavItems(NAV_ITEMS).map((i) => [i.palette.id, i.palette.title, i.href]);
assert.deepEqual(palette, [
  ['nav-dashboard', 'Bảng điều khiển', '/'],
  ['nav-reconciliation', 'Công & Lương', '/timesheets'],
  ['nav-accounting', 'Không gian Kế toán', '/accounting'],
  ['nav-leaves', 'Đơn nghỉ phép', '/leaves'],
  ['nav-reports', 'Báo cáo', '/reports'],
  ['nav-org', 'Phòng ban & Đội nhóm', '/organization'],
  ['nav-accounts', 'Tài khoản', '/accounts'],
  ['nav-audit', 'Nhật ký hệ thống', '/audit-log'],
  ['nav-dev', 'Dev', '/dev'],
  ['nav-health', 'Hệ thống', '/system-health'],
  ['nav-sessions', 'Phiên đăng nhập', '/sessions'],
  ['nav-gallery', 'Thư viện ảnh', '/gallery'],
  ['nav-help', 'Hướng dẫn sử dụng', '/help'],
  ['nav-it-guides', 'Hướng dẫn kỹ thuật', '/it-guides'],
  ['nav-website', 'Website', '/website'],
  ['nav-contracts', 'Hồ sơ và hợp đồng', '/contracts'],
]);
const subtitles: Record<string, string> = {
  '/': 'Tổng quan giám sát GPS và chấm công',
  '/timesheets': 'Bảng công tháng, cần kiểm tra và phát hành lương',
  '/accounting': 'Dòng tiền, thu chi, tạm ứng và đối soát ngân hàng',
  '/leaves': 'Quản lý đơn xin nghỉ phép nhân viên',
  '/reports': 'Thống kê tổng hợp chấm công và chuyên cần',
  '/organization': 'Cơ cấu phòng ban và đội nhóm',
  '/accounts': 'Quản trị danh sách tài khoản nhân sự',
  '/audit-log': 'Audit log kiểm toán toàn bộ thao tác',
  '/dev': 'Chẩn đoán thiết bị và hệ thống',
  '/system-health': 'Giám sát tài nguyên máy chủ & kết nối mạng',
  '/sessions': 'Theo dõi phiên truy cập bảo mật',
  '/gallery': 'Kho ảnh check-in hiện trường thực tế',
  '/help': 'Tài liệu hướng dẫn vận hành chuẩn',
  '/it-guides': 'Video hướng dẫn nối SePay, chỉ vai trò IT',
  '/website': 'Yêu cầu tư vấn, bài viết, bảng giá và tra cứu tiêu hủy',
  '/contracts': 'Tải hợp đồng lên, theo dõi hạn và lịch trợ lý nhắc',
};
for (const [href, subtitle] of Object.entries(subtitles)) assert.equal(byHref[href].palette.subtitle, subtitle, `subtitle palette ${href}`);
console.log('✓ 6. Bảng lệnh: 16 lệnh điều hướng giữ id/tiêu đề/mô tả/thứ tự hôm nay');

assert.equal(isRailItemActive('/', '/'), true);
assert.equal(isRailItemActive('/', '/leaves'), false);
assert.equal(isRailItemActive('/leaves', '/leaves'), true);
assert.equal(isRailItemActive('/accounting', '/accounting/bank'), true);
assert.equal(isRailItemActive('/timesheets', '/payroll/12'), true);
assert.equal(isRailItemActive('/timesheets', '/reconciliation'), true);
assert.equal(isRailItemActive('/accounts', '/accounting'), false, 'không nhầm tiền tố');
assert.equal(isTabItemActive('/timesheets', '/payroll'), true);
assert.equal(isTabItemActive('/timesheets', '/reconciliation'), true);
assert.equal(isTabItemActive('/accounting', '/accounting/bank'), false, 'tab bar so khớp bằng đúng như hôm nay');
assert.equal(isTabItemActive('/leaves', '/leaves'), true);
console.log('✓ 7. Quy tắc mục đang mở (rail: tiền tố + payroll/reconciliation → Công & Lương; tab: bằng đúng)');

console.log('\n=== NAV_ITEMS PASS ===');
