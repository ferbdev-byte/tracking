/**
 * B116 GĐ3 việc 5: nhật ký hoạt động cho phòng, đội, việc, báo cáo ngày. Ai làm gì lúc nào vào AuditLog; SUPER_ADMIN và ADMIN
 * thấy trên Nhật ký (lọc theo người và ngày như các mục khác). Nội dung báo cáo ngày không vào nhật ký. Prisma là bản giả.
 */
import { prisma } from '../src/db';
import { createDepartment, updateDepartment, deleteDepartment } from '../src/controllers/departments';
import { createTeam } from '../src/controllers/teams';
import { updateTaskStatus } from '../src/controllers/tasks';
import { createDailyReport } from '../src/controllers/report';
import { getAuditLogs } from '../src/controllers/audit';

jest.mock('../src/db', () => ({ prisma: {
  $transaction: jest.fn(async (ops: unknown[]) => ops),
  department: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  team: { create: jest.fn(), count: jest.fn() },
  user: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
  managerAssignment: { count: jest.fn() },
  task: { findUnique: jest.fn(), update: jest.fn() },
  dailyReport: { upsert: jest.fn() },
  auditLog: { create: jest.fn(), findMany: jest.fn() },
} }));
jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));
jest.mock('../src/utils/storage', () => ({ uploadCheckinPhotoBuffer: jest.fn(), getSignedUrl: jest.fn(), deleteStorageObject: jest.fn() }));

const db = prisma as any;
const admin = { id: 'u-admin', organizationId: 'org-a', role: 'ADMIN' };
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
const settle = () => new Promise((resolve) => setImmediate(resolve));
const audits = () => db.auditLog.create.mock.calls.map((c: any) => c[0].data);

beforeEach(() => {
  jest.clearAllMocks();
  db.auditLog.create.mockResolvedValue({});
});

test('tạo, đổi tên, xoá phòng ghi ba dòng với tên phòng', async () => {
  db.department.create.mockResolvedValue({ id: 'd-1', name: 'Kho' });
  db.department.findUnique.mockResolvedValue({ id: 'd-1', name: 'Kho' });
  db.department.update.mockResolvedValue({ id: 'd-1', name: 'Kho bãi' });
  db.team.count.mockResolvedValue(0);
  db.user.count.mockResolvedValue(0);
  db.managerAssignment.count.mockResolvedValue(0);
  await createDepartment({ authUser: admin, body: { name: 'Kho' } } as any, response());
  await updateDepartment({ authUser: admin, params: { id: 'd-1' }, body: { name: 'Kho bãi' } } as any, response());
  await deleteDepartment({ authUser: admin, params: { id: 'd-1' } } as any, response());
  await settle();
  expect(audits().map((a: any) => [a.action, a.actorUserId, a.resourceId])).toEqual([
    ['DEPARTMENT_CREATE', 'u-admin', 'd-1'], ['DEPARTMENT_UPDATE', 'u-admin', 'd-1'], ['DEPARTMENT_DELETE', 'u-admin', 'd-1']]);
  expect(JSON.parse(audits()[1].metadata)).toEqual({ before: 'Kho', name: 'Kho bãi' });
});

test('tạo đội ghi tên đội và phòng; lỗi thì không ghi', async () => {
  db.department.findUnique.mockResolvedValue({ id: 'd-1', name: 'Kho' });
  db.team.create.mockResolvedValue({ id: 't-1', name: 'Đội xe' });
  await createTeam({ authUser: admin, body: { name: 'Đội xe', departmentId: 'd-1' } } as any, response());
  await createTeam({ authUser: admin, body: { name: '' } } as any, response());
  await settle();
  expect(audits()).toEqual([expect.objectContaining({ action: 'TEAM_CREATE', resourceType: 'Team', resourceId: 't-1' })]);
  expect(JSON.parse(audits()[0].metadata)).toEqual({ name: 'Đội xe', department: 'Kho' });
});

test('đổi trạng thái việc ghi trước và sau; không đổi thì không ghi', async () => {
  const me = { id: 'u-nv', organizationId: 'org-a', role: 'USER' };
  db.task.findUnique.mockResolvedValue({ id: 'k-1', name: 'Cân hàng', status: 'PENDING', organizationId: 'org-a', assignedTo: 'u-nv', requirePhoto: false });
  db.task.update.mockResolvedValue({ id: 'k-1', name: 'Cân hàng', status: 'IN_PROGRESS' });
  await updateTaskStatus({ authUser: me, params: { taskId: 'k-1' }, body: { status: 'IN_PROGRESS' } } as any, response());
  await updateTaskStatus({ authUser: me, params: { taskId: 'k-1' }, body: { status: 'PENDING' } } as any, response());
  await settle();
  expect(audits().map((a: any) => a.action)).toEqual(['TASK_STATUS']);
  expect(JSON.parse(audits()[0].metadata)).toEqual({ name: 'Cân hàng', before: 'PENDING', status: 'IN_PROGRESS' });
});

test('báo cáo ngày ghi ngày và độ dài, không ghi nội dung', async () => {
  const content = 'Hôm nay cân 3 xe sắt cho khách bí mật';
  db.dailyReport.upsert.mockResolvedValue({ id: 'r-1' });
  await createDailyReport({ authUser: { id: 'u-nv', organizationId: 'org-a', role: 'USER' }, body: { content } } as any, response());
  await settle();
  expect(audits()).toEqual([expect.objectContaining({ action: 'DAILY_REPORT_SAVE', actorUserId: 'u-nv', resourceId: 'r-1' })]);
  expect(audits()[0].metadata).not.toContain('bí mật');
  expect(JSON.parse(audits()[0].metadata).length).toBe(content.length);
});

test('Nhật ký: SUPER_ADMIN và ADMIN thấy hoạt động, lọc được theo người', async () => {
  db.user.findMany.mockResolvedValue([]);
  db.auditLog.findMany.mockResolvedValue([]);
  for (const role of ['SUPER_ADMIN', 'ADMIN']) {
    db.auditLog.findMany.mockClear();
    await getAuditLogs({ authUser: { id: `v-${role}`, organizationId: 'org-a', role }, query: {} } as any, response());
    const acts = db.auditLog.findMany.mock.calls[0][0].where.action.in as string[];
    for (const a of ['DEPARTMENT_CREATE', 'TEAM_DELETE', 'TASK_ASSIGN', 'TASK_STATUS', 'DAILY_REPORT_SAVE']) expect(acts).toContain(a);
  }
  db.auditLog.findMany.mockClear();
  await getAuditLogs({ authUser: { id: 'v', organizationId: 'org-a', role: 'ADMIN' }, query: { action: 'TASK_STATUS', actorId: 'u-nv', from: '2026-12-01', to: '2026-12-16' } } as any, response());
  const where = db.auditLog.findMany.mock.calls[0][0].where;
  expect([where.action, where.actorUserId]).toEqual(['TASK_STATUS', 'u-nv']);
  const res = response();
  await getAuditLogs({ authUser: { id: 'v', organizationId: 'org-a', role: 'USER' }, query: {} } as any, res);
  expect(res.status).toHaveBeenCalledWith(403);
});
