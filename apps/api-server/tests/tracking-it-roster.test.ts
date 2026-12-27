import { prisma } from '../src/db';
import { getEmployees } from '../src/controllers/admin/tracking-history.controller';
import { authService } from '../src/controllers/admin/_shared';
jest.mock('../src/db', () => ({ prisma: { auditLog: { findMany: jest.fn().mockResolvedValue([]) }, user: { findMany: jest.fn() }, attendance: { findMany: jest.fn() }, location: { findMany: jest.fn(), groupBy: jest.fn() }, checkin: { findMany: jest.fn() },
  role: { findMany: jest.fn() }, department: { findMany: jest.fn() }, team: { findMany: jest.fn() } } }));
jest.mock('../src/controllers/admin/_shared', () => ({ authService: { resolveScope: jest.fn() } }));
const db = prisma as any;
const user = { id: 'it-tracker', role: 'IT', username: 'synthetic-it', fullName: 'Synthetic', organizationId: 'org-a' };
const start = new Date('2026-10-25T01:00:00Z');
const gps = new Date('2026-10-25T07:00:00Z');
const scopes: Record<string, any> = { User: { organizationId: 'org-a', id: 'it-tracker' }, Attendance: { organizationId: 'org-a', userId: 'it-tracker' }, Location: { organizationId: 'org-a', userId: 'it-tracker' }, Checkin: { organizationId: 'org-a', userId: 'it-tracker' } };
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-10-25T07:00:10Z'));
  jest.clearAllMocks();
  (authService.resolveScope as jest.Mock).mockImplementation((_user, _permission, resource) => Promise.resolve(scopes[resource]));
  db.user.findMany.mockImplementation(({ where }: any) => Promise.resolve(where.AND[0].role.in.includes('IT') ? [user] : []));
  db.attendance.findMany.mockResolvedValue([{ userId: user.id, startTime: start, endTime: null, startLatitude: 1, startLongitude: 2, lastHeartbeatAt: gps, status: 'ACTIVE', breaks: [{ startTime: new Date('2026-10-25T04:30:00Z'), endTime: new Date('2026-10-25T06:00:00Z'), reason: 'PRIVACY_LUNCH|2026-10-25T06:00:00.000Z' }] }]);
  db.location.findMany.mockResolvedValue([{ userId: user.id, latitude: 1, longitude: 2, deviceTime: gps, serverTime: gps }]);
  db.location.groupBy.mockResolvedValue([{ userId: user.id, _max: { deviceTime: gps } }]); // B255: newest point time per user, then that point
  db.role.findMany.mockResolvedValue([]); db.department.findMany.mockResolvedValue([]); db.team.findMany.mockResolvedValue([]);
  db.checkin.findMany.mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());
async function run() { const res: any = { json: jest.fn(), status: jest.fn().mockReturnThis() }; await getEmployees({ authUser: user, query: {} } as any, res); return res; }
test('IT with an active shift and real background GPS survives roster refresh', async () => {
  const res = await run(); const data = res.json.mock.calls[0][0];
  expect(data).toHaveLength(1); expect(data[0].id).toBe(user.id);
  expect(data[0].shift.status).toBe('ACTIVE');
  expect(data[0].lastKnownLocation.timestamp).toEqual(gps);
});
test('including IT never removes any viewer/tenant authorization scope', async () => {
  await run();
  expect(db.user.findMany.mock.calls[0][0].where.AND[1]).toEqual(scopes.User);
  expect(db.location.findMany.mock.calls[0][0].where.AND[0]).toEqual(scopes.Location);
  expect(db.location.findMany.mock.calls[0][0].where.AND[1].user.AND[1]).toEqual(scopes.User);
  expect(db.location.groupBy.mock.calls[0][0].where.AND[0]).toEqual(scopes.Location);
  expect(db.location.groupBy.mock.calls[0][0].where.AND[1].user.AND[1]).toEqual(scopes.User);
  expect(db.attendance.findMany.mock.calls[0][0].where.AND[2]).toEqual(scopes.Attendance);
  expect(db.checkin.findMany.mock.calls[0][0].where.AND[2]).toEqual(scopes.Checkin);
});

test.each(['2026-10-25T00:29:59Z', '2026-10-25T04:30:00Z', '2026-10-25T05:59:59Z', '2026-10-25T10:30:00Z', '2026-10-25T16:00:00Z'])('no IT coordinates outside privacy window: %s', async time => {
  jest.setSystemTime(new Date(time));
  const res = await run(); const row = res.json.mock.calls[0][0][0];
  for (const field of ['checkinLocation','checkoutLocation','lastKnownLocation','lastLocation','lastSeen']) expect(row[field]).toBeNull();
});

test('yesterday GPS does not reappear in a new morning shift', async () => {
  jest.setSystemTime(new Date('2026-10-26T01:01:00Z'));
  db.attendance.findMany.mockResolvedValue([{ userId: user.id, startTime: new Date('2026-10-26T01:00:00Z'), endTime: null, status: 'ACTIVE', breaks: [] }]);
  const res = await run(); expect(res.json.mock.calls[0][0][0].lastKnownLocation).toBeNull();
});
