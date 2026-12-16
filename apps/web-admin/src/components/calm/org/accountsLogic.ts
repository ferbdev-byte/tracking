import type { Department, Team } from '@/lib/organizationApi';

/** Bản ghi tài khoản như `GET /admin/accounts` trả về (giữ nguyên interface của trang hôm nay). */
export interface Account {
  id: string;
  username: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  fullName?: string;
  employeeCode?: string;
  phone?: string;
  email?: string;
  position?: string;
  department?: string;
  departmentId?: string | null;
  teamId?: string | null;
  avatarUrl?: string;
  hideAttendanceMode?: boolean;
  allowTrackingWithoutShift?: boolean;
}

export type AccountsTab = 'ACCOUNTS' | 'PERMISSIONS' | 'SCHEDULE' | 'RETENTION';

export const ROLE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả Vai trò' },
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'USER', label: 'Người dùng' },
];

export const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả Trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'DISABLED', label: 'Đã vô hiệu hóa' },
];

export interface AccountFilters {
  searchQuery: string;
  filterRole: string;
  filterStatus: string;
  filterDept: string;
}

const ADMIN_LIKE_ROLES = ['ADMIN', 'SUPER_ADMIN', 'IT'];

/**
 * Bộ lọc client (OA-080…083) — giữ nguyên tập trường và quy tắc hôm nay:
 * tìm trên `username`, `id`, `fullName`, `employeeCode` (không email/SĐT/phòng/đội);
 * "Quản trị viên" = ADMIN + SUPER_ADMIN + IT; "Người dùng" chỉ `role === 'USER'` (dòng EMPLOYEE không lọc được — OA-H13 giữ);
 * phòng ban khớp `departmentId`, không lọc đội.
 */
export function filterAccounts(accounts: Account[], { searchQuery, filterRole, filterStatus, filterDept }: AccountFilters): Account[] {
  return accounts.filter((a) => {
    const matchSearch =
      a.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (a.fullName && a.fullName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (a.employeeCode && a.employeeCode.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchRole =
      filterRole === 'ALL' ||
      (filterRole === 'ADMIN' && ADMIN_LIKE_ROLES.includes(a.role)) ||
      (filterRole === 'USER' && a.role === 'USER');

    const matchStatus =
      filterStatus === 'ALL' ||
      (filterStatus === 'ACTIVE' && a.isActive) ||
      (filterStatus === 'DISABLED' && !a.isActive);

    const matchDept = filterDept === 'ALL' || a.departmentId === filterDept;

    return matchSearch && matchRole && matchStatus && matchDept;
  });
}

/** Badge vai trò (OA-091): khiên cho ADMIN / SUPER_ADMIN / IT; còn lại text thô, `EMPLOYEE` hiện "USER". */
export function isAdminLikeRole(role: string): boolean {
  return ADMIN_LIKE_ROLES.includes(role);
}

export function roleDisplayText(role: string): string {
  if (role === 'SUPER_ADMIN') return 'SUPER ADMIN';
  if (role === 'EMPLOYEE') return 'USER';
  if (role === 'ACCOUNTANT') return 'KẾ TOÁN';
  if (role === 'OFFICE') return 'VĂN PHÒNG';
  return role;
}

/** Vai trò SUPER_ADMIN được cấp qua form tạo/sửa tài khoản (khớp ASSIGNABLE_ROLES của API). SUPER_ADMIN và IT không bao giờ có ở đây. */
export const ASSIGNABLE_ROLE_OPTIONS = [
  { value: 'USER', label: 'USER - Nhân viên' },
  { value: 'OFFICE', label: 'OFFICE - Văn phòng' },
  { value: 'MANAGER', label: 'MANAGER - Quản lý' },
  { value: 'ADMIN', label: 'ADMIN - Quản trị' },
  { value: 'ACCOUNTANT', label: 'ACCOUNTANT - Kế toán' },
] as const;

/** Vai trò hiện tại → giá trị trong danh sách trên (`EMPLOYEE` cũ = `USER`); vai trò khác trả '' (không đổi qua form). */
export function assignableRoleValue(role: string | null | undefined): string {
  const v = role === 'EMPLOYEE' ? 'USER' : role ?? '';
  return ASSIGNABLE_ROLE_OPTIONS.some((o) => o.value === v) ? v : '';
}

/** Một câu nói vai trò được mở những gì — hiện ngay dưới ô chọn. */
export function roleHint(role: string): string {
  if (role === 'ACCOUNTANT')
    return 'Kế toán mở được Không gian Kế toán: Hôm nay, hồ sơ thu chi, ứng tiền, công nợ, chứng từ, lương và xem sao kê công ty (chỉ xem). Nhập và ghép sao kê, số dư, báo cáo tiền chỉ SUPER_ADMIN. Không quản trị được tài khoản hay hệ thống.';
  if (role === 'ADMIN') return 'Quản trị nhân sự, phòng ban và tài khoản nhân viên; không vào được Kế toán.';
  if (role === 'MANAGER') return 'Quản lý nhân viên trong phòng/đội được giao.';
  if (role === 'OFFICE') return 'Văn phòng: chấm công, nghỉ phép, lương, việc của mình; gửi giấy tờ cho kế toán trên app. Không xem sổ quỹ, ngân hàng, không vào web quản lý.';
  return 'Nhân viên: chấm công, nghỉ phép, báo cáo của chính mình.';
}

export function accountInitials(acc: Pick<Account, 'fullName' | 'username'>): string {
  return (acc.fullName ? acc.fullName.substring(0, 2) : acc.username.substring(0, 2)).toUpperCase();
}

export function resolveAvatarUrl(apiUrl: string, avatarUrl: string): string {
  return avatarUrl.startsWith('http') ? avatarUrl : `${apiUrl}${avatarUrl}`;
}

/** Ô "Phòng ban / Đội ngũ" (OA-088): tên phòng theo id, dự phòng text `department` legacy; tên đội theo id. */
export function accountDepartmentTeam(acc: Account, departments: Department[], teams: Team[]): { deptName?: string; teamName?: string } {
  const dept = departments.find((d) => d.id === acc.departmentId);
  const team = teams.find((t) => t.id === acc.teamId);
  return { deptName: dept?.name || acc.department, teamName: team?.name };
}

/** Form tạo (OA-109): đổi phòng xóa đội nếu đội hiện tại không thuộc phòng mới. */
export function resolveTeamOnDepartmentChange(teams: Team[], currentTeamId: string, nextDeptId: string): string {
  const validTeam = teams.find((t) => t.id === currentTeamId && t.departmentId === nextDeptId);
  return validTeam ? currentTeamId : '';
}

export function formatViDate(iso: string): string {
  return new Date(iso).toLocaleDateString('vi-VN');
}
