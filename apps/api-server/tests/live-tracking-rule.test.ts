// One shared rule (canTrackLiveAt) decides storing AND live display: overtime until 22:00 (§5.3), allowTrackingWithoutShift (§5.4),
// everything else hidden as before. Covers both socket events and the REST live views.
import { prisma } from '../src/db';
import { processLocationBatch } from '../src/controllers/locations';
import { getEmployees } from '../src/controllers/admin/tracking-history.controller';
import { getDashboard } from '../src/controllers/admin/timesheet-reports.controller';
import { socketService } from '../src/services/SocketService';
import { canTrackLiveAt, privateLiveEvent } from '../src/utils/liveTrackingPrivacy';

jest.mock('../src/db', () => ({ prisma: {
  user: { findFirst: jest.fn(), findMany: jest.fn() },
  attendance: { findMany: jest.fn(), updateMany: jest.fn() },
  attendanceBreak: { findMany: jest.fn(), updateMany: jest.fn() },
  auditLog: { findMany: jest.fn() }, location: { createMany: jest.fn(), findMany: jest.fn(), groupBy: jest.fn() },
  role: { findMany: jest.fn() }, department: { findMany: jest.fn() }, team: { findMany: jest.fn() },
  geofence: { findMany: jest.fn() }, checkin: { findMany: jest.fn(), count: jest.fn() },
  $transaction: jest.fn(), $queryRaw: jest.fn(),
} }));
jest.mock('../src/controllers/admin/_shared', () => ({ authService: { resolveScope: jest.fn().mockResolvedValue({ organizationId: 'org' }) } }));
jest.mock('../src/services/SocketService', () => {
  const actual = jest.requireActual('../src/services/SocketService');
  const channel: any = { to: jest.fn(() => channel), emit: jest.fn() };
  return { ...actual, socketService: new actual.SocketService({ to: jest.fn(() => channel) }), __channel: channel };
});

const db = prisma as any;
const channel = (jest.requireMock('../src/services/SocketService') as any).__channel;
const at = (time: string) => new Date(`2026-10-27T${time}+07:00`);
const lunchConfirmed = { startTime: at('11:30:00'), endTime: at('13:00:00'), reason: `PRIVACY_LUNCH|${at('13:02:00').toISOString()}` };
const otShift = { id: 'ot', userId: 'ot-user', organizationId: 'org', startTime: at('08:00:00'), endTime: null, status: 'OVERTIME', overtimeStart: at('17:10:00'), lastHeartbeatAt: null, breaks: [lunchConfirmed] };
const endedShift = { id: 'normal', userId: 'normal-user', organizationId: 'org', startTime: at('08:00:00'), endTime: at('17:30:00'), status: 'ENDED', overtimeStart: null, lastHeartbeatAt: null, breaks: [lunchConfirmed] };
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const emitted = (event: string) => channel.emit.mock.calls.filter((c: any) => c[0] === event).map((c: any) => c[1]);
const point = (userId: string, time: string) => ({ eventId: `${userId}-${time}`, userId, latitude: 10.7, longitude: 106.6, deviceTime: at(time).toISOString() });
const res = () => ({ json: jest.fn(), status: jest.fn().mockReturnThis() } as any);

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(at('18:30:00'));
  jest.clearAllMocks();
  db.user.findFirst.mockResolvedValue({ allowTrackingWithoutShift: false });
  db.attendance.findMany.mockResolvedValue([]);
  db.auditLog.findMany.mockResolvedValue([]);
  db.geofence.findMany.mockResolvedValue([]);
  db.location.createMany.mockResolvedValue({ count: 0 });
  db.location.findMany.mockResolvedValue([]); // B251 L4: no earlier copies of the batch's points
  db.$queryRaw.mockResolvedValue([]);
  db.$transaction.mockImplementation((run: any) => run(db));
});
afterEach(() => jest.useRealTimers());

describe('canTrackLiveAt — the shared rule', () => {
  test('(a) overtime shift until 22:00, (b) shiftless flag in working hours, (c) everything else hidden', () => {
    const ot = { shifts: [otShift] };
    expect(canTrackLiveAt(ot, at('18:30:00'))).toBe(true);
    expect(canTrackLiveAt(ot, at('22:00:00'))).toBe(false);
    expect(canTrackLiveAt({ shifts: [{ ...otShift, breaks: [lunchConfirmed, { startTime: at('18:00:00'), endTime: null }] }] }, at('18:30:00'))).toBe(false);
    expect(canTrackLiveAt({ shifts: [endedShift] }, at('18:30:00'))).toBe(false);
    const shiftless = { allowTrackingWithoutShift: true, shifts: [] };
    for (const t of ['07:30:00', '11:29:59', '13:00:00', '17:29:59']) expect(canTrackLiveAt(shiftless, at(t))).toBe(true);
    for (const t of ['07:29:59', '11:30:00', '12:59:59', '17:30:00', '19:00:00']) expect(canTrackLiveAt(shiftless, at(t))).toBe(false);
    expect(canTrackLiveAt({ ...shiftless, shifts: [{ ...endedShift, endTime: null, breaks: [{ startTime: at('09:00:00'), endTime: null }] }] }, at('10:00:00'))).toBe(false);
    expect(canTrackLiveAt({ ...shiftless, gpsPrivacy: [{ action: 'DEV_GPS_PAUSE', timestamp: at('08:00:00') }] }, at('10:00:00'))).toBe(false);
    expect(canTrackLiveAt({ allowTrackingWithoutShift: false, shifts: [] }, at('10:00:00'))).toBe(false);
  });
  test('without a subject the old org-wide hours rule still applies; user_locations_batch no longer leaks after hours', () => {
    const batch = { userId: 'x', locations: [{ deviceTime: at('18:00:00').toISOString() }] };
    expect(privateLiveEvent('user_locations_batch', batch, at('18:30:00').getTime())).toBeNull();
    expect(privateLiveEvent('user_location_update', { deviceTime: at('18:00:00') }, at('18:30:00').getTime())).toBeNull();
  });
});

describe('socket: user_location_update and user_locations_batch', () => {
  test('overtime points at 18:30 are stored and both events reach the manager scope', async () => {
    db.attendance.findMany.mockResolvedValue([otShift]);
    const r = res();
    await processLocationBatch({ authUser: { id: 'ot-user', organizationId: 'org', allowTrackingWithoutShift: false }, body: { locations: [point('ot-user', '18:20:00'), point('ot-user', '18:29:00')] } } as any, r);
    await flush();
    expect(r.status).toHaveBeenCalledWith(201);
    expect(emitted('user_location_update')).toEqual([expect.objectContaining({ userId: 'ot-user', latitude: 10.7 })]);
    expect(emitted('user_locations_batch')[0].locations).toHaveLength(2);
  });
  test('shiftless flagged user at 10:00 is stored and shown live; at 12:00 nothing', async () => {
    jest.setSystemTime(at('10:00:30'));
    const authUser = { id: 'free-user', organizationId: 'org', allowTrackingWithoutShift: true };
    await processLocationBatch({ authUser, body: { locations: [point('free-user', '10:00:00')] } } as any, res());
    await flush();
    expect(emitted('user_location_update')).toHaveLength(1);
    expect(emitted('user_locations_batch')).toHaveLength(1);
    channel.emit.mockClear();
    jest.setSystemTime(at('12:00:30'));
    await processLocationBatch({ authUser, body: { locations: [point('free-user', '12:00:00')] } } as any, res());
    await flush();
    expect(channel.emit).not.toHaveBeenCalled();
  });
  test('emit without a pre-loaded subject loads it: batch is filtered per point, non-overtime user hidden after 17:30', async () => {
    jest.setSystemTime(at('13:30:00'));
    db.attendance.findMany.mockResolvedValue([{ ...otShift, overtimeStart: null, status: 'ACTIVE' }]);
    await socketService.emitToAuthorizedScope('user_locations_batch', { userId: 'u', locations: [point('u', '10:00:00'), point('u', '12:00:00'), point('u', '13:20:00')] }, 'org', 'u');
    expect(emitted('user_locations_batch')[0].locations.map((p: any) => p.eventId)).toEqual(['u-10:00:00', 'u-13:20:00']);
    expect(db.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'u', organizationId: 'org' } }));
    channel.emit.mockClear();
    jest.setSystemTime(at('18:30:00'));
    db.attendance.findMany.mockResolvedValue([endedShift]);
    await socketService.emitToAuthorizedScope('user_locations_batch', { userId: 'u', locations: [point('u', '17:00:00')] }, 'org', 'u');
    await socketService.emitToAuthorizedScope('user_location_update', point('u', '17:00:00'), 'org', 'u');
    expect(channel.emit).not.toHaveBeenCalled();
  });
  test('developer GPS pause still hides live events', async () => {
    jest.setSystemTime(at('10:00:30'));
    db.user.findFirst.mockResolvedValue({ allowTrackingWithoutShift: true });
    db.auditLog.findMany.mockResolvedValue([{ action: 'DEV_GPS_PAUSE', timestamp: at('09:00:00') }]);
    await socketService.emitToAuthorizedScope('user_location_update', point('u', '10:00:00'), 'org', 'u');
    await socketService.emitToAuthorizedScope('user_locations_batch', { userId: 'u', locations: [point('u', '10:00:00')] }, 'org', 'u');
    expect(channel.emit).not.toHaveBeenCalled();
  });
});

describe('REST live views', () => {
  const users = [
    { id: 'ot-user', username: 'ot', role: 'USER', allowTrackingWithoutShift: false },
    { id: 'normal-user', username: 'normal', role: 'USER', allowTrackingWithoutShift: false },
    { id: 'free-user', username: 'free', role: 'USER', allowTrackingWithoutShift: true },
  ];
  const gps = (userId: string, time: string) => ({ userId, latitude: 10.7, longitude: 106.6, accuracy: 5, speed: null, heading: null, deviceTime: at(time), serverTime: at(time) });
  beforeEach(() => {
    db.user.findMany.mockResolvedValue(users);
    db.checkin.findMany.mockResolvedValue([]); db.checkin.count.mockResolvedValue(0);
    db.role.findMany.mockResolvedValue([]); db.department.findMany.mockResolvedValue([]); db.team.findMany.mockResolvedValue([]);
  });
  // B255: the database names each user's newest point time (groupBy), then those points are read (findMany)
  const points = (...rows: any[]) => { db.location.findMany.mockResolvedValue(rows); db.location.groupBy.mockResolvedValue(rows.map((r) => ({ userId: r.userId, _max: { deviceTime: r.deviceTime } }))); };
  async function employees() { const r = res(); await getEmployees({ authUser: { id: 'viewer', organizationId: 'org', role: 'SUPER_ADMIN' }, query: {} } as any, r); return Object.fromEntries(r.json.mock.calls[0][0].map((e: any) => [e.id, e])); }
  test('/admin/employees at 18:30: overtime user visible, ended normal shift hidden', async () => {
    db.attendance.findMany.mockResolvedValue([otShift, endedShift]);
    points(gps('ot-user', '18:29:50'), gps('normal-user', '17:29:00'), gps('free-user', '17:00:00'));
    const rows = await employees();
    expect(rows['ot-user'].lastKnownLocation).toEqual(expect.objectContaining({ latitude: 10.7 }));
    expect(rows['ot-user'].trackingStatus).toBe('LIVE');
    for (const id of ['normal-user', 'free-user']) { expect(rows[id].lastKnownLocation).toBeNull(); expect(rows[id].trackingStatus).toBe('PRIVACY_PAUSED'); }
  });
  test('/admin/employees at 10:00: shiftless flagged user is LIVE without a shift; at 12:00 hidden', async () => {
    jest.setSystemTime(at('10:00:20'));
    points(gps('free-user', '10:00:00'));
    const rows = await employees();
    expect(rows['free-user'].lastKnownLocation).toEqual(expect.objectContaining({ latitude: 10.7 }));
    expect(rows['free-user'].trackingStatus).toBe('LIVE');
    expect(rows['free-user'].shift.attendanceStartTimeMs).toBeNull(); // API shape unchanged: no fake shift
    jest.setSystemTime(at('12:00:20'));
    points(gps('free-user', '11:29:00'));
    expect((await employees())['free-user'].lastKnownLocation).toBeNull();
  });
  test('/admin/dashboard counts overtime users live after 17:30, and shows none at 22:00 (cached or fresh)', async () => {
    db.attendance.findMany.mockImplementation((q: any) => Promise.resolve(q.take ? [] : [otShift, endedShift]));
    db.location.groupBy.mockResolvedValue([{ userId: 'ot-user', _max: { deviceTime: at('18:29:50'), serverTime: at('18:29:50') } }, { userId: 'normal-user', _max: { deviceTime: at('18:29:50'), serverTime: at('18:29:50') } }]);
    const viewer = { id: 'dash-viewer', organizationId: 'org', role: 'SUPER_ADMIN' };
    const first = res(); await getDashboard({ authUser: viewer } as any, first);
    expect(first.json.mock.calls[0][0]).toEqual(expect.objectContaining({ liveCount: 1, recentCheckins: [] }));
    jest.setSystemTime(at('22:00:01'));
    const cached = res(); await getDashboard({ authUser: viewer } as any, cached);
    expect(cached.json.mock.calls[0][0].liveCount).toBe(0);
  });
});
