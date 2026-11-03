import { automaticExemptSeed, getExemptStandardWorkDays, isExemptScheduledDayOff, EXEMPT_DAYS_OFF_PER_MONTH } from '../src/utils/workMetrics';
const user = { id: 'synthetic-it', username: 'vongoccuong', role: 'IT' };
test('automatic allocation is only enabled for the named IT account', () => {
  expect(automaticExemptSeed(user)).toBe(user.id);
  expect(automaticExemptSeed({ ...user, role: 'USER' })).toBeUndefined();
  expect(automaticExemptSeed({ ...user, username: 'another-it' })).toBeUndefined();
});
test.each(['2026-09', '2026-10', '2027-02', '2028-02'])('allocates exactly four stable days in %s without attendance writes', month => {
  expect(EXEMPT_DAYS_OFF_PER_MONTH).toBe(4);
  const count = new Date(`${month}-01T00:00:00Z`); const days = new Date(Date.UTC(count.getUTCFullYear(), count.getUTCMonth() + 1, 0)).getUTCDate();
  const dates = Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const select = () => dates.filter(date => isExemptScheduledDayOff(date, [], automaticExemptSeed(user)).isDayOff);
  expect(select()).toHaveLength(EXEMPT_DAYS_OFF_PER_MONTH); expect(select()).toEqual(select());
  // Công chuẩn theo quyết định 2026-11-03: số ngày trong tháng − 4 khớp hạn mức 4 ngày nghỉ linh hoạt.
  expect(getExemptStandardWorkDays(month)).toBe(days - 4);
  const declared = [dates[0]];
  expect(dates.filter(date => isExemptScheduledDayOff(date, declared, user.id).isDayOff)).toHaveLength(EXEMPT_DAYS_OFF_PER_MONTH);
  expect(isExemptScheduledDayOff(dates[0], declared, user.id)).toEqual({ isDayOff: true, isDefaultFallback: false });
});
