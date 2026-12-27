/**
 * "Việc cần làm" on the phone (B116 GĐ1, Đề xuất 5): the same list as the web's Việc của tôi (GET /accounting/tasks), one
 * button per job. Pure: which screen a job opens on the phone and the button's words. The words promise only what that screen
 * does: a record opens to be seen (and photographed when its paper is missing); ACB lines open Biến động ACB, where one press
 * settles a line. A job the phone has no screen for says so instead of showing a button.
 */
export interface TaskTarget { type?: string; id?: string }
export interface TaskItem { id: string; title: string; party?: string | null; amount?: string | null; kind?: string; action?: { label?: string; target?: TaskTarget } }
export type TaskAction = { label: string; route: string; params?: Record<string, unknown> };

/** Groups whose jobs are records (the server's target type ENTRY). */
const ENTRY_GROUPS = ['REVIEW', 'ENTRY_ADJUSTMENT', 'RETURNED', 'DRAFT', 'PAYMENT', 'DEBT_DUE', 'SETTLEMENT', 'MISSING_DOCUMENT'];
export const DESK_ONLY = 'Việc này làm trên máy tính (web Kế toán).';

export function taskAction(groupId: string, item: TaskItem): TaskAction | null {
  if (groupId === 'BANK_UNCLASSIFIED') return { label: 'Chọn khoản này là gì', route: 'BankFeed' };
  if (groupId === 'BANK_TO_BOOK') return { label: 'Ghi sổ', route: 'BankFeed' };
  // B259: Ứng lương lists the employees' requests with Duyệt and Từ chối
  if (groupId === 'SALARY_ADVANCE_REQUEST') return { label: 'Duyệt', route: 'AdvancePay' };
  const t = item.action?.target;
  if (!ENTRY_GROUPS.includes(groupId) || t?.type !== 'ENTRY' || !t.id) return null;
  return { label: groupId === 'MISSING_DOCUMENT' ? 'Chụp hóa đơn' : 'Xem hồ sơ', route: 'EntryDetail', params: { id: t.id } };
}
