/**
 * Regression (B116 GĐ2, cách A): the owner may rename an RBAC role to a display name ("Kế toán", "Quản trị viên").
 * Every module gate compares authUser.role with a role CODE, so authUser.role, the JWT and the login payload must carry the
 * code from User.role, never the RBAC name. Real middleware and real gates; Prisma is a fake (as in web-admin-role-display-name).
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import { authenticate } from '../src/middleware/auth';
import { loadAuthContext } from '../src/middleware/authorization';
import { requireAccounting, requireAccountingOwner } from '../src/routes/accounting';
import bankIntegrationRouter from '../src/routes/bankIntegration';
import { requireWebsiteOwner } from '../src/routes/website';
import { requirePayrollAdmin, requirePayrollOrAccountant } from '../src/routes/payroll';
import { roleCode } from '../src/utils/roleCode';

jest.mock('expo-server-sdk', () => ({ Expo: class { static isExpoPushToken() { return false; } } }));
jest.mock('../src/services/AuthSessions', () => ({ resolveAuthSession: async () => null }));
jest.mock('../src/services/DeveloperGpsPrivacy', () => ({ gpsCollectionPaused: async () => false, rejectLiveGpsPoint: () => false }));
// The user id is "<User.role>|<RBAC role name>|<n>".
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
      // B255: loadAuthContext reads the RBAC role beside the account (same row the account's rbacRole gave)
      if (name === 'role' && method === 'findFirst') return async ({ where }: any) => ({ name: String(where.users.some.id).split('|')[1] });
      return fail;
    },
  });
  return { prisma: new Proxy({}, { get: (_t, key) => (key === 'then' ? undefined : key === '$transaction' ? fail : model(String(key))) }) };
});

const SECRET = 'role-code-renamed-role-test-secret';
const bankGate = (bankIntegrationRouter as any).stack[0].handle;
const GATES: Record<string, any> = {
  accounting: requireAccounting,
  accountingOwner: requireAccountingOwner,
  bank: bankGate,
  website: requireWebsiteOwner,
  payrollAdmin: requirePayrollAdmin,
  payrollAccountant: requirePayrollOrAccountant,
};
let base: string;
let server: ReturnType<express.Express['listen']>;
let n = 0;

async function call(gate: string, column: string, rbacName: string, tokenRole = rbacName) {
  // tokenRole defaults to the display name: a token issued by the old code after the role row was renamed
  const token = jwt.sign({ userId: `${column}|${rbacName}|${n++}`, role: tokenRole }, SECRET);
  const res = await fetch(`${base}/${gate}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, role: body.role };
}

beforeAll(async () => {
  process.env.JWT_SECRET = SECRET;
  const app = express();
  for (const [name, gate] of Object.entries(GATES)) {
    app.get(`/${name}`, authenticate, loadAuthContext, gate, (req: any, res) => res.json({ role: req.authUser.role }));
  }
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.on('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  delete process.env.JWT_SECRET;
});

test('roleCode: User.role decides; the RBAC name only for rows with no known code', () => {
  expect(roleCode({ role: 'ACCOUNTANT', rbacRole: { name: 'Kế toán' } })).toBe('ACCOUNTANT');
  expect(roleCode({ role: 'MANAGER', rbacRole: { name: 'ADMIN' } })).toBe('MANAGER');
  expect(roleCode({ role: 'USER', rbacRole: { name: 'Nhân viên' } })).toBe('EMPLOYEE');
  expect(roleCode({ role: 'USER', rbacRole: { name: 'EMPLOYEE' } })).toBe('EMPLOYEE');
  expect(roleCode({ role: 'SUPER_ADMIN', rbacRole: null })).toBe('SUPER_ADMIN');
  expect(roleCode({ role: 'STAFF', rbacRole: { name: 'EMPLOYEE' } })).toBe('EMPLOYEE'); // old row: unchanged
  expect(roleCode({ role: 'STAFF', rbacRole: { name: 'Tổ trưởng' } })).toBe('Tổ trưởng'); // unknown stays unknown
});

test.each([
  ['ACCOUNTANT', 'Kế toán', ['accounting', 'payrollAccountant']],
  ['SUPER_ADMIN', 'Chủ công ty', ['accounting', 'accountingOwner', 'bank', 'website', 'payrollAdmin', 'payrollAccountant']],
])('%s with its role renamed "%s" passes its module gates, authUser.role is the code', async (column, rbacName, passes) => {
  for (const gate of Object.keys(GATES)) {
    const r = await call(gate, column, rbacName);
    if ((passes as string[]).includes(gate)) expect({ gate, ...r }).toEqual({ gate, status: 200, role: column });
    else expect({ gate, status: r.status }).toEqual({ gate, status: 403 });
  }
});

test.each([['ADMIN', 'Quản trị viên'], ['MANAGER', 'Kế toán'], ['MANAGER', 'SUPER_ADMIN'], ['USER', 'ACCOUNTANT'], ['IT', 'Chủ công ty']])(
  '%s whose role row is named "%s" gets 403 on every money/website gate', async (column, rbacName) => {
    for (const gate of Object.keys(GATES)) {
      const r = await call(gate, column, rbacName);
      expect({ gate, status: r.status }).toEqual({ gate, status: 403 });
    }
  });

test('login token and payload carry the code, not the renamed role', async () => {
  const { issueAuthSession } = await import('../src/controllers/auth');
  const user: any = { id: 'u-1', username: 'ketoan', role: 'ACCOUNTANT', rbacRole: { name: 'Kế toán' }, organizationId: 'org-a', organization: { name: 'X' }, orgDepartment: null, team: null };
  const session = await issueAuthSession(user, 'test');
  expect((jwt.decode(session.token) as any).role).toBe('ACCOUNTANT');
  expect(session.user?.role).toBe('ACCOUNTANT');
  const employee = await issueAuthSession({ ...user, id: 'u-2', role: 'USER', rbacRole: { name: 'Nhân viên' } }, 'test');
  expect((jwt.decode(employee.token) as any).role).toBe('EMPLOYEE');
});
