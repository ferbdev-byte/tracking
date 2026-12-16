/**
 * B116 GĐ2 việc 4: Văn phòng (OFFICE). Own attendance, leave, tasks and pay like an employee; in accounting only POST /files
 * (a paper into the inbox). The cash book, the bank, the inbox list, the library and every other accounting route answer 403,
 * and the web admin refuses the role. No database: Prisma is a recording fake loaded before the modules.
 */
import assert from 'node:assert/strict';
import express from 'express';
import { AddressInfo } from 'net';

const calls: string[] = [];
let employeePerms: Array<{ permissionId: string }> = [{ permissionId: 'p-leave' }, { permissionId: 'p-task' }];
let existing: any = null;
const tx = {
  $executeRaw: async () => 1,
  role: {
    findFirst: async ({ where }: any) => {
      calls.push(`find:${where.name}`);
      if (where.name === 'EMPLOYEE') return { id: 'role-emp', name: 'EMPLOYEE', permissions: employeePerms };
      return existing;
    },
    create: async ({ data }: any) => { calls.push(`create:${data.name}:${data.organizationId}`); return { id: `role-${data.name}`, ...data }; },
  },
  rolePermission: {
    createMany: async ({ data }: any) => { calls.push(`perms:${data.map((d: any) => `${d.roleId}/${d.permissionId}`).join(',')}`); return { count: data.length }; },
  },
};
const fakePrisma: any = new Proxy({ $transaction: async (fn: any) => fn(tx) }, {
  get: (t: any, key) => (key in t ? t[key] : key === 'then' ? undefined : new Proxy({}, { get: () => async () => { throw new Error('no database in this test'); } })),
});
const dbPath = require.resolve('../src/db');
(require as any).cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { prisma: fakePrisma } };

// eslint-disable-next-line @typescript-eslint/no-var-requires
const accountingRouter = require('../src/routes/accounting').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { requireWebAdmin } = require('../src/middleware/auth');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AuthorizationService } = require('../src/services/AuthorizationService');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { roleCode } = require('../src/utils/roleCode');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { orgRole } = require('../src/controllers/admin/accounts.controller');

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => Promise<void> | void) {
  try { await fn(); passed++; console.log(`✅ PASS: ${name}`); }
  catch (error: any) { failures.push(name); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}

async function main() {
  let role = 'OFFICE';
  const app = express();
  app.use((req: any, _res, next) => { req.authUser = { id: 'u-office', organizationId: 'org-a', role }; next(); });
  app.use('/accounting', accountingRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/accounting`;
  const hit = async (method: string, path: string) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : '{}' });
    return { status: r.status, body: await r.json().catch(() => null) };
  };

  try {
    await test('roleCode keeps OFFICE as its own code', () => {
      assert.equal(roleCode({ role: 'OFFICE', rbacRole: { name: 'Văn phòng' } }), 'OFFICE');
    });

    await test('OFFICE passes the accounting gate only for POST /files (reaches the handler: no file chosen)', async () => {
      const r = await hit('POST', '/files');
      assert.equal(r.status, 400, JSON.stringify(r.body));
      assert.match(String(r.body?.error), /Chọn tệp chứng từ/);
    });

    await test('OFFICE gets 403 on the cash book, bank, inbox list, library and every other accounting route', async () => {
      for (const [m, p] of [['GET', '/files'], ['GET', '/files/abc'], ['POST', '/files/abc/link'], ['POST', '/files/abc/scan'], ['POST', '/files/abc/pair'],
        ['PATCH', '/files/abc'], ['POST', '/files/'], ['GET', '/cashbook'], ['GET', '/cashbook/summary'], ['GET', '/bank'], ['GET', '/bank/feed'],
        ['GET', '/library'], ['GET', '/library/bundle'], ['GET', '/entries'], ['POST', '/entries'], ['GET', '/storage'], ['GET', '/transparency'],
        ['GET', '/receipt-matches'], ['GET', '/contracts'], ['GET', '/']]) {
        const r = await hit(m, p);
        assert.equal(r.status, 403, `${m} ${p} -> ${r.status}`);
      }
    });

    await test('an EMPLOYEE still gets 403 even on POST /files (the exception is OFFICE only)', async () => {
      role = 'EMPLOYEE';
      try { assert.equal((await hit('POST', '/files')).status, 403); } finally { role = 'OFFICE'; }
    });

    await test('the web admin refuses an OFFICE token', () => {
      let code = 0; let nexted = false;
      const res: any = { status: (c: number) => { code = c; return res; }, json: () => res };
      requireWebAdmin({ user: { role: 'OFFICE' }, authUser: { role: 'ADMIN' } }, res, () => { nexted = true; });
      assert.equal(nexted, false); assert.equal(code, 403);
    });

    await test('OFFICE data scope is its own rows only, inside its organisation', async () => {
      const scope = await new AuthorizationService(fakePrisma).resolveScope({ id: 'u-office', organizationId: 'org-a', roleId: 'r', role: 'OFFICE' }, 'leave.view', 'LeaveRequest');
      assert.deepEqual(JSON.parse(JSON.stringify(scope)), { AND: [{ organizationId: 'org-a' }, { userId: 'u-office' }] });
    });

    await test('granting OFFICE creates the organisation role once, with a copy of the employee permissions', async () => {
      calls.length = 0; existing = null;
      const r = await orgRole('org-a', 'OFFICE');
      assert.deepEqual({ ...r }, { id: 'role-OFFICE', created: true, permissions: 2 });
      assert.deepEqual(calls, ['find:OFFICE', 'create:OFFICE:org-a', 'find:EMPLOYEE', 'perms:role-OFFICE/p-leave,role-OFFICE/p-task']);
      calls.length = 0; existing = { id: 'role-OFFICE-old', name: 'OFFICE' };
      const again = await orgRole('org-a', 'OFFICE');
      assert.deepEqual({ ...again }, { id: 'role-OFFICE-old', created: false, permissions: 0 });
      assert.deepEqual(calls, ['find:OFFICE'], 'an existing role is reused and its permissions are not touched');
    });

    await test('granting ACCOUNTANT still creates a role with no RBAC permissions', async () => {
      calls.length = 0; existing = null;
      const r = await orgRole('org-a', 'ACCOUNTANT');
      assert.deepEqual({ ...r }, { id: 'role-ACCOUNTANT', created: true, permissions: 0 });
      assert.deepEqual(calls, ['find:ACCOUNTANT', 'create:ACCOUNTANT:org-a']);
    });

    await test('an employee role with no permissions gives OFFICE none, without an empty insert', async () => {
      calls.length = 0; existing = null; employeePerms = [];
      const r = await orgRole('org-a', 'OFFICE');
      assert.equal(r.permissions, 0);
      assert.ok(!calls.some((c) => c.startsWith('perms:')));
    });
  } finally {
    await new Promise((r) => server.close(r));
  }
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
  process.exit(0);
}
main();
