import { prisma } from '../src/db';
import { endShift } from '../src/controllers/attendance';
import { closeShiftInTransaction } from '../src/utils/shiftExpiry';
jest.mock('../src/db', () => ({ prisma: { attendance: { findFirst: jest.fn(), findUnique: jest.fn() } } }));
jest.mock('../src/utils/shiftExpiry', () => ({ closeShiftInTransaction: jest.fn(), closeExpiredShift: jest.fn() }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn() } }));
const db = prisma as any;
const authUser = { id: 'dummy', organizationId: 'dummy-org', role: 'IT' };
beforeEach(() => {
 jest.useFakeTimers().setSystemTime(new Date('2026-10-27T20:00:00+07:00'));
 jest.clearAllMocks();
 db.attendance.findFirst.mockResolvedValue({ id: 'shift', userId: 'dummy', startTime: new Date('2026-10-27T08:00:00+07:00'), endTime: null, breaks: [] });
 db.attendance.findUnique.mockResolvedValue(null);
});
afterEach(() => jest.useRealTimers());
test.each(['11:30:00','12:30:00','13:10:00','17:30:00','18:00:00'])('ending a shift never captures private position at %s', async time => {
 const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
 await endShift({ authUser, body: { userId:'dummy', latitude:1, longitude:2, deviceTime:`2026-10-27T${time}+07:00` } } as any, res);
 expect(closeShiftInTransaction).toHaveBeenCalledWith(expect.objectContaining({ endLatitude:null, endLongitude:null, endAccuracy:null }));
});
