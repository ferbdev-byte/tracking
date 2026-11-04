/**
 * End-to-end HTTP tests for the payroll adjustment API: real Express app (src/index.ts), real
 * login/JWT/session/authorization middleware, real controllers and service, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@localhost:55432/p0test npx tsx tests/payroll-adjustments-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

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

// Loaded after the environment is fixed so that Prisma connects to the local database only.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `P0-${randomUUID().slice(0, 12)}`;

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push([name, true]);
    console.log(`✅ PASS: ${name}`);
  } catch (error: any) {
    results.push([name, false]);
    console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`);
  }
}

const tokens: Record<string, string> = {};
async function http(who: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, json };
}

async function roleRow(name: string) {
  return (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
}

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `http-${tag}` } });
  const other = await db.organization.create({ data: { name: `http-other-${tag}` } });
  const mkUser = async (key: string, role: string, orgId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: orgId, role, roleId: r?.id ?? null, fullName: key, employeeCode: `${key}${tag}`.toUpperCase() } });
    return u;
  };
  const sa1 = await mkUser('sa1', 'SUPER_ADMIN', org.id);
  const sa2 = await mkUser('sa2', 'SUPER_ADMIN', org.id);
  const acct = await mkUser('acct', 'ACCOUNTANT', org.id);
  const it = await mkUser('it', 'IT', org.id);
  const emp = await mkUser('emp', 'EMPLOYEE', org.id);
  const foreign = await mkUser('xacct', 'ACCOUNTANT', other.id);
  for (const [key, u] of Object.entries({ sa1, sa2, acct, it, emp, xacct: foreign })) {
    const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }

  // published slip (employee) + a draft slip in another period
  const period = await db.payrollPeriod.create({ data: { organizationId: org.id, name: 'Kỳ HTTP', month: 10, year: 2026, createdById: acct.id, salaryStatus: 'PUBLISHED' } });
  const slip = await db.payrollSlip.create({ data: { organizationId: org.id, periodId: period.id, userId: emp.id, salaryStatus: 'PUBLISHED', status: 'DRAFT', totalIncome: BigInt(7_000_000), totalDeduction: BigInt(500_000), netSalary: BigInt(6_500_000) } });
  const incomeItem = await db.payrollItem.create({ data: { slipId: slip.id, group: 'INCOME', name: 'Lương cơ bản', amount: BigInt(7_000_000), order: 0 } });
  const dedItem = await db.payrollItem.create({ data: { slipId: slip.id, group: 'DEDUCTION', name: 'BHXH', amount: BigInt(500_000), order: 1 } });
  const period2 = await db.payrollPeriod.create({ data: { organizationId: org.id, name: 'Kỳ nháp', month: 11, year: 2026, createdById: acct.id } });
  const draft = await db.payrollSlip.create({ data: { organizationId: org.id, periodId: period2.id, userId: emp.id } });
  const slipBefore = JSON.stringify(await db.payrollSlip.findUniqueOrThrow({ where: { id: slip.id }, include: { items: { orderBy: { order: 'asc' } } } }), (_k, v) => (typeof v === 'bigint' ? v.toString() : v));

  const P = '/admin/payroll';
  const body = (extra: object = {}) => ({ reason: 'Bổ sung thưởng quý theo biên bản', lines: [{ itemId: incomeItem.id, afterAmount: 7_500_000 }], ...extra });
  let adjId = '';

  await test('HTTP: unauthenticated and token-less calls are 401', async () => {
    assert.equal((await http(null, 'POST', `${P}/slips/${slip.id}/adjustments`, body())).status, 401);
    assert.equal((await http(null, 'GET', `${P}/adjustments`)).status, 401);
  });

  await test('HTTP: IT and EMPLOYEE are refused (403) on every adjustment endpoint before any logic runs', async () => {
    for (const who of ['it', 'emp']) {
      assert.equal((await http(who, 'POST', `${P}/slips/${slip.id}/adjustments`, body())).status, 403, who);
      assert.equal((await http(who, 'GET', `${P}/adjustments`)).status, 403, who);
      assert.equal((await http(who, 'GET', `${P}/slips/${slip.id}/adjustments`)).status, 403, who);
      assert.equal((await http(who, 'POST', `${P}/adjustments/${randomUUID()}/approve`, {})).status, 403, who);
      assert.equal((await http(who, 'POST', `${P}/adjustments/${randomUUID()}/cancel`, {})).status, 403, who);
    }
    assert.equal(await db.payrollAdjustment.count({ where: { organizationId: org.id } }), 0);
  });

  await test('HTTP: accountant creates an adjustment (201); server computes delta; draft slip and bad input give clear 400s', async () => {
    const created = await http('acct', 'POST', `${P}/slips/${slip.id}/adjustments`, body());
    assert.equal(created.status, 201);
    assert.equal(created.json.data.status, 'PENDING');
    assert.equal(created.json.data.originalNetSalary, 6_500_000);
    assert.equal(created.json.data.deltaNetSalary, 500_000);
    assert.equal(created.json.data.requestedById, acct.id);
    adjId = created.json.data.id;
    const dup = await http('acct', 'POST', `${P}/slips/${slip.id}/adjustments`, body());
    assert.equal(dup.status, 400);
    assert.match(dup.json.error, /chờ duyệt/);
    const onDraft = await http('acct', 'POST', `${P}/slips/${draft.id}/adjustments`, body({ lines: [{ name: 'X', group: 'INCOME', afterAmount: 5 }] }));
    assert.equal(onDraft.status, 400);
    assert.match(onDraft.json.error, /đã phát hành/);
    assert.equal((await http('acct', 'POST', `${P}/slips/${slip.id}/adjustments`, { reason: 'x', lines: [] })).status, 400);
  });

  await test('HTTP: accountant can list but can NOT approve or reject (403); other organisation sees nothing and cannot act', async () => {
    const list = await http('acct', 'GET', `${P}/adjustments?status=PENDING`);
    assert.equal(list.status, 200);
    assert.equal(list.json.data.length, 1);
    // names for the reviewer on the phone (additive fields)
    assert.equal(list.json.data[0].employeeName, 'emp');
    assert.equal(list.json.data[0].periodName, 'Kỳ HTTP');
    assert.equal(list.json.data[0].requesterName, 'acct');
    assert.equal(list.json.data[0].deltaNetSalary, 500_000, 'existing fields unchanged');
    assert.equal((await http('acct', 'POST', `${P}/adjustments/${adjId}/approve`, {})).status, 403);
    assert.equal((await http('acct', 'POST', `${P}/adjustments/${adjId}/reject`, { note: 'không đồng ý' })).status, 403);
    assert.equal((await http('xacct', 'GET', `${P}/adjustments`)).json.data.length, 0, 'tenant isolation on list');
    assert.equal((await http('xacct', 'POST', `${P}/slips/${slip.id}/adjustments`, body())).status, 400, 'cannot reach another tenant slip');
    assert.equal((await http('xacct', 'POST', `${P}/adjustments/${adjId}/approve`, {})).status, 403, 'not SUPER_ADMIN');
  });

  await test('HTTP: published slip rejects direct edits with 409 + code, and the refused attempt is audited', async () => {
    const r = await http('acct', 'PATCH', `${P}/slips/${slip.id}/items/${incomeItem.id}/override`, { amount: 9_999_999 });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, 'PAYROLL_PUBLISHED_LOCKED');
    const save = await http('acct', 'POST', `${P}/periods/${period.id}/salary-slips`, { employeeCode: emp.employeeCode, items: [{ name: 'L', group: 'INCOME', amount: 1 }] });
    assert.equal(save.status, 409);
    let rejected = 0;
    for (let i = 0; i < 20 && rejected < 2; i++) {
      await new Promise((r2) => setTimeout(r2, 100));
      rejected = await db.auditLog.count({ where: { organizationId: org.id, action: 'PAYROLL_CHANGE_REJECTED' } });
    }
    assert.ok(rejected >= 2, `expected 2 PAYROLL_CHANGE_REJECTED rows, got ${rejected}`);
  });

  await test('HTTP: SUPER_ADMIN approves (200); a second decision is refused; original slip and payments are untouched', async () => {
    const bad = await http('sa1', 'POST', `${P}/adjustments/${adjId}/reject`, { note: 'x' });
    assert.equal(bad.status, 400, 'reject needs a real reason');
    const ok = await http('sa1', 'POST', `${P}/adjustments/${adjId}/approve`, { note: 'Đã đối chiếu biên bản' });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.status, 'APPROVED');
    assert.equal(ok.json.data.decidedById, sa1.id);
    assert.equal((await http('sa2', 'POST', `${P}/adjustments/${adjId}/approve`, {})).status, 400);
    const slipAfter = JSON.stringify(await db.payrollSlip.findUniqueOrThrow({ where: { id: slip.id }, include: { items: { orderBy: { order: 'asc' } } } }), (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    assert.equal(slipAfter, slipBefore, 'published slip identical after approval');
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id } }), 0);
    assert.equal(await db.accountingMovement.count({ where: { organizationId: org.id } }), 0);
  });

  await test('HTTP: nobody approves their own request, even SUPER_ADMIN; concurrent approvals give one winner', async () => {
    const mine = await http('sa1', 'POST', `${P}/slips/${slip.id}/adjustments`, { reason: 'Điều chỉnh khấu trừ BHXH', lines: [{ itemId: dedItem.id, afterAmount: 450_000 }] });
    assert.equal(mine.status, 201);
    const id = mine.json.data.id;
    assert.equal(mine.json.data.deltaNetSalary, 50_000, 'lower deduction raises net');
    assert.equal((await http('sa1', 'POST', `${P}/adjustments/${id}/approve`, {})).status, 403, 'self approval');
    const [a, b] = await Promise.all([http('sa2', 'POST', `${P}/adjustments/${id}/approve`, {}), http('sa2', 'POST', `${P}/adjustments/${id}/approve`, {})]);
    assert.deepEqual([a.status, b.status].sort(), [200, 400], 'exactly one approval wins');
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'PAYROLL_ADJUSTMENT_APPROVE' } }), 2, 'one audit row per real approval (two adjustments)');
  });

  await test('HTTP: only the requester cancels; a cancelled request cannot be approved', async () => {
    const r = await http('acct', 'POST', `${P}/slips/${slip.id}/adjustments`, { reason: 'Yêu cầu sẽ bị hủy', lines: [{ name: 'Phụ cấp xăng', group: 'OTHER', afterAmount: 100_000 }] });
    assert.equal(r.status, 201);
    const id = r.json.data.id;
    assert.equal((await http('sa1', 'POST', `${P}/adjustments/${id}/cancel`, {})).status, 403);
    assert.equal((await http('acct', 'POST', `${P}/adjustments/${id}/cancel`, {})).status, 200);
    assert.equal((await http('sa2', 'POST', `${P}/adjustments/${id}/approve`, {})).status, 400);
  });

  await test('HTTP: the employee API never exposes adjustment data; GET slip detail for staff shows the untouched original', async () => {
    const mine = await http('emp', 'GET', '/payroll/my-salary-slips');
    assert.equal(mine.status, 200);
    const text = JSON.stringify(mine.json);
    assert.ok(!/adjust|Điều chỉnh|Bổ sung thưởng/i.test(text), 'no adjustment content reaches the employee');
    const detail = await http('acct', 'GET', `${P}/slips/${slip.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.json.data.netSalary, 6_500_000, 'original net unchanged');
  });

  await test('HTTP: audit log API — SUPER_ADMIN sees adjustment/payroll rows with before/after, IT sees none of them', async () => {
    const sa = await http('sa1', 'GET', '/admin/audit-logs?limit=100');
    assert.equal(sa.status, 200);
    const approve = sa.json.data.find((d: any) => d.action === 'PAYROLL_ADJUSTMENT_APPROVE');
    assert.ok(approve, 'approval row visible to SUPER_ADMIN');
    assert.ok(approve.metadata && approve.metadata.before && approve.metadata.after, 'before/after visible');
    assert.ok(sa.json.data.some((d: any) => d.action === 'PAYROLL_ADJUSTMENT_REQUEST'));
    const itLogs = await http('it', 'GET', '/admin/audit-logs?limit=100');
    assert.equal(itLogs.status, 200);
    assert.equal(itLogs.json.data.filter((d: any) => String(d.action).startsWith('PAYROLL_')).length, 0, 'IT sees no payroll audit rows');
    const itAsk = await http('it', 'GET', '/admin/audit-logs?action=PAYROLL_ADJUSTMENT_APPROVE');
    assert.deepEqual(itAsk.json.data, []);
    assert.equal((await http('acct', 'GET', '/admin/audit-logs')).status, 403);
    assert.equal((await http('emp', 'GET', '/admin/audit-logs')).status, 403);
  });

  await test('HTTP: role demotion takes effect for an already-issued token (permission refresh)', async () => {
    assert.equal((await http('acct', 'GET', `${P}/adjustments`)).status, 200);
    const empRole = await roleRow('EMPLOYEE');
    await db.user.update({ where: { id: acct.id }, data: { role: 'EMPLOYEE', roleId: empRole.id } });
    // the auth-context cache lives 30s; drop it the way the account controllers do
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../src/utils/authCache').invalidateAuthUserCache(acct.id);
    assert.equal((await http('acct', 'GET', `${P}/adjustments`)).status, 403);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (HTTP end-to-end, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
