import { automaticExemptSeed, getExemptStandardWorkDays, isExemptScheduledDayOff, EXEMPT_SUNDAYS_OFF, LEGACY_EXEMPT_DAYS_OFF } from '../src/utils/workMetrics';
const user = { id: 'synthetic-it', username: 'vongoccuong', role: 'IT' };
const monthDates = (month: string) => {
  const start = new Date(`${month}-01T00:00:00Z`);
  const days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
};
test('automatic allocation is only enabled for the named IT account', () => {
  expect(automaticExemptSeed(user)).toBe(user.id);
  expect(automaticExemptSeed({ ...user, role: 'USER' })).toBeUndefined();
  expect(automaticExemptSeed({ ...user, username: 'another-it' })).toBeUndefined();
});
// Months before 2026-11 keep the rule they were paid under: two seeded days for the IT account.
test.each(['2026-09', '2026-10'])('legacy month %s keeps exactly two stable seeded days', month => {
  const dates = monthDates(month);
  const select = () => dates.filter(date => isExemptScheduledDayOff(date, [], automaticExemptSeed(user)).isDayOff);
  expect(select()).toHaveLength(LEGACY_EXEMPT_DAYS_OFF); expect(select()).toEqual(select());
  const declared = [dates[0]];
  expect(dates.filter(date => isExemptScheduledDayOff(date, declared, user.id).isDayOff)).toHaveLength(LEGACY_EXEMPT_DAYS_OFF);
  expect(isExemptScheduledDayOff(dates[0], declared, user.id)).toEqual({ isDayOff: true, isDefaultFallback: false });
});
// From 2026-11 (owner rule 2026-11-03): the first four Sundays, for everyone, declared days ignored; a fifth Sunday is worked.
test.each([
  ['2026-11', ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22']],
  ['2027-02', ['2027-02-07', '2027-02-14', '2027-02-21', '2027-02-28']],
  ['2028-02', ['2028-02-06', '2028-02-13', '2028-02-20', '2028-02-27']],
])('%s rests on the first four Sundays only', (month, sundays) => {
  const dates = monthDates(month as string);
  expect(dates.filter(date => isExemptScheduledDayOff(date, [], automaticExemptSeed(user)).isDayOff)).toEqual(sundays);
  expect(dates.filter(date => isExemptScheduledDayOff(date, [dates[2]]).isDayOff)).toEqual(sundays);
  expect(sundays).toHaveLength(EXEMPT_SUNDAYS_OFF);
  expect(getExemptStandardWorkDays(month as string)).toBe(dates.length - 4);
});
test('a fifth Sunday is a working day', () => {
  expect(isExemptScheduledDayOff('2026-11-29', []).isDayOff).toBe(false);
});
