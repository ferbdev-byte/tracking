import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AccountOption, Department, ManagerAssignment, Team } from '../src/lib/organizationApi';

// Test hành vi ORG-ST (/organization, Calm Enterprise): render thật bằng react-dom/server + mock module như tests/calm-rail.test.ts.
console.log('=== CALM ORGANIZATION: TRẠNG THÁI, TAB, CÂY, PHỤ TRÁCH, DRAWER ===\n');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function (id: string) {
  if (id.endsWith('.css')) return {};
  if (id === 'lucide-react') return new Proxy({}, { get: (_t, name) => (props: any) => React.createElement('svg', { 'data-icon': String(name), className: props?.className, 'aria-hidden': 'true' }) });
  if (id === 'next/link') {
    return { __esModule: true, default: ({ href, children, ...rest }: any) => React.createElement('a', { href: typeof href === 'string' ? href : String(href), ...rest }, children) };
  }
  if (id === 'next/navigation') return { usePathname: () => '/organization', useRouter: () => ({ push() {} }) };
  return originalRequire.apply(this, arguments as any);
};
const { OrganizationPageView } = require('../src/components/organization/OrganizationPageView');
const logic = require('../src/components/organization/organizationLogic');
Module.prototype.require = originalRequire;

const row = (o: Partial<Department> & { id: string; name: string }): Department => ({ organizationId: 'org', createdAt: '', updatedAt: '', ...o });
const departments: Department[] = [row({ id: 'd1', name: 'Kinh doanh' }), row({ id: 'd2', name: 'Hành chính' })];
const teams: Team[] = [
  { id: 't1', name: 'Miền Bắc', departmentId: 'd1', organizationId: 'org', createdAt: '', updatedAt: '' },
  { id: 't2', name: 'Miền Nam', departmentId: 'd1', organizationId: 'org', createdAt: '', updatedAt: '' },
];
const users: AccountOption[] = [
  { id: 'u1', username: 'nva', fullName: 'Nguyễn Văn A', role: 'MANAGER', departmentId: 'd1', teamId: 't1' },
  { id: 'u2', username: 'ttb', fullName: 'Trần Thị B', role: 'USER', departmentId: 'd1', teamId: null },
  { id: 'u3', username: 'lvc', fullName: null, role: 'ADMIN', departmentId: 'd2', teamId: 'ghost' },
];
const assignments: ManagerAssignment[] = [
  { id: 'a1', userId: 'u1', departmentId: 'd1', teamId: null, organizationId: 'org', createdAt: '', updatedAt: '', user: { id: 'u1', username: 'nva', fullName: 'Nguyễn Văn A' }, department: { id: 'd1', name: 'Kinh doanh' } },
  { id: 'a2', userId: 'u2', departmentId: null, teamId: 't1', organizationId: 'org', createdAt: '', updatedAt: '', user: { id: 'u2', username: 'ttb', fullName: null }, team: { id: 't1', name: 'Miền Bắc' } },
];
const noop = () => {};
const okStatus = { organization: 'ok', departments: 'ok', teams: 'ok', managers: 'ok', accounts: 'ok' };

type Props = React.ComponentProps<typeof OrganizationPageView>;
const base = (): Props => ({
  organization: { id: 'org', name: 'Công ty Mẫu', createdAt: '', updatedAt: '' },
  departments,
  teams,
  managerAssignments: assignments,
  candidateUsers: users,
  loading: false,
  pageError: null,
  isForbidden: false,
  viewerRole: 'SUPER_ADMIN',
  sourceStatus: okStatus,
  syncedAt: '09:42',
  activeTab: 'structure',
  onTabChange: noop,
  guide: React.createElement('button', { type: 'button', 'data-stub': 'guide' }, 'Xem hướng dẫn bằng hình ảnh'),
  onRefresh: noop,
  onEditOrg: noop,
  structure: {
    unitSearch: '',
    onUnitSearchChange: noop,
    viewMode: 'tree',
    onViewModeChange: noop,
    expanded: {},
    onToggleDept: noop,
    graph3d: React.createElement('div', { 'data-stub': '3d' }),
    onCreateDept: noop,
    onEditDept: noop,
    onDeleteDept: noop,
    onCreateTeam: noop,
    onEditTeam: noop,
    onDeleteTeam: noop,
  },
  onAssignManager: noop,
  onRevokeAssignment: noop,
  orgDrawer: { open: false, name: '', saving: false, error: '', onNameChange: noop, onSubmit: noop, onClose: noop },
  deptDrawer: { open: false, editing: null, name: '', saving: false, error: '', onNameChange: noop, onSubmit: noop, onClose: noop },
  teamDrawer: { open: false, editing: null, deptId: 'd1', name: '', saving: false, error: '', onDeptChange: noop, onNameChange: noop, onSubmit: noop, onClose: noop },
  assignDrawer: { open: false, userId: 'u1', scopeType: 'department', deptId: 'd1', teamId: 't1', saving: false, error: '', onUserChange: noop, onScopeChange: noop, onDeptChange: noop, onTeamFilterDeptChange: noop, onTeamChange: noop, onSubmit: noop, onClose: noop },
});
const render = (patch: (p: Props) => void = () => {}) => {
  const p = base();
  patch(p);
  return renderToStaticMarkup(React.createElement(OrganizationPageView, p));
};
const count = (html: string, needle: string) => html.split(needle).length - 1;

// 1. Không có quyền (OA-019): nêu system.manage + vai trò, "Kiểm tra lại quyền", không vẽ cây
let html = render((p) => { p.isForbidden = true; p.viewerRole = 'ADMIN'; p.pageError = 'Bạn không có quyền quản lý cơ cấu tổ chức (Yêu cầu quyền system.manage).'; });
assert.ok(html.includes('Không Có Quyền Truy Cập (403)') && html.includes('<code>system.manage</code>') && html.includes('(vai trò ADMIN)'));
assert.ok(html.includes('>Kiểm tra lại quyền</button>') && html.includes('href="/"') && html.includes('Về Bảng điều khiển'));
assert.ok(!html.includes('Lỗi Tải Dữ Liệu') && !html.includes('Thêm Phòng Ban') && !html.includes('role="tablist"'));
console.log('✓ 1. 403 → StateBlock Không có quyền nêu system.manage + vai trò, Kiểm tra lại quyền, không vẽ nội dung');

// 2. Lỗi (OA-020): role=alert + nguyên văn + Thử lại
html = render((p) => { p.pageError = 'Network Error'; });
assert.ok(/role="alert"/.test(html) && html.includes('Lỗi Tải Dữ Liệu') && html.includes('Network Error') && html.includes('>Thử lại</button>'));
assert.ok(!html.includes('Tổ chức gốc'));
console.log('✓ 2. Lỗi không-403 → StateBlock Lỗi + Thử lại');

// 3. Đang tải lần đầu: skeleton aria-busy; khi làm mới có dữ liệu thì nội dung vẫn còn, nút Làm mới bị khóa
html = render((p) => { p.loading = true; p.organization = null; p.departments = []; });
assert.ok(html.includes('aria-busy="true"') && html.includes('Đang tải tổ chức') && !html.includes('Tổ chức gốc'));
html = render((p) => { p.loading = true; });
assert.ok(html.includes('Tổ chức gốc') && /<button[^>]*disabled[^>]*aria-label="Làm mới dữ liệu"/.test(html));
console.log('✓ 3. Đang tải: skeleton lần đầu; làm mới giữ nội dung, khóa nút Làm mới');

// 4. Khung bình thường: H1, phụ đề, hướng dẫn, Tổ chức gốc + Sửa tên, 4 ô số liệu (Cập nhật "—" — OA-023 giữ), dải đồng bộ, tablist, ghi chú
html = render();
assert.ok(html.includes('Phòng ban &amp; Đội nhóm') && html.includes('Nhân sự · Người phụ trách · Phạm vi quản lý'));
assert.ok(html.includes('data-stub="guide"') && html.includes('aria-label="Làm mới dữ liệu"'));
assert.ok(html.includes('Tổ chức gốc') && html.includes('>Công ty Mẫu</h2>') && html.includes('Sửa tên'));
for (const [label, value] of [['Phòng ban', '2'], ['Đội ngũ', '2'], ['Phân công', '2'], ['Cập nhật', '—']]) {
  assert.ok(html.includes(`<div class="calm-org-cap">${label}</div><div class="calm-org-num calm-acc-value">${value}</div>`), `ô số liệu ${label}=${value}`);
}
assert.ok(html.includes('Đồng bộ lúc 09:42') && html.includes('Tổ chức: đã tải') && html.includes('Tài khoản: 3'));
assert.ok(html.includes('role="tablist"') && /<button[^>]*role="tab"[^>]*aria-selected="true"[^>]*>[^]*?Cấu trúc \(2\)/.test(html) && html.includes('Người phụ trách (2)'));
assert.ok(html.includes('Người phụ trách chỉ được gán phạm vi phòng ban/đội nhóm. Cấp role hệ thống là thao tác riêng tại Tài khoản, dành cho SUPER_ADMIN.'));
html = render((p) => { p.sourceStatus = { ...okStatus, departments: 'error', managers: 'forbidden' }; p.syncedAt = null; });
assert.ok(html.includes('Phòng ban: lỗi') && html.includes('Phân công: 403') && html.includes('Đang đồng bộ:'));
console.log('✓ 4. Header, thẻ Tổ chức gốc, 4 ô số liệu, dải đồng bộ từng nguồn, tablist, ghi chú nghiệp vụ');

// 5. Tab Cấu trúc: ô tìm, seg (cây mặc định, 3D tùy chọn, chưa mount), Thêm Phòng Ban, cây
html = render();
assert.ok(html.includes('placeholder="Tìm phòng ban, đội nhóm, nhân sự…"') && html.includes('aria-label="Tìm phòng ban, đội nhóm hoặc nhân sự"'));
assert.ok(/<button[^>]*aria-pressed="true"[^>]*>[^]*?Cấu trúc<\/button>/.test(html) && /<button[^>]*aria-pressed="false"[^>]*>[^]*?Sơ đồ 3D/.test(html));
assert.ok(!html.includes('data-stub="3d"'), '3D mặc định ẩn');
assert.ok(html.includes('Thêm Phòng Ban</button>'));
assert.ok(html.includes('>Kinh doanh</span>') && html.includes('>Hành chính</span>'));
assert.equal(count(html, 'aria-expanded="true"'), 2, 'mặc định mở mọi phòng');
assert.ok(html.includes('2 Đội ngũ • 2 Nhân sự') && html.includes('0 Đội ngũ • 1 Nhân sự') && html.includes('Mở phòng để xem đội và nhân sự'));
for (const label of ['Thêm đội ngũ vào phòng ban này', 'Sửa tên phòng ban', 'Xóa phòng ban', 'Sửa tên đội ngũ', 'Xóa đội ngũ']) assert.ok(html.includes(`aria-label="${label}"`), label);
assert.ok(html.includes('Phụ trách phòng: <strong>Nguyễn Văn A</strong>') && html.includes('Phụ trách phòng: <strong>Chưa phân công</strong>'));
assert.ok(html.includes('<summary>Xem 2 nhân sự trong phòng</summary>') && html.includes('Xem 1 nhân sự trong phòng'));
assert.ok(html.includes('>Miền Bắc</span>') && html.includes('Chưa vào đội nhóm') && html.includes('Đội chưa xác định'));
assert.ok(html.includes('Phụ trách: ttb · 1 nhân sự') && html.includes('Phụ trách: Chưa phân công · 0 nhân sự'), 'thẻ đội: phụ trách + số nhân sự');
assert.ok(html.includes('Phòng ban này chưa có đội ngũ (Team) nào.') && html.includes('+ Thêm đội ngũ đầu tiên'));
console.log('✓ 5. Tab Cấu trúc: tìm, seg cây/3D (3D ẩn mặc định), cây phòng → phụ trách → nhân sự → đội, rỗng đội');

// 6. Thu gọn phòng, tìm kiếm (tự mở, không khớp), rỗng, 3D
html = render((p) => { p.structure.expanded = { d1: false }; });
assert.ok(/<button[^>]*class="calm-org-rowbtn"[^>]*aria-expanded="false"[^>]*aria-controls="org-dept-d1"/.test(html) && !html.includes('id="org-dept-d1"'));
html = render((p) => { p.structure.expanded = { d1: false }; p.structure.unitSearch = 'nguyễn'; });
assert.ok(html.includes('id="org-dept-d1"') && !html.includes('>Hành chính</span>'), 'tìm theo họ tên: phòng khớp tự mở, phòng khác ẩn');
html = render((p) => { p.structure.unitSearch = 'zzz'; });
assert.ok(html.includes('Không tìm thấy đơn vị phù hợp.') && html.includes('>Xóa tìm kiếm</button>'));
html = render((p) => { p.departments = []; p.teams = []; p.managerAssignments = []; });
assert.ok(html.includes('Chưa có phòng ban nào') && html.includes('Tạo Phòng Ban Đầu Tiên'));
html = render((p) => { p.structure.viewMode = '3d'; });
assert.ok(html.includes('data-stub="3d"') && !html.includes('class="calm-org-tree"') && /<button[^>]*aria-pressed="true"[^>]*>[^]*?Sơ đồ 3D/.test(html));
console.log('✓ 6. Thu gọn phòng (aria-expanded/aria-controls), tìm tự mở rộng, không khớp, rỗng, 3D là hàng tùy chọn');

// 7. Logic thuần của ô tìm / mở rộng (cùng quy tắc hôm nay)
assert.deepEqual(logic.filterDepartments(departments, teams, users, 'MIỀN nam').map((d: Department) => d.id), ['d1'], 'khớp tên đội, toLocaleLowerCase(vi)');
assert.deepEqual(logic.filterDepartments(departments, teams, users, 'lvc').map((d: Department) => d.id), ['d2'], 'khớp username');
assert.deepEqual(logic.filterDepartments(departments, teams, users, 'hành').map((d: Department) => d.id), ['d2'], 'khớp tên phòng');
assert.deepEqual(logic.filterDepartments(departments, teams, users, '  ').map((d: Department) => d.id), ['d1', 'd2'], 'rỗng → tất cả');
assert.equal(logic.isDepartmentExpanded({ d1: false }, 'd1', ''), false);
assert.equal(logic.isDepartmentExpanded({ d1: false }, 'd1', 'x'), true);
assert.equal(logic.isDepartmentExpanded({}, 'd9', ''), true);
assert.deepEqual(logic.toggleDepartmentExpanded({}, 'd1'), { d1: false });
assert.deepEqual(logic.toggleDepartmentExpanded({ d1: false }, 'd1'), { d1: true });
assert.equal(logic.managerNamesForDepartment(assignments, 'd1'), 'Nguyễn Văn A');
assert.equal(logic.managerNamesForTeam(assignments, 't1'), 'ttb');
assert.equal(logic.userTeamLabel(users[2], teams), 'Đội chưa xác định');
assert.equal(logic.candidateOptionLabel(users[2]), '@lvc - [ADMIN]');
assert.equal(logic.candidateOptionLabel(users[0]), 'Nguyễn Văn A (@nva) - [MANAGER]');
assert.equal(logic.firstTeamIdOf(teams, 'd1'), 't1');
assert.equal(logic.firstTeamIdOf(teams, 'd2'), '');
assert.equal(logic.deleteConfirmTitle('manager'), 'Xác Nhận Thu Hồi');
assert.equal(logic.deleteConfirmTitle('department'), 'Xác Nhận Xóa');
assert.equal(logic.revokeDescription('Đội ngũ (Team)', 'Miền Bắc'), 'Bạn có chắc muốn thu hồi quyền quản lý trên đội ngũ (team) "Miền Bắc"?');
assert.equal(logic.settledToSourceState({ status: 'rejected', reason: { status: 403 } }), 'forbidden');
assert.equal(logic.settledToSourceState({ status: 'rejected', reason: new Error('x') }), 'error');
assert.equal(logic.settledToSourceState({ status: 'fulfilled', value: 1 }), 'ok');
console.log('✓ 7. Logic thuần: lọc (phòng/đội/họ tên+username, vi), mở rộng mặc định, phụ trách, nhãn ứng viên, đội đầu, xác nhận');

// 8. Tab Người phụ trách: header, bảng 5 cột, ô người, badge phạm vi, ID, ngày "—" (OA-060 giữ), Hủy phân công; rỗng
html = render((p) => { p.activeTab = 'managers'; });
assert.ok(html.includes('Người phụ trách &amp; Phạm vi') && html.includes('Mỗi phân công chỉ áp dụng cho một phạm vi.') && html.includes('Gán người phụ trách</button>'));
for (const th of ['Người phụ trách', 'Loại Phạm Vi (Scope)', 'Phạm vi được phân công', 'Ngày thiết lập', 'Thao tác']) assert.ok(html.includes(`<th scope="col">${th}</th>`), th);
assert.ok(html.includes('>Ng</span>') && html.includes('>tt</span>') && html.includes('@nva') && html.includes('@ttb'));
assert.ok(html.includes('Phòng ban</span>') && html.includes('Đội ngũ (Team)</span>'));
assert.ok(html.includes('ID: d1') && html.includes('ID: t1') && html.includes('>Miền Bắc</div>'));
assert.equal(count(html, '<td class="calm-org-note">—</td>'), 2, 'Ngày thiết lập luôn —');
assert.equal(count(html, 'title="Thu hồi quyền quản lý"'), 2);
assert.ok(html.includes('Hủy phân công') && html.includes('calm-org-table-wrap'));
assert.ok(!html.includes('Thêm Phòng Ban'), 'tab Cấu trúc không vẽ');
html = render((p) => { p.activeTab = 'managers'; p.managerAssignments = []; });
assert.ok(html.includes('Chưa có phân công quản lý nào') && html.includes('xem dữ liệu GPS, báo cáo và phê duyệt') && html.includes('Tạo Phân Công Đầu Tiên'));
console.log('✓ 8. Tab Người phụ trách: bảng + badge + ID + Hủy phân công; trạng thái rỗng');

// 9. Drawer (role=dialog, aria-modal): Đổi Tên Tổ Chức / Phòng ban / Đội ngũ / Gán người phụ trách — nhãn, nút, validate, "Đang …"
html = render((p) => { p.orgDrawer.open = true; p.orgDrawer.name = 'Công ty Mẫu'; p.orgDrawer.error = 'Tên tổ chức không được để trống.'; });
assert.ok(/role="dialog"[^>]*aria-modal="true"/.test(html) && html.includes('>Đổi Tên Tổ Chức</h2>') && html.includes('Tên Tổ Chức *') && html.includes('value="Công ty Mẫu"'));
assert.ok(html.includes('>Hủy</button>') && html.includes('>Lưu Thay Đổi</button>') && html.includes('role="alert"') && html.includes('Tên tổ chức không được để trống.'));
html = render((p) => { p.orgDrawer.open = true; p.orgDrawer.saving = true; });
assert.ok(/<button[^>]*type="submit"[^>]*disabled[^>]*>Đang lưu...<\/button>/.test(html));
html = render((p) => { p.deptDrawer.open = true; });
assert.ok(html.includes('>Thêm Phòng Ban Mới</h2>') && html.includes('Tên Phòng Ban *') && html.includes('>Tạo Mới</button>'));
html = render((p) => { p.deptDrawer.open = true; p.deptDrawer.editing = departments[0]; p.deptDrawer.name = 'Kinh doanh'; });
assert.ok(html.includes('>Chỉnh Sửa Phòng Ban</h2>') && html.includes('>Cập Nhật</button>'));
html = render((p) => { p.teamDrawer.open = true; });
assert.ok(html.includes('>Thêm Đội Ngũ Mới</h2>') && html.includes('Phòng Ban Trực Thuộc *') && /<select[^>]*>[^]*?<option[^>]*value="d1"[^>]*>Kinh doanh<\/option>/.test(html) && html.includes('Tên Đội Ngũ (Team Name) *') && html.includes('>Tạo Đội Ngũ</button>'));
html = render((p) => { p.teamDrawer.open = true; p.teamDrawer.editing = teams[0]; p.teamDrawer.name = 'Miền Bắc'; });
assert.ok(html.includes('>Chỉnh Sửa Đội Ngũ</h2>') && /<input[^>]*readonly[^>]*value="Kinh doanh"/.test(html) && html.includes('>Cập Nhật</button>'), 'sửa đội: phòng chỉ đọc');
html = render((p) => { p.assignDrawer.open = true; });
assert.ok(html.includes('>Gán người phụ trách</h2>') && html.includes('Nhân Sự Được Phân Công *'));
assert.ok(html.includes('>Nguyễn Văn A (@nva) - [MANAGER]</option>') && html.includes('>@lvc - [ADMIN]</option>'), 'liệt kê mọi tài khoản với [ROLE]');
assert.equal(count(html, 'name="scopeType"'), 2);
assert.ok(html.includes('Chọn Phòng Ban Quản Lý *') && !html.includes('Lọc Theo Phòng Ban'));
assert.ok(html.includes('>Xác Nhận</button>'));
html = render((p) => { p.assignDrawer.open = true; p.assignDrawer.scopeType = 'team'; });
assert.ok(html.includes('Lọc Theo Phòng Ban') && html.includes('Chọn Đội Ngũ (Team) *') && html.includes('>Miền Bắc</option>') && !html.includes('Chọn Phòng Ban Quản Lý *'));
html = render((p) => { p.assignDrawer.open = true; p.assignDrawer.scopeType = 'team'; p.assignDrawer.deptId = 'd2'; p.assignDrawer.teamId = ''; });
assert.ok(html.includes('Phòng ban này hiện chưa có đội ngũ nào.') && /<button[^>]*type="submit"[^>]*disabled/.test(html), 'phòng không có đội → Xác Nhận bị khóa');
html = render((p) => { p.assignDrawer.open = true; p.assignDrawer.saving = true; });
assert.ok(html.includes('Đang phân công...'));
console.log('✓ 9. Bốn drawer: tiêu đề/nhãn/nút y nguyên, lỗi inline role=alert, Đang lưu/Đang phân công, khóa khi phòng không có đội');

// 10. FormDrawer: không đóng khi Esc / bấm nền (giữ hành vi modal hôm nay — Q15), có X + aria-label
const drawerSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/calm/org/FormDrawer.tsx'), 'utf-8');
assert.ok(drawerSrc.includes('closeOnEscape = false') && !drawerSrc.includes('calm-drawer-backdrop" onClick'), 'mặc định không Esc, nền không onClick');
assert.ok(html.includes('class="calm-drawer-close"') && html.includes('aria-label="Đóng"'));
console.log('✓ 10. FormDrawer: chỉ X / Hủy đóng (Esc, bấm nền không đóng như hôm nay)');

// 11. Hợp đồng runtime của container (page.tsx): guide theo tab, 5 GET song song, 403 → forbidden, toast chung, ConfirmModal chung, không còn fp-legacy
const page = fs.readFileSync(path.resolve(__dirname, '../src/app/organization/page.tsx'), 'utf-8');
assert.ok(page.includes('<OrganizationGuide section={activeTab} />'));
assert.ok(page.includes('Promise.allSettled([') && ['getOrganization()', 'getDepartments()', 'getTeams()', 'getManagerAssignments()', 'getCandidateUsers()'].every((s) => page.includes(s)));
assert.ok(page.includes('?.status === 403') && page.includes('setIsForbidden(true)'));
assert.ok(page.includes('useToast()') && page.includes("import ConfirmModal from '@/components/ConfirmModal'") && page.includes('cancelText="Hủy Bỏ"'));
for (const s of ['Tên tổ chức không được để trống.', 'Vui lòng nhập tên phòng ban.', 'Vui lòng nhập tên đội ngũ.', 'Vui lòng chọn phòng ban trực thuộc.', 'Vui lòng chọn nhân sự để phân công.', 'Vui lòng chọn phòng ban.', 'Vui lòng chọn đội ngũ.', 'Đã cập nhật tên tổ chức thành công.', 'Đã phân công phạm vi quản lý thành công.', 'Thao tác không thành công', "useState<'structure' | 'managers'>('structure')", "useState<'tree' | '3d'>('tree')"]) assert.ok(page.includes(s), `page giữ: ${s}`);
assert.ok(!page.includes('fp-legacy') && !page.includes('?tab='), 'không wrapper legacy, tab không lên URL');
console.log('✓ 11. Container: hướng dẫn theo tab, 5 GET, 403, validate/toast y nguyên, ConfirmModal chung, tab state nội bộ, bỏ fp-legacy');

console.log('\n=== CALM ORGANIZATION PASS ===');
