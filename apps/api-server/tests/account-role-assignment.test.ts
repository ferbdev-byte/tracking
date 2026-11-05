import { createAccount, updateProfile, getRoles } from '../src/controllers/admin/accounts.controller';
import { prisma } from '../src/db';
jest.mock('../src/db', () => ({ prisma: { user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() }, role: { findFirst: jest.fn(), findMany: jest.fn() } } }));
jest.mock('../src/services/SocketService', () => ({ io: { emit: jest.fn() }, getIO: jest.fn() }));
jest.mock('../src/middleware/authorization', () => ({ invalidateAuthUserCache: jest.fn() }));
jest.mock('../src/utils/storage', () => ({ uploadAvatarToStorage: jest.fn() }));
jest.mock('../src/services/notification', () => ({ sendPushNotification: jest.fn() }));
jest.mock('../src/utils/auditLogger', () => ({ logAuditEvent: jest.fn() }));
jest.mock('../src/controllers/admin/_shared', () => ({ authService: { canAccessResource: jest.fn().mockResolvedValue(true), hasPermission: jest.fn().mockResolvedValue(true) } }));
const db = prisma as any;
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() } as any);
const request = (actor: string, body: any) => ({ authUser: { id: 'actor', role: actor, organizationId: 'org' }, params: { id: 'target' }, body } as any);
beforeEach(() => { jest.clearAllMocks(); db.user.findUnique.mockResolvedValue({ id: 'target', role: 'USER', roleId: 'employee-role', organizationId: 'org' }); db.role.findFirst.mockResolvedValue({ id: 'manager-role', name: 'MANAGER' }); db.user.update.mockImplementation(async ({ data }: any) => ({ id: 'target', ...data })); });
test.each(['IT', 'ADMIN', 'MANAGER', 'USER', 'ACCOUNTANT'])('%s cannot create/grant/change roles', async actor => {
  const create = response(); await createAccount(request(actor, { username: 'synthetic', password: 'unused', role: 'MANAGER' }), create);
  expect(create.status).toHaveBeenCalledWith(403); expect(db.user.create).not.toHaveBeenCalled();
  const update = response(); await updateProfile(request(actor, { roleId: 'manager-role' }), update);
  expect(update.status).toHaveBeenCalledWith(403); expect(db.user.update).not.toHaveBeenCalled();
});
test('SUPER_ADMIN resolves roleId and legacy role together', async () => {
  const res = response(); await updateProfile(request('SUPER_ADMIN', { roleId: 'manager-role' }), res);
  expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'MANAGER', roleId: 'manager-role' }) }));
});
test.each(['IT', 'SUPER_ADMIN'])('even SUPER_ADMIN cannot grant %s through this form', async role => {
  db.role.findFirst.mockResolvedValue({ id: 'special', name: role });
  const res = response(); await updateProfile(request('SUPER_ADMIN', { roleId: 'special' }), res);
  expect(res.status).toHaveBeenCalledWith(400); expect(db.user.update).not.toHaveBeenCalled();
});
test('unchanged roleId permits non-role profile edits and does not rewrite authority', async () => {
  const res = response(); await updateProfile(request('IT', { fullName: 'Name', roleId: 'employee-role' }), res);
  expect(db.user.update).toHaveBeenCalled();
  expect(db.user.update.mock.calls[0][0].data).not.toHaveProperty('role');
});
test('existing special accounts cannot be downgraded through employee form', async () => {
  db.user.findUnique.mockResolvedValue({ id: 'target', role: 'IT', roleId: 'it-role', organizationId: 'org' });
  const res = response(); await updateProfile(request('SUPER_ADMIN', { role: 'USER' }), res);
  expect(res.status).toHaveBeenCalledWith(403); expect(db.user.update).not.toHaveBeenCalled();
});
// Owner decision 2026-11-05: a SUPER_ADMIN grants and revokes the accountant role on the web (no IT, no SQL).
test('SUPER_ADMIN can grant ACCOUNTANT; the old sessions end so the old token cannot act with the old role', async () => {
  db.role.findFirst.mockResolvedValue({ id: 'accountant-role', name: 'ACCOUNTANT' });
  const res = response(); await updateProfile(request('SUPER_ADMIN', { roleId: 'accountant-role' }), res);
  expect(res.status).not.toHaveBeenCalledWith(400);
  expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'ACCOUNTANT', roleId: 'accountant-role', sessionsRevokedAt: expect.any(Date) }) }));
});
test('role picker lists only the four assignable roles', async () => {
  db.role.findMany.mockResolvedValue(['EMPLOYEE','MANAGER','ADMIN','IT','SUPER_ADMIN','ACCOUNTANT'].map(name => ({ id: name, name })));
  const res = response(); await getRoles(request('SUPER_ADMIN', {}), res);
  expect(res.json.mock.calls[0][0].map((role: any) => role.name)).toEqual(['USER','MANAGER','ADMIN','ACCOUNTANT']);
});
