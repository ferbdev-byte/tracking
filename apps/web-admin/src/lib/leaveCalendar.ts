export type CalendarLeave = { id: string; startDate: string; endDate: string; status: string; user: { id: string; fullName: string } | null };
export function leavesOnDay<T extends CalendarLeave>(leaves: T[], day: string): T[] {
  return leaves.filter(l => l.startDate.slice(0, 10) <= day && l.endDate.slice(0, 10) >= day);
}
export function calendarDays(month: string): (string | null)[] {
  if (!/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const [year, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  return [...Array((first.getUTCDay() + 6) % 7).fill(null), ...Array.from({ length: new Date(Date.UTC(year, m, 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}
export function approvedPeople(leaves: CalendarLeave[], day: string): number {
  return new Set(leavesOnDay(leaves, day).filter(l => l.status === 'APPROVED').map(l => l.user?.id).filter(Boolean)).size;
}
