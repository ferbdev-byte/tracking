import { canStartAttendance, getTrackingPolicy } from '../src/utils/trackingPolicy';
import { canTrackShiftAt, privacyDay } from '../src/utils/shiftPrivacy';
jest.mock('../src/db', () => ({ prisma: {} }));
const at = (time: string) => new Date(`2026-10-26T${time}+07:00`);
test.each(['USER', 'EMPLOYEE', 'MANAGER', 'ADMIN', 'SUPER_ADMIN', 'ACCOUNTANT'])('only IT is exempt from entry time: %s', role => {
  expect(canStartAttendance(at('07:29:59'), role)).toBe(false);
  expect(canStartAttendance(at('07:30:00'), role)).toBe(true);
  expect(canStartAttendance(at('08:15:00'), role)).toBe(true);
  expect(canStartAttendance(at('08:15:01'), role)).toBe(false);
});
test('IT entry exception does not override GPS privacy', () => {
  expect(canStartAttendance(at('06:00:00'), 'IT')).toBe(true);
  for (const t of ['07:29:59', '11:30:00', '12:59:59', '17:30:00', '19:00:00']) expect(getTrackingPolicy(at(t))).not.toBe('ALLOWED');
  expect(getTrackingPolicy(at('07:30:00'))).toBe('ALLOWED');
  expect(getTrackingPolicy(at('13:00:00'))).toBe('ALLOWED');
});
test('afternoon requires explicit confirmation; delayed lunch/after-hours points rejected', () => {
  const shift = { startTime: at('08:00:00'), endTime: null, breaks: [] as any[] };
  expect(canTrackShiftAt(shift, at('11:29:59'))).toBe(true);
  expect(canTrackShiftAt(shift, at('11:30:00'))).toBe(false);
  expect(canTrackShiftAt(shift, at('13:00:00'))).toBe(false);
  shift.breaks = [{ startTime: at('11:30:00'), endTime: at('13:00:00'), reason: `PRIVACY_LUNCH|${at('13:10:00').toISOString()}` }];
  expect(canTrackShiftAt(shift, at('13:09:59'))).toBe(false);
  expect(canTrackShiftAt(shift, at('13:10:00'))).toBe(true);
  expect(canTrackShiftAt(shift, at('17:30:00'))).toBe(false);
  expect(shift.breaks[0].endTime.getTime() - shift.breaks[0].startTime.getTime()).toBe(90 * 60000);
  expect(privacyDay(at('13:00:00')).start).toBe(at('07:30:00').getTime());
});
