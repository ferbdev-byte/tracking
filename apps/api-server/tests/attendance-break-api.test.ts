import { prisma } from '../src/db';
import { startBreak, endBreak } from '../src/controllers/attendance';
import { closeExpiredShift } from '../src/utils/shiftExpiry';
jest.mock('../src/db', () => ({ prisma: { attendance: { findFirst: jest.fn() }, $transaction: jest.fn() } }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn() } }));
jest.mock('../src/utils/shiftExpiry', () => ({ closeExpiredShift: jest.fn() }));
const db = prisma as any;
const expiry = closeExpiredShift as jest.Mock;
const authUser = { id: 'owner', username: 'synthetic', organizationId: 'org' };
const shift = { startTime: new Date('2026-10-26T08:00:00+07:00'), id: 'shift', userId: 'owner', endTime: null, status: 'ACTIVE', overtimeStart: null, breaks: [] };
function response() { const res: any = { status: jest.fn(), json: jest.fn() }; res.status.mockReturnValue(res); return res; }
let tx: any;
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2026-10-26T10:00:00+07:00'));
  jest.clearAllMocks();
  expiry.mockResolvedValue({ closed: false });
  db.attendance.findFirst.mockResolvedValue(shift);
  tx = { attendanceBreak: { create: jest.fn().mockResolvedValue({ id: 'break' }), update: jest.fn().mockResolvedValue({ id: 'break' }) }, attendance: { update: jest.fn().mockResolvedValue({ id: 'shift' }) } };
  db.$transaction.mockImplementation((run: any) => run(tx));
});
test('starts a break for the authenticated owner, without location writes', async () => {
  const res = response(); await startBreak({ authUser, body: { reason: 'Pause' } } as any, res);
  expect(db.attendance.findFirst.mock.calls[0][0].where).toEqual({ userId: 'owner', endTime: null });
  expect(tx.attendanceBreak.create).toHaveBeenCalledWith({ data: { attendanceId: 'shift', startTime: expect.any(Date), reason: 'Pause' } });
  expect(tx.attendance.update.mock.calls[0][0].data).toEqual({ status: 'ON_BREAK' });
  expect(res.status).toHaveBeenCalledWith(200); expect(res.json.mock.calls[0][0].data.status).toBe('ON_BREAK');
});
test.each([null, new Date('2026-10-25T10:00:00Z')])('resumes the correct status after break (overtime=%s)', async overtimeStart => {
  db.attendance.findFirst.mockResolvedValue({ ...shift, status: 'ON_BREAK', overtimeStart, breaks: [{ id: 'break', startTime: new Date('2026-10-26T09:30:00+07:00'), endTime: null }] });
  const res = response(); await endBreak({ authUser, body: {} } as any, res);
  expect(tx.attendanceBreak.update.mock.calls[0][0]).toEqual({ where: { id: 'break' }, data: { endTime: expect.any(Date) } });
  expect(tx.attendance.update.mock.calls[0][0].data).toEqual({ status: overtimeStart ? 'OVERTIME' : 'ACTIVE' });
  expect(res.status).toHaveBeenCalledWith(200);
});
test('rejects absent authentication or a missing shift without writes', async () => {
  const unauth = response(); await startBreak({ body: {} } as any, unauth); expect(unauth.status).toHaveBeenCalledWith(401);
  db.attendance.findFirst.mockResolvedValue(null);
  const res = response(); await startBreak({ authUser, body: {} } as any, res); expect(res.status).toHaveBeenCalledWith(400);
  expect(db.$transaction).not.toHaveBeenCalled();
});
test('rejects duplicate breaks and expired shifts without writes', async () => {
  db.attendance.findFirst.mockResolvedValue({ ...shift, status: 'ON_BREAK', breaks: [{ id: 'existing' }] });
  const res = response(); await startBreak({ authUser, body: {} } as any, res); expect(res.status).toHaveBeenCalledWith(400);
  expiry.mockImplementation(async (candidate: any) => { candidate.endTime = new Date('2026-10-26T17:30:00+07:00'); return { closed: true }; });
  const expired = response(); await endBreak({ authUser, body: {} } as any, expired); expect(expired.status).toHaveBeenCalledWith(400);
  expect(db.$transaction).not.toHaveBeenCalled();
});

afterEach(() => jest.useRealTimers());

test('13:10 confirmation preserves 90-minute lunch and records actual consent', async () => {
  jest.setSystemTime(new Date('2026-10-26T13:10:00+07:00'));
  db.attendance.findFirst.mockResolvedValue({ ...shift, status: 'ON_BREAK', breaks: [{ id: 'lunch', startTime: new Date('2026-10-26T11:30:00+07:00'), endTime: null, reason: 'PRIVACY_LUNCH' }] });
  const res = response(); await endBreak({ authUser, body: {} } as any, res);
  expect(res.status).toHaveBeenCalledWith(200);
  expect(tx.attendanceBreak.update).toHaveBeenCalledWith({ where: { id: 'lunch' }, data: { endTime: new Date('2026-10-26T13:00:00+07:00'), reason: 'PRIVACY_LUNCH|2026-10-26T06:10:00.000Z' } });
});

test('resume during lunch is rejected without writes', async () => {
  jest.setSystemTime(new Date('2026-10-26T12:00:00+07:00'));
  const res = response(); await endBreak({ authUser, body: {} } as any, res);
  expect(res.status).toHaveBeenCalledWith(422);
  expect(db.$transaction).not.toHaveBeenCalled();
});
