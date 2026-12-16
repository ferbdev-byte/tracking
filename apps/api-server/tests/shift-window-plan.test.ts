// B116 GĐ2 bổ sung: khung giờ vào ca theo ca được gán. Vào ca từ 45 phút trước tới 45 phút sau giờ vào ca;
// ca tự đóng lúc giờ ra + 30 phút. Người chưa gán ca giữ nguyên 07:30-08:15 và tự đóng ca 17:30.
// Synthetic data only; prisma, socket, GPS privacy and the site check are mocked.
import { prisma } from '../src/db';
import { startShift, endBreak, getMyShiftPlan } from '../src/controllers/attendance';
import { canStartAttendance, isLateStart } from '../src/utils/trackingPolicy';
import { privacyDay, planOf, hoursPolicy, canTrackShiftAt } from '../src/utils/shiftPrivacy';
import { closeExpiredShift, isShiftExpired, isWithinOvertimeWindow, getShiftAutoEndCutoff } from '../src/utils/shiftExpiry';

jest.mock('../src/db', () => ({ prisma: {
  attendance: { findUnique: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
  attendanceBreak: { findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn(), create: jest.fn() },
  user: { findUnique: jest.fn() }, $queryRaw: jest.fn(), $transaction: jest.fn(),
} }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn() } }));
jest.mock('../src/services/siteCheck', () => ({ recordStartSite: jest.fn(async () => null) }));
const created: any[] = [];
jest.mock('../src/services/DeveloperGpsPrivacy', () => ({
  rejectGpsPoint: jest.fn(async () => false),
  isPausedAt: () => false,
  withGpsWrite: jest.fn(async (_org: string, _ids: string[], write: any) => write({ attendance: { create: async (args: any) => { created.push(args.data); return { id: 'att-1', ...args.data, user: { fullName: 'Người mẫu', username: 'mau', attendanceMode: 'NORMAL' }, breaks: [] }; } } }, () => false)),
}));

const db = prisma as any;
const at = (time: string, day = '2026-12-16') => new Date(`${day}T${time}+07:00`);
// Ca chiều mẫu: 13:00-21:00, nghỉ 17:00-17:30, trễ sau 10 phút.
const AFTERNOON = { startMinute: 780, endMinute: 1260, breakStartMinute: 1020, breakEndMinute: 1050, lateGraceMinutes: 10 };
const NO_BREAK = { startMinute: 360, endMinute: 840, breakStartMinute: null, breakEndMinute: null, lateGraceMinutes: 15 }; // 06:00-14:00
const authUser = { id: 'u', organizationId: 'org', role: 'USER', teamId: null, departmentId: null };
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
/** resolveForUsers reads plans, then assignments. */
function assigned(plan: any | null) {
  db.$queryRaw.mockReset();
  if (!plan) { db.$queryRaw.mockResolvedValue([]); return; }
  db.$queryRaw
    .mockResolvedValueOnce([{ id: 'p', ...plan, days: [1, 2, 3, 4, 5, 6], isDefault: false }])
    .mockResolvedValueOnce([{ shiftPlanId: 'p', userId: 'u', teamId: null, departmentId: null }]);
}
async function start(now: Date) {
  jest.setSystemTime(now);
  db.attendance.findFirst.mockResolvedValue(null);
  const res = response();
  await startShift({ authUser, body: { userId: 'u', latitude: 10.7, longitude: 106.6, accuracy: 5 } } as any, res);
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  created.length = 0;
  db.attendanceBreak.findMany.mockResolvedValue([]);
  db.attendanceBreak.updateMany.mockResolvedValue({ count: 0 });
  db.attendance.updateMany.mockResolvedValue({ count: 1 });
  db.$transaction.mockImplementation((run: any) => run(db));
});
afterEach(() => jest.useRealTimers());

describe('rules: no plan keeps the fixed day exactly', () => {
  test('Vào ca 07:30-08:15, late after 08:15, IT any time', () => {
    expect(['07:29:59', '07:30:00', '08:15:00', '08:15:01'].map(t => canStartAttendance(at(t), 'USER'))).toEqual([false, true, true, false]);
    expect(canStartAttendance(at('13:00:00'), 'IT')).toBe(true);
    expect([isLateStart(at('08:15:00')), isLateStart(at('08:15:01'))]).toEqual([false, true]);
  });
  test('privacyDay without a plan is the old shape and numbers', () => {
    const d = at('00:00:00').getTime();
    expect(privacyDay(at('10:00:00'))).toEqual({ start: d + 27000000, lunch: d + 41400000, afternoon: d + 46800000, end: d + 63000000, overtimeEnd: d + 79200000 });
    expect(privacyDay(at('10:00:00'), null)).toEqual(privacyDay(at('10:00:00')));
    expect(getShiftAutoEndCutoff(at('08:00:00'))).toEqual(at('17:30:00'));
  });
  test('hoursPolicy falls back to the fixed day when no running shift has a plan', () => {
    expect(hoursPolicy(at('19:00:00'))).toBe('AFTER_WORK');
    expect(hoursPolicy(at('12:00:00'), [{ startTime: at('08:00:00'), endTime: null, shiftPlan: null }])).toBe('LUNCH_BREAK');
    expect(hoursPolicy(at('19:00:00'), [{ startTime: at('13:00:00'), endTime: null, shiftPlan: { startMinute: 'x' } }])).toBe('AFTER_WORK');
  });
});

describe('rules: an assigned shift', () => {
  test('Vào ca from 45 min before to 45 min after the plan start', () => {
    expect(['12:14:59', '12:15:00', '13:45:00', '13:45:01', '07:45:00'].map(t => canStartAttendance(at(t), 'USER', AFTERNOON))).toEqual([false, true, true, false, false]);
    expect(['05:15:00', '06:45:00', '06:45:01'].map(t => canStartAttendance(at(t), 'USER', NO_BREAK))).toEqual([true, true, false]);
  });
  test('late after the plan start + its grace minutes', () => {
    expect([isLateStart(at('13:10:00'), undefined, AFTERNOON), isLateStart(at('13:10:01'), undefined, AFTERNOON)]).toEqual([false, true]);
    expect(isLateStart(at('13:30:00'), 'EXEMPT', AFTERNOON)).toBe(false);
  });
  test('day bounds: start -45, lunch = the plan break, end = plan end + 30, overtime to 22:00 or later', () => {
    const d = at('00:00:00').getTime(), m = 60000;
    expect(privacyDay(at('15:00:00'), AFTERNOON)).toEqual({ start: d + 735 * m, lunch: d + 1020 * m, afternoon: d + 1050 * m, end: d + 1290 * m, overtimeEnd: d + 1320 * m });
    const late = { ...AFTERNOON, endMinute: 1320 }; // ra 22:00 -> tự đóng 22:30
    expect(privacyDay(at('15:00:00'), late).overtimeEnd).toBe(d + 1350 * m);
    const nb = privacyDay(at('07:00:00'), NO_BREAK);
    expect(nb.lunch).toBe(nb.start); expect(nb.afternoon).toBe(nb.start);
  });
  test('malformed stored copies read as no plan', () => {
    expect(planOf(null)).toBeNull();
    expect(planOf({ startMinute: 900, endMinute: 800 })).toBeNull();
    expect(planOf({ startMinute: 780, endMinute: 1260, breakStartMinute: 700, breakEndMinute: 720 })).toEqual({ startMinute: 780, endMinute: 1260, breakStartMinute: null, breakEndMinute: null, lateGraceMinutes: 15 });
  });
  test('auto close at plan end + 30, overtime registration in the 30 min before it, overtime to 22:00', async () => {
    expect(getShiftAutoEndCutoff(at('13:00:00'), AFTERNOON)).toEqual(at('21:30:00'));
    expect(isShiftExpired(at('13:00:00'), at('21:29:59'), 'ACTIVE', AFTERNOON)).toBe(false);
    expect(isShiftExpired(at('13:00:00'), at('21:30:00'), 'ACTIVE', AFTERNOON)).toBe(true);
    expect(isShiftExpired(at('13:00:00'), at('17:45:00'), 'ACTIVE')).toBe(true); // without the plan: 17:30 as before
    expect(['20:59:59', '21:00:00', '21:29:59', '21:30:00'].map(t => isWithinOvertimeWindow(at(t), at('13:00:00'), AFTERNOON))).toEqual([false, true, true, false]);
    const shift = { id: 's', userId: 'u', organizationId: 'org', startTime: at('13:00:00'), endTime: null as Date | null, status: 'ACTIVE', overtimeStart: null, shiftPlan: AFTERNOON, user: { fullName: 'Người mẫu' } };
    expect((await closeExpiredShift({ ...shift }, at('19:00:00'))).closed).toBe(false);
    expect(await closeExpiredShift({ ...shift }, at('21:31:00'))).toEqual({ closed: true, cutoffTime: at('21:30:00') });
    expect(await closeExpiredShift({ ...shift, overtimeStart: at('21:05:00'), status: 'OVERTIME' }, at('21:45:00'))).toEqual({ closed: false, cutoffTime: at('22:00:00') });
  });
  test('GPS hours follow the plan: 19:00 inside, the break and after 21:30 outside', () => {
    const shift = { startTime: at('12:50:00'), endTime: null, overtimeStart: null, shiftPlan: AFTERNOON, breaks: [] as any[] };
    expect(canTrackShiftAt(shift, at('19:00:00'))).toBe(false); // afternoon (after the plan break) still needs the confirmation
    const confirmed = { ...shift, breaks: [{ startTime: at('17:00:00'), endTime: at('17:30:00'), reason: `PRIVACY_LUNCH|${at('17:31:00').toISOString()}` }] };
    expect(canTrackShiftAt(confirmed, at('16:00:00'))).toBe(true);
    expect(canTrackShiftAt(confirmed, at('17:10:00'))).toBe(false);
    expect(canTrackShiftAt(confirmed, at('19:00:00'))).toBe(true);
    expect(canTrackShiftAt(confirmed, at('21:30:00'))).toBe(false);
    expect(canTrackShiftAt({ ...confirmed, shiftPlan: null }, at('19:00:00'))).toBe(false); // same shift without its plan: 17:30 as before
    const morning = { startTime: at('05:50:00'), endTime: null, overtimeStart: null, shiftPlan: NO_BREAK, breaks: [] as any[] };
    expect(['05:55:00', '12:00:00', '14:29:00'].map(t => canTrackShiftAt(morning, at(t)))).toEqual([true, true, true]); // no break, no lunch gap
    expect(canTrackShiftAt(morning, at('14:30:00'))).toBe(false);
    expect(hoursPolicy(at('19:00:00'), [confirmed])).toBe('ALLOWED');
    expect(hoursPolicy(at('17:10:00'), [confirmed])).toBe('LUNCH_BREAK');
    expect(hoursPolicy(at('21:30:00'), [confirmed])).toBe('AFTER_WORK');
  });
});

describe('startShift', () => {
  test('assigned 13:00 shift: 12:20 starts and the copy is kept on the shift', async () => {
    assigned(AFTERNOON);
    const r = await start(at('12:20:00'));
    expect(r.status).toBe(201);
    expect(created[0].shiftPlan).toEqual(AFTERNOON);
    expect(r.body.data.isLate).toBe(false);
    expect(created[0].startLatitude).toBe(10.7); // inside the plan's hours: the start point is kept
  });
  test('assigned 13:00 shift: 08:00 is refused with the plan window in the message', async () => {
    assigned(AFTERNOON);
    const r = await start(at('08:00:00'));
    expect(r.status).toBe(422);
    expect(r.body.code).toBe('ATTENDANCE_START_WINDOW');
    expect(r.body.error).toContain('từ 12:15 đến 13:45');
    expect(r.body.plan).toEqual(expect.objectContaining({ startMinute: 780, start: '13:00', startFrom: '12:15', startUntil: '13:45', autoEnd: '21:30' }));
    expect(created).toHaveLength(0);
  });
  test('assigned shift: 13:20 starts late (grace 10 min)', async () => {
    assigned(AFTERNOON);
    const r = await start(at('13:20:00'));
    expect(r.status).toBe(201); expect(r.body.data.isLate).toBe(true);
  });
  test('no plan: 08:00 starts without a copy, 12:20 is refused with the old message', async () => {
    assigned(null);
    const ok = await start(at('08:00:00'));
    expect(ok.status).toBe(201);
    expect('shiftPlan' in created[0]).toBe(false);
    assigned(null);
    const refused = await start(at('12:20:00'));
    expect(refused.status).toBe(422);
    expect(refused.body.error).toBe('Chỉ được bắt đầu ca từ 07:30 đến 08:15 (giờ Việt Nam). Sự kiện ngoại tuyến cần đối soát, không tự bật ca.');
    expect(refused.body.plan).toBeUndefined();
  });
  test('a failing plan read falls back to the fixed day, never blocks a normal start', async () => {
    db.$queryRaw.mockReset(); db.$queryRaw.mockRejectedValue(new Error('connection reset'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const r = await start(at('08:00:00'));
    expect(r.status).toBe(201); expect('shiftPlan' in created[0]).toBe(false);
  });
});

describe('endBreak and my-shift-plan', () => {
  test('assigned shift resumes at 19:00 (after 17:30) and the plan break ends at the plan time', async () => {
    jest.setSystemTime(at('19:00:00'));
    db.attendance.findFirst.mockResolvedValue({ id: 's', userId: 'u', startTime: at('12:50:00'), endTime: null, status: 'ON_BREAK', overtimeStart: null, shiftPlan: AFTERNOON,
      breaks: [{ id: 'b', startTime: at('17:00:00'), endTime: null, reason: 'PRIVACY_LUNCH' }] });
    const tx = { attendanceBreak: { update: jest.fn().mockResolvedValue({ id: 'b' }) }, attendance: { update: jest.fn().mockResolvedValue({ id: 's' }) } };
    db.$transaction.mockImplementation((run: any) => run(tx));
    const res = response(); await endBreak({ authUser, body: {} } as any, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(tx.attendanceBreak.update.mock.calls[0][0].data.endTime).toEqual(at('17:30:00'));
    expect(tx.attendance.update.mock.calls[0][0].data).toEqual({ status: 'ACTIVE' });
  });
  test('the same 19:00 resume without a plan stays refused (422)', async () => {
    jest.setSystemTime(at('19:00:00'));
    db.attendance.findFirst.mockResolvedValue({ id: 's', userId: 'u', startTime: at('08:00:00'), endTime: null, status: 'ON_BREAK', overtimeStart: null, shiftPlan: null, breaks: [{ id: 'b', startTime: at('18:30:00'), endTime: null }] });
    const res = response(); await endBreak({ authUser, body: {} } as any, res);
    expect(res.status).toHaveBeenCalledWith(422);
  });
  test('GET my-shift-plan returns the window, or null without a plan', async () => {
    assigned(AFTERNOON);
    let res = response(); await getMyShiftPlan({ authUser } as any, res);
    expect(res.json.mock.calls[0][0].data).toEqual(expect.objectContaining({ startMinute: 780, endMinute: 1260, start: '13:00', end: '21:00', startFrom: '12:15', startUntil: '13:45', autoEnd: '21:30' }));
    assigned(null);
    res = response(); await getMyShiftPlan({ authUser } as any, res);
    expect(res.json.mock.calls[0][0].data).toBeNull();
    res = response(); await getMyShiftPlan({} as any, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
