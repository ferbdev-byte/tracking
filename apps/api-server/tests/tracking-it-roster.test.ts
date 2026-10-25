import { prisma } from '../src/db';
import { getEmployees } from '../src/controllers/admin/tracking-history.controller';
import { authService } from '../src/controllers/admin/_shared';
jest.mock('../src/db', () => ({ prisma: { user: { findMany: jest.fn() }, attendance: { findMany: jest.fn() }, location: { findMany: jest.fn() }, checkin: { findMany: jest.fn() } } }));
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
  db.attendance.findMany.mockResolvedValue([{ userId: user.id, startTime: start, endTime: null, startLatitude: 1, startLongitude: 2, lastHeartbeatAt: gps }]);
  db.location.findMany.mockResolvedValue([{ userId: user.id, latitude: 1, longitude: 2, deviceTime: gps, serverTime: gps }]);
  db.checkin.findMany.mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());
async function run() { const res: any = { json: jest.fn(), status: jest.fn().mockReturnThis() }; await getEmployees({ authUser: user, query: {} } as any, res); return res; }
test('IT with an active shift and real background GPS survives roster refresh', async () => {
  const res = await run(); const data = res.json.mock.calls[0][0];
  expect(data).toHaveLength(1); expect(data[0].id).toBe(user.id);
  expect(data[0].shift.status).toBe('WORKING');
  expect(data[0].lastKnownLocation.timestamp).toEqual(gps);
});
test('including IT never removes any viewer/tenant authorization scope', async () => {
  await run();
  expect(db.user.findMany.mock.calls[0][0].where.AND[1]).toEqual(scopes.User);
  expect(db.location.findMany.mock.calls[0][0].where.AND[0]).toEqual(scopes.Location);
  expect(db.location.findMany.mock.calls[0][0].where.AND[1].user.AND[1]).toEqual(scopes.User);
  expect(db.attendance.findMany.mock.calls[0][0].where.AND[2]).toEqual(scopes.Attendance);
  expect(db.checkin.findMany.mock.calls[0][0].where.AND[2]).toEqual(scopes.Checkin);
});
