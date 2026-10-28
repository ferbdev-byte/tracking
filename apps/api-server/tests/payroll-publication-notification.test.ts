import { PayrollService } from '../src/services/PayrollService';
import { deliverPushNotification } from '../src/services/notification';
jest.mock('../src/db', () => ({ prisma: {} }));
jest.mock('../src/utils/storage', () => ({}));
jest.mock('../src/services/notification', () => ({ deliverPushNotification: jest.fn().mockResolvedValue(undefined) }));
let period: any, tx: any, db: any, service: PayrollService;
beforeEach(() => {
  jest.clearAllMocks();
  period = { id: 'period-test', organizationId: 'org-test', month: 9, year: 2026, status: 'DRAFT', salaryStatus: 'DRAFT', slips: [{ id: 'slip-test', userId: 'user-test', salaryStatus: 'DRAFT', actualWorkDays:28, hasSalaryProfile: true, salaryFileUrl: null, _count: { items: 3 } }] };
  tx = { $queryRaw: jest.fn().mockResolvedValue([{ id: period.id }]), payrollPeriod: { findFirst: jest.fn(async () => period), update: jest.fn(async ({ data }: any) => Object.assign(period, data)) }, payrollSlip: { update: jest.fn(), updateMany: jest.fn(async ({ where, data }: any) => { period.slips.filter((s: any) => !where?.id?.in || where.id.in.includes(s.id)).forEach((s: any) => Object.assign(s, data)); return { count: 1 }; }) }, payrollStatusHistory: { create: jest.fn() }, notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) } };
  tx.employeeSalaryProfile={findMany:jest.fn(async()=>period.slips.map((s:any)=>({userId:s.userId,baseSalary:3000000n,positionBonus:1000000n,responsibilityBonus:1000000n})))};
  let previous = Promise.resolve();
  db = { $transaction: jest.fn((fn: any) => { const next = previous.then(() => fn(tx)); previous = next.catch(() => undefined); return next; }) };
  service = new PayrollService(db);
});
test('timesheet notification is stored inside the publication transaction', async () => {
  await service.publishPeriod('org-test', period.id, 'admin-test');
  expect(tx.$queryRaw.mock.calls[0].slice(1)).toEqual([period.id, 'org-test']);
  expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.payrollPeriod.findFirst.mock.invocationCallOrder[0]);
  expect(tx.notification.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ userId: 'user-test', organizationId: 'org-test', type: 'PAYROLL' })] });
});
test('salary publication persists notification before attempting push', async () => {
  await service.publishSalaryPeriod('org-test', period.id, 'admin-test');
  expect(tx.notification.createMany).toHaveBeenCalledTimes(1);
  expect(tx.notification.createMany.mock.invocationCallOrder[0]).toBeLessThan((deliverPushNotification as jest.Mock).mock.invocationCallOrder[0]);
});
test('notification write failure rejects publication and never sends push', async () => {
  tx.notification.createMany.mockRejectedValue(new Error('synthetic DB failure'));
  await expect(service.publishSalaryPeriod('org-test', period.id, 'admin-test')).rejects.toThrow('synthetic DB failure');
  expect(deliverPushNotification).not.toHaveBeenCalled();
});
test('serialized concurrent salary requests notify only newly published slips', async () => {
  const results = await Promise.all([service.publishSalaryPeriod('org-test', period.id, 'admin-test'), service.publishSalaryPeriod('org-test', period.id, 'admin-test')]);
  expect(results.map(r => r.newlyPublishedCount)).toEqual([1, 0]);
  expect(tx.notification.createMany).toHaveBeenCalledTimes(1);
  expect(tx.payrollStatusHistory.create).toHaveBeenCalledTimes(1);
  expect(deliverPushNotification).toHaveBeenCalledTimes(1);
  expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
});

test('selected publication never sends or updates an unchecked employee; later publication works', async () => {
 period.slips.push({...period.slips[0],id:'second-slip',userId:'second-user'});
 const first=await service.publishSalaryPeriod('org-test',period.id,'admin-test',['slip-test']);
 expect(period.slips.map((s:any)=>s.salaryStatus)).toEqual(['PUBLISHED','DRAFT']);
 expect(period.salaryStatus).toBe('DRAFT'); expect(first.salaryStatus).toBe('DRAFT');
 expect(tx.notification.createMany.mock.calls[0][0].data.map((n:any)=>n.userId)).toEqual(['user-test']);
 await service.publishSalaryPeriod('org-test',period.id,'admin-test',['second-slip']);
 expect(period.salaryStatus).toBe('PUBLISHED');
 expect(tx.notification.createMany.mock.calls[1][0].data.map((n:any)=>n.userId)).toEqual(['second-user']);
});
test('foreign, duplicate, empty selection and missing salary abort before writes', async()=>{
 for(const ids of [[],['foreign-slip'],['slip-test','slip-test']]) await expect(service.publishSalaryPeriod('org-test',period.id,'admin-test',ids)).rejects.toThrow();
 period.slips[0].hasSalaryProfile=false;period.slips[0]._count.items=0;
 await expect(service.publishSalaryPeriod('org-test',period.id,'admin-test',['slip-test'])).rejects.toThrow();
 expect(tx.payrollSlip.updateMany).not.toHaveBeenCalled();expect(tx.notification.createMany).not.toHaveBeenCalled();
});

test('mobile reads published individual slips in a partial period, keeps identity and revoked-period guards',async()=>{
 db.payrollSlip={findMany:jest.fn().mockResolvedValue([]),findFirst:jest.fn().mockResolvedValue(null)};
 await service.getMySalarySlips('org-test','user-test');
 expect(db.payrollSlip.findMany.mock.calls[0][0].where).toEqual({organizationId:'org-test',userId:'user-test',salaryStatus:'PUBLISHED',period:{salaryStatus:{not:'REVOKED'}}});
 await service.getMySalarySlipDetail('org-test','user-test','slip-test');
 expect(db.payrollSlip.findFirst.mock.calls[0][0].where).toEqual({id:'slip-test',organizationId:'org-test',userId:'user-test',salaryStatus:'PUBLISHED',period:{salaryStatus:{not:'REVOKED'}}});
});

test('manual edits cannot overwrite an individually published slip in a partially sent period',async()=>{
 db.payrollPeriod={findFirst:jest.fn().mockResolvedValue(period)};db.user={findFirst:jest.fn().mockResolvedValue({id:'user-test'})};tx.payrollSlip.findUnique=jest.fn().mockResolvedValue({...period.slips[0],salaryStatus:'PUBLISHED'});tx.payrollItem={deleteMany:jest.fn()};
 await expect(service.upsertSlip('org-test',period.id,{userId:'user-test',items:[{name:'Base',group:'INCOME',amount:5000000}]})).rejects.toThrow('Phiếu đã phát hành');expect(tx.payrollItem.deleteMany).not.toHaveBeenCalled();
});

test('selected publish rejects zero or missing monthly profile even when hasSalaryProfile flag is true',async()=>{
 tx.employeeSalaryProfile.findMany.mockResolvedValue([{userId:'user-test',baseSalary:0n,positionBonus:0n,responsibilityBonus:0n}]);
 await expect(service.publishSalaryPeriod('org-test',period.id,'admin-test',['slip-test'])).rejects.toThrow('mức lương');
 expect(tx.notification.createMany).not.toHaveBeenCalled();expect(tx.payrollSlip.updateMany).not.toHaveBeenCalled();
});
