import { prisma } from '../src/db';
import { getDashboard } from '../src/controllers/admin/timesheet-reports.controller';
jest.mock('../src/db', () => ({ prisma: { auditLog: { findMany: jest.fn().mockResolvedValue([]) }, user: { findMany: jest.fn() }, attendance: { findMany: jest.fn() }, location: { groupBy: jest.fn() }, checkin: { count: jest.fn(), findMany: jest.fn() } } }));
jest.mock('../src/controllers/admin/_shared', () => ({ authService: { resolveScope: jest.fn().mockResolvedValue({ organizationId: 'org-test' }) } }));
const db = prisma as any;
let sequence = 0;
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-10-26T03:00:00Z'));
  jest.clearAllMocks();
  db.user.findMany.mockResolvedValue([{ id: 'employee-test' }]);
  db.attendance.findMany.mockImplementation((q: any) => Promise.resolve(q.take ? [] : [{ userId: 'employee-test', startTime: new Date(Date.now() - 3600000), endTime: null, lastHeartbeatAt: new Date(Date.now() - 30000) }]));
  db.location.groupBy.mockResolvedValue([{ userId: 'employee-test', _max: { deviceTime: new Date(Date.now() - 600000), serverTime: new Date(Date.now() - 600000) } }]);
  db.checkin.count.mockResolvedValue(0); db.checkin.findMany.mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());
async function run() { const res: any = { json: jest.fn(), status: jest.fn().mockReturnThis() }; await getDashboard({ authUser: { id: `viewer-${sequence++}`, organizationId: 'org-test', role: 'SUPER_ADMIN' } } as any, res); expect(res.status).not.toHaveBeenCalled(); return res.json.mock.calls[0][0]; }
test('old GPS plus recent heartbeat counts as stale, never not-started', async () => { const data = await run(); expect(data.staleCount).toBe(1); expect(data.notStartedCount).toBe(0); expect(data.checkedIn).toBe(1); });
test('a user without a shift still counts as not-started', async () => { db.attendance.findMany.mockResolvedValue([]); const data = await run(); expect(data.notStartedCount).toBe(1); expect(data.staleCount).toBe(0); });
