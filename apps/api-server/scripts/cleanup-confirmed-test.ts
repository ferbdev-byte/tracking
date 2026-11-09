require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import process from 'node:process';
import { PrismaClient } from '@prisma/client';
import { employeeCodeChanges } from '../src/utils/employeeCodes';

const db = new PrismaClient();
const testPeriodId = '119bcfad-5552-41e7-9a92-b525a6ea3f41';
async function main() {
  const targets = await db.user.findMany({ where: { username: 'vongoccuong' }, select: { id: true, organizationId: true } });
  if (targets.length !== 1) throw new Error('TARGET_ACCOUNT_AMBIGUOUS');
  const target = targets[0];
  const organizationId = target.organizationId;
  const apply = process.argv.includes('--apply');
  const result = await db.$transaction(async tx => {
    const period = await tx.payrollPeriod.findFirst({ where: { id: testPeriodId, organizationId },
      select: { id: true, month: true, year: true, slips: { select: { id: true, userId: true } } } });
    if (!period) return { alreadyCompleted: true, applied: false };
    if (period && (period.month !== 9 || period.year !== 2026 || period.slips.length !== 1
      || period.slips[0].userId !== target.id)) throw new Error('TEST_PERIOD_SCOPE_CHANGED');
    const notificationWhere = { userId: target.id, organizationId, OR: [
      { type: 'PAYROLL', title: 'Bảng công đã có', body: 'Bảng công tháng 9/2026 đã có' },
      { type: 'SALARY_SLIP', title: 'Phiếu lương mới', body: 'Phiếu lương tháng 9/2026 đã được phát hành' },
    ] };
    const notifications = await tx.notification.findMany({ where: notificationWhere, select: { id: true } });
    const users = await tx.user.findMany({ where: { organizationId }, select: { id: true, employeeCode: true } });
    const changes = employeeCodeChanges(users);
    const plan = { targetUserId: target.id, organizationId, periodId: period?.id || null,
      slipIds: period?.slips.map(item => item.id) || [], notificationIds: notifications.map(item => item.id),
      employeeCodes: changes, applied: apply };
    if (!apply) return plan;
    if (process.env.CONFIRMED_CLEANUP_USER_ID !== target.id) throw new Error('EXPLICIT_TARGET_CONFIRMATION_REQUIRED');
    for (const change of changes) await tx.user.update({ where: { id: change.id }, data: { employeeCode: change.after } });
    await tx.notification.deleteMany({ where: notificationWhere });
    if (period) await tx.payrollPeriod.delete({ where: { id: period.id } });
    await tx.auditLog.create({ data: { organizationId, actorUserId: target.id,
      action: 'CONFIRMED_TEST_DATA_CLEANUP', resourceType: 'PayrollPeriod', resourceId: testPeriodId,
      metadata: JSON.stringify({ slipIds: plan.slipIds, notificationIds: plan.notificationIds, employeeCodeUpdates: changes.length }) } });
    return plan;
  }, { isolationLevel: 'Serializable', timeout: 20000 });
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.name : 'Cleanup failed'); process.exitCode = 1; })
  .finally(() => db.$disconnect());
