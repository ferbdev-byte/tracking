/**
 * Phase 1 (read-only) "Việc của tôi": GET /api/v1/accounting/tasks over real HTTP, real
 * login/JWT/authorization, real PostgreSQL. Also proves the endpoint writes nothing.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   needs the accounting bank tables (SQL-only migration 20261031090000_accounting_bank).
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@localhost:55432/p0test npx tsx tests/accounting-tasks-http.test.ts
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

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `P1-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function tasks(who: string | null) {
  const r = await fetch(base() + '/accounting/tasks', { headers: who ? { authorization: `Bearer ${tokens[who]}` } : {} });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const group = (json: any, id: string) => json.groups.find((g: any) => g.id === id);
const ids = (g: any) => (g ? g.items.map((i: any) => i.title) : []);

const roleRow = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (offset: number) => new Date(Date.now() + 7 * 3600 * 1000 + offset * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `tasks-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `tasks-b-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const acct1 = await mk('acct1', 'ACCOUNTANT', org.id);
  const acct2 = await mk('acct2', 'ACCOUNTANT', org.id);
  const sa = await mk('sa', 'SUPER_ADMIN', org.id);
  const it = await mk('it', 'IT', org.id);
  const emp = await mk('emp', 'EMPLOYEE', org.id);
  const acctB = await mk('acctb', 'ACCOUNTANT', orgB.id);
  for (const [key, u] of Object.entries({ acct1, acct2, sa, it, emp, acctB })) {
    const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }

  const entry = (over: any) => db.accountingEntry.create({ data: { id: randomUUID(), organizationId: org.id, createdBy: acct1.id, kind: 'EXPENSE', title: 'x', party: 'Đối tượng', category: 'Khác', amount: BigInt(1_000_000), date: new Date(day(0)), status: 'APPROVED', ...over } });
  const pay = (e: any, amount: number, ref: string) => db.accountingMovement.create({ data: { id: randomUUID(), entryId: e.id, organizationId: org.id, createdBy: acct1.id, kind: 'PAYMENT', direction: 'OUT', amount: BigInt(amount), method: 'BANK', reference: `${ref}-${tag}`, date: new Date(day(0)), note: '', requestHash: randomUUID() } });

  const review = await entry({ title: 'REVIEW-1', status: 'SUBMITTED', createdBy: acct1.id });
  await entry({ title: 'REVIEW-MINE-ACCT2', status: 'SUBMITTED', createdBy: acct2.id });
  await entry({ title: 'RETURNED-ACCT2', status: 'REJECTED', createdBy: acct2.id });
  await entry({ title: 'DRAFT-ACCT2', status: 'DRAFT', createdBy: acct2.id });
  const partly = await entry({ title: 'PAY-PARTLY', amount: BigInt(10_000_000) });
  await pay(partly, 4_000_000, 'PARTLY');
  const paidFull = await entry({ title: 'PAID-FULL', amount: BigInt(2_000_000) });
  await pay(paidFull, 2_000_000, 'FULL');
  await entry({ title: 'DEBT-OVERDUE', kind: 'PAYABLE', amount: BigInt(1_000_000), dueDate: new Date(day(-1)) });
  await entry({ title: 'DEBT-SOON', kind: 'PAYABLE', amount: BigInt(1_000_000), dueDate: new Date(day(3)) });
  await entry({ title: 'DEBT-FAR', kind: 'PAYABLE', amount: BigInt(1_000_000), dueDate: new Date(day(30)) });
  const adv = await entry({ title: 'ADV-OPEN', kind: 'ADVANCE', amount: BigInt(3_000_000) });
  await pay(adv, 3_000_000, 'ADV');
  await db.accountingSettlement.create({ data: { id: randomUUID(), entryId: adv.id, organizationId: org.id, createdBy: acct1.id, kind: 'EXPENSE', amount: BigInt(2_000_000), date: new Date(day(0)), note: 'x', requestHash: randomUUID() } });
  const advDone = await entry({ title: 'ADV-DONE', kind: 'ADVANCE', amount: BigInt(1_000_000) });
  await pay(advDone, 1_000_000, 'ADVDONE');
  await db.accountingSettlement.create({ data: { id: randomUUID(), entryId: advDone.id, organizationId: org.id, createdBy: acct1.id, kind: 'EXPENSE', amount: BigInt(1_000_000), date: new Date(day(0)), note: 'x', requestHash: randomUUID() } });
  const mv = await db.accountingMovement.findFirstOrThrow({ where: { entryId: partly.id } });
  await db.accountingAdjustment.create({ data: { id: randomUUID(), entryId: partly.id, organizationId: org.id, requestedBy: acct1.id, targetType: 'MOVEMENT', targetId: mv.id, reason: 'Ghi nhầm số tiền' } });
  for (let i = 0; i < 3; i++) {
    await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy") VALUES (${randomUUID()},${org.id},'ACB-TEST',${`UNM-${i}-${tag}`},${new Date(day(-i))},'OUT',${BigInt(500_000 + i)},${`Sao kê chưa khớp ${i}`},${acct1.id})`;
  }
  const matchedMv = await pay(paidFull, 1, 'MATCHEDREF').catch(() => null);
  if (matchedMv) {
    await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","movementId") VALUES (${randomUUID()},${org.id},'ACB-TEST',${`MATCHED-${tag}`},${new Date(day(0))},'OUT',${BigInt(1)},'Đã khớp',${acct1.id},${matchedMv.id})`;
  }
  // payroll adjustment requested by acct1 (published slip belongs to employee)
  const period = await db.payrollPeriod.create({ data: { organizationId: org.id, name: 'Kỳ', month: 10, year: 2026, createdById: acct1.id, salaryStatus: 'PUBLISHED' } });
  const slip = await db.payrollSlip.create({ data: { organizationId: org.id, periodId: period.id, userId: emp.id, salaryStatus: 'PUBLISHED', netSalary: BigInt(6_500_000) } });
  await db.payrollAdjustment.create({ data: { organizationId: org.id, slipId: slip.id, periodId: period.id, reason: 'Bổ sung thưởng', requestedById: acct1.id, originalNetSalary: BigInt(6_500_000), deltaNetSalary: BigInt(500_000) } });
  // other organisation
  await db.accountingEntry.create({ data: { id: randomUUID(), organizationId: orgB.id, createdBy: acctB.id, kind: 'EXPENSE', title: 'FOREIGN-REVIEW', party: 'x', category: 'Khác', amount: BigInt(1), date: new Date(day(0)), status: 'SUBMITTED' } });

  const counts = async () => ({
    entries: await db.accountingEntry.count(), movements: await db.accountingMovement.count(), history: await db.accountingHistory.count(),
    audit: await db.auditLog.count(), adjustments: await db.accountingAdjustment.count(), payrollAdj: await db.payrollAdjustment.count(),
    bank: Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction"`)[0].n)
  });
  const before = await counts();

  await test('Tasks: 401 without a token; IT and EMPLOYEE get 403 (no financial task data for them)', async () => {
    assert.equal((await tasks(null)).status, 401);
    for (const who of ['it', 'emp']) {
      const r = await tasks(who);
      assert.equal(r.status, 403, who);
      assert.equal(r.json.groups, undefined, 'no task payload leaks');
    }
  });

  await test('Tasks (ACCOUNTANT 2): review excludes own records; sees returned/draft/pay/debt/advance/adjustment groups, never a bank group', async () => {
    const r = await tasks('acct2');
    assert.equal(r.status, 200);
    assert.equal(r.json.role, 'ACCOUNTANT');
    assert.deepEqual(ids(group(r.json, 'REVIEW')), ['REVIEW-1'], 'only records by OTHER people; not REVIEW-MINE-ACCT2, not other organisation');
    assert.deepEqual(ids(group(r.json, 'RETURNED')), ['RETURNED-ACCT2']);
    assert.deepEqual(ids(group(r.json, 'DRAFT')), ['DRAFT-ACCT2']);
    const payment = group(r.json, 'PAYMENT');
    assert.ok(ids(payment).includes('PAY-PARTLY'));
    assert.ok(!ids(payment).includes('PAID-FULL'), 'fully paid is not a task');
    assert.ok(!ids(payment).some((t: string) => t.startsWith('DEBT')), 'debts live in their own group');
    assert.equal(payment.items.find((i: any) => i.title === 'PAY-PARTLY').remaining, '6000000');
    const debt = group(r.json, 'DEBT_DUE');
    assert.deepEqual(ids(debt).sort(), ['DEBT-OVERDUE', 'DEBT-SOON']);
    assert.equal(debt.items.find((i: any) => i.title === 'DEBT-OVERDUE').overdue, true);
    assert.equal(debt.items.find((i: any) => i.title === 'DEBT-SOON').overdue, false);
    assert.deepEqual(ids(group(r.json, 'SETTLEMENT')), ['ADV-OPEN']);
    assert.equal(group(r.json, 'SETTLEMENT').items[0].advanceBalance, '1000000');
    assert.equal(group(r.json, 'ENTRY_ADJUSTMENT').total, 1);
    assert.equal(group(r.json, 'ENTRY_ADJUSTMENT').items[0].requesterName, 'Tên acct1');
    // owner decision 06/11/2026: statement work is the SUPER_ADMIN's, so the accountant's list carries no bank group at all
    for (const id of ['BANK_UNCLASSIFIED', 'BANK_TO_BOOK', 'IMPORT_STATEMENT', 'FUNDING_CONFIRM', 'BANK_NOT_ON_STATEMENT', 'BANK_UNMATCHED']) assert.equal(group(r.json, id), undefined, `no ${id} for the accountant`);
    assert.ok(!JSON.stringify(r.json).includes('Sao kê chưa khớp'), 'no statement text reaches the accountant');
    // every group names WHO acts next (as a duty, never an invented person) and entry items carry their update time
    for (const g of r.json.groups) assert.ok(typeof g.owner === 'string' && g.owner.length > 0, `group ${g.id} has an owner label`);
    assert.equal(group(r.json, 'REVIEW').owner, 'Người duyệt (khác người lập)');
    assert.equal(group(r.json, 'RETURNED').owner, 'Người lập (bạn)');
    for (const id of ['REVIEW', 'PAYMENT', 'DEBT_DUE', 'SETTLEMENT', 'DRAFT']) {
      for (const item of group(r.json, id).items) assert.match(item.updatedAt, /^\d{4}-\d{2}-\d{2}T/, `${id} item has updatedAt`);
    }
    assert.equal(group(r.json, 'PAYROLL_ADJUSTMENT_REVIEW'), undefined, 'only SUPER_ADMIN reviews payroll adjustments');
    assert.equal(group(r.json, 'PAYROLL_ADJUSTMENT_WAITING'), undefined, 'acct2 did not request it');
  });

  await test('Tasks (ACCOUNTANT 1, the requester): own records are not offered for approval; waits for SUPER_ADMIN on the payroll adjustment', async () => {
    const r = await tasks('acct1');
    assert.equal(r.status, 200);
    assert.ok(!ids(group(r.json, 'REVIEW')).includes('REVIEW-1'), 'cannot approve own');
    assert.ok(ids(group(r.json, 'REVIEW')).includes('REVIEW-MINE-ACCT2'));
    assert.equal(group(r.json, 'ENTRY_ADJUSTMENT'), undefined, 'cannot decide own adjustment request');
    const waiting = group(r.json, 'PAYROLL_ADJUSTMENT_WAITING');
    assert.equal(waiting.total, 1);
    assert.equal(waiting.items[0].waitingFor, 'SUPER_ADMIN');
    assert.equal(group(r.json, 'PAYROLL_ADJUSTMENT_REVIEW'), undefined);
  });

  await test('Tasks (SUPER_ADMIN): sees payroll adjustment to decide; review list excludes nothing of others', async () => {
    const r = await tasks('sa');
    assert.equal(r.status, 200);
    const pa = group(r.json, 'PAYROLL_ADJUSTMENT_REVIEW');
    assert.equal(pa.total, 1);
    assert.equal(pa.items[0].amount, '500000');
    assert.equal(pa.items[0].action.target.type, 'PAYROLL_ADJUSTMENT');
    assert.equal(group(r.json, 'REVIEW').total, 2);
    assert.equal(group(r.json, 'RETURNED'), undefined, 'RETURNED is only for the author');
    // the statement steps are the SUPER_ADMIN's: matched rows are excluded; unclassified lines are their own step
    const bank = group(r.json, 'BANK_UNCLASSIFIED');
    assert.equal(bank.total, 3); assert.equal(bank.owner, 'SUPER_ADMIN');
    assert.equal(group(r.json, 'BANK_UNMATCHED'), undefined, 'replaced by the per-step bank groups');
  });

  await test('Tasks: tenant isolation — the other organisation never sees these records and sees none of its neighbour', async () => {
    const r = await tasks('acctB');
    assert.equal(r.status, 200);
    const all = JSON.stringify(r.json);
    assert.ok(!/REVIEW-1|PAY-PARTLY|DEBT-|ADV-|Sao kê/.test(all));
    // its own submitted record was made by itself, so it is not offered for approval either
    assert.deepEqual(r.json.groups, []);
  });

  await test('Tasks: groups are capped at 5 items but report the true total', async () => {
    for (let i = 0; i < 7; i++) await entry({ title: `BULK-${i}`, status: 'SUBMITTED', createdBy: acct1.id });
    const r = await tasks('acct2');
    const g = group(r.json, 'REVIEW');
    assert.equal(g.items.length, 5);
    assert.equal(g.total, 8);
  });

  await test('Tasks: strictly read-only — no rows are written to any table, including audit', async () => {
    const mid = await counts();
    for (const who of ['acct1', 'acct2', 'sa', 'acctB']) await tasks(who);
    const after = await counts();
    // 7 BULK entries were added by the test itself; nothing else may change between the two reads
    assert.deepEqual(after, mid);
    assert.equal(before.movements, after.movements);
    assert.equal(before.history, after.history);
    assert.equal(before.audit, after.audit);
  });

  await test('Tasks: responses are not cacheable and money is returned as exact strings', async () => {
    const r = await fetch(base() + '/accounting/tasks', { headers: { authorization: `Bearer ${tokens.acct2}` } });
    assert.match(r.headers.get('cache-control') || '', /no-store/);
    const json = await r.json();
    for (const g of json.groups) for (const i of g.items) assert.equal(typeof i.amount, 'string');
  });

  await test('Tasks: demoted user loses access immediately (permission refresh)', async () => {
    const empRole = await roleRow('EMPLOYEE');
    await db.user.update({ where: { id: acct2.id }, data: { role: 'EMPLOYEE', roleId: empRole.id } });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../src/utils/authCache').invalidateAuthUserCache(acct2.id);
    assert.equal((await tasks('acct2')).status, 403);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (tasks HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
