/**
 * Regression for hotfix #66: on the real database an RBAC role's name can be a display name ("Quản trị viên", "Kế toán")
 * while the login token still carries the role code. #64 compared that display name with the codes and locked real web
 * users out. The gate must read the code in the JWT: ADMIN / ACCOUNTANT pass whatever their role is called, MANAGER is
 * refused whatever its role is called (even a row named like a web role). Real middleware and admin router; Prisma is a fake.
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import adminRouter from '../src/routes/admin';
import { authenticate, requireWebAdmin } from '../src/middleware/auth';
import { loadAuthContext } from '../src/middleware/authorization';

jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));
// The user id is "<role code>|<RBAC role name>"; the role row grants nothing, so a route that passes the gate stops at the permission check.
jest.mock('../src/db', () => {
  const fail = () => Promise.reject(new Error('no database in this test'));
  const model = (name: string) => new Proxy({}, {
    get: (_t, method) => {
      if (name === 'user' && method === 'findUnique') {
        return async ({ where }: any) => {
          const [role, rbacName] = String(where.id).split('|');
          return { id: where.id, username: 'mau', role, roleId: `role-${role}`, rbacRole: { name: rbacName }, organizationId: 'org-a', isActive: true, sessionsRevokedAt: null };
        };
      }
      if (name === 'rolePermission' && method === 'count') return async () => 0;
      // B255: loadAuthContext reads the RBAC role beside the account (same row the account's rbacRole gave)
      if (name === 'role' && method === 'findFirst') return async ({ where }: any) => ({ name: String(where.users.some.id).split('|')[1] });
      return fail;
    },
  });
  return { prisma: new Proxy({}, { get: (_t, key) => (key === 'then' ? undefined : key === '$transaction' ? fail : model(String(key))) }) };
});

const SECRET = 'web-admin-role-display-name-test-secret';
let base: string;
let server: ReturnType<express.Express['listen']>;
const layers = (adminRouter as any).stack as any[];
const gateAt = layers.findIndex((l) => l.handle === requireWebAdmin);
const webRoutes = layers.slice(gateAt + 1).filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => ({ method: m.toUpperCase(), path: l.route.path as string })));

async function call(route: { method: string; path: string }, code: string, rbacName: string) {
  // the token carries the code, as tokens issued before the role row was renamed do
  const token = jwt.sign({ userId: `${code}|${rbacName}`, role: code }, SECRET);
  const url = base + route.path.replace(/:userId|:id/g, 'u-1').replace(/:date/g, '2026-12-01');
  const res = await fetch(url, { method: route.method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(route.method === 'GET' ? {} : { body: '{}' }) });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, code: body.code };
}

beforeAll(async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined); // "[Permission Denied]" lines are expected here
  process.env.JWT_SECRET = SECRET;
  const app = express();
  app.use('/admin', authenticate, loadAuthContext, adminRouter);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.on('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/admin`;
});
afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  delete process.env.JWT_SECRET;
});

test('the gate sits in the admin router with web routes behind it', () => {
  expect(gateAt).toBeGreaterThan(0);
  expect(webRoutes.length).toBeGreaterThan(30);
});

test.each([['ADMIN', 'Quản trị viên'], ['ACCOUNTANT', 'Kế toán'], ['SUPER_ADMIN', 'Chủ công ty'], ['IT', 'Kỹ thuật']])(
  'JWT %s with an RBAC role named "%s" passes the gate on every web route', async (code, rbacName) => {
    for (const route of webRoutes) {
      const r = await call(route, code, rbacName);
      expect({ route: `${route.method} ${route.path}`, code: r.code }).not.toEqual({ route: `${route.method} ${route.path}`, code: 'WEB_ADMIN_ROLE_REQUIRED' });
    }
  });

test.each([['MANAGER', 'Quản lý'], ['MANAGER', 'Quản trị viên'], ['MANAGER', 'ADMIN'], ['EMPLOYEE', 'Kế toán']])(
  'JWT %s with an RBAC role named "%s" gets 403 on every web route', async (code, rbacName) => {
    for (const route of webRoutes) {
      const r = await call(route, code, rbacName);
      expect({ route: `${route.method} ${route.path}`, ...r }).toEqual({ route: `${route.method} ${route.path}`, status: 403, code: 'WEB_ADMIN_ROLE_REQUIRED' });
    }
  });

test('requireWebAdmin alone: the token code decides; the role name is used only when the token names no known role', () => {
  const run = (tokenRole: string | undefined, name: string | undefined) => {
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();
    requireWebAdmin({ user: tokenRole === undefined ? undefined : { userId: 'u', role: tokenRole }, authUser: name === undefined ? undefined : { role: name } } as any, res, next);
    return next.mock.calls.length ? 'next' : res.status.mock.calls[0][0];
  };
  expect(run('ADMIN', 'Quản trị viên')).toBe('next');
  expect(run('ACCOUNTANT', 'Kế toán')).toBe('next');
  expect(run('accountant', 'Kế toán')).toBe('next');
  expect(run('MANAGER', 'Quản lý')).toBe(403);
  expect(run('MANAGER', 'ADMIN')).toBe(403);
  expect(run('USER', 'SUPER_ADMIN')).toBe(403);
  expect(run('Quản trị viên', 'ADMIN')).toBe('next'); // a token that names no known code: the current role row decides
  expect(run('Quản trị viên', 'Quản trị viên')).toBe(403);
  expect(run(undefined, undefined)).toBe(401);
});
