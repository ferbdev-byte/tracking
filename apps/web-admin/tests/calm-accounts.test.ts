import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Department, Team } from '../src/lib/organizationApi';

// Test hành vi ORG-ACC (/accounts, Calm Enterprise): render thật bằng react-dom/server + mock module như tests/calm-rail.test.ts.
console.log('=== CALM ACCOUNTS: TAB, QUYỀN, HÀNH ĐỘNG DÒNG, LỌC, DRAWER, TRẠNG THÁI ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
const authCalls: any[] = [];
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === '@/icons') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') {
    return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children) };
  }
  if (id === 'next/navigation') return { usePathname: () => '/accounts', useRouter: () => ({ push() {} }) };
  if (id === '@/lib/auth') return { getToken: () => 'token', authFetch: async (url: string, init: any) => { authCalls.push({ url, ...init }); return { ok: true, json: async () => ({}) }; }, getUserInfo: () => null };
  if (id === '@/components/providers/ToastProvider') return { useToast: () => ({ showToast() {} }) };
  return originalRequire.apply(this, arguments as any);
};
const { AccountsPageView } = require('../src/components/calm/org/AccountsPageView');
const { LucianAuditConfirmModal } = require('../src/components/ui/LucianAuditConfirmModal');
const logic = require('../src/components/calm/org/accountsLogic');
const assignLogic = require('../src/components/calm/org/accountAssignmentLogic');
Module.prototype.require = originalRequire;

const departments: Department[] = [
  { id: 'd1', name: 'Kinh doanh', organizationId: 'org', createdAt: '', updatedAt: '' },
  { id: 'd2', name: 'Hành chính', organizationId: 'org', createdAt: '', updatedAt: '' },
];
const teams: Team[] = [{ id: 't1', name: 'Miền Bắc', departmentId: 'd1', organizationId: 'org', createdAt: '', updatedAt: '' }];
const accounts = [
  { id: 'u-sa', username: 'vongoccuong', role: 'SUPER_ADMIN', isActive: true, createdAt: '2026-01-05T03:00:00Z', fullName: 'Võ Ngọc Cường', employeeCode: 'nv001', departmentId: 'd1', teamId: 't1', allowTrackingWithoutShift: true },
  { id: 'u-adm', username: 'admin1', role: 'ADMIN', isActive: true, createdAt: '2026-01-04T03:00:00Z', department: 'Phòng Kinh doanh (cũ)', email: 'adm@x.vn' },
  { id: 'u-emp', username: 'hoange', role: 'EMPLOYEE', isActive: false, createdAt: '2026-01-03T03:00:00Z', fullName: 'Hoàng E', avatarUrl: '/uploads/a.png' },
];
const noop = () => {};
type Props = React.ComponentProps<typeof AccountsPageView>;
const base = (): Props => ({
  accounts,
  filteredAccounts: accounts,
  departments,
  teams,
  viewerRole: 'SUPER_ADMIN',
  apiUrl: 'http://api.test',
  loading: false,
  error: '',
  isForbidden: false,
  activeTab: 'ACCOUNTS',
  onTabChange: noop,
  onRetry: noop,
  onOpenCreate: noop,
  table: {
    searchQuery: '', onSearchChange: noop, filterRole: 'ALL', onFilterRoleChange: noop, filterStatus: 'ALL', onFilterStatusChange: noop, filterDept: 'ALL', onFilterDeptChange: noop,
    onResetPassword: noop, onToggleStatus: noop, onDelete: noop, onToggleTracking: noop, onAssignmentSaved: noop,
  },
  createDrawer: {
    open: false, onClose: noop, onSubmit: noop, username: '', onUsernameChange: noop, fullName: '', onFullNameChange: noop, password: '', onPasswordChange: noop,
    employeeCode: '', onEmployeeCodeChange: noop, role: 'USER', onRoleChange: noop, departmentId: '', onDepartmentChange: noop, teamId: '', onTeamChange: noop, error: '',
  },
  resetDrawer: { open: false, username: '', value: '', onChange: noop, error: '', onSubmit: noop, onClose: noop },
  retention: { onOpen: noop, drawer: { open: false, days: '30', error: '', success: '', isDeleting: false, onDaysChange: noop, onSubmit: noop, onClose: noop } },
  scheduleUserId: 'u-sa',
  scheduleEmployeeName: 'Võ Ngọc Cường',
  onScheduleUserChange: noop,
});
const render = (patch: (p: Props) => void = () => {}) => {
  const p = base();
  patch(p);
  return renderToStaticMarkup(React.createElement(AccountsPageView, p));
};
const count = (html: string, needle: string) => html.split(needle).length - 1;

// 1. Header + 4 tab (tablist, aria-selected, roving tabindex)
let html = render();
assert.ok(html.includes('Tài khoản &amp; Phân quyền') && html.includes('Tài khoản nhân sự, vai trò và quyền truy cập') && !html.includes('Account Management'), 'phụ đề tiếng Việt (web restyle 06/11/2026)');
assert.ok(html.includes('role="tablist"') && html.includes('aria-label="Điều hướng danh mục tài khoản và ca trực"'));
assert.equal(count(html, 'role="tab"'), 4);
assert.ok(/<button[^>]*role="tab"[^>]*aria-selected="true"[^>]*tabindex="0"[^>]*>[^]*?Tài khoản \(3\)/.test(html));
for (const label of ['Ma trận quyền', 'Lịch ca &amp; Giờ rảnh', 'Lưu trữ dữ liệu']) assert.ok(new RegExp(`<button[^>]*role="tab"[^>]*aria-selected="false"[^>]*tabindex="-1"[^>]*>[^]*?${label}`).test(html), label);
assert.ok(html.includes('role="tabpanel"') && html.includes('aria-labelledby="acc-tab-ACCOUNTS"'));
console.log('✓ 1. H1/phụ đề, 4 tab WAI-ARIA (Tài khoản (N) không lọc, Ma trận quyền, Lịch ca & Giờ rảnh, Lưu trữ dữ liệu)');

// 2. Ẩn theo quyền (OA-077/089/092): Thêm Nhân Viên, GPS Ngoài ca, Đổi phòng/đội chỉ SUPER_ADMIN; hành động dòng cho MỌI dòng
html = render();
assert.ok(html.includes('Thêm Nhân Viên</button>') && html.includes('<th scope="col">GPS Ngoài ca</th>') && count(html, '>Đổi phòng/đội</button>') === 3);
assert.ok(/<button[^>]*class="calm-btn calm-btn--sm calm-org-gps"[^>]*aria-pressed="true"[^>]*title="Bật\/Tắt theo dõi vị trí khi không có ca chấm công \(trong khung giờ cho phép\)"[^>]*>BẬT<\/button>/.test(html));
assert.equal(count(html, '>TẮT</button>'), 2);
for (const role of ['ADMIN', 'IT', null]) {
  html = render((p) => { p.viewerRole = role; });
  assert.ok(!html.includes('Thêm Nhân Viên') && !html.includes('GPS Ngoài ca') && !html.includes('Đổi phòng/đội'), `role ${role}: control chỉ-SA ẩn`);
  assert.equal(count(html, 'title="Đổi mật khẩu"'), 3, `role ${role}: Đổi mật khẩu trên mọi dòng`);
  assert.equal(count(html, 'title="Xóa tài khoản"'), 3);
  assert.equal(count(html, 'title="Hồ sơ nhân viên"'), 3);
  assert.equal(count(html, 'title="Vô hiệu hóa"'), 2);
  assert.equal(count(html, 'title="Kích hoạt"'), 1);
}
html = render((p) => { p.viewerRole = 'ADMIN'; p.activeTab = 'PERMISSIONS'; });
assert.ok(!html.includes('Thêm Nhân Viên'), 'nút tạo chỉ ở tab Tài khoản');
console.log('✓ 2. Chỉ SUPER_ADMIN: Thêm Nhân Viên / GPS Ngoài ca / Đổi phòng/đội; hành động dòng hiện cho mọi dòng với mọi vai trò');

// 3. Ô dòng: avatar/chữ cái, pill sao chép, phòng/đội (legacy, —), badge vai trò (EMPLOYEE → USER), trạng thái, ngày, link hồ sơ <a>
html = render();
assert.ok(html.includes('src="http://api.test/uploads/a.png"') && html.includes('>VÕ</span>') && html.includes('>AD</span>'));
assert.ok(html.includes('aria-label="Sao chép #NV001"') && html.includes('title="Sao chép mã nhân viên"') && html.includes('aria-label="Sao chép @admin1"') && html.includes('title="Sao chép username"'));
assert.ok(html.includes('Kinh doanh') && html.includes('>Miền Bắc</span>') && html.includes('Phòng Kinh doanh (cũ)'), 'phòng theo id + chip đội + dự phòng legacy');
assert.ok(html.includes('<span class="calm-org-cap">—</span>'), 'không phòng/đội → —');
assert.ok(html.includes('SUPER ADMIN</span>') && html.includes('ADMIN</span>') && html.includes('class="calm-org-shield calm-org-shield--plain calm-acc calm-acc-chip"') && html.includes('USER</span>') && !html.includes('EMPLOYEE'));
assert.equal(count(html, 'calm-chip--ok">Đang hoạt động</span>'), 2, 'trạng thái hiển thị tiếng Việt (web restyle 06/11/2026)');
assert.equal(count(html, 'calm-chip--danger">Đã vô hiệu hóa</span>'), 1);
assert.ok(/<a href="\/employees\/u-sa"[^>]*title="Hồ sơ nhân viên"/.test(html));
assert.ok(html.includes('aria-label="Vô hiệu hóa vongoccuong"') && html.includes('aria-label="Kích hoạt hoange"'));
assert.ok(html.includes('>3 Tài khoản</span>') && html.includes('Hiển thị 3 / 3 tài khoản'));
assert.ok(html.includes('class="calm-org-table-wrap"'), 'bảng rộng trong hộp overflow-x');
console.log('✓ 3. Ô tài khoản/pill/phòng-đội legacy/vai trò/trạng thái/ngày/hành động như hôm nay');

// 4. Thanh công cụ + rỗng
html = render();
assert.ok(html.includes('placeholder="Tìm tài khoản..."'));
for (const label of ['Lọc theo vai trò', 'Lọc theo trạng thái', 'Lọc theo phòng ban']) assert.ok(html.includes(`aria-label="${label}"`), label);
for (const opt of ['Tất cả Vai trò', 'Quản trị viên', 'Người dùng', 'Tất cả Trạng thái', 'Đang hoạt động', 'Đã vô hiệu hóa', 'Tất cả Phòng ban', 'Hành chính']) assert.ok(html.includes(`<span>${opt}</span>`), opt);
html = render((p) => { p.filteredAccounts = []; });
assert.ok(/<td colSpan="7"[^>]*>[^]*?Không tìm thấy tài khoản/i.test(html) || /<td colspan="7"[^>]*>[^]*?Không tìm thấy tài khoản/.test(html));
assert.ok(html.includes('>0 Tài khoản</span>'));
html = render((p) => { p.filteredAccounts = []; p.viewerRole = 'ADMIN'; });
assert.ok(/colspan="6"/i.test(html));
console.log('✓ 4. Tìm/3 bộ lọc (listbox WAI-ARIA), chip đếm, dòng rỗng colSpan 7/6');

// 5. Logic lọc thuần (OA-080…083, OA-H13 giữ): trường tìm, nhóm vai trò, trạng thái, phòng ban
const f = (o: Partial<Parameters<typeof logic.filterAccounts>[1]>) => logic.filterAccounts(accounts, { searchQuery: '', filterRole: 'ALL', filterStatus: 'ALL', filterDept: 'ALL', ...o }).map((a: any) => a.id);
assert.deepEqual(f({ searchQuery: 'NV001' }), ['u-sa'], 'mã NV');
assert.deepEqual(f({ searchQuery: 'u-adm' }), ['u-adm'], 'id');
assert.deepEqual(f({ searchQuery: 'hoàng' }), ['u-emp'], 'họ tên');
assert.deepEqual(f({ searchQuery: 'adm@x.vn' }), [], 'không tìm email');
assert.deepEqual(f({ filterRole: 'ADMIN' }), ['u-sa', 'u-adm']);
assert.deepEqual(f({ filterRole: 'USER' }), [], 'EMPLOYEE không khớp "Người dùng" (ĐANG HỎNG giữ nguyên)');
assert.deepEqual(f({ filterStatus: 'DISABLED' }), ['u-emp']);
assert.deepEqual(f({ filterStatus: 'ACTIVE', filterDept: 'd1' }), ['u-sa']);
assert.equal(logic.roleDisplayText('SUPER_ADMIN'), 'SUPER ADMIN');
assert.equal(logic.roleDisplayText('EMPLOYEE'), 'USER');
// Kế toán (owner decision 2026-11-05): SUPER_ADMIN cấp được qua form; SUPER_ADMIN/IT không bao giờ có trong danh sách
assert.equal(logic.roleDisplayText('ACCOUNTANT'), 'KẾ TOÁN');
assert.deepEqual(logic.ASSIGNABLE_ROLE_OPTIONS.map((o: { value: string }) => o.value), ['USER', 'OFFICE', 'MANAGER', 'ADMIN', 'ACCOUNTANT']);
// Văn phòng (B116 GĐ2): cấp được qua form, nói rõ không xem sổ quỹ, ngân hàng
assert.equal(logic.roleDisplayText('OFFICE'), 'VĂN PHÒNG');
assert.equal(logic.assignableRoleValue('OFFICE'), 'OFFICE');
assert.match(logic.roleHint('OFFICE'), /gửi giấy tờ cho kế toán[\s\S]*Không xem sổ quỹ, ngân hàng/);
assert.equal(logic.assignableRoleValue('EMPLOYEE'), 'USER');
assert.equal(logic.assignableRoleValue('ACCOUNTANT'), 'ACCOUNTANT');
assert.equal(logic.assignableRoleValue('IT'), '');
assert.equal(logic.assignableRoleValue('SUPER_ADMIN'), '');
assert.match(logic.roleHint('ACCOUNTANT'), /Không gian Kế toán/);
assert.equal(logic.isAdminLikeRole('IT'), true);
assert.equal(logic.isAdminLikeRole('MANAGER'), false);
assert.equal(logic.resolveTeamOnDepartmentChange(teams, 't1', 'd1'), 't1');
assert.equal(logic.resolveTeamOnDepartmentChange(teams, 't1', 'd2'), '');
assert.equal(logic.resolveAvatarUrl('http://api.test', 'https://cdn/x.png'), 'https://cdn/x.png');
console.log('✓ 5. Lọc thuần giữ nguyên quy tắc (kể cả EMPLOYEE rớt bộ lọc Người dùng)');

// 6. Trạng thái: đang tải, lỗi (Thử lại), không có quyền (users.manage + vai trò, Kiểm tra lại quyền)
html = render((p) => { p.loading = true; });
assert.ok(html.includes('aria-busy="true"') && html.includes('Đang tải danh sách tài khoản') && !html.includes('Tìm tài khoản...'));
html = render((p) => { p.error = 'Không thể tải danh sách tài khoản'; });
assert.ok(/role="alert"/.test(html) && html.includes('Lỗi tải dữ liệu') && html.includes('Không thể tải danh sách tài khoản') && html.includes('>Thử lại</button>'));
html = render((p) => { p.isForbidden = true; p.viewerRole = 'ACCOUNTANT'; });
assert.ok(html.includes('Không có quyền (403)') && html.includes('Vai trò ACCOUNTANT không có quyền <code>users.manage</code>') && html.includes('>Kiểm tra lại quyền</button>') && html.includes('Về Bảng điều khiển'));
assert.ok(!html.includes('Tìm tài khoản...'));
console.log('✓ 6. StateBlock: Đang tải / Lỗi + Thử lại / Không có quyền nêu users.manage và vai trò');

// 7. Tab Ma trận quyền (tĩnh, giữ nội dung) + trạng thái rỗng mới của ô tìm
html = render((p) => { p.activeTab = 'PERMISSIONS'; });
assert.ok(html.includes('Ma trận Phân quyền Vai trò') && html.includes('Backend Enforced (Chỉ hiển thị)') && html.includes('placeholder="Tìm tính năng..."'));
for (const th of ['Tính năng &amp; Tác vụ', 'Super Admin', 'Admin', 'Manager', 'IT DevOps', 'Employee']) assert.ok(html.includes(`>${th}</th>`), th);
for (const name of ['Bản đồ trực tiếp (Live Map)', 'Lịch sử lộ trình di chuyển', 'Đối soát chấm công &amp; Báo cáo', 'Phê duyệt đơn nghỉ phép', 'Báo cáo &amp; Xuất file thống kê', 'Lịch ca &amp; Giờ rảnh', 'Cơ cấu Phòng ban &amp; Đội nhóm', 'Quản lý Tài khoản &amp; Nhân sự', 'Nhật ký kiểm toán (Audit Log)', 'Giám sát Tài nguyên &amp; Sức khỏe Máy chủ', 'Quản lý Phiên đăng nhập (Session Revoke)']) assert.ok(html.includes(name), name);
assert.ok(html.includes('Chú giải:') && html.includes('bị chặn bằng mã lỗi 403 Forbidden tại API Gateway.') && html.includes('title="Toàn quyền hệ thống"'));
assert.ok(!html.includes('Tìm tài khoản...') && !html.includes('Thêm Nhân Viên'));
const matrixSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/ui/LucianPermissionMatrix.tsx'), 'utf-8');
assert.ok(matrixSrc.includes('Không có tính năng khớp') && matrixSrc.includes('filteredData.length === 0') && matrixSrc.includes('Xóa tìm kiếm'));
assert.ok(!matrixSrc.includes('#38bdf8') && !matrixSrc.includes('bg-emerald-400'), 'màu qua token');
console.log('✓ 7. Ma trận quyền: 11 dòng, 5 cột, chú giải, câu 403 giữ nguyên; rỗng khi tìm không khớp');

// 8. Tab Lịch ca & Giờ rảnh: ô chọn nhân viên (OA-135, B116 sửa: trước luôn là accounts[0]), lưới T2–T6 8–11/13–16, Tổng, Lưu giờ rảnh, bộ xung đột
html = render((p) => { p.activeTab = 'SCHEDULE'; });
assert.ok(html.includes('Đăng ký giờ sẵn sàng làm việc (Võ Ngọc Cường)') && html.includes('Nhấn hoặc kéo chuột qua các ô'));
assert.ok(html.includes('aria-label="Chọn nhân viên để xem lịch ca"') && html.includes('>Nhân viên</span>'), 'ô chọn nhân viên có nhãn');
for (const opt of ['Võ Ngọc Cường', 'admin1', 'Hoàng E']) assert.ok(html.includes(`<span>${opt}</span>`), `lựa chọn ${opt}`);
html = render((p) => { p.activeTab = 'SCHEDULE'; p.scheduleUserId = 'u-emp'; p.scheduleEmployeeName = 'Hoàng E'; });
assert.ok(html.includes('Đăng ký giờ sẵn sàng làm việc (Hoàng E)'), 'khối giờ rảnh theo người được chọn');
assert.equal(count(html, 'data-slot-index='), 40, '5 ngày × 8 giờ');
assert.ok(html.includes('aria-label="T2 lúc 8:00"') && html.includes('aria-label="T6 lúc 16:00"') && !html.includes('lúc 12:00'));
assert.ok(html.includes('Tổng: 0 giờ') && html.includes('Lưu giờ rảnh') && html.includes('Đã đồng bộ máy chủ'));
assert.ok(html.includes('Xử lý xung đột ca làm việc (Shift Conflict Resolver)'));
const pageSrc = fs.readFileSync(path.resolve(__dirname, '../src/app/accounts/page.tsx'), 'utf-8');
assert.equal(count(pageSrc, 'accounts[0]?.'), 0, 'không còn gắn cứng accounts[0]');
assert.ok(pageSrc.includes('accounts.find((a) => a.id === scheduleUserId) ?? accounts[0]') && pageSrc.includes('scheduleUserId={scheduleAccount?.id}') && pageSrc.includes('onScheduleUserChange={setScheduleUserId}'), 'người được chọn, mặc định người đầu danh sách');
const availSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/ui/LucianWeeklyAvailability.tsx'), 'utf-8');
assert.ok(availSrc.includes("method: 'PUT'") && availSrc.includes('slots: payloadSlots') && availSrc.includes('const HOURS = [8, 9, 10, 11, 13, 14, 15, 16]'), 'cách lưu (thay thế toàn bộ) và lưới giữ nguyên');
console.log('✓ 8. Lịch ca & Giờ rảnh: chọn được nhân viên (OA-135), lưới 40 ô, lưu PUT thay thế toàn bộ giữ nguyên');

// 9. Tab Lưu trữ dữ liệu (khóa): thẻ + nút → drawer cùng form; fetch vẫn bị comment
html = render((p) => { p.activeTab = 'RETENTION'; });
assert.ok(html.includes('Bảo trì dữ liệu (Data Retention)') && html.includes('Xóa lịch sử location và attendance cũ để giảm tải database.') && html.includes('>Dọn dẹp GPS cũ</button>') && html.includes('UI khóa'));
html = render((p) => { p.activeTab = 'RETENTION'; p.retention.drawer.open = true; p.retention.drawer.error = 'Số ngày phải từ 90 trở lên.'; });
assert.ok(html.includes('>Dọn dẹp dữ liệu GPS</h2>') && html.includes('Số ngày giữ lại') && /<input type="number"[^>]*min="1"[^>]*value="30"/.test(html) && html.includes('>Hủy bỏ</button>') && html.includes('>Dọn dẹp GPS</button>'));
assert.ok(html.includes('Chỉ dữ liệu vị trí (GPS) cũ sẽ bị xóa vĩnh viễn.') && html.includes('role="alert"') && html.includes('Số ngày phải từ 90 trở lên.'));
assert.ok(pageSrc.includes("'Tính năng này đang được khóa tạm thời để bảo toàn dữ liệu (Cần thiết lập sao lưu trước khi bật lại).'") && /\/\*\s*const res = await authFetch\(`\$\{API_URL\}\/api\/v1\/admin\/data\/retention/.test(pageSrc), 'fetch retention vẫn bị comment');
console.log('✓ 9. Lưu trữ dữ liệu: thẻ, drawer cùng form/validation, khóa như hôm nay');

// 10. Drawer tạo (OA-103…113): đủ trường, placeholder, 3 vai trò + gợi ý, phòng/đội khóa tới khi chọn phòng, Tạo Tài Khoản; X đóng không reset (state ở trang)
html = render((p) => { p.createDrawer.open = true; });
assert.ok(/role="dialog"[^>]*aria-modal="true"/.test(html) && html.includes('>Thêm Nhân Viên Mới</h2>'));
assert.ok(html.includes('Username *') && html.includes('placeholder="nv_nguyenvan_a"') && /<input[^>]*placeholder="nv_nguyenvan_a"[^>]*required/.test(html));
assert.ok(html.includes('Họ và Tên') && html.includes('Mật khẩu khởi tạo *') && /autocomplete="new-password"/i.test(html) &&html.includes('aria-label="Hiện mật khẩu"') && html.includes('Từ 6 ký tự trở lên'));
assert.ok(html.includes('Mã NV') && html.includes('text-transform:uppercase'));
assert.ok(html.includes('>USER - Nhân viên</option>') && html.includes('>MANAGER - Quản lý</option>') && html.includes('>ADMIN - Quản trị</option>') && html.includes('>ACCOUNTANT - Kế toán</option>') && html.includes('Chỉ SUPER_ADMIN được cấp hoặc đổi vai trò.'));
assert.ok(html.includes('>-- Chưa gán phòng ban --</option>') && /<select[^>]*disabled[^>]*>[^]*?-- Chọn phòng ban trước --/.test(html));
assert.ok(html.includes('>Tạo Tài Khoản</button>') && html.includes('>Đóng</button>'));
html = render((p) => { p.createDrawer.open = true; p.createDrawer.departmentId = 'd1'; p.createDrawer.error = 'Vui lòng nhập đầy đủ Username và Password'; });
assert.ok(html.includes('-- Không gán Team --') && html.includes('>Miền Bắc</option>') && html.includes('Vui lòng nhập đầy đủ Username và Password'));
assert.ok(pageSrc.includes("'Vui lòng nhập đầy đủ Username và Password'") && pageSrc.includes("phone: newPhone,") && pageSrc.includes("email: newEmail,") && pageSrc.includes('employeeCode: newEmployeeCode ? newEmployeeCode.trim().toUpperCase() : \'\''));
assert.ok(pageSrc.includes('onClose: () => setIsCreating(false)'), 'X đóng không reset nháp');
console.log('✓ 10. Drawer Thêm Nhân Viên Mới: đủ trường/validation/payload như hôm nay');

// 11. Drawer cấp lại mật khẩu + toast thay alert (OA-097/119)
html = render((p) => { p.resetDrawer.open = true; p.resetDrawer.username = 'admin1'; p.resetDrawer.error = 'Lỗi khi đặt lại mật khẩu'; });
assert.ok(html.includes('>Cấp lại mật khẩu</h2>') && html.includes('Nhập mật khẩu mới cho tài khoản <strong') && html.includes('>admin1</strong>') && html.includes('Mật khẩu mới *') && html.includes('>Xác Nhận Đổi</button>') && html.includes('Lỗi khi đặt lại mật khẩu'));
assert.ok(!pageSrc.includes('alert(') && pageSrc.includes("showToast('Đã đặt lại mật khẩu thành công', 'success', 'Thành công')"));
assert.ok(pageSrc.includes('/reset-password') && pageSrc.includes("if (!res.ok) throw new Error('Lỗi khi đặt lại mật khẩu')"));
console.log('✓ 11. Cấp lại mật khẩu: drawer, lỗi cố định, thành công → toast chung');

// 12. LucianAuditConfirmModal giữ notice / lý do / checkbox / đếm ngược 3 s / bấm nền đóng
html = renderToStaticMarkup(React.createElement(LucianAuditConfirmModal, { isOpen: true, onClose: noop, onConfirm: noop, title: 'Vô hiệu hóa tài khoản', description: 'Bạn có chắc?', actionType: 'warning', actionName: 'DISABLE_ACCOUNT', confirmLabel: 'Vô hiệu hóa ngay' }));
assert.ok(html.includes('role="alertdialog"') && html.includes('Vô hiệu hóa tài khoản') && html.includes('Thao tác nhạy cảm: Máy chủ hệ thống sẽ tự động ghi nhật ký kiểm toán (Audit Log) phía server cho hành động này.'));
assert.ok(html.includes('Lý do xác nhận') && html.includes('(ghi chú xác nhận, không lưu vào DB)') && html.includes('Tôi đã kiểm tra kỹ thông tin và chịu trách nhiệm về thao tác này'));
assert.ok(/<button[^>]*disabled[^>]*>Chờ xác nhận \(3s\)<\/button>/.test(html) && html.includes('>Hủy bỏ</button>'));
const auditSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/ui/LucianAuditConfirmModal.tsx'), 'utf-8');
assert.ok(auditSrc.includes('useState(3)') && auditSrc.includes('}, 1000);') && /className="u110-backdrop"\s+onClick=\{onClose\}/.test(auditSrc));
assert.ok(pageSrc.includes("confirmLabel: 'Vô hiệu hóa ngay'") && pageSrc.includes("confirmLabel: 'Xác nhận xóa tài khoản'") && pageSrc.includes('body: JSON.stringify({ isActive: false, reason })'));
console.log('✓ 12. LucianAuditConfirmModal: notice, lý do, checkbox, đếm ngược 3 s, nền đóng; luồng vô hiệu/xóa giữ nguyên');

// 13. Đổi phòng/đội: logic thuần + payload/URL + drawer markup
assert.equal(assignLogic.validateAssignmentTeam('t1', 'd2', teams), 'Đội phải thuộc phòng đã chọn.');
assert.equal(assignLogic.validateAssignmentTeam('', 'd2', teams), null);
assert.deepEqual(assignLogic.buildAssignmentPayload('', ''), { departmentId: null, teamId: null, department: null });
assert.ok(assignLogic.assignmentProfileUrl('a b').endsWith('/api/v1/admin/accounts/a%20b/profile'));
const editorSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/AccountAssignmentEditor.tsx'), 'utf-8');
assert.ok(editorSrc.includes('Đổi phòng/đội') && editorSrc.includes('title="Phòng ban & đội nhóm"') && editorSrc.includes('>Chưa gán phòng</option>') && editorSrc.includes('>Chưa gán đội</option>') && editorSrc.includes('Lưu phòng/đội') && editorSrc.includes('closeOnEscape={!busy}'));
console.log('✓ 13. Đổi phòng/đội: validate đội thuộc phòng, payload department:null không role, Esc như <dialog> hôm nay');

// 14. Hợp đồng runtime của container (page.tsx): SWR, invalidate sau mutation, endpoint, không fp-legacy, ConfirmModal chết vẫn mount
for (const s of ['peekOperationalCache<Account[]>(ACCOUNTS_URL)', 'operationalFetch(ACCOUNTS_URL)', 'invalidateOperationalCache(ACCOUNTS_URL)', '/tracking-without-shift', "method: 'DELETE'", 'setUserInfo(getUserInfo())', 'res.status === 403', 'requireMatch={confirmConfig.requireMatch}', "readKeptList<Department>(DEPARTMENTS_URL)", "readKeptList<Team>(TEAMS_URL)", "(res.ok ? res.json() : [])).catch(() => [])"]) assert.ok(pageSrc.includes(s), `page giữ: ${s}`);
assert.equal(count(pageSrc, 'invalidateOperationalCache(ACCOUNTS_URL)'), 6);
assert.ok(!pageSrc.includes('fp-legacy'));
const orgPage = fs.readFileSync(path.resolve(__dirname, '../src/app/organization/page.tsx'), 'utf-8');
assert.ok(!orgPage.includes('fp-legacy'));
console.log('✓ 14. Container: SWR 30 s, invalidate sau mỗi mutation, endpoint y nguyên, bỏ fp-legacy');

console.log('\n=== CALM ACCOUNTS PASS ===');
