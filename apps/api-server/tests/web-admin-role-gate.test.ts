/**
 * B116: the web admin's /admin routes are refused by the SERVER for roles that do not use the web (MANAGER, EMPLOYEE,
 * USER, custom roles), even when their RBAC row carries the permission. Only the four routes the mobile app calls stay
 * open to them. Real login middleware (JWT + loadAuthContext) and the real admin router; Prisma is a fake, no database.
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import adminRouter from '../src/routes/admin';
import { authenticate, requireWebAdmin, WEB_ADMIN_ROLES } from '../src/middleware/auth';
import { loadAuthContext } from '../src/middleware/authorization';

jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));
// A user's id says its role and whether its RBAC row grants every permission ("grant") or none ("deny").
jest.mock('../src/db', () => {
  const fail = () => Promise.reject(new Error('no database in this test'));
  const model = (name: string) => new Proxy({}, {
    get: (_t, method) => {
      if (name === 'user' && method === 'findUnique') {
        return async ({ where }: any) => {
          const [role, grant] = String(where.id).split(':');
          return { id: where.id, username: where.id, role, roleId: `role-${grant}-${role}`, rbacRole: { name: role }, organizationId: 'org-a', isActive: true, sessionsRevokedAt: null };
        };
      }
      // B255: loadAuthContext reads the RBAC role beside the account (same row the account's rbacRole gave)
      if (name === 'role' && method === 'findFirst') return async ({ where }: any) => ({ name: String(where.users.some.id).split(':')[0] });
      if (name === 'rolePermission' && method === 'count') return async ({ where }: any) => (String(where.roleId).startsWith('role-grant') ? 1 : 0);
      return fail;
    },
  });
  return { prisma: new Proxy({}, { get: (_t, key) => (key === 'then' ? undefined : key === '$transaction' ? fail : model(String(key))) }) };
});

const SECRET = 'web-admin-role-gate-test-secret';
const APP_ROUTES = ['GET /dashboard', 'GET /employees', 'GET /employees/:id/history', 'GET /timesheet-range'];
let base: string;
let server: ReturnType<express.Express['listen']>;

type Route = { method: string; path: string };
const layers = (adminRouter as any).stack as any[];
const gateAt = layers.findIndex((l) => l.handle === requireWebAdmin);
const routesOf = (ls: any[]): Route[] => ls.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => ({ method: m.toUpperCase(), path: l.route.path })));
const appRoutes = routesOf(layers.slice(0, gateAt));
const webRoutes = routesOf(layers.slice(gateAt + 1));

async function call(route: Route, role: string, grant: 'grant' | 'deny') {
  const token = jwt.sign({ userId: `${role}:${grant}`, role }, SECRET);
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

test('only the four routes the mobile app calls sit above the web-admin gate', () => {
  expect(gateAt).toBeGreaterThan(0);
  expect(appRoutes.map((r) => `${r.method} ${r.path}`)).toEqual(APP_ROUTES);
  expect(webRoutes.length).toBeGreaterThan(30);
});

test.each(['MANAGER', 'EMPLOYEE', 'USER', 'CUSTOM_ROLE'])('%s gets 403 on every web-only route, even when its role row grants the permission', async (role) => {
  for (const route of webRoutes) {
    const r = await call(route, role, 'grant');
    expect({ route: `${route.method} ${route.path}`, ...r }).toEqual({ route: `${route.method} ${route.path}`, status: 403, code: 'WEB_ADMIN_ROLE_REQUIRED' });
  }
});

test.each(['ADMIN', 'ACCOUNTANT'])('%s passes the gate; the RBAC permission still decides', async (role) => {
  for (const route of webRoutes) {
    const r = await call(route, role, 'deny');
    expect(r.code).not.toBe('WEB_ADMIN_ROLE_REQUIRED');
  }
});

test('a MANAGER still reaches the routes the mobile app calls', async () => {
  for (const route of appRoutes) {
    const r = await call(route, 'MANAGER', 'deny');
    expect(r).toEqual({ status: 403, code: undefined }); // stopped by requirePermission (role row denies), not by the gate
  }
});

test('requireWebAdmin: the four web roles pass, others and a missing context do not', () => {
  const run = (authUser: any) => {
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();
    requireWebAdmin({ authUser } as any, res, next);
    return { next: next.mock.calls.length, status: res.status.mock.calls[0]?.[0] };
  };
  expect(WEB_ADMIN_ROLES).toEqual(['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT']);
  for (const role of WEB_ADMIN_ROLES) expect(run({ role })).toEqual({ next: 1, status: undefined });
  for (const role of ['MANAGER', 'EMPLOYEE', 'USER', '']) expect(run({ role })).toEqual({ next: 0, status: role ? 403 : 401 });
  expect(run(undefined)).toEqual({ next: 0, status: 401 });
});
