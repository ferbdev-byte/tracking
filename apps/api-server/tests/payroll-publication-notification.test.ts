import { PayrollService } from '../src/services/PayrollService';
import { deliverPushNotification } from '../src/services/notification';
jest.mock('../src/db', () => ({ prisma: {} }));
jest.mock('../src/utils/storage', () => ({}));
jest.mock('../src/services/notification', () => ({ deliverPushNotification: jest.fn().mockResolvedValue(undefined) }));
let period: any, tx: any, db: any, service: PayrollService;
beforeEach(() => {
  jest.clearAllMocks();
  period = { id: 'period-test', organizationId: 'org-test', month: 9, year: 2026, status: 'DRAFT', salaryStatus: 'DRAFT', slips: [{ id: 'slip-test', userId: 'user-test', salaryStatus: 'DRAFT', hasSalaryProfile: true, salaryFileUrl: null, _count: { items: 3 } }] };
  tx = { $queryRaw: jest.fn().mockResolvedValue([{ id: period.id }]), payrollPeriod: { findFirst: jest.fn(async () => period), update: jest.fn(async ({ data }: any) => Object.assign(period, data)) }, payrollSlip: { update: jest.fn(), updateMany: jest.fn(async ({ data }: any) => { period.slips.forEach((s: any) => Object.assign(s, data)); return { count: 1 }; }) }, payrollStatusHistory: { create: jest.fn() }, notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) }, auditLog: { create: jest.fn().mockResolvedValue({}) }, user: { findUnique: jest.fn(async () => ({ role: 'ACCOUNTANT' })) } };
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
// financial-audit F06: publication audit shares the publication transaction.
test('salary publication writes its audit record in the same transaction, with the actor role', async () => {
  await service.publishSalaryPeriod('org-test', period.id, 'admin-test', { role: 'SUPER_ADMIN' });
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  const data = tx.auditLog.create.mock.calls[0][0].data;
  expect(data).toEqual(expect.objectContaining({ organizationId: 'org-test', actorUserId: 'admin-test', action: 'PAYROLL_PERIOD_PUBLISH_SALARY', resourceId: period.id }));
  expect(JSON.parse(data.metadata)).toEqual(expect.objectContaining({ role: 'SUPER_ADMIN', result: 'SUCCESS' }));
  expect(tx.auditLog.create.mock.invocationCallOrder[0]).toBeLessThan((deliverPushNotification as jest.Mock).mock.invocationCallOrder[0]);
});
test('audit failure rejects publication and never sends push', async () => {
  tx.auditLog.create.mockRejectedValue(new Error('audit down'));
  await expect(service.publishSalaryPeriod('org-test', period.id, 'admin-test')).rejects.toThrow('audit down');
  expect(deliverPushNotification).not.toHaveBeenCalled();
});
