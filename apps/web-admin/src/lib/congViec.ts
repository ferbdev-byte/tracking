/**
 * Công việc on the web (B116 GĐ3): the same tasks as the app's "Công việc" tab (Task table: GET /tasks/:me "Của tôi",
 * GET /tasks/assigned "Đã giao"), for people at a computer, first of all Văn phòng (OFFICE), which has no admin web.
 * A paper sent "kèm việc" goes into the accounting inbox (POST /accounting/files) with the task named in its note:
 * there is no second task list and no new table.
 */

export interface TaskPoint { id: string; name: string; status: string }
export interface MyTask {
  id: string; name: string; description: string | null; status: string; dueAt: string | null; requirePhoto: boolean;
  createdByName: string | null; completedAt: string | null; completionNote: string | null; photoCount: number; points?: TaskPoint[];
}
export interface GivenTask {
  id: string; name: string; description: string | null; status: string; dueAt: string | null; requirePhoto: boolean;
  assigneeName: string; completedAt: string | null; completionNote: string | null; photoCount: number;
}

export const STATUS_LABEL: Record<string, string> = { PENDING: 'Chưa làm', IN_PROGRESS: 'Đang làm', COMPLETED: 'Đã xong' };
export const statusLabel = (status: string) => STATUS_LABEL[status] || status;

/** Roles the server lets drop a paper into the accounting inbox (routes/accounting.ts: OFFICE only for POST /files). */
export const DOC_ROLES = ['OFFICE', 'ACCOUNTANT', 'SUPER_ADMIN'];
export const canSendPaper = (role?: string | null) => !!role && DOC_ROLES.includes(role);
/** The inbox accepts these (services/accounting/files.ts checks the bytes), up to 5 MB. */
export const PAPER_ACCEPT = '.jpg,.jpeg,.png,.pdf,.xlsx,.docx';
export const PAPER_MAX_BYTES = 5 * 1024 * 1024;
export const TASK_PHOTO_MAX = 3;
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

/** The note an accountant reads next to the paper in the inbox (max 500 characters on the server). */
export function paperNote(task: Pick<MyTask, 'name' | 'createdByName'>, extra = ''): string {
  const who = task.createdByName ? ` (người giao: ${task.createdByName})` : '';
  return `Kèm việc: ${task.name}${who}${extra.trim() ? `. ${extra.trim()}` : ''}`.slice(0, 500);
}

const VN = 7 * 3600000;
const pad = (n: number) => String(n).padStart(2, '0');
const vnDay = (ms: number) => { const d = new Date(ms + VN); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const vnHm = (ms: number) => { const d = new Date(ms + VN); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };

/** Same wording as the app (apps/mobile/src/api/tasks.ts). */
export const isOverdue = (t: { status: string; dueAt: string | null }, now = Date.now()) =>
  t.status !== 'COMPLETED' && !!t.dueAt && Date.parse(t.dueAt) < now;

export function dueLabel(t: { status: string; dueAt: string | null }, now = Date.now()): string {
  if (!t.dueAt) return 'Không có hạn';
  const due = Date.parse(t.dueAt);
  if (isOverdue(t, now)) {
    const min = Math.floor((now - due) / 60000);
    return min < 60 ? `Quá hạn ${Math.max(1, min)} phút` : min < 1440 ? `Quá hạn ${Math.floor(min / 60)} giờ` : `Quá hạn ${Math.floor(min / 1440)} ngày`;
  }
  const d = new Date(due + VN);
  return vnDay(due) === vnDay(now) ? `Hạn ${vnHm(due)}` : `Hạn ${vnHm(due)} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

/** Open work first (late ones on top, then by due time), finished work after, newest finish first. */
export function inOrder<T extends { status: string; dueAt: string | null; completedAt: string | null }>(list: T[], now = Date.now()): T[] {
  const open = list.filter(t => t.status !== 'COMPLETED')
    .sort((a, b) => Number(isOverdue(b, now)) - Number(isOverdue(a, now)) || (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity));
  const done = list.filter(t => t.status === 'COMPLETED')
    .sort((a, b) => (b.completedAt ? Date.parse(b.completedAt) : 0) - (a.completedAt ? Date.parse(a.completedAt) : 0));
  return [...open, ...done];
}

/** A server answer in plain words. Its own Vietnamese messages are shown as they are. */
export function taskError(status: number | null, body: { error?: string; code?: string } | null): string {
  if (status === null) return 'Không kết nối được. Kiểm tra mạng rồi thử lại.';
  if (body?.code === 'PHOTO_REQUIRED') return 'Việc này cần ít nhất 1 ảnh khi báo xong. Chọn ảnh rồi bấm lại.';
  if (status === 403) return 'Bạn không làm được việc này. Báo quản lý nếu cần.';
  if (status === 404) return 'Không còn thấy việc này. Bấm Tải lại.';
  if (status === 429) return 'Bạn gửi nhanh quá. Chờ một phút rồi gửi lại.';
  const error = body?.error || '';
  if (/[à-ỹ]/i.test(error)) return error;
  return 'Máy chủ chưa nhận. Thử lại sau ít phút.';
}
