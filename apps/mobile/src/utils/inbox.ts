/**
 * Hộp thông báo (owner 04/11/2026): kinds, where a notice opens, and Hôm nay / Hôm qua / Trước đó groups.
 * Input is GET /notifications/my (the newest 50 for the signed-in user).
 */
export interface InboxItem { id: string; type: string; title: string; body: string; isRead: boolean; timestamp: string; resourceType?: string | null; resourceId?: string | null }
export type InboxKind = 'pay' | 'task' | 'leave' | 'sys';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface Destination { screen: string; params?: Record<string, unknown> }

export function inboxKind(type: string): InboxKind {
  if (/^(SALARY_SLIP|PAYROLL|SALARY_ADVANCE)/.test(type)) return 'pay';
  if (/^TASK_/.test(type)) return 'task';
  if (/^LEAVE_/.test(type)) return 'leave';
  return 'sys';
}

/** Where tapping a notice goes; null = nothing to open on the phone (it is read in place). */
export function inboxDestination(type: string, resourceId?: string | null): Destination | null {
  // a salary advance opens "Lương › Ứng lương" with that very advance highlighted
  if (type === 'SALARY_ADVANCE') return { screen: 'SalaryList', params: { tab: 'advance', ...(resourceId && UUID.test(resourceId) ? { advanceId: resourceId } : {}) } };
  if (type === 'SALARY_SLIP') return { screen: 'SalaryList' };
  if (type === 'PAYROLL') return { screen: 'PayrollList' };
  if (type === 'TASK_ASSIGNED') return { screen: 'MainTabs', params: { screen: 'TasksTab', params: { view: 'mine' } } };
  if (type === 'TASK_DONE') return { screen: 'MainTabs', params: { screen: 'TasksTab', params: { view: 'assigned' } } };
  if (type === 'LEAVE_DECISION') return { screen: 'LeaveScreen', params: { tab: 'mine' } };
  // Kế toán, đợt 5: resourceId is the reminder's kind
  if (type === 'ACCOUNTING_REMINDER') return resourceId === 'MISSING_DOCUMENT' ? { screen: 'Documents' } : resourceId === 'BANK_FEED' ? { screen: 'BankFeed' } : { screen: 'MainTabs', params: { screen: 'FinanceTab' } };
  if (type === 'ACCOUNTING_REVIEW' || type === 'ACCOUNTING_CASH') return { screen: 'MainTabs', params: { screen: 'FinanceTab' } };
  // Chụp hóa đơn (B116 GĐ1): the bell keeps no line, so "Vừa chi" opens the camera and the machine finds the line
  if (type === 'ACCOUNTING_BANK_OUT') return { screen: 'ReceiptCapture' };
  return null;
}

const VN = 7 * 3600000;
const vnDay = (ms: number) => Math.floor((ms + VN) / 86400000);
const pad = (n: number) => String(n).padStart(2, '0');
/** "08:12" today/yesterday, "02/11" before. */
export function inboxWhen(iso: string, now = Date.now()) {
  const t = Date.parse(iso); const d = new Date(t + VN);
  return vnDay(t) >= vnDay(now) - 1 ? `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

export interface InboxGroup<T extends InboxItem = InboxItem> { key: 'today' | 'yesterday' | 'older'; label: string; items: T[] }
export function groupInbox<T extends InboxItem>(list: T[], unreadOnly: boolean, now = Date.now()): InboxGroup<T>[] {
  const today = vnDay(now);
  const groups: InboxGroup<T>[] = [{ key: 'today', label: 'Hôm nay', items: [] }, { key: 'yesterday', label: 'Hôm qua', items: [] }, { key: 'older', label: 'Trước đó', items: [] }];
  for (const n of [...list].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))) {
    if (unreadOnly && n.isRead) continue;
    const d = vnDay(Date.parse(n.timestamp));
    groups[d >= today ? 0 : d === today - 1 ? 1 : 2].items.push(n);
  }
  return groups.filter(g => g.items.length);
}
