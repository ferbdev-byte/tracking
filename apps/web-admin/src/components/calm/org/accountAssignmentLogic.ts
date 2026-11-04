import { authFetch, getToken } from '@/lib/auth';
import type { Team } from '@/lib/organizationApi';

export const ASSIGNMENT_TEAM_ERROR = 'Đội phải thuộc phòng đã chọn.';
export const ASSIGNMENT_SAVE_ERROR = 'Chưa lưu được phân công. Kiểm tra quyền và thử tải lại.';
export const ASSIGNMENT_NETWORK_ERROR = 'Chưa lưu được phân công. Kiểm tra quyền, kết nối và thử lại.';

/** Kiểm tra phía client: đội (nếu chọn) phải thuộc phòng đã chọn. */
export function validateAssignmentTeam(teamId: string, departmentId: string, teams: Pick<Team, 'id' | 'departmentId'>[]): string | null {
  if (teamId && !teams.some((t) => t.id === teamId && t.departmentId === departmentId)) return ASSIGNMENT_TEAM_ERROR;
  return null;
}

/** Payload `PUT …/profile` — chỉ phòng/đội; gửi `department:null` xóa nhãn legacy; KHÔNG bao giờ gửi `role`. */
export function buildAssignmentPayload(departmentId: string, teamId: string): { departmentId: string | null; teamId: string | null; department: null } {
  return { departmentId: departmentId || null, teamId: teamId || null, department: null };
}

export function assignmentProfileUrl(accountId: string): string {
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  return `${api}/api/v1/admin/accounts/${encodeURIComponent(accountId)}/profile`;
}

/**
 * Lưu phòng/đội cho một tài khoản (cùng API, cùng payload, cùng timeout 15 s như hôm nay).
 * Trả `'stale'` khi token đổi trong lúc chờ (đổi tài khoản) — người gọi bỏ qua kết quả.
 */
export async function saveAccountAssignment(accountId: string, departmentId: string, teamId: string): Promise<'saved' | 'stale'> {
  const token = getToken();
  const response = await authFetch(assignmentProfileUrl(accountId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildAssignmentPayload(departmentId, teamId)),
    signal: AbortSignal.timeout(15000),
  });
  if (token !== getToken()) return 'stale';
  if (!response.ok) throw Error(ASSIGNMENT_SAVE_ERROR);
  return 'saved';
}
