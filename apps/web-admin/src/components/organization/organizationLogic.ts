import type { AccountOption, Department, ManagerAssignment, Team } from '@/lib/organizationApi';
import type { ChipTone } from '@/components/calm/Chip';

/* ── Trạng thái đồng bộ từng nguồn (OA-010: 5 GET song song, lỗi không còn bị nuốt khỏi UI) ── */
export type OrgSource = 'organization' | 'departments' | 'teams' | 'managers' | 'accounts';
export type OrgSourceState = 'pending' | 'ok' | 'error' | 'forbidden';
export type OrgSourceStatus = Record<OrgSource, OrgSourceState>;

export const ORG_SOURCES: OrgSource[] = ['organization', 'departments', 'teams', 'managers', 'accounts'];
export const ORG_SOURCE_LABEL: Record<OrgSource, string> = {
  organization: 'Tổ chức',
  departments: 'Phòng ban',
  teams: 'Đội ngũ',
  managers: 'Phân công',
  accounts: 'Tài khoản',
};
export const PENDING_SOURCE_STATUS: OrgSourceStatus = {
  organization: 'pending',
  departments: 'pending',
  teams: 'pending',
  managers: 'pending',
  accounts: 'pending',
};

export function settledToSourceState(result: PromiseSettledResult<unknown>): OrgSourceState {
  if (result.status === 'fulfilled') return 'ok';
  const status = (result.reason as { status?: number } | undefined)?.status;
  return status === 403 ? 'forbidden' : 'error';
}

export function sourceStateLabel(state: OrgSourceState): string {
  switch (state) {
    case 'ok':
      return 'đã tải';
    case 'error':
      return 'lỗi';
    case 'forbidden':
      return '403';
    default:
      return 'chưa tải';
  }
}

export function sourceStateTone(state: OrgSourceState): ChipTone {
  switch (state) {
    case 'ok':
      return 'ok';
    case 'error':
      return 'danger';
    case 'forbidden':
      return 'warn';
    default:
      return 'mute';
  }
}

export function formatSyncTime(date: Date): string {
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

/* ── Cây phòng ban ── */
export function getTeamsForDepartment(teams: Team[], deptId: string): Team[] {
  return teams.filter((t) => t.departmentId === deptId);
}

export function getUsersForDepartment(users: AccountOption[], deptId: string): AccountOption[] {
  return users.filter((u) => u.departmentId === deptId);
}

export function getUsersForTeam(users: AccountOption[], teamId: string): AccountOption[] {
  return users.filter((u) => u.teamId === teamId);
}

/** Ô tìm (OA-027): `toLocaleLowerCase('vi')`; khớp tên phòng / tên đội / `fullName + username`; không lọc đội bên trong. */
export function normalizeUnitQuery(query: string): string {
  return query.trim().toLocaleLowerCase('vi');
}

export function departmentMatchesQuery(dept: Department, deptTeams: Team[], deptUsers: AccountOption[], query: string): boolean {
  const q = normalizeUnitQuery(query);
  return (
    !q ||
    dept.name.toLocaleLowerCase('vi').includes(q) ||
    deptTeams.some((t) => t.name.toLocaleLowerCase('vi').includes(q)) ||
    deptUsers.some((u) => `${u.fullName || ''} ${u.username}`.toLocaleLowerCase('vi').includes(q))
  );
}

export function filterDepartments(departments: Department[], teams: Team[], users: AccountOption[], query: string): Department[] {
  return departments.filter((dept) =>
    departmentMatchesQuery(dept, getTeamsForDepartment(teams, dept.id), getUsersForDepartment(users, dept.id), query)
  );
}

/** Phòng mặc định mở; đang tìm thì luôn mở; không lưu trạng thái (OA-033). */
export function isDepartmentExpanded(expanded: Record<string, boolean>, deptId: string, query: string): boolean {
  return query.trim().length > 0 || expanded[deptId] !== false;
}

export function toggleDepartmentExpanded(prev: Record<string, boolean>, deptId: string): Record<string, boolean> {
  return { ...prev, [deptId]: prev[deptId] === false ? true : false };
}

export const UNASSIGNED_MANAGER = 'Chưa phân công';

export function managerNamesForDepartment(assignments: ManagerAssignment[], deptId: string): string {
  return (
    assignments
      .filter((a) => a.departmentId === deptId && !a.teamId)
      .map((a) => a.user.fullName || a.user.username)
      .join(', ') || UNASSIGNED_MANAGER
  );
}

export function managerNamesForTeam(assignments: ManagerAssignment[], teamId: string): string {
  return (
    assignments
      .filter((a) => a.teamId === teamId)
      .map((a) => a.user.fullName || a.user.username)
      .join(', ') || UNASSIGNED_MANAGER
  );
}

export function userTeamLabel(user: AccountOption, teams: Team[]): string {
  return user.teamId ? teams.find((t) => t.id === user.teamId)?.name || 'Đội chưa xác định' : 'Chưa vào đội nhóm';
}

export function departmentInitials(name: string): string {
  return name.substring(0, 2).toUpperCase();
}

/* ── Người phụ trách ── */
export function assigneeInitials(user: ManagerAssignment['user'] | undefined): string {
  return user?.fullName ? user.fullName.substring(0, 2) : (user?.username || 'MG').substring(0, 2);
}

export function describeAssignment(assignment: ManagerAssignment): {
  isDeptScope: boolean;
  scopeLabel: 'Phòng ban' | 'Đội ngũ (Team)';
  targetName: string;
  targetId: string;
} {
  const isDeptScope = !!assignment.departmentId;
  const scopeLabel = isDeptScope ? 'Phòng ban' : 'Đội ngũ (Team)';
  const targetName = (isDeptScope ? assignment.department?.name || assignment.departmentId : assignment.team?.name || assignment.teamId) || '';
  return { isDeptScope, scopeLabel, targetName, targetId: assignment.departmentId || assignment.teamId || '' };
}

export function formatViDate(iso?: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('vi-VN') : '—';
}

/* ── Form phân công ── */
export function candidateOptionLabel(u: AccountOption): string {
  return `${u.fullName ? `${u.fullName} (@${u.username})` : `@${u.username}`} - [${u.role}]`;
}

/** Đội đầu tiên của phòng (dùng khi mở form và khi đổi "Lọc Theo Phòng Ban"). */
export function firstTeamIdOf(teams: Team[], deptId: string): string {
  const matched = teams.filter((t) => t.departmentId === deptId);
  return matched.length > 0 ? matched[0].id : '';
}

/* ── Xác nhận xóa / thu hồi (ConfirmModal dùng chung, OA-070) ── */
export interface DeleteTarget {
  type: 'department' | 'team' | 'manager';
  id: string;
  name: string;
  description?: string;
}

export const DEPARTMENT_DELETE_NOTE = 'Lưu ý: Không thể xóa phòng ban nếu còn đội ngũ, nhân sự hoặc người quản lý được gán.';
export const TEAM_DELETE_NOTE = 'Lưu ý: Không thể xóa đội ngũ nếu còn nhân sự hoặc người quản lý được gán.';

export function deleteConfirmTitle(type: DeleteTarget['type']): string {
  return `Xác Nhận ${type === 'manager' ? 'Thu Hồi' : 'Xóa'}`;
}

export function revokeDescription(scopeLabel: string, targetName: string): string {
  return `Bạn có chắc muốn thu hồi quyền quản lý trên ${scopeLabel.toLowerCase()} "${targetName}"?`;
}
