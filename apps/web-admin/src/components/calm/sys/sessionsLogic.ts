import type { ChipTone } from '../Chip';

/** Logic thuần của /sessions (SYS-SES) — di chuyển từ app/sessions/page.tsx, không đổi hành vi. */

export interface SessionUser {
  id: string;
  username: string;
  fullName: string | null;
  employeeCode: string | null;
  role: string;
  department: string | null;
  avatarUrl: string | null;
  sessionsRevokedAt: string | null;
  isSocketConnected: boolean;
  socketCount: number;
  activeShift: {
    id: string;
    startTime: string;
    lastHeartbeatAt: string | null;
  } | null;
  lastLocation: {
    deviceTime: string;
    latitude: number;
    longitude: number;
  } | null;
  isSelf: boolean;
  isTargetIt: boolean;
}

export type SessionStatusFilter = 'ALL' | 'ONLINE' | 'ACTIVE_SHIFT';

/** Khớp username / fullName / employeeCode / department / role (substring, không phân biệt hoa thường) — SY-070. */
export function matchesSessionQuery(s: SessionUser, query: string): boolean {
  const q = query.trim().toLowerCase();
  return (
    !q ||
    s.username.toLowerCase().includes(q) ||
    (!!s.fullName && s.fullName.toLowerCase().includes(q)) ||
    (!!s.employeeCode && s.employeeCode.toLowerCase().includes(q)) ||
    (!!s.department && s.department.toLowerCase().includes(q)) ||
    s.role.toLowerCase().includes(q)
  );
}

/** Lọc tìm kiếm + pill trạng thái (SY-070, SY-071): ONLINE = isSocketConnected, ACTIVE_SHIFT = !!activeShift. */
export function filterSessions(sessions: SessionUser[], query: string, statusFilter: SessionStatusFilter): SessionUser[] {
  return sessions.filter((s) => {
    if (!matchesSessionQuery(s, query)) return false;
    if (statusFilter === 'ONLINE') return s.isSocketConnected;
    if (statusFilter === 'ACTIVE_SHIFT') return !!s.activeShift;
    return true;
  });
}

/** Số đếm pill "Trong ca" — đếm phía client, bỏ qua ô tìm kiếm (SY-069, SY-071). */
export function countActiveShift(sessions: SessionUser[]): number {
  return sessions.filter((s) => !!s.activeShift).length;
}

/** "HH:mm:ss dd/MM" theo trình duyệt (vi-VN) hoặc "-" (SY-079, SY-080, SY-H-09 giữ nguyên). */
export function formatSessionDateTime(dateStr?: string | null): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    return (
      d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      ' ' +
      d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
    );
  } catch {
    return '-';
  }
}

/** Chip vai trò (SY-077): IT đỏ, SUPER_ADMIN navy, ADMIN hổ phách, MANAGER xanh, khác xám. */
export function roleTone(role: string): ChipTone {
  if (role === 'IT') return 'danger';
  if (role === 'SUPER_ADMIN') return 'info';
  if (role === 'ADMIN') return 'warn';
  if (role === 'MANAGER') return 'ok';
  return 'mute';
}

/** Nút "Buộc đăng xuất" chỉ khi không phải chính mình và không phải tài khoản IT (SY-081, SY-082). */
export function canRevokeSession(s: Pick<SessionUser, 'isSelf' | 'isTargetIt'>): boolean {
  return !s.isSelf && !s.isTargetIt;
}

export function sessionInitials(s: Pick<SessionUser, 'fullName' | 'username'>): string {
  return (s.fullName || s.username).slice(0, 2).toUpperCase();
}

/** Thông điệp trạng thái rỗng (SY-074). */
export function sessionsEmptyCopy(hasFilter: boolean): { title: string; description: string } {
  return hasFilter
    ? { title: 'Không tìm thấy người dùng phù hợp', description: 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc để hiển thị kết quả.' }
    : { title: 'Chưa có phiên làm việc nào', description: 'Danh sách các tài khoản trong tổ chức sẽ xuất hiện tại đây.' };
}

export const SESSIONS_FORBIDDEN_MESSAGE = 'Bạn không có quyền truy cập trang Quản lý phiên (Chỉ dành cho vai trò IT).';
export const REVOKE_REASON_MAX = 200;
