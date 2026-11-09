/**
 * A SUPER_ADMIN gives, takes back and switches off the accountant role on the web (owner decision 2026-11-05), and the
 * API — not only the menus — enforces every boundary: no self-promotion, no IT/EMPLOYEE granting, no crossing
 * organisations, special accounts untouched, revocation effective at once, records kept, passwords never echoed.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accountant-role-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!(parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname))) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-http-test-secret-0123456789-abcdefghij';
process.env.NODE_ENV = 'development';
process.env.RATE_LIMIT_API = '100000';
process.env.RATE_LIMIT_LOGIN = process.env.RATE_LIMIT_LOGIN || '100000';
process.env.BANK_SECRETS_KEY = randomBytes(32).toString('base64');
process.env.BANK_POLLING_ENABLED = 'false';
delete process.env.BANK_LIVE_ENABLED;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `AR-${randomUUID().slice(0, 12)}`;
const NEW_PASSWORD = `KeToan-${randomUUID().slice(0, 10)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.log(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function login(username: string, password = PASSWORD) {
  const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) });
  const j: any = await r.json().catch(() => null);
  return { status: r.status, token: j?.token as string, user: j?.user };
}
async function call(token: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const employeeRole = await systemRole('EMPLOYEE');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `ar-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `ar-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  const saA = await mk('saa', orgA, 'SUPER_ADMIN', null);
  const itA = await mk('ita', orgA, 'IT', itRole.id);
  const empA = await mk('empa', orgA, 'USER', employeeRole.id);
  const empA2 = await mk('empb', orgA, 'USER', employeeRole.id);
  const saB = await mk('sab', orgB, 'SUPER_ADMIN', null);
  const userB = await mk('userb', orgB, 'USER', employeeRole.id);
  const tok: Record<string, string> = {};
  for (const [k, u] of [['saA', saA], ['itA', itA], ['empA', empA], ['empA2', empA2], ['saB', saB]] as const) {
    const l = await login(u.username); assert.equal(l.status, 200, `login ${k}`); tok[k] = l.token;
  }
  const sharedAccountant = await db.role.count({ where: { name: 'ACCOUNTANT', organizationId: null, isSystem: true } });
  // every role that exists before the test, with its permission count: none of them may change
  const roleSnapshot = async (ids?: string[]) =>
    JSON.stringify((await db.role.findMany({ where: ids ? { id: { in: ids } } : {}, include: { _count: { select: { permissions: true } } }, orderBy: { id: 'asc' } }))
      .map((r: any) => [r.id, r.name, r.organizationId, r.isSystem, r._count.permissions]));
  const beforeIds: string[] = (await db.role.findMany({ select: { id: true } })).map((r: any) => r.id);
  const rolesBefore = await roleSnapshot(beforeIds);
  let orgC = '';
  let accountantRoleId = '';
  const acc1Name = `ketoan1_${tag}`;

  await test('SUPER_ADMIN creates a new account as Kế toán; the role exists once, with no extra permissions; audited; no password echoed', async () => {
    const r = await call(tok.saA, 'POST', '/admin/accounts', { username: acc1Name, password: NEW_PASSWORD, fullName: 'Kế toán Một', role: 'ACCOUNTANT' });
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.role, 'ACCOUNTANT');
    assert.ok(!r.text.includes(NEW_PASSWORD) && !('password' in r.json), 'no password in the response');
    const u = await db.user.findUnique({ where: { username: acc1Name }, include: { rbacRole: true } });
    assert.equal(u.organizationId, orgA, 'created inside the SUPER_ADMIN organisation');
    assert.equal(u.rbacRole.name, 'ACCOUNTANT');
    accountantRoleId = u.roleId;
    if (!sharedAccountant) {
      assert.equal(u.rbacRole.organizationId, orgA, 'the organisation gets its own role');
      assert.equal(await db.rolePermission.count({ where: { roleId: u.roleId } }), 0, 'no RBAC permissions come with it');
      assert.equal(await db.auditLog.count({ where: { organizationId: orgA, action: 'ROLE_CREATE', resourceId: u.roleId } }), 1);
    }
    const second = await call(tok.saA, 'POST', '/admin/accounts', { username: `ketoan2_${tag}`, password: NEW_PASSWORD, fullName: 'Kế toán Hai', role: 'ACCOUNTANT' });
    assert.equal(second.status, 201, second.text);
    assert.equal((await db.user.findUnique({ where: { username: `ketoan2_${tag}` } })).roleId, accountantRoleId, 'the same role is reused');
    assert.equal(await db.role.count({ where: { name: 'ACCOUNTANT', organizationId: orgA } }), sharedAccountant ? 0 : 1, 'never duplicated');
    assert.equal(await db.auditLog.count({ where: { organizationId: orgA, action: 'USER_CREATE', resourceId: u.id } }), 1);
    const audits = await db.auditLog.findMany({ where: { organizationId: orgA } });
    assert.ok(audits.every((a: any) => !String(a.metadata ?? '').includes(NEW_PASSWORD)), 'no password in the audit log');
  });

  await test('the new accountant signs in, opens accounting, and the API refuses every admin function', async () => {
    const l = await login(acc1Name, NEW_PASSWORD);
    assert.equal(l.status, 200); assert.equal(l.user.role, 'ACCOUNTANT'); tok.acc1 = l.token;
    for (const p of ['/accounting/tasks', '/accounting/accounts', '/accounting/parties']) assert.equal((await call(tok.acc1, 'GET', p)).status, 200, p);
    // owner decision 06/11/2026: bank feeds, statement work, balances and reports are the SUPER_ADMIN's; the statement list is read-only for the accountant
    for (const p of ['/bank-integration/connections', '/bank-integration/metrics', '/accounting/bank/worklist', '/accounting/bank/imports', '/accounting/cashbook/balance'])
      assert.equal((await call(tok.acc1, 'GET', p)).status, 403, p);
    assert.equal((await call(tok.acc1, 'GET', '/accounting/bank?month=2026-11')).status, 200, 'the statement list, read-only');
    const refused: Array<[string, string, unknown?]> = [
      ['GET', '/admin/accounts'], ['GET', '/admin/roles'],
      ['POST', '/admin/accounts', { username: `x_${tag}`, password: 'x', role: 'ACCOUNTANT' }],
      ['PUT', `/admin/accounts/${empA2.id}/profile`, { role: 'ACCOUNTANT' }],
      ['PUT', `/admin/accounts/${empA2.id}/status`, { isActive: false }],
      ['POST', '/bank-integration/connections', { provider: 'SEPAY' }],
    ];
    for (const [m, p, b] of refused) assert.equal((await call(tok.acc1, m, p, b)).status, 403, `${m} ${p}`);
    const me = await db.user.findUnique({ where: { username: acc1Name } });
    const self = await call(tok.acc1, 'PUT', `/admin/accounts/${me.id}/profile`, { role: 'ADMIN' });
    assert.equal(self.status, 403, 'no self-promotion');
    assert.equal((await db.user.findUnique({ where: { id: me.id } })).role, 'ACCOUNTANT');
  });

  await test('an existing employee is promoted without a second account; the old token stops; after signing in again accounting opens', async () => {
    assert.equal((await call(tok.empA, 'GET', '/accounting/tasks')).status, 403, 'before: no accounting');
    await sleep(1100); // session revocation is compared in whole seconds
    const r = await call(tok.saA, 'PUT', `/admin/accounts/${empA.id}/profile`, { role: 'ACCOUNTANT' });
    assert.equal(r.status, 200, r.text);
    assert.equal(await db.user.count({ where: { username: empA.username } }), 1, 'no duplicate account');
    const after = await db.user.findUnique({ where: { id: empA.id } });
    assert.equal(after.role, 'ACCOUNTANT'); assert.equal(after.roleId, accountantRoleId);
    assert.equal((await call(tok.empA, 'GET', '/accounting/tasks')).status, 401, 'old token revoked');
    const l = await login(empA.username); assert.equal(l.status, 200);
    assert.equal((await call(l.token, 'GET', '/accounting/tasks')).status, 200);
    const audit = await db.auditLog.findFirst({ where: { organizationId: orgA, action: 'USER_ROLE_CHANGE', resourceId: empA.id } });
    assert.ok(audit, 'role change audited');
    const meta = JSON.parse(audit.metadata);
    assert.equal(meta.newRole, 'ACCOUNTANT'); assert.equal(meta.oldRole, 'USER');
  });

  await test('IT, an employee and an accountant cannot grant the accountant role; IT cannot touch an accountant', async () => {
    assert.equal((await call(tok.itA, 'PUT', `/admin/accounts/${empA2.id}/profile`, { role: 'ACCOUNTANT' })).status, 403);
    assert.equal((await call(tok.itA, 'POST', '/admin/accounts', { username: `it_made_${tag}`, password: 'x', role: 'ACCOUNTANT' })).status, 403);
    const acc1 = await db.user.findUnique({ where: { username: acc1Name } });
    assert.equal((await call(tok.itA, 'PUT', `/admin/accounts/${acc1.id}/profile`, { fullName: 'Đổi tên' })).status, 403);
    assert.equal((await call(tok.itA, 'PUT', `/admin/accounts/${acc1.id}/reset-password`, { password: 'x' })).status, 403);
    assert.equal((await call(tok.empA2, 'PUT', `/admin/accounts/${empA2.id}/profile`, { role: 'ACCOUNTANT' })).status, 403);
    assert.equal((await db.user.findUnique({ where: { id: empA2.id } })).role, 'USER', 'unchanged');
    assert.equal(await db.user.count({ where: { username: `it_made_${tag}` } }), 0);
  });

  await test('organisation boundary: org B can neither see nor change org A accounts, and the reverse', async () => {
    const listB = await call(tok.saB, 'GET', '/admin/accounts');
    assert.equal(listB.status, 200);
    assert.ok(!listB.text.includes(acc1Name) && !listB.text.includes(empA.username), 'org A accounts are not listed');
    const acc1 = await db.user.findUnique({ where: { username: acc1Name } });
    assert.ok([403, 404].includes((await call(tok.saB, 'PUT', `/admin/accounts/${acc1.id}/profile`, { role: 'USER' })).status));
    assert.ok([403, 404].includes((await call(tok.saB, 'PUT', `/admin/accounts/${acc1.id}/status`, { isActive: false })).status));
    assert.ok([403, 404].includes((await call(tok.saA, 'PUT', `/admin/accounts/${userB.id}/profile`, { role: 'ACCOUNTANT' })).status));
    assert.equal((await db.user.findUnique({ where: { id: userB.id } })).role, 'USER');
    assert.equal((await db.user.findUnique({ where: { id: acc1.id } })).role, 'ACCOUNTANT');
    const partyB = await call(tok.saB, 'POST', '/accounting/parties', { name: `Đối tác B ${tag}` });
    assert.equal(partyB.status, 201, partyB.text);
    const seenByA = await call(tok.acc1, 'GET', '/accounting/parties');
    assert.ok(!seenByA.text.includes(`Đối tác B ${tag}`), 'the accountant of A never sees B data');
  });

  await test('special accounts stay protected: SUPER_ADMIN and IT cannot be given or changed through the form', async () => {
    for (const role of ['SUPER_ADMIN', 'IT']) {
      const r = await call(tok.saA, 'POST', '/admin/accounts', { username: `sp_${role}_${tag}`, password: 'x', role });
      assert.equal(r.status, 400, role); assert.match(r.json.error, /Kế toán \(ACCOUNTANT\)/);
    }
    assert.equal((await call(tok.saA, 'PUT', `/admin/accounts/${itA.id}/profile`, { role: 'ACCOUNTANT' })).status, 403);
    assert.equal((await call(tok.saA, 'PUT', `/admin/accounts/${saA.id}/profile`, { role: 'ACCOUNTANT' })).status, 403);
    assert.equal((await db.user.findUnique({ where: { id: itA.id } })).role, 'IT');
    assert.equal((await db.user.findUnique({ where: { id: saA.id } })).role, 'SUPER_ADMIN');
  });

  await test('taking the role back works on the API at once; what the accountant recorded stays', async () => {
    const acc1 = await db.user.findUnique({ where: { username: acc1Name } });
    const party = await call(tok.acc1, 'POST', '/accounting/parties', { name: `Nhà cung cấp do kế toán tạo ${tag}` });
    assert.equal(party.status, 201, party.text);
    await sleep(1100);
    const r = await call(tok.saA, 'PUT', `/admin/accounts/${acc1.id}/profile`, { role: 'USER' });
    assert.equal(r.status, 200, r.text);
    assert.equal((await call(tok.acc1, 'GET', '/accounting/tasks')).status, 401, 'old token revoked');
    const l = await login(acc1Name, NEW_PASSWORD); assert.equal(l.status, 200);
    assert.equal((await call(l.token, 'GET', '/accounting/tasks')).status, 403, 'no accounting any more');
    assert.equal((await call(l.token, 'POST', '/accounting/parties', { name: `x ${tag}` })).status, 403);
    assert.equal(await db.accountingParty.count({ where: { id: party.json.data?.id ?? party.json.id ?? "missing" } }), 1, 'the record is kept');
    const audit = await db.auditLog.findFirst({ where: { action: 'USER_ROLE_CHANGE', resourceId: acc1.id }, orderBy: { timestamp: 'desc' } });
    assert.deepEqual([JSON.parse(audit.metadata).oldRole, JSON.parse(audit.metadata).newRole], ['ACCOUNTANT', 'USER']);
  });

  await test('switching an accountant off blocks the API at once and keeps the account and its records; switching on restores', async () => {
    const acc2 = await db.user.findUnique({ where: { username: `ketoan2_${tag}` } });
    const l = await login(acc2.username, NEW_PASSWORD); assert.equal(l.status, 200);
    const party = await call(l.token, 'POST', '/accounting/parties', { name: `Đối tác kế toán 2 ${tag}` });
    assert.equal(party.status, 201, party.text);
    assert.equal((await call(tok.saA, 'PUT', `/admin/accounts/${acc2.id}/status`, { isActive: false })).status, 200);
    const blocked = await call(l.token, 'GET', '/accounting/tasks');
    assert.equal(blocked.status, 403); assert.equal(blocked.json.code, 'ACCOUNT_DISABLED');
    assert.equal(await db.user.count({ where: { id: acc2.id } }), 1);
    assert.equal(await db.accountingParty.count({ where: { id: party.json.data?.id ?? party.json.id ?? "missing" } }), 1);
    assert.equal(await db.auditLog.count({ where: { action: 'USER_LOCK', resourceId: acc2.id } }), 1);
    assert.equal((await call(tok.saA, 'PUT', `/admin/accounts/${acc2.id}/status`, { isActive: true })).status, 200);
    assert.equal((await call(l.token, 'GET', '/accounting/tasks')).status, 200, 'switched on again');
  });

  await test('concurrent first grants in a new organisation create ONE accountant role, inside that organisation, with no permissions', async () => {
    orgC = (await db.organization.create({ data: { name: `ar-c-${tag}` } })).id as string;
    const saC = await mk('sac', orgC, 'SUPER_ADMIN', null);
    const lc = await login(saC.username); assert.equal(lc.status, 200);
    const created = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      call(lc.token, 'POST', '/admin/accounts', { username: `kt_c${i}_${tag}`, password: NEW_PASSWORD, fullName: `Kế toán C${i}`, role: 'ACCOUNTANT' })));
    assert.deepEqual(created.map((r) => r.status), Array(8).fill(201), created.map((r) => r.text).join('\n'));
    const users = await db.user.findMany({ where: { username: { startsWith: 'kt_c' }, organizationId: orgC } });
    assert.equal(users.length, 8);
    assert.equal(new Set(users.map((u: any) => u.roleId)).size, 1, 'all eight share one role');
    if (!sharedAccountant) {
      const roles = await db.role.findMany({ where: { name: 'ACCOUNTANT', organizationId: orgC } });
      assert.equal(roles.length, 1, 'never duplicated under concurrency');
      assert.equal(roles[0].isSystem, false);
      assert.equal(await db.rolePermission.count({ where: { roleId: roles[0].id } }), 0, 'inherits nothing from ADMIN or SUPER_ADMIN');
      assert.equal(await db.auditLog.count({ where: { organizationId: orgC, action: 'ROLE_CREATE' } }), 1);
    }
    assert.equal(await db.role.count({ where: { name: 'ACCOUNTANT', organizationId: { in: [orgA, orgB] } } }), sharedAccountant ? 0 : 1, 'no role leaked into other organisations');
  });

  await test('existing roles and their permissions are exactly as before; the only new rows are accountant roles of the test organisations', async () => {
    assert.equal(await roleSnapshot(beforeIds), rolesBefore);
    const added = await db.role.findMany({ where: { id: { notIn: beforeIds } } });
    for (const r of added) {
      assert.equal(r.name, 'ACCOUNTANT', `unexpected new role ${r.name}`);
      assert.ok([orgA, orgB, orgC].includes(r.organizationId), 'created only inside a test organisation');
    }
  });

  await test('payroll: the accountant prepares but cannot publish (final approval) or approve adjustments; IT has no payroll access; SUPER_ADMIN publishes', async () => {
    const acc = await db.user.findUnique({ where: { username: empA.username } }); // promoted to ACCOUNTANT earlier
    const la = await login(acc.username); assert.equal(la.status, 200);
    const period = await db.payrollPeriod.create({ data: { organizationId: orgA, name: `Kỳ lương thử ${tag}`, month: 10, year: 2026, createdById: acc.id } });
    assert.equal((await call(la.token, 'GET', '/admin/payroll/periods?year=2026')).status, 200, 'the accountant opens payroll');
    const publish = await call(la.token, 'POST', `/admin/payroll/periods/${period.id}/publish-salary`);
    assert.equal(publish.status, 403, publish.text);
    assert.equal(publish.json.code, 'PAYROLL_ACCESS_DENIED');
    for (const p of [`/admin/payroll/periods/${period.id}/publish`, `/admin/payroll/periods/${period.id}/revoke`, `/admin/payroll/adjustments/${randomUUID()}/approve`, `/admin/payroll/adjustments/${randomUUID()}/reject`])
      assert.equal((await call(la.token, 'POST', p)).status, 403, p);
    for (const p of [`/admin/payroll/periods/${period.id}/publish-salary`, `/admin/payroll/adjustments/${randomUUID()}/approve`])
      assert.equal((await call(tok.itA, 'POST', p)).status, 403, `IT ${p}`);
    assert.equal((await call(tok.itA, 'GET', '/admin/payroll/periods?year=2026')).status, 403, 'IT cannot read payroll');
    const bySuper = await call(tok.saA, 'POST', `/admin/payroll/periods/${period.id}/publish-salary`);
    assert.notEqual(bySuper.status, 403, 'SUPER_ADMIN reaches publishing (an empty period is refused for content, not for rights)');
    assert.equal((await db.payrollPeriod.findUnique({ where: { id: period.id } })).salaryStatus, 'DRAFT', 'nothing was published by the accountant');
  });
}

main()
  .catch((e) => { results.push(['setup', false]); console.log(e?.stack || e); })
  .finally(async () => {
    const passed = results.filter(([, ok]) => ok).length;
    console.log(`\n${passed}/${results.length} passed (accountant role management; real PostgreSQL)`);
    server.close();
    await db.$disconnect();
    process.exit(passed === results.length ? 0 : 1);
  });
