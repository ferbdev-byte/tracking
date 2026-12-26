// Product decisions 2026-11-03 (MOBILE-TARGET-IA §5.3/§5.4): overtime GPS until 22:00; allowTrackingWithoutShift works.
import { prisma } from '../src/db';
import { processLocationBatch } from '../src/controllers/locations';
import { processHeartbeat } from '../src/controllers/tracking';
import { endBreak } from '../src/controllers/attendance';
import { processCheckin } from '../src/controllers/checkins';
import { canTrackShiftAt } from '../src/utils/shiftPrivacy';
import { closeExpiredShift, isShiftExpired } from '../src/utils/shiftExpiry';

jest.mock('../src/db', () => ({ prisma: {
  attendance: { findMany: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
  attendanceBreak: { findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn(), create: jest.fn() },
  auditLog: { findMany: jest.fn() }, location: { createMany: jest.fn(), findMany: jest.fn() }, geofence: { findMany: jest.fn() },
  checkin: { create: jest.fn() }, user: { findUnique: jest.fn() }, $transaction: jest.fn(), $queryRaw: jest.fn(),
} }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn(), liveViewerMs: () => 0 } }));
jest.mock('../src/utils/storage', () => ({}));
jest.mock('../src/services/AuthorizationService', () => ({ AuthorizationService: jest.fn().mockImplementation(() => ({ canAccessResource: async () => true })) }));

const db = prisma as any;
const at = (time: string) => new Date(`2026-10-27T${time}+07:00`);
const userId = 'user-ot';
const authUser = { id: userId, organizationId: 'org', role: 'USER', allowTrackingWithoutShift: false };
const confirmedLunch = { startTime: at('11:30:00'), endTime: at('13:00:00'), reason: `PRIVACY_LUNCH|${at('13:02:00').toISOString()}` };
const overtimeShift = () => ({ id: 'shift', userId, organizationId: 'org', startTime: at('08:00:00'), endTime: null as Date | null, status: 'OVERTIME', overtimeStart: at('17:10:00'), breaks: [confirmedLunch] as any[] });
const normalShift = () => ({ ...overtimeShift(), status: 'ACTIVE', overtimeStart: null });
const point = (time: string, eventId = `evt-${time}`) => ({ eventId, userId, latitude: 10.76, longitude: 106.66, deviceTime: at(time).toISOString() });
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
async function sendBatch(times: string[], user: any = authUser) {
  const res = response(); await processLocationBatch({ authUser: user, body: { locations: times.map(t => point(t)) } } as any, res);
  const saved = db.location.createMany.mock.calls.flatMap((c: any) => c[0].data.map((d: any) => d.eventId));
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0], saved };
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(at('21:30:00'));
  jest.clearAllMocks();
  db.attendance.findMany.mockResolvedValue([]);
  db.auditLog.findMany.mockResolvedValue([]);
  db.geofence.findMany.mockResolvedValue([]);
  db.location.createMany.mockResolvedValue({ count: 0 });
  db.location.findMany.mockResolvedValue([]); // B251 L4: no earlier copies of the batch's points
  db.attendanceBreak.findMany.mockResolvedValue([]);
  db.attendanceBreak.updateMany.mockResolvedValue({ count: 0 });
  db.attendance.updateMany.mockResolvedValue({ count: 1 });
  db.$queryRaw.mockResolvedValue([]);
  db.$transaction.mockImplementation((run: any) => run(db));
});
afterEach(() => jest.useRealTimers());

describe('overtime privacy window (17:30 → 22:00)', () => {
  test('only a shift with overtimeStart is trackable after 17:30, until 22:00', () => {
    const ot = overtimeShift();
    for (const t of ['17:30:00', '18:30:00', '21:59:59']) expect(canTrackShiftAt(ot, at(t))).toBe(true);
    for (const t of ['22:00:00', '23:00:00', '12:00:00']) expect(canTrackShiftAt(ot, at(t))).toBe(false);
    expect(canTrackShiftAt(normalShift(), at('18:30:00'))).toBe(false);
    expect(canTrackShiftAt({ ...ot, breaks: [confirmedLunch, { startTime: at('19:00:00'), endTime: at('19:30:00') }] }, at('19:10:00'))).toBe(false);
    expect(canTrackShiftAt({ ...ot, endTime: at('20:00:00') }, at('20:30:00'))).toBe(false);
    // Afternoon confirmation is still required in overtime.
    expect(canTrackShiftAt({ ...ot, breaks: [{ startTime: at('11:30:00'), endTime: null }] }, at('18:30:00'))).toBe(false);
  });
  test('overtime shift auto-closes at 22:00, normal shift still at 17:30', async () => {
    expect(isShiftExpired(at('08:00:00'), at('21:59:00'), 'OVERTIME')).toBe(false);
    expect(isShiftExpired(at('08:00:00'), at('22:00:00'), 'OVERTIME')).toBe(true);
    expect(isShiftExpired(at('08:00:00'), at('17:30:00'), 'ACTIVE')).toBe(true);
    const ot = overtimeShift();
    expect((await closeExpiredShift(ot, at('21:30:00'))).closed).toBe(false);
    expect(ot.endTime).toBeNull();
    const closed = await closeExpiredShift(ot, at('22:00:01'));
    expect(closed).toEqual({ closed: true, cutoffTime: at('22:00:00') });
    expect(ot.endTime).toEqual(at('22:00:00'));
    const normal = normalShift();
    expect(await closeExpiredShift(normal, at('17:31:00'))).toEqual({ closed: true, cutoffTime: at('17:30:00') });
  });
  test('location batch stores overtime points 17:30–22:00 and drops the rest', async () => {
    db.attendance.findMany.mockResolvedValue([overtimeShift()]);
    const r = await sendBatch(['16:00:00', '18:30:00', '21:15:00', '12:00:00']);
    expect(r.status).toBe(201);
    expect(r.saved).toEqual(['evt-16:00:00', 'evt-18:30:00', 'evt-21:15:00']);
    expect(r.body.acceptedEventIds).toEqual(expect.arrayContaining(['evt-12:00:00']));
  });
  test('after 17:30 a normal (non-overtime) shift still records nothing', async () => {
    db.attendance.findMany.mockResolvedValue([{ ...normalShift(), endTime: at('17:30:00'), status: 'ENDED' }]);
    const r = await sendBatch(['18:30:00']);
    expect(r.status).toBe(200);
    expect(r.saved).toEqual([]);
    expect(r.body.acceptedEventIds).toEqual(['evt-18:30:00']);
  });
  test('heartbeat is accepted for the open overtime shift at 21:30', async () => {
    // One UPDATE stamps the newest open shift (no time gate: an open overtime shift at 21:30 is accepted).
    db.$queryRaw.mockResolvedValueOnce([{ id: 'shift' }]);
    const res = response(); await processHeartbeat({ authUser } as any, res);
    expect(res.status).toHaveBeenCalledWith(200);
    const sql = db.$queryRaw.mock.calls.at(-1)[0].join('?');
    expect(sql).toContain('"lastHeartbeatAt"'); expect(sql).toContain('"endTime" IS NULL');
  });
  test('heartbeat without an open shift is rejected', async () => {
    db.$queryRaw.mockResolvedValueOnce([]);
    const res = response(); await processHeartbeat({ authUser } as any, res);
    expect(res.status).toHaveBeenCalledWith(400);
  });
  test('resuming a break during overtime returns to OVERTIME; normal shift after 17:30 stays 422', async () => {
    jest.setSystemTime(at('19:00:00'));
    const onBreak = { ...overtimeShift(), status: 'ON_BREAK', breaks: [confirmedLunch, { id: 'b', startTime: at('18:30:00'), endTime: null }] };
    db.attendance.findFirst.mockResolvedValue(onBreak);
    db.attendanceBreak.update.mockResolvedValue({ id: 'b' });
    db.attendance.update.mockResolvedValue({ id: 'shift' });
    const res = response(); await endBreak({ authUser, body: {} } as any, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data.status).toBe('OVERTIME');
    db.attendance.findFirst.mockResolvedValue({ ...onBreak, overtimeStart: null, status: 'ON_BREAK' });
    const denied = response(); await endBreak({ authUser, body: {} } as any, denied);
    expect(denied.status).toHaveBeenCalledWith(422);
  });
  test('photo check-in after 17:30 keeps the current behaviour (403) even in overtime', async () => {
    db.attendance.findFirst.mockResolvedValue(overtimeShift());
    const res = response(); await processCheckin({ authUser, body: { ...point('18:30:00'), type: 'REGULAR' } } as any, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.checkin.create).not.toHaveBeenCalled();
  });
});

describe('allowTrackingWithoutShift', () => {
  const flagged = { ...authUser, allowTrackingWithoutShift: true };
  test('flagged user without any shift: points inside 07:30–11:30 / 13:00–17:30 are stored', async () => {
    jest.setSystemTime(at('17:40:00'));
    const r = await sendBatch(['07:45:00', '13:30:00', '17:29:00'], flagged);
    expect(r.status).toBe(201);
    expect(r.saved).toEqual(['evt-07:45:00', 'evt-13:30:00', 'evt-17:29:00']);
  });
  test('flagged user: private hours are still dropped (lunch, before 07:30, after 17:30)', async () => {
    const r = await sendBatch(['07:00:00', '12:00:00', '18:00:00'], flagged);
    expect(r.status).toBe(200);
    expect(r.saved).toEqual([]);
    expect(r.body.acceptedEventIds).toEqual(['evt-07:00:00', 'evt-12:00:00', 'evt-18:00:00']);
  });
  test('flagged user: break and developer GPS pause still win', async () => {
    db.attendance.findMany.mockResolvedValue([{ ...normalShift(), breaks: [confirmedLunch, { startTime: at('14:00:00'), endTime: at('14:30:00') }] }]);
    db.auditLog.findMany.mockResolvedValue([{ action: 'DEV_GPS_PAUSE', timestamp: at('15:00:00') }, { action: 'DEV_GPS_RESUME', timestamp: at('15:30:00') }]);
    const r = await sendBatch(['14:10:00', '15:10:00', '16:00:00'], flagged);
    expect(r.saved).toEqual(['evt-16:00:00']);
  });
  test('user without the flag keeps the 409 retry contract when no shift exists', async () => {
    jest.setSystemTime(at('10:00:00'));
    const r = await sendBatch(['09:00:00']);
    expect(r.status).toBe(409);
    expect(r.body).toEqual(expect.objectContaining({ error: 'NO_ACTIVE_SHIFT', retryable: true, acceptedEventIds: [] }));
    expect(r.saved).toEqual([]);
  });
});
