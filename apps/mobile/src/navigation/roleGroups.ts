/**
 * Vai trên điện thoại (B116, cấu trúc lại app): ba nhóm việc theo vai trong mã. Một người có thể ở hai nhóm và thấy gộp
 * (SUPER_ADMIN là quản lý và kế toán). Văn phòng (OFFICE, B116 GĐ2) làm mọi việc của nhân viên (ca, công việc, lương) và
 * thêm "Gửi giấy tờ" cho kế toán.
 * Pure: no React, no storage. The server still decides what each person may read or do.
 */
export type RoleGroup = 'field' | 'office' | 'accounting' | 'boss';
/** Văn phòng: the staff tabs plus Gửi giấy tờ on Hôm nay (the server opens only the upload of accounting to this role). */
export const OFFICE_ROLES = ['OFFICE'];
/** Đội, duyệt nghỉ, báo cáo của đội (same list as the old TEAM_ROLES). */
export const BOSS_ROLES = ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT'];
/** Kế toán on the phone (same list as FINANCE_ROLES in api/finance). */
export const ACCOUNTING_ROLES = ['ACCOUNTANT', 'SUPER_ADMIN'];
/** Danh bạ nhân sự: the same roles see it on Tôi and as the "Nhân sự" shortcut on Hôm nay. */
export const DIRECTORY_ROLES = ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT', 'ACCOUNTANT'];

export function roleGroups(role?: string | null): RoleGroup[] {
  const r = String(role || '').toUpperCase();
  if (OFFICE_ROLES.includes(r)) return ['field', 'office'];
  const groups = ([[BOSS_ROLES, 'boss'], [ACCOUNTING_ROLES, 'accounting']] as const).filter(([list]) => list.includes(r)).map(([, g]) => g as RoleGroup);
  return groups.length ? groups : ['field'];
}

/** NV1 (B258): Kế toán takes no tasks (B240f: no Việc tab; the server gives the role no task scope). The owner still does. */
export function takesTasks(role?: string | null): boolean {
  const g = roleGroups(role);
  return !g.includes('accounting') || g.includes('boss');
}

/** Where "Mở Đội" goes: the Đội tab for quản lý, the stack route Team when Kế toán took the tab (the owner). */
export function teamRoute(role?: string | null): 'ManagerDashboardTab' | 'Team' {
  const g = roleGroups(role);
  return g.includes('boss') && !g.includes('accounting') ? 'ManagerDashboardTab' : 'Team';
}

/** Đề xuất B240f (navigation/uiGon.ts): the tab buttons of the slimmed app; null = the role keeps its tabs (quản lý, chủ). */
export type GonTab = 'home' | 'tasks' | 'flow' | 'write' | 'me';
export function gonTabs(role?: string | null): GonTab[] | null {
  const g = roleGroups(role);
  if (g.includes('boss')) return null;
  if (g.includes('accounting')) return ['home', 'flow', 'write', 'me'];
  return ['home', 'tasks', 'me'];
}

export type HomeCard = 'todos' | 'team' | 'finance' | 'docs';
/**
 * Order of the work cards on Hôm nay, under the shift card: the person's main job first. A boss sees Việc hôm nay (leave to
 * approve) before the team; the accountant sees Kế toán first; the owner (both) sees approvals, then Kế toán, then the team.
 * A card the person has no data for is simply not drawn.
 */
export function homeCards(role?: string | null): HomeCard[] {
  const g = roleGroups(role);
  if (g.includes('boss') && g.includes('accounting')) return ['todos', 'finance', 'team'];
  if (g.includes('accounting')) return ['finance', 'todos'];
  if (g.includes('boss')) return ['todos', 'team'];
  if (g.includes('office')) return ['docs', 'todos'];
  return ['todos'];
}
