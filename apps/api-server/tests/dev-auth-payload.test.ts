jest.mock('../src/services/AuthSessions', () => ({ resolveAuthSession: jest.fn() }));
jest.mock('../src/controllers/pushTokens', () => ({ savePushToken: jest.fn() }));
import { login, getMe } from '../src/controllers/auth';
import { prisma } from '../src/db';
jest.mock('../src/db', () => ({ prisma: { $queryRaw: jest.fn(), auditLog: { findMany: jest.fn().mockResolvedValue([]) }, user: { findUnique: jest.fn() },
  role: { findFirst: jest.fn() }, department: { findFirst: jest.fn() }, team: { findFirst: jest.fn() }, organization: { findFirst: jest.fn() } } }));
jest.mock('bcryptjs', () => ({ compare: jest.fn().mockResolvedValue(true) }));
jest.mock('../src/utils/storage', () => ({ uploadAvatarToStorage: jest.fn() }));
const db = prisma as any;
const id = '91000000-0000-4000-8000-000000000001';
const res = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
beforeEach(() => { process.env.DEV_TOOLS_ENABLED = 'true'; process.env.DEV_USER_IDS = id; process.env.JWT_SECRET = 'test-secret';
  const user = { id, username: 'vongoccuong', password: '$2b$10$hash', role: 'IT', rbacRole: { name: 'IT' }, isActive: true };
  db.$queryRaw.mockResolvedValue([{ id }]); db.user.findUnique.mockResolvedValue(user);
});
afterAll(() => { delete process.env.DEV_TOOLS_ENABLED; delete process.env.DEV_USER_IDS; delete process.env.JWT_SECRET; });
test('old login request still returns token/user plus computed boolean', async () => {
  const r = res(); await login({ body: { username: 'vongoccuong', password: 'password123' }, get: () => undefined } as any, r);
  expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ token: expect.any(String), user: expect.objectContaining({ id, isDeveloper: true }) }));
});
test('me returns false when disabled or allowlist is empty', async () => {
  process.env.DEV_USER_IDS = ''; const r = res(); await getMe({ authUser: { id } } as any, r);
  expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ user: expect.objectContaining({ isDeveloper: false }) }));
});
