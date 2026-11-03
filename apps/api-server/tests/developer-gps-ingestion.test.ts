import { prisma } from '../src/db';
import { processLocationBatch } from '../src/controllers/locations';
import { processCheckin, processCheckinBatch } from '../src/controllers/checkins';
jest.mock('../src/db', () => ({ prisma: { attendance: { findMany: jest.fn() }, user: { findMany: jest.fn() }, auditLog: { findMany: jest.fn() }, location: { createMany: jest.fn() }, checkin: { create: jest.fn(), createMany: jest.fn() } } }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn() } }));
jest.mock('../src/utils/storage', () => ({}));
jest.mock('../src/services/AuthorizationService', () => ({ AuthorizationService: jest.fn().mockImplementation(() => ({ canAccessResource: async () => true })) }));
const db = prisma as any, id = '91000000-0000-4000-8000-000000000001';
const event = { eventId:'92000000-0000-4000-8000-000000000001', userId:id, latitude:1,longitude:2,deviceTime:'2026-10-27T09:10:00+07:00' };
const authUser = { id, organizationId:'org', role:'IT' };
const response = () => ({ status:jest.fn().mockReturnThis(),json:jest.fn() } as any);
beforeEach(() => {
 jest.useFakeTimers().setSystemTime(new Date('2026-10-27T09:30:00+07:00')); jest.clearAllMocks();
 db.attendance.findMany.mockResolvedValue([]); db.user.findMany.mockResolvedValue([]);
 db.auditLog.findMany.mockResolvedValue([{ action:'DEV_GPS_PAUSE',timestamp:new Date('2026-10-27T09:00:00+07:00') }]);
});
afterEach(() => jest.useRealTimers());
test.each([false,true])('batch discards paused points, including delayed upload after resume=%s', async resumed => {
 if(resumed) db.auditLog.findMany.mockResolvedValue([{ action:'DEV_GPS_PAUSE',timestamp:new Date('2026-10-27T09:00:00+07:00') },{ action:'DEV_GPS_RESUME',timestamp:new Date('2026-10-27T09:20:00+07:00') }]);
 const res=response(); await processLocationBatch({ authUser,body:{locations:[event]} } as any,res);
 expect(res.json).toHaveBeenCalledWith(expect.objectContaining({count:0,acceptedEventIds:[event.eventId]})); expect(db.location.createMany).not.toHaveBeenCalled();
 const check=response(); await processCheckinBatch({authUser,body:{checkins:[event]}} as any,check);
 expect(check.json).toHaveBeenCalledWith(expect.objectContaining({count:0,acceptedEventIds:[event.eventId]})); expect(db.checkin.createMany).not.toHaveBeenCalled();
});
test('single photo check-in cannot bypass pause', async () => {
 const res=response(); await processCheckin({ authUser, body:event } as any,res);
 expect(res.status).toHaveBeenCalledWith(403); expect(db.checkin.create).not.toHaveBeenCalled();
});
