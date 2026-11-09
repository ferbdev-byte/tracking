export type NoticeGroup = 'all' | 'action' | 'payroll' | 'activity' | 'system';
export function noticeGroup(type: string): NoticeGroup {
  if (['LEAVE_REQUEST', 'FORGOT_END_SHIFT'].includes(type)) return 'action';
  if (type === 'PAYROLL') return 'payroll';
  if (['SYSTEM_MESSAGE', 'LOST_HEARTBEAT'].includes(type)) return 'system';
  return 'activity';
}
export function noticeAction(type: string) {
  return type === 'LEAVE_REQUEST' ? 'Xem đơn' : type === 'PAYROLL' ? 'Mở kỳ công/lương' : type === 'DAILY_REPORT' ? 'Đọc báo cáo' : type === 'FORGOT_END_SHIFT' ? 'Kiểm tra ca' : 'Xem chi tiết';
}
export function deduplicateNotices<T extends { id: string; timestamp: string; type: string }>(items: T[]): T[] {
  const unique = new Map<string, T>();
  for (const item of items) {
    if (!Number.isFinite(Date.parse(item.timestamp))) continue;
    const previous = unique.get(item.id);
    if (!previous || Date.parse(item.timestamp) > Date.parse(previous.timestamp)) unique.set(item.id, item);
  }
  return [...unique.values()].sort((a, b) => Number(noticeGroup(b.type) === 'action') - Number(noticeGroup(a.type) === 'action') || Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 100);
}
