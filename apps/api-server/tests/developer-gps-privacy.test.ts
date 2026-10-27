import { getAuditLogs } from '../src/controllers/audit';
import { prisma } from '../src/db';
import { changeGpsPrivacy, isPausedAt, rejectGpsPoint, rejectLiveGpsPoint, withGpsWrite } from '../src/services/DeveloperGpsPrivacy';
import { privateDeveloperEmployees } from '../src/services/DeveloperGpsProjection';
import { developerGpsPrivacy, developerGpsAudit } from '../src/controllers/developerGpsPrivacy';
jest.mock('../src/db', () => ({ prisma: { $transaction: jest.fn(), $queryRaw: jest.fn(), user: { findUnique: jest.fn() }, auditLog: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() } } }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn() } }));
const db = prisma as any;
const pause = { action: 'DEV_GPS_PAUSE', timestamp: new Date(1000) }, resume = { action: 'DEV_GPS_RESUME', timestamp: new Date(2000) };
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() } as any);
beforeEach(() => {
 jest.clearAllMocks(); process.env.DEV_TOOLS_ENABLED = 'true'; process.env.DEV_USER_IDS = 'dev';
 db.$transaction.mockImplementation((fn: any) => fn(db)); db.$queryRaw.mockResolvedValue([{ id: 'dev' }]);
 db.user.findUnique.mockResolvedValue({ id: 'dev', username: 'vongoccuong', role: 'IT', isActive: true, rbacRole: { name: 'IT' } });
 db.auditLog.findMany.mockResolvedValue([pause, resume]); db.auditLog.findFirst.mockResolvedValue(null);
 db.auditLog.create.mockImplementation(async (args: any) => args.data);
});
afterAll(() => { delete process.env.DEV_TOOLS_ENABLED; delete process.env.DEV_USER_IDS; });
test('interval is half-open, delayed paused points never become admissible after resume', async () => {
 expect(isPausedAt([pause, resume], 999)).toBe(false); expect(isPausedAt([pause, resume], 1000)).toBe(true);
 expect(await rejectGpsPoint('org', 'dev', 1500)).toBe(true); expect(await rejectGpsPoint('org', 'dev', 2000)).toBe(false);
 db.auditLog.findMany.mockResolvedValue([pause]); expect(await rejectGpsPoint('org', 'dev', 999)).toBe(true);
});
test('write uses same user lock, rechecks ledger, retains pre-pause history only', async () => {
 await withGpsWrite('org', ['dev'], async (_tx, blocked) => { expect(db.$queryRaw).toHaveBeenCalled(); expect(blocked('dev', new Date(1500))).toBe(true); expect(blocked('dev', new Date(999))).toBe(false); return true; });
});
test.each(['SUPER_ADMIN','ADMIN','MANAGER','USER'])('cannot grant pause to role %s', async role => {
 db.user.findUnique.mockResolvedValue({ id: 'dev', username: 'vongoccuong', role, rbacRole: { name: role } });
 await expect(changeGpsPrivacy('org','dev',true)).rejects.toThrow('DEV_ACCESS_REVOKED'); expect(db.auditLog.create).not.toHaveBeenCalled();
});
test('idempotent command, missing allowlist and wrong username fail closed', async () => {
 db.auditLog.findFirst.mockResolvedValue(pause); expect((await changeGpsPrivacy('org','dev',true)).paused).toBe(true); expect(db.auditLog.create).not.toHaveBeenCalled();
 process.env.DEV_USER_IDS = ''; await expect(changeGpsPrivacy('org','dev',false)).rejects.toThrow();
 process.env.DEV_USER_IDS = 'dev'; db.user.findUnique.mockResolvedValue({ id:'dev', username:'other', role:'IT' }); await expect(changeGpsPrivacy('org','dev',false)).rejects.toThrow();
});
test('self-only controller rejects target injection and other usernames', async () => {
 const req: any = { method:'POST', authUser: { id:'dev', username:'vongoccuong', organizationId:'org' }, body:{ paused:true, userId:'victim' } };
 let res = response(); await developerGpsPrivacy(req,res); expect(res.status).toHaveBeenCalledWith(400);
 req.authUser.username='other'; res=response(); await developerGpsAudit(req,res); expect(res.status).toHaveBeenCalledWith(403);
});
test('projection hides paused and pre-resume points without mutating prior data', async () => {
 db.auditLog.findMany.mockResolvedValue([{ actorUserId:'dev', ...pause }]);
 const employee = { id:'dev', lastKnownLocation:{ timestamp:new Date(2500),latitude:1,longitude:2 }, checkinLocation:{ latitude:1 } };
 expect((await privateDeveloperEmployees([employee],'org'))[0].lastKnownLocation).toBeNull(); expect(employee.lastKnownLocation.latitude).toBe(1);
 db.auditLog.findMany.mockResolvedValue([{ actorUserId:'dev', ...resume }]);
 expect((await privateDeveloperEmployees([{ ...employee, lastKnownLocation:{ ...employee.lastKnownLocation,timestamp:new Date(1500) } }],'org'))[0].lastKnownLocation).toBeNull();
 expect((await privateDeveloperEmployees([employee],'org'))[0].lastKnownLocation.latitude).toBe(1);
});

test('super admin cannot request technical audit; stale IT claims cannot bypass fresh role', async () => {
 let res=response(); await getAuditLogs({ authUser:{id:'boss',role:'SUPER_ADMIN',organizationId:'org'}, query:{ action:'DEV_GPS_PAUSE' } } as any,res);
 expect(res.json).toHaveBeenCalledWith(expect.objectContaining({data:[]})); expect(db.auditLog.findMany).not.toHaveBeenCalled();
 db.user.findUnique.mockResolvedValue({ id:'dev',username:'vongoccuong',organizationId:'org',isActive:true,role:'SUPER_ADMIN',rbacRole:{name:'SUPER_ADMIN'} });
 db.auditLog.findMany.mockResolvedValue([]);res=response(); await getAuditLogs({authUser:{id:'dev',username:'vongoccuong',role:'IT',organizationId:'org'},query:{action:'DEV_GPS_PAUSE'}} as any,res);
 expect(db.auditLog.findMany.mock.calls[0][0].where.AND).toEqual([{action:{not:{startsWith:'DEV_'}}}]);
});

test('resume never broadcasts a pre-pause point as a new live location', async () => {
 expect(await rejectGpsPoint('org','dev',999)).toBe(false); expect(await rejectLiveGpsPoint('org','dev',999)).toBe(true); expect(await rejectLiveGpsPoint('org','dev',2001)).toBe(false);
});
