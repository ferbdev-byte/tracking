/**
 * Ứng lương (salary advance) end to end on the real Express app, real login/JWT/RBAC and real PostgreSQL:
 * the owner's acceptance script (3 employees, pick 2, two amounts, one confirmation, exactly 2 advances, each employee notified
 * once, mark one transferred, the other still waiting, a second click creates nothing) plus the payroll deduction (one slip
 * only, never twice), permissions, organisation isolation and the "no bank account yet" case.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test" (built from the migrations' SQL).
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/salary-advance-http.test.ts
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
const PASSWORD = `SA-${randomUUID().slice(0, 12)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.log(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function login(username: string) {
  const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) });
  const j: any = await r.json().catch(() => null);
  assert.equal(r.status, 200, `login ${username}: ${JSON.stringify(j)}`);
  return j.token as string;
}
async function call(token: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const advancesOf = (org: string) => db.$queryRawUnsafe(`SELECT * FROM "SalaryAdvance" WHERE "organizationId"=$1 ORDER BY "createdAt","id"`, org) as Promise<any[]>;
const notesOf = (userId: string) => db.notification.findMany({ where: { userId, type: 'SALARY_ADVANCE' }, orderBy: { timestamp: 'asc' } });

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const empRole = await systemRole('EMPLOYEE');
  const accRole = await systemRole('ACCOUNTANT');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `sa-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `sa-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null, extra: Record<string, unknown> = {}) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Nhân viên ${key.toUpperCase()}`, employeeCode: `${key}${tag}`.toUpperCase(), ...extra } });
  const kt = await mk('kt', orgA, 'ACCOUNTANT', accRole.id);
  const sa = await mk('sa', orgA, 'SUPER_ADMIN', null);
  const it = await mk('it', orgA, 'IT', itRole.id);
  const e1 = await mk('e1', orgA, 'USER', empRole.id);
  const e2 = await mk('e2', orgA, 'USER', empRole.id);
  const e3 = await mk('e3', orgA, 'USER', empRole.id);
  const gone = await mk('gone', orgA, 'USER', empRole.id, { isActive: false });
  const x = await mk('x', orgB, 'USER', empRole.id);
  const tKT = await login(kt.username), tSA = await login(sa.username), tIT = await login(it.username);
  const tE1 = await login(e1.username), tE2 = await login(e2.username), tX = await login(x.username);

  await test('employee list: only active accounts of this organisation', async () => {
    const r = await call(tKT, 'GET', '/accounting/salary-advances/employees');
    assert.equal(r.status, 200, r.text);
    const ids = r.json.data.map((u: any) => u.id);
    for (const u of [e1, e2, e3, kt, sa]) assert.ok(ids.includes(u.id), u.username);
    assert.ok(!ids.includes(x.id), 'other organisation');
    assert.ok(!ids.includes(gone.id), 'inactive account');
  });

  await test('permissions: an employee and IT cannot use the accountant screens', async () => {
    for (const t of [tE1, tIT]) {
      assert.equal((await call(t, 'GET', '/accounting/salary-advances/employees')).status, 403);
      assert.equal((await call(t, 'POST', '/accounting/salary-advances/batch', { batchId: randomUUID(), items: [{ userId: e1.id, amount: '1000' }] })).status, 403);
    }
    assert.equal((await advancesOf(orgA)).length, 0);
  });

  await test('invalid input creates nothing: zero, negative, decimals, text, duplicates, another organisation, inactive', async () => {
    const bad = [
      [{ userId: e1.id, amount: '0' }], [{ userId: e1.id, amount: '-5000' }], [{ userId: e1.id, amount: '1500.5' }], [{ userId: e1.id, amount: 'abc' }],
      [{ userId: e1.id, amount: '1000' }, { userId: e1.id, amount: '2000' }], [{ userId: x.id, amount: '1000' }], [{ userId: gone.id, amount: '1000' }], [],
    ];
    for (const items of bad) {
      const r = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: randomUUID(), items });
      assert.ok(r.status >= 400 && r.status < 500, `${JSON.stringify(items)} → ${r.status} ${r.text}`);
    }
    assert.equal((await advancesOf(orgA)).length, 0);
  });

  const batch = randomUUID();
  let a1: any, a2: any;
  await test('acceptance: pick 2 of 3 employees, two amounts, confirm once → exactly 2 advances, recorded in the books', async () => {
    const r = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: batch, items: [{ userId: e1.id, amount: '1500000' }, { userId: e2.id, amount: '2000000' }] });
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.created.length, 2);
    const rows = await advancesOf(orgA);
    assert.equal(rows.length, 2);
    a1 = rows.find((a) => a.userId === e1.id); a2 = rows.find((a) => a.userId === e2.id);
    assert.equal(String(a1.amount), '1500000'); assert.equal(String(a2.amount), '2000000');
    assert.equal(a1.status, 'WAITING_TRANSFER'); assert.equal(a2.status, 'WAITING_TRANSFER');
    assert.ok(!rows.some((a) => a.userId === e3.id), 'the third employee has nothing');
    const entries: any[] = await db.$queryRawUnsafe(`SELECT "kind","category","status","postedDirectly","amount"::text AS amount,"createdBy","approvedBy" FROM "AccountingEntry" WHERE "id" IN ($1,$2) ORDER BY "amount"`, a1.entryId, a2.entryId);
    assert.deepEqual(entries.map((e) => [e.kind, e.category, e.status, e.postedDirectly, e.amount]), [['EXPENSE', 'Ứng lương', 'APPROVED', true, '1500000'], ['EXPENSE', 'Ứng lương', 'APPROVED', true, '2000000']]);
    const hist: any[] = await db.$queryRawUnsafe(`SELECT "action" FROM "AccountingHistory" WHERE "entryId"=$1 ORDER BY "createdAt"`, a1.entryId);
    assert.deepEqual(hist.map((h) => h.action), ['CREATE', 'POST_DIRECT']);
    const audit = await db.auditLog.findMany({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_CONFIRMED' } });
    assert.equal(audit.length, 1);
  });

  await test('notifications: each chosen employee gets exactly one, about their own advance and amount; the app lists it', async () => {
    const n1 = await notesOf(e1.id), n2 = await notesOf(e2.id), n3 = await notesOf(e3.id);
    assert.equal(n1.length, 1); assert.equal(n2.length, 1); assert.equal(n3.length, 0);
    assert.equal(n1[0].body, 'Kế toán đã ghi nhận ứng lương 1.500.000 đ của bạn. Đang chờ chuyển khoản.');
    assert.equal(n2[0].body, 'Kế toán đã ghi nhận ứng lương 2.000.000 đ của bạn. Đang chờ chuyển khoản.');
    assert.equal((n1[0] as any).resourceType, 'SalaryAdvance'); assert.equal((n1[0] as any).resourceId, a1.id);
    // the mobile app reads this list
    const app = await call(tE1, 'GET', '/notifications/my');
    assert.equal(app.status, 200);
    const mine = app.json.data.filter((n: any) => n.type === 'SALARY_ADVANCE');
    assert.equal(mine.length, 1); assert.equal(mine[0].resourceId, a1.id);
    assert.ok(!JSON.stringify(app.json).includes('2.000.000'), "never another employee's amount");
  });

  await test('a second click (same confirmation) and two clicks at once create nothing more and notify nobody again', async () => {
    const again = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: batch, items: [{ userId: e1.id, amount: '1500000' }, { userId: e2.id, amount: '2000000' }] });
    assert.equal(again.status, 200, again.text); assert.equal(again.json.created.length, 0); assert.equal(again.json.existing.length, 2);
    const parallelBatch = randomUUID();
    const body = { batchId: parallelBatch, items: [{ userId: e3.id, amount: '500000' }] };
    const [p, q] = await Promise.all([call(tKT, 'POST', '/accounting/salary-advances/batch', body), call(tKT, 'POST', '/accounting/salary-advances/batch', body)]);
    assert.ok([p.status, q.status].every((s) => s === 200 || s === 201), `${p.status} ${p.text} / ${q.status} ${q.text}`);
    const rows = await advancesOf(orgA);
    assert.equal(rows.length, 3, 'one advance for e3, not two');
    assert.equal((await notesOf(e1.id)).length, 1); assert.equal((await notesOf(e2.id)).length, 1); assert.equal((await notesOf(e3.id)).length, 1);
    const changed = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: batch, items: [{ userId: e1.id, amount: '1600000' }] });
    assert.equal(changed.status, 409, changed.text);
  });

  await test('no company bank account yet: marking one transferred still works; the other stays waiting; marking twice changes nothing', async () => {
    const r = await call(tKT, 'POST', `/accounting/salary-advances/${a1.id}/transfer`, { method: 'BANK', reference: 'FT-TEST-001' });
    assert.equal(r.status, 200, r.text); assert.equal(r.json.inBooks, false);
    const list = await call(tKT, 'GET', '/accounting/salary-advances');
    const s1 = list.json.data.find((a: any) => a.id === a1.id), s2 = list.json.data.find((a: any) => a.id === a2.id);
    assert.equal(s1.state, 'TRANSFERRED'); assert.equal(s2.state, 'WAITING_TRANSFER');
    const n1 = await notesOf(e1.id);
    assert.equal(n1.length, 2); assert.equal(n1[1].body, 'Khoản ứng lương 1.500.000 đ đã được kế toán ghi nhận chuyển khoản.');
    assert.ok(!/đã nhận tiền/i.test(n1.map((n) => n.body).join(' ')), 'never claims the employee received the money');
    assert.equal((await notesOf(e2.id)).length, 1, 'the other employee is not told anything new');
    const twice = await call(tKT, 'POST', `/accounting/salary-advances/${a1.id}/transfer`, { method: 'BANK', reference: 'FT-TEST-001' });
    assert.equal(twice.status, 200); assert.equal(twice.json.already, true);
    assert.equal((await notesOf(e1.id)).length, 2);
  });

  await test('with a company bank account: the transfer is an ordinary payment line (once), the employee is told once', async () => {
    await db.accountingAccount.create({ data: { organizationId: orgA, name: 'TK công ty test', normalizedName: `tk cong ty test ${tag}`, type: 'BANK', bankName: 'Test', accountLast4: '9999', holderType: 'COMPANY', bookTreatment: 'COMPANY', isActive: true, createdBy: sa.id } });
    const [r, again] = await Promise.all([
      call(tKT, 'POST', `/accounting/salary-advances/${a2.id}/transfer`, { method: 'BANK', reference: 'FT-TEST-002' }),
      call(tKT, 'POST', `/accounting/salary-advances/${a2.id}/transfer`, { method: 'BANK', reference: 'FT-TEST-002' }),
    ]);
    assert.ok([r.status, again.status].every((s) => s === 200), `${r.text} / ${again.text}`);
    const mv: any[] = await db.$queryRawUnsafe(`SELECT "method","amount"::text AS amount,"accountId" FROM "AccountingMovement" WHERE "entryId"=$1`, a2.entryId);
    assert.equal(mv.length, 1); assert.equal(mv[0].amount, '2000000'); assert.ok(mv[0].accountId);
    assert.equal((await notesOf(e2.id)).length, 2);
  });

  await test('paid from the ordinary record screen: the advance follows (one money line, one notification)', async () => {
    const a3: any = (await advancesOf(orgA)).find((a) => a.userId === e3.id);
    const e: any[] = await db.$queryRawUnsafe(`SELECT "version" FROM "AccountingEntry" WHERE "id"=$1`, a3.entryId);
    const pay = { id: randomUUID(), version: e[0].version, amount: '500000', date: today(), method: 'CASH', reference: 'PC-TEST-003', note: '' };
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${a3.entryId}/payments`, pay)).status, 200);
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${a3.entryId}/payments`, pay)).status, 200, 'same request again is accepted, not doubled');
    const row: any = (await advancesOf(orgA)).find((a) => a.id === a3.id);
    assert.equal(row.status, 'TRANSFERRED');
    assert.equal((await notesOf(e3.id)).length, 2);
    const mv: any[] = await db.$queryRawUnsafe(`SELECT 1 FROM "AccountingMovement" WHERE "entryId"=$1`, a3.entryId);
    assert.equal(mv.length, 1);
  });

  // ── payroll: deducted once, on one slip, never again ──
  const y = Number(today().slice(0, 4)), m = Number(today().slice(5, 7));
  const std = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).getUTCDate() - 4;
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  for (const u of [e1, e2, e3]) await db.employeeSalaryProfile.create({ data: { organizationId: orgA, userId: u.id, baseSalary: 9000000n, positionBonus: 0n, responsibilityBonus: 0n } });
  const importMonth = (yy: number, mm: number) => call(tKT, 'POST', '/admin/payroll/import-timesheet', { month: mm, year: yy, rows: [e1, e2, e3].map((u) => ({ employeeCode: u.employeeCode, standardWorkDays: std(yy, mm), actualWorkDays: std(yy, mm) })) });
  const slipLines = async (yy: number, mm: number, userId: string) => {
    const slip = await db.payrollSlip.findFirst({ where: { organizationId: orgA, userId, period: { year: yy, month: mm } }, include: { items: true } });
    return { slip, line: slip?.items.filter((i: any) => i.name === 'Ứng lương') ?? [] };
  };

  await test('payroll import: transferred advances become ONE "Ứng lương" line per slip and net salary drops by exactly that', async () => {
    const r = await importMonth(y, m);
    assert.equal(r.status, 200, r.text);
    for (const [u, amount] of [[e1, 1500000n], [e2, 2000000n], [e3, 500000n]] as const) {
      const { slip, line } = await slipLines(y, m, u.id);
      assert.equal(line.length, 1, u.username); assert.equal(line[0].amount, amount);
      assert.equal(slip!.totalDeduction, amount); assert.equal(slip!.netSalary, 9000000n - amount);
    }
    const linked = await advancesOf(orgA);
    assert.ok(linked.every((a) => a.payrollSlipId), 'every deducted advance is tied to its slip');
  });

  await test('importing the same month again rebuilds the same line (never doubled)', async () => {
    assert.equal((await importMonth(y, m)).status, 200);
    const { slip, line } = await slipLines(y, m, e1.id);
    assert.equal(line.length, 1); assert.equal(line[0].amount, 1500000n); assert.equal(slip!.netSalary, 7500000n);
  });

  await test('the next month never deducts the same advances again', async () => {
    assert.equal((await importMonth(next.y, next.m)).status, 200);
    for (const u of [e1, e2, e3]) {
      const { slip, line } = await slipLines(next.y, next.m, u.id);
      assert.equal(line.length, 0, u.username); assert.equal(slip!.netSalary, 9000000n);
    }
  });

  await test('an advance transferred after the import is added by "Trừ ứng lương vào phiếu nháp"; a waiting one is not deducted', async () => {
    const b = randomUUID();
    const r = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: b, items: [{ userId: e1.id, amount: '300000' }, { userId: e2.id, amount: '400000' }] });
    assert.equal(r.status, 201, r.text);
    const fresh = (await advancesOf(orgA)).filter((a) => a.batchId === b);
    const late = fresh.find((a) => a.userId === e1.id);
    assert.equal((await call(tKT, 'POST', `/accounting/salary-advances/${late.id}/transfer`, { method: 'CASH', reference: 'PC-LATE' })).status, 200);
    const period = await db.payrollPeriod.findFirst({ where: { organizationId: orgA, year: y, month: m } });
    const apply = await call(tKT, 'POST', '/accounting/salary-advances/apply-payroll', { periodId: period!.id });
    assert.equal(apply.status, 200, apply.text);
    const { slip, line } = await slipLines(y, m, e1.id);
    assert.equal(line.length, 1); assert.equal(line[0].amount, 1800000n); assert.equal(slip!.netSalary, 7200000n);
    const { line: l2 } = await slipLines(y, m, e2.id);
    assert.equal(l2[0].amount, 2000000n, 'the waiting 400.000 is not deducted');
    assert.ok(apply.json.results.find((x: any) => x.slipId === (slip as any).id));
  });

  await test('a published slip is "đã xử lý vào kỳ lương" and is never changed by the advance tools', async () => {
    const { slip } = await slipLines(y, m, e1.id);
    await db.payrollSlip.update({ where: { id: slip!.id }, data: { salaryStatus: 'PUBLISHED', salaryPublishedAt: new Date(), salaryPublishedById: sa.id } });
    const list = await call(tSA, 'GET', '/accounting/salary-advances');
    const s1 = list.json.data.find((a: any) => a.id === a1.id);
    assert.equal(s1.state, 'PAYROLL_DONE');
    const period = await db.payrollPeriod.findFirst({ where: { organizationId: orgA, year: y, month: m } });
    assert.equal((await call(tKT, 'POST', '/accounting/salary-advances/apply-payroll', { periodId: period!.id })).status, 200);
    const after = await slipLines(y, m, e1.id);
    assert.equal(after.slip!.netSalary, 7200000n, 'published slip untouched');
  });

  await test('the employee app: own advances only, with their state; another organisation sees nothing', async () => {
    const mine = await call(tE1, 'GET', '/salary-advances/mine');
    assert.equal(mine.status, 200, mine.text);
    assert.ok(mine.json.data.length >= 2);
    assert.ok(mine.json.data.every((a: any) => ['WAITING_TRANSFER', 'TRANSFERRED', 'RECONCILED', 'PAYROLL_DONE'].includes(a.state)));
    assert.ok(!JSON.stringify(mine.json).includes(e2.id) && !JSON.stringify(mine.json).includes('2000000'), "never another employee's advance");
    assert.ok(!('createdByName' in mine.json.data[0]), 'office details stay in the office');
    const other = await call(tX, 'GET', '/salary-advances/mine');
    assert.equal(other.status, 200); assert.equal(other.json.data.length, 0);
    const e2mine = await call(tE2, 'GET', '/salary-advances/mine');
    assert.ok(e2mine.json.data.every((a: any) => a.id !== a1.id));
  });

  await test('a salary advance is never asked for an invoice by the "Bổ sung chứng từ" reminder', async () => {
    await db.$executeRawUnsafe(`UPDATE "AccountingEntry" SET "createdAt"=NOW()-INTERVAL '10 days' WHERE "id"=$1`, a2.entryId);
    const tasks = await call(tKT, 'GET', '/accounting/tasks');
    assert.equal(tasks.status, 200, tasks.text);
    const missing = tasks.json.groups.find((g: any) => g.id === 'MISSING_DOCUMENT');
    assert.ok(!missing || !missing.items.some((i: any) => i.id === a2.entryId));
  });

  // ── the note (09/11/2026): office-only text on the money record ──
  await test('note: saved on the money record and listed for the office; never shown to the employee (app list, notifications)', async () => {
    const e4 = await mk('e4', orgA, 'USER', empRole.id);
    const tE4 = await login(e4.username);
    const nb = randomUUID();
    const r = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: nb, items: [{ userId: e4.id, amount: '300000', note: '  Ứng tiền thuốc cho mẹ  ' }] });
    assert.equal(r.status, 201, r.text);
    const row: any = (await advancesOf(orgA)).find((a) => a.batchId === nb);
    const entry: any[] = await db.$queryRawUnsafe(`SELECT "note" FROM "AccountingEntry" WHERE "id"=$1`, row.entryId);
    assert.equal(entry[0].note, 'Ứng tiền thuốc cho mẹ', 'trimmed, on the money record');
    for (const t of [tKT, tSA]) {
      const list = await call(t, 'GET', '/accounting/salary-advances');
      assert.equal(list.json.data.find((a: any) => a.id === row.id).note, 'Ứng tiền thuốc cho mẹ');
      assert.equal(list.json.data.find((a: any) => a.id === a2.id).note, '', 'an advance without a note lists an empty note');
    }
    const mine = await call(tE4, 'GET', '/salary-advances/mine');
    assert.equal(mine.status, 200); assert.equal(mine.json.data.length, 1);
    assert.ok(!('note' in mine.json.data[0]) && !JSON.stringify(mine.json).includes('thuốc'), 'the employee never sees the office note');
    const app = await call(tE4, 'GET', '/notifications/my');
    assert.ok(!JSON.stringify(app.json).includes('thuốc'), 'nor in the notification');
    assert.ok(!(await notesOf(e4.id)).some((n) => `${n.title} ${n.body}`.includes('thuốc')));
    const audit = await db.auditLog.findMany({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_CONFIRMED', resourceId: nb } });
    assert.equal(audit.length, 1); assert.ok(!String(audit[0].metadata).includes('thuốc'), 'nor in the audit log metadata');
  });

  await test('note: resending the same confirmation is accepted once; a different note or amount is refused; bad notes create nothing', async () => {
    const e5 = await mk('e5', orgA, 'USER', empRole.id);
    const nb = randomUUID();
    const body = (note: unknown, amount = '250000') => ({ batchId: nb, items: [{ userId: e5.id, amount, note }] });
    assert.equal((await call(tKT, 'POST', '/accounting/salary-advances/batch', body('Ứng giữa tháng'))).status, 201);
    const same = await call(tKT, 'POST', '/accounting/salary-advances/batch', body('Ứng giữa tháng'));
    assert.equal(same.status, 200, same.text); assert.equal(same.json.created.length, 0); assert.equal(same.json.existing.length, 1);
    const otherNote = await call(tKT, 'POST', '/accounting/salary-advances/batch', body('Ứng cuối tháng'));
    assert.equal(otherNote.status, 409, otherNote.text); assert.equal(otherNote.json.code, 'BATCH_CHANGED');
    assert.equal((await call(tKT, 'POST', '/accounting/salary-advances/batch', body('', '250000'))).status, 409, 'dropping the note on resend is a change too');
    const before = (await advancesOf(orgA)).length;
    for (const bad of ['x'.repeat(501), 123, { a: 1 }]) {
      const res = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: randomUUID(), items: [{ userId: e5.id, amount: '1000', note: bad }] });
      assert.equal(res.status, 400, `${JSON.stringify(bad).slice(0, 20)} → ${res.status} ${res.text}`);
    }
    assert.equal((await advancesOf(orgA)).length, before, 'nothing created by a refused note');
    assert.equal((await advancesOf(orgA)).filter((a) => a.userId === e5.id).length, 1, 'one advance for e5 in total');
  });

  await test('note: another organisation can neither read nor add notes to these advances', async () => {
    const xa = await mk('xa', orgB, 'ACCOUNTANT', accRole.id);
    const tXA = await login(xa.username);
    const list = await call(tXA, 'GET', '/accounting/salary-advances');
    assert.equal(list.status, 200, list.text);
    assert.ok(!JSON.stringify(list.json).includes('thuốc') && !JSON.stringify(list.json).includes('giữa tháng'));
    const into = await call(tXA, 'POST', '/accounting/salary-advances/batch', { batchId: randomUUID(), items: [{ userId: e1.id, amount: '1000', note: 'chéo tổ chức' }] });
    assert.ok(into.status === 400 || into.status === 404, `${into.status} ${into.text}`);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (salary advance; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
