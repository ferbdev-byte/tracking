import type { ChipTone } from '../Chip';

/** Đơn nghỉ phép như `GET /api/v1/leaves` trả về (LR-003). */
export interface LeaveRequest {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
  rejectReason?: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    employeeCode: string;
  };
}

/** B255: quyết định hiện ngay trên bảng trước khi máy chủ trả lời (trạng thái, kèm lý do khi từ chối). */
export function decideLeaves(leaves: LeaveRequest[], ids: Iterable<string>, status: string, reason?: string): LeaveRequest[] {
  const chosen = new Set(ids);
  return leaves.map((l) => (chosen.has(l.id) ? { ...l, status, rejectReason: status === 'REJECTED' ? reason || undefined : undefined } : l));
}

/** B255: máy chủ không nhận: đơn nào còn hiện quyết định `status` thì trở lại như trong `before`; đơn đã có số mới thì giữ. */
export function undoDecision(leaves: LeaveRequest[], before: LeaveRequest[], status: string): LeaveRequest[] {
  const old = new Map(before.map((l) => [l.id, l]));
  return leaves.map((l) => (old.has(l.id) && l.status === status ? old.get(l.id)! : l));
}

/** LR-031: map nhãn loại nghỉ (mã lạ → in thô). */
export const LEAVE_TYPES: Record<string, string> = {
  SICK: 'Nghỉ ốm',
  ANNUAL: 'Nghỉ', // B247b: no annual leave in this company; old rows keep the enum
  UNPAID: 'Nghỉ không lương',
  OTHER: 'Khác',
};

/** LR-035: pill trạng thái (lạ → thô, tông mute). */
export const LEAVE_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  PENDING: { label: 'Chờ duyệt', tone: 'warn' },
  APPROVED: { label: 'Đã ghi', tone: 'ok' },
  REJECTED: { label: 'Từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'mute' },
};

export const leaveTypeLabel = (type: string) => LEAVE_TYPES[type] || type;
export const leaveStatusLabel = (status: string) => LEAVE_STATUS[status]?.label || status;
export const leaveStatusTone = (status: string): ChipTone => LEAVE_STATUS[status]?.tone || 'mute';

/** LR-032: ngày ISO thô `YYYY-MM-DD` (giữ như hôm nay, LR-C09). */
export const isoDay = (value: string) => value.split('T')[0];

/** Vai trò được xem /leaves và /reports theo ma trận (LR-R04: THEO QUYỀN · SUPER_ADMIN, ADMIN, IT). */
export const HR_ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'IT'];

/** Lỗi tải dạng `[403] …` (LR-021 / LR-119 / LR-R04) → trạng thái "Không có quyền" thay banner thô. */
export const isForbiddenMessage = (message: string) => /^\[403\]/.test(message);

export function joinRoles(roles: string[]): string {
  if (roles.length <= 1) return roles.join('');
  return `${roles.slice(0, -1).join(', ')} và ${roles[roles.length - 1]}`;
}

/** Thông điệp trạng thái Không có quyền: nêu vai trò bị từ chối + chuỗi máy chủ nguyên văn. */
export function forbiddenMessage(subject: string, role: string | null | undefined, raw: string): string {
  return `Vai trò ${role ?? 'hiện tại'} không được xem ${subject}. Chỉ ${joinRoles(HR_ALLOWED_ROLES)}. Máy chủ trả: ${raw}`;
}

/** Format YYYY-MM-DD sang DD/MM/YYYY (Reports). */
export function formatDateVN(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

/** Hôm nay theo giờ Việt Nam (UTC+7) định dạng YYYY-MM-DD. */
export function getTodayVN(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  return formatter.format(new Date());
}

export const initialOf = (name: string | undefined | null) => (name || '').trim().charAt(0).toUpperCase() || '?';
