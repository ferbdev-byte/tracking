import type { ChipTone } from '../Chip';

/** Logic thuần của /audit-log (SYS-AUD) — di chuyển từ app/audit-log/page.tsx và AuditLogDetailDrawer.tsx, không đổi hành vi. */

export type DatePreset = 'today' | '7days' | '30days' | 'custom';

export interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  timestamp: string;
  ipAddress?: string | null;
  metadata?: any;
  summary?: string;
  actor?: {
    id: string;
    username: string;
    fullName?: string | null;
    role: string;
    avatarUrl?: string | null;
  } | null;
}

export interface AccountOption {
  id: string;
  username: string;
  fullName?: string | null;
  role?: string;
}

/** 16 mã có nhãn (SY-037; B116 thêm đăng nhập, đổi cài đặt). Tông chip Calm: 9 màu Tailwind cũ ánh xạ về 5 tông (coverage-05 quyết định 3). */
export const ACTION_CONFIG: Record<string, { label: string; tone: ChipTone }> = {
  USER_CREATE: { label: 'Tạo tài khoản', tone: 'info' },
  USER_DELETE: { label: 'Xóa tài khoản', tone: 'danger' },
  USER_LOCK: { label: 'Khóa tài khoản', tone: 'warn' },
  USER_UNLOCK: { label: 'Mở khóa tài khoản', tone: 'ok' },
  USER_ROLE_CHANGE: { label: 'Đổi vai trò', tone: 'info' },
  USER_PASSWORD_RESET: { label: 'Đặt lại mật khẩu', tone: 'warn' },
  LEAVE_APPROVE: { label: 'Duyệt đơn nghỉ phép', tone: 'ok' },
  LEAVE_REJECT: { label: 'Từ chối đơn nghỉ phép', tone: 'danger' },
  LEAVE_BULK_APPROVED: { label: 'Duyệt hàng loạt đơn', tone: 'ok' },
  LEAVE_BULK_REJECTED: { label: 'Từ chối hàng loạt đơn', tone: 'danger' },
  GEOFENCE_CREATE: { label: 'Tạo vùng chấm công', tone: 'info' },
  GEOFENCE_UPDATE: { label: 'Cập nhật vùng chấm công', tone: 'info' },
  GEOFENCE_DELETE: { label: 'Xóa vùng chấm công', tone: 'danger' },
  AUTH_LOGIN: { label: 'Đăng nhập', tone: 'info' },
  AUTH_LOGIN_FAILED: { label: 'Đăng nhập sai mật khẩu', tone: 'warn' },
  SETTINGS_UPDATE: { label: 'Đổi cài đặt', tone: 'info' },
  AUTH_TOTP_FAILED: { label: 'Đăng nhập sai mã hai lớp', tone: 'warn' },
  AUTH_TOTP_ENABLE: { label: 'Bật mã hai lớp', tone: 'info' },
  AUTH_TOTP_DISABLE: { label: 'Tắt mã hai lớp', tone: 'warn' },
  AUTH_TOTP_RECOVERY_RENEW: { label: 'Lấy mã khôi phục mới', tone: 'info' },
  AUTH_TOTP_RESET: { label: 'Gỡ mã hai lớp của người khác', tone: 'danger' },
  DEPARTMENT_CREATE: { label: 'Tạo phòng', tone: 'info' },
  DEPARTMENT_UPDATE: { label: 'Đổi tên phòng', tone: 'info' },
  DEPARTMENT_DELETE: { label: 'Xóa phòng', tone: 'danger' },
  TEAM_CREATE: { label: 'Tạo đội', tone: 'info' },
  TEAM_UPDATE: { label: 'Đổi tên đội', tone: 'info' },
  TEAM_DELETE: { label: 'Xóa đội', tone: 'danger' },
  TASK_ASSIGN: { label: 'Giao việc', tone: 'info' },
  TASK_STATUS: { label: 'Đổi trạng thái việc', tone: 'ok' },
  DAILY_REPORT_SAVE: { label: 'Gửi báo cáo ngày', tone: 'ok' },
};

/** Nhãn + tông chip; mã lạ → chip xám hiện mã thô (SY-037). */
export function actionPresentation(action: string): { label: string; tone: ChipTone } {
  return ACTION_CONFIG[action] ?? { label: action, tone: 'mute' };
}

/** dd/MM/yyyy HH:mm:ss theo Asia/Ho_Chi_Minh; ngày không hợp lệ → chuỗi thô (SY-035). */
export function formatDateTimeVN(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(d);
  } catch {
    return isoString;
  }
}

/** Tuỳ chọn "Loại thao tác" theo vai trò (SY-022) — sao chép nguyên văn. */
export function getActionOptionsByRole(role?: string): Array<{ value: string; label: string }> {
  const isIt = role === 'IT';
  const isSuperAdmin = role === 'SUPER_ADMIN';

  const options: Array<{ value: string; label: string }> = [{ value: 'ALL', label: 'Tất cả hành động' }];

  // Quản lý tài khoản: SUPER_ADMIN và IT
  if (isIt || isSuperAdmin) {
    options.push(
      { value: 'USER_CREATE', label: 'Tạo tài khoản' },
      { value: 'USER_LOCK', label: 'Khóa tài khoản' },
      { value: 'USER_UNLOCK', label: 'Mở khóa tài khoản' },
      { value: 'USER_ROLE_CHANGE', label: 'Đổi vai trò' }
    );

    // Đặt lại mật khẩu: CHỈ IT được thấy
    if (isIt) {
      options.push({ value: 'USER_PASSWORD_RESET', label: 'Đặt lại mật khẩu' });
    }

    options.push({ value: 'USER_DELETE', label: 'Xóa tài khoản' });

    // Đăng nhập và đổi cài đặt (B116): SUPER_ADMIN và IT
    options.push(
      { value: 'AUTH_LOGIN', label: 'Đăng nhập' },
      { value: 'AUTH_LOGIN_FAILED', label: 'Đăng nhập sai mật khẩu' },
      { value: 'SETTINGS_UPDATE', label: 'Đổi cài đặt' },
      { value: 'AUTH_TOTP_FAILED', label: 'Đăng nhập sai mã hai lớp' },
      { value: 'AUTH_TOTP_ENABLE', label: 'Bật mã hai lớp' },
      { value: 'AUTH_TOTP_DISABLE', label: 'Tắt mã hai lớp' },
      { value: 'AUTH_TOTP_RECOVERY_RENEW', label: 'Lấy mã khôi phục mới' },
      { value: 'AUTH_TOTP_RESET', label: 'Gỡ mã hai lớp của người khác' }
    );
  }

  // Nghiệp vụ: IT, SUPER_ADMIN, ADMIN đều được thấy
  options.push(
    { value: 'LEAVE_APPROVE', label: 'Duyệt đơn nghỉ phép' },
    { value: 'LEAVE_REJECT', label: 'Từ chối đơn nghỉ phép' },
    { value: 'LEAVE_BULK_APPROVED', label: 'Duyệt hàng loạt đơn' },
    { value: 'LEAVE_BULK_REJECTED', label: 'Từ chối hàng loạt đơn' },
    { value: 'GEOFENCE_CREATE', label: 'Tạo vùng chấm công' },
    { value: 'GEOFENCE_UPDATE', label: 'Cập nhật vùng chấm công' },
    { value: 'GEOFENCE_DELETE', label: 'Xóa vùng chấm công' },
    { value: 'DEPARTMENT_CREATE', label: 'Tạo phòng' },
    { value: 'DEPARTMENT_UPDATE', label: 'Đổi tên phòng' },
    { value: 'DEPARTMENT_DELETE', label: 'Xóa phòng' },
    { value: 'TEAM_CREATE', label: 'Tạo đội' },
    { value: 'TEAM_UPDATE', label: 'Đổi tên đội' },
    { value: 'TEAM_DELETE', label: 'Xóa đội' },
    { value: 'TASK_ASSIGN', label: 'Giao việc' },
    { value: 'TASK_STATUS', label: 'Đổi trạng thái việc' },
    { value: 'DAILY_REPORT_SAVE', label: 'Gửi báo cáo ngày' }
  );

  return options;
}

/** Tuỳ chọn "Người thực hiện": người xem không phải IT không thấy tài khoản IT (SY-023, nhánh IT). */
export function filterActorAccounts<T extends { role?: string }>(accounts: T[], viewerRole?: string | null): T[] {
  return accounts.filter((acc) => {
    if (viewerRole === 'IT') return true;
    return acc.role !== 'IT';
  });
}

export function actorOptionLabel(acc: AccountOption): string {
  return acc.fullName ? `${acc.fullName} (@${acc.username})` : `@${acc.username}`;
}

/** YYYY-MM-DD theo múi giờ TRÌNH DUYỆT (SY-016 CẦN LÀM RÕ — giữ nguyên). */
export function formatDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Khoảng ngày của preset (SY-016…019); "Tùy chọn" không đổi ngày → null. */
export function presetRange(preset: DatePreset, now: Date = new Date()): { from: string; to: string } | null {
  const to = formatDateInput(now);
  if (preset === 'today') return { from: to, to };
  if (preset === '7days') return { from: formatDateInput(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)), to };
  if (preset === '30days') return { from: formatDateInput(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)), to };
  return null;
}

/** Kiểm tra client: (to − from)/ngày > 90 → chặn gọi API (SY-026); ngày không hợp lệ hoặc from > to KHÔNG chặn (server 400). */
export const RANGE_ERROR_MESSAGE = 'Khoảng thời gian tra cứu không được vượt quá 90 ngày. Vui lòng chọn lại.';
export function exceedsMaxRange(fromDate: string, toDate: string, maxDays = 90): boolean {
  const fDate = new Date(fromDate);
  const tDate = new Date(toDate);
  if (isNaN(fDate.getTime()) || isNaN(tDate.getTime())) return false;
  const diffDays = (tDate.getTime() - fDate.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > maxDays;
}

/** Tham số truy vấn `GET /admin/audit-logs` (SY-027): from, to, limit=20, action?, actorId?, cursor?. */
export function buildAuditQuery(input: { fromDate: string; toDate: string; selectedAction: string; selectedActorId: string; cursor?: string | null }): URLSearchParams {
  const params = new URLSearchParams();
  params.set('from', input.fromDate);
  params.set('to', input.toDate);
  params.set('limit', '20');
  if (input.selectedAction !== 'ALL') params.set('action', input.selectedAction);
  if (input.selectedActorId !== 'ALL') params.set('actorId', input.selectedActorId);
  if (input.cursor) params.set('cursor', input.cursor);
  return params;
}

/** Có bộ lọc khác mặc định? (hiện "Xóa tất cả bộ lọc", SY-024) */
export function hasActiveFilters(selectedAction: string, selectedActorId: string, datePreset: DatePreset): boolean {
  return selectedAction !== 'ALL' || selectedActorId !== 'ALL' || datePreset !== '7days';
}

/** Mô hình chip bộ lọc đang áp dụng (SY-025 ĐANG HỎNG: tính nhưng KHÔNG render — giữ nguyên). */
export function buildFilterSuggestions(input: {
  selectedAction: string;
  selectedActorId: string;
  datePreset: DatePreset;
  fromDate: string;
  toDate: string;
  role?: string;
  accounts: AccountOption[];
  onClearAction: () => void;
  onClearActor: () => void;
  onResetDate: () => void;
}): Array<{ filterKey: string; label: string; onRemove: () => void }> {
  const list: Array<{ filterKey: string; label: string; onRemove: () => void }> = [];
  if (input.selectedAction !== 'ALL') {
    const opt = getActionOptionsByRole(input.role).find((o) => o.value === input.selectedAction);
    list.push({ filterKey: 'action', label: opt ? `Hành động: ${opt.label}` : `Hành động: ${input.selectedAction}`, onRemove: input.onClearAction });
  }
  if (input.selectedActorId !== 'ALL') {
    const actor = input.accounts.find((a) => a.id === input.selectedActorId);
    list.push({ filterKey: 'actor', label: actor ? `Người thực hiện: @${actor.username}` : `Người thực hiện: ${input.selectedActorId}`, onRemove: input.onClearActor });
  }
  if (input.datePreset !== '7days') {
    list.push({ filterKey: 'date', label: `Khoảng ngày: ${input.fromDate} ~ ${input.toDate}`, onRemove: input.onResetDate });
  }
  return list;
}

/** Vai trò được vào trang (SY-010) — giữ nguyên danh sách hôm nay. */
export const AUDIT_ALLOWED_ROLES = ['ADMIN', 'SUPER_ADMIN', 'IT'];
export function canViewAuditLog(role?: string | null): boolean {
  return !!role && AUDIT_ALLOWED_ROLES.includes(role);
}

/** Câu phạm vi dưới banner "bản rút gọn" (SY-013: nêu rõ phạm vi theo vai trò, logic không đổi). */
export function bannerScopeByRole(role?: string | null): string {
  if (role === 'ADMIN') {
    return 'Phạm vi ADMIN: 7 hành động nghiệp vụ (nghỉ phép, vùng chấm công); không có hoạt động của IT, không có địa chỉ IP, không có metadata.';
  }
  return 'Phạm vi SUPER_ADMIN: nghiệp vụ + tài khoản (trừ đặt lại mật khẩu) + lương/kế toán/ngân hàng; không có hoạt động của IT, không có địa chỉ IP; metadata chỉ ở dòng lương.';
}

/** Chuỗi metadata để hiển thị / sao chép (SY-049): object in đẹp 2 space, không phải object → String(). */
export function metadataToString(metadata: unknown): string {
  return typeof metadata === 'object' && metadata !== null ? JSON.stringify(metadata, null, 2) : String(metadata || '');
}

export function actorInitial(actor: { fullName?: string | null; username?: string } | null | undefined): string {
  return (actor?.fullName || actor?.username || 'U')[0].toUpperCase();
}
