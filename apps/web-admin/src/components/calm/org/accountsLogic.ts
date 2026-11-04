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
  return role;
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
