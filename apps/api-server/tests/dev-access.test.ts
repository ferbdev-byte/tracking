import { requireDeveloper, devToolsEnabled } from '../src/middleware/requireDeveloper';
import { isDeveloper } from '../src/utils/developerAccess';
import { prisma } from '../src/db';
jest.mock('../src/db', () => ({ prisma: { user: { findUnique: jest.fn() } } }));
const id = '91000000-0000-4000-8000-000000000001';
const db = prisma as any;
const res = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), setHeader: jest.fn() } as any);
beforeEach(() => { process.env.DEV_TOOLS_ENABLED = 'true'; process.env.DEV_USER_IDS = ` , ${id}, `; jest.clearAllMocks(); });
afterAll(() => { delete process.env.DEV_TOOLS_ENABLED; delete process.env.DEV_USER_IDS; });
test.each([['IT', id, true], ['IT', 'other', false], ['ADMIN', id, false], ['SUPER_ADMIN', id, false]])('role %s and id %s -> %s', (role, userId, expected) => {
  expect(isDeveloper({ id: userId, role, username: 'vongoccuong' })).toBe(expected);
});
test('empty/missing allowlist and disabled feature fail closed', () => {
  process.env.DEV_USER_IDS = ''; expect(isDeveloper({ id, role: 'IT', username: 'vongoccuong' })).toBe(false);
  delete process.env.DEV_USER_IDS; expect(isDeveloper({ id, role: 'IT', username: 'vongoccuong' })).toBe(false);
  process.env.DEV_TOOLS_ENABLED = 'false'; const r = res(); devToolsEnabled({} as any, r, jest.fn()); expect(r.status).toHaveBeenCalledWith(404);
});
test.each([['IT', id, 200], ['IT', 'other', 403], ['ADMIN', id, 403]])('fresh DB authority %s %s -> %s', async (role, userId, status) => {
  db.user.findUnique.mockResolvedValue({ id: userId, username: 'vongoccuong', role, roleId: 'role', rbacRole: { name: role }, isActive: true, organizationId: 'org' });
  const r = res(); const next = jest.fn();
  await requireDeveloper({ user: { userId, role: 'IT', iat: 10 } } as any, r, next);
  if (status === 200) expect(next).toHaveBeenCalled(); else expect(r.status).toHaveBeenCalledWith(status);
});
test('revoked sessions never receive dev access', async () => {
  db.user.findUnique.mockResolvedValue({ id, role: 'IT', roleId: 'role', rbacRole: { name: 'IT' }, isActive: true, organizationId: 'org', sessionsRevokedAt: new Date(20000) });
  const r = res(); await requireDeveloper({ user: { userId: id, iat: 10 } } as any, r, jest.fn()); expect(r.status).toHaveBeenCalledWith(401);
});

test('another IT account is denied even when its UUID is allowlisted', async () => {
  expect(isDeveloper({ id, role: 'IT', username: 'other-it' })).toBe(false);
  expect(isDeveloper({ id, role: 'IT' })).toBe(false);
  db.user.findUnique.mockResolvedValue({ id, username: 'other-it', role: 'IT', roleId: 'role', rbacRole: { name: 'IT' }, isActive: true, organizationId: 'org' });
  const r = res(); await requireDeveloper({ user: { userId: id, iat: 10 } } as any, r, jest.fn());
  expect(r.status).toHaveBeenCalledWith(403);
});
