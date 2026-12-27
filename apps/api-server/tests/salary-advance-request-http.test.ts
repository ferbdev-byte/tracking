/**
 * B259 (B258 found it, D1 and D2): the employee asks for a salary advance on the phone, end to end on the real Express app and
 * real PostgreSQL. The app's calls (apps/mobile/src/api/salaryAdvance.ts): GET /salary-advances/mine/limit → { max } and
 * POST /salary-advances/mine/requests { id, amount } → { id, amount }. An ask records no money: the accountant confirms the
 * advance from Cần làm as usual (the ask becomes DONE in the same step) or presses Không duyệt.
 * The limit is the owner's number (per person per month); until the owner sets it the phone cannot ask.
 * Right person, wrong person (403), another company (404 or nothing leaks), double send, sends at the same moment.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/salary-advance-request-http.test.ts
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
const PASSWORD = `XU-${randomUUID().slice(0, 12)}`;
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
  return { status: r.status, json, text, headers: r.headers };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
// what the phone calls (apps/mobile/src/api/salaryAdvance.ts)
const limitOf = (token: string) => call(token, 'GET', '/salary-advances/mine/limit');
const ask = (token: string, id: string, amount: number, extra: Record<string, unknown> = {}) => call(token, 'POST', '/salary-advances/mine/requests', { id, amount: String(amount), ...extra });
const asksOf = (org: string) => db.$queryRawUnsafe(`SELECT "id","userId","amount"::text AS amount,"status","decidedBy","advanceId" FROM "SalaryAdvanceRequest" WHERE "organizationId"=$1 ORDER BY "createdAt","id"`, org) as Promise<any[]>;
const advancesOf = (org: string) => db.$queryRawUnsafe(`SELECT "id","userId","amount"::text AS amount,"status" FROM "SalaryAdvance" WHERE "organizationId"=$1 ORDER BY "createdAt","id"`, org) as Promise<any[]>;
const askGroup = async (token: string) => {
  const r = await call(token, 'GET', '/accounting/tasks');
  assert.equal(r.status, 200, r.text);
  return (r.json.groups as any[]).find((g) => g.id === 'SALARY_ADVANCE_REQUEST') ?? { total: 0, items: [] };
};
const confirm = (token: string, items: unknown[], batchId = randomUUID()) => call(token, 'POST', '/accounting/salary-advances/batch', { batchId, items });

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const empRole = await systemRole('EMPLOYEE');
  const accRole = await systemRole('ACCOUNTANT');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `xu-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `xu-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Nhân viên ${key.toUpperCase()}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  const u = {
    kt: await mk('kt', orgA, 'ACCOUNTANT', accRole.id), kt2: await mk('kt2', orgA, 'ACCOUNTANT', accRole.id), sa: await mk('sa', orgA, 'SUPER_ADMIN', null),
    it: await mk('it', orgA, 'IT', itRole.id), e1: await mk('e1', orgA, 'USER', empRole.id), e2: await mk('e2', orgA, 'USER', empRole.id),
    e3: await mk('e3', orgA, 'USER', empRole.id), e4: await mk('e4', orgA, 'USER', empRole.id),
    x: await mk('x', orgB, 'USER', empRole.id), ktB: await mk('ktb', orgB, 'ACCOUNTANT', accRole.id), saB: await mk('sab', orgB, 'SUPER_ADMIN', null),
  };
  const t = Object.fromEntries(await Promise.all(Object.entries(u).map(async ([k, v]) => [k, await login(v.username)]))) as Record<keyof typeof u, string>;

  await test('no limit set yet: the phone is told it cannot ask (409 ADVANCE_LIMIT_NOT_SET) and a send stores nothing', async () => {
    const l = await limitOf(t.e1);
    assert.equal(l.status, 409, l.text);
    assert.equal(l.json.code, 'ADVANCE_LIMIT_NOT_SET');
    const a = await ask(t.e1, randomUUID(), 500000);
    assert.equal(a.status, 409, a.text);
    assert.equal(a.json.code, 'ADVANCE_LIMIT_NOT_SET');
    assert.equal((await asksOf(orgA)).length, 0);
  });

  await test('only the owner sets the monthly limit: the accountant, IT and an employee cannot (403); bad numbers 400; one audit line', async () => {
    for (const who of [t.kt, t.it, t.e1]) assert.equal((await call(who, 'PUT', '/accounting/salary-advances/request-limit', { amount: '2000000' })).status, 403);
    for (const amount of ['0', '-1', 'abc', '1500.5', '']) assert.equal((await call(t.sa, 'PUT', '/accounting/salary-advances/request-limit', { amount })).status, 400, amount);
    const r = await call(t.sa, 'PUT', '/accounting/salary-advances/request-limit', { amount: '2.000.000' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.amount, '2000000');
    const seen = await call(t.kt, 'GET', '/accounting/salary-advances/request-limit');
    assert.equal(seen.status, 200, seen.text);
    assert.equal(seen.json.amount, '2000000');
    assert.equal((await call(t.ktB, 'GET', '/accounting/salary-advances/request-limit')).json.amount, null, 'the limit is per company');
    const audit = await db.auditLog.findMany({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_REQUEST_LIMIT' } });
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actorUserId, u.sa.id);
  });

  await test('the phone reads what is left this month: all 2.000.000 at first, private and not cached', async () => {
    const l = await limitOf(t.e1);
    assert.equal(l.status, 200, l.text);
    assert.equal(l.json.max, '2000000');
    assert.match(String(l.headers.get('cache-control')), /no-store/);
  });

  const id1 = randomUUID();
  await test('asking: 201 { id, amount }; what is left goes down; above it is 422 with the new max; no money is recorded', async () => {
    const a = await ask(t.e1, id1, 500000);
    assert.equal(a.status, 201, a.text);
    assert.deepEqual([a.json.id, a.json.amount], [id1, '500000']);
    assert.equal((await limitOf(t.e1)).json.max, '1500000');
    const over = await ask(t.e1, randomUUID(), 2000000);
    assert.equal(over.status, 422, over.text);
    assert.equal(over.json.code, 'OVER_ADVANCE_LIMIT');
    assert.equal(over.json.max, '1500000');
    assert.equal((await ask(t.e1, randomUUID(), 1000000)).status, 201);
    assert.equal((await limitOf(t.e1)).json.max, '500000');
    const rows = await asksOf(orgA);
    assert.deepEqual(rows.map((r) => [r.userId, r.amount, r.status]), [[u.e1.id, '500000', 'WAITING'], [u.e1.id, '1000000', 'WAITING']]);
    assert.equal((await advancesOf(orgA)).length, 0, 'an ask is not an advance');
    assert.equal(await db.accountingEntry.count({ where: { organizationId: orgA } }), 0, 'an ask records no money');
  });

  await test('bad sends are 400 and store nothing: no id, a made-up id, zero, decimals, text', async () => {
    const before = (await asksOf(orgA)).length;
    for (const body of [{ amount: '500000' }, { id: 'abc', amount: '500000' }, { id: randomUUID(), amount: '0' }, { id: randomUUID(), amount: '1500.5' }, { id: randomUUID(), amount: 'nhiều' }]) {
      const r = await call(t.e1, 'POST', '/salary-advances/mine/requests', body);
      assert.equal(r.status, 400, `${JSON.stringify(body)} → ${r.status} ${r.text}`);
    }
    assert.equal((await asksOf(orgA)).length, before);
  });

  const idA = randomUUID(), idB = randomUUID();
  await test('D2: the same ask sent twice in a row, then twice at the same moment, is kept once and answers the first one', async () => {
    assert.equal((await ask(t.e2, idA, 1000000)).status, 201);
    const again = await ask(t.e2, idA, 1000000);
    assert.equal(again.status, 200, again.text);
    assert.deepEqual([again.json.id, again.json.amount], [idA, '1000000']);
    const changed = await ask(t.e2, idA, 2000000);
    assert.equal(changed.status, 200, changed.text);
    assert.equal(changed.json.amount, '1000000', 'the first amount is kept');
    const both = await Promise.all([ask(t.e2, idB, 500000), ask(t.e2, idB, 500000)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 201], JSON.stringify(both.map((r) => r.json)));
    const mine = (await asksOf(orgA)).filter((r) => r.userId === u.e2.id);
    assert.deepEqual(mine.map((r) => [r.id, r.amount]).sort(), [[idA, '1000000'], [idB, '500000']].sort());
    assert.equal((await limitOf(t.e2)).json.max, '500000');
  });

  await test('three asks at the same moment cannot pass the limit together: 2.000.000 left, three of 1.000.000 → two kept, one 422', async () => {
    const r = await Promise.all([1, 2, 3].map(() => ask(t.e3, randomUUID(), 1000000)));
    assert.deepEqual(r.map((x) => x.status).sort(), [201, 201, 422], JSON.stringify(r.map((x) => x.json)));
    const mine = (await asksOf(orgA)).filter((x) => x.userId === u.e3.id);
    assert.equal(mine.length, 2);
    assert.equal((await limitOf(t.e3)).json.max, '0');
  });

  await test('an employee asks only for themselves; an id someone else used answers 409 without their data', async () => {
    const own = await ask(t.e4, randomUUID(), 500000, { userId: u.e1.id, organizationId: orgB });
    assert.equal(own.status, 201, own.text);
    const row = (await asksOf(orgA)).find((r) => r.id === own.json.id);
    assert.equal(row.userId, u.e4.id);
    assert.equal((await call(t.saB, 'PUT', '/accounting/salary-advances/request-limit', { amount: '1000000' })).status, 200);
    for (const [who, label] of [[t.e2, 'same company'], [t.x, 'another company']] as const) {
      const r = await ask(who, id1, 500000);
      assert.equal(r.status, 409, `${label}: ${r.text}`);
      assert.equal(r.json.code, 'REQUEST_ID_TAKEN');
      assert.ok(!('amount' in r.json) && !('id' in r.json), `${label}: ${r.text}`);
    }
    assert.equal((await asksOf(orgB)).length, 0);
    assert.deepEqual((await asksOf(orgA)).filter((r) => r.id === id1).map((r) => [r.userId, r.amount]), [[u.e1.id, '500000']]);
  });

  await test('Cần làm: the accountant and the owner see the waiting asks of their own company; employees and IT get 403', async () => {
    const waiting = (await asksOf(orgA)).filter((r) => r.status === 'WAITING');
    for (const who of [t.kt, t.sa]) {
      const g = await askGroup(who);
      assert.equal(g.total, waiting.length);
      assert.deepEqual(g.items.map((i: any) => i.id), waiting.slice(0, 5).map((r) => r.id), 'oldest first, five shown like every group');
      const one = g.items.find((i: any) => i.id === id1);
      assert.deepEqual([one.party, one.amount, one.action.target.type, one.action.target.id], ['Nhân viên E1', '500000', 'SALARY_ADVANCE_REQUEST', id1]);
    }
    const list = await call(t.kt, 'GET', '/accounting/salary-advances/requests');
    assert.equal(list.status, 200, list.text);
    assert.deepEqual(list.json.data.map((r: any) => r.id).sort(), waiting.map((r) => r.id).sort());
    assert.equal(list.json.data.find((r: any) => r.id === id1).employeeName, 'Nhân viên E1');
    assert.equal((await askGroup(t.ktB)).total, 0, 'another company sees none of them');
    for (const who of [t.e1, t.it]) assert.equal((await call(who, 'GET', '/accounting/salary-advances/requests')).status, 403);
  });

  const batch = randomUUID();
  await test('Ghi ứng from an ask: the advance is confirmed as usual, the ask is DONE in the same step and leaves Cần làm; sent again, nothing new', async () => {
    const r = await confirm(t.kt, [{ userId: u.e2.id, amount: '1000000', requestId: idA }], batch);
    assert.equal(r.status, 201, r.text);
    const adv = (await advancesOf(orgA)).filter((a) => a.userId === u.e2.id);
    assert.deepEqual(adv.map((a) => [a.amount, a.status]), [['1000000', 'WAITING_TRANSFER']]);
    const done = (await asksOf(orgA)).find((x) => x.id === idA);
    assert.deepEqual([done.status, done.advanceId, done.decidedBy], ['DONE', adv[0].id, u.kt.id]);
    assert.ok(!(await askGroup(t.kt)).items.some((i: any) => i.id === idA));
    // the advance now counts instead of the ask: 2.000.000 - 1.000.000 advanced - 500.000 still asked
    assert.equal((await limitOf(t.e2)).json.max, '500000');
    const again = await confirm(t.kt, [{ userId: u.e2.id, amount: '1000000', requestId: idA }], batch);
    assert.equal(again.status, 200, again.text);
    assert.equal((await advancesOf(orgA)).filter((a) => a.userId === u.e2.id).length, 1);
  });

  await test('two accountants press Ghi ứng on the same ask at the same moment: one advance, the other 409; later presses 409 too', async () => {
    const ask3 = (await asksOf(orgA)).find((x) => x.userId === u.e3.id && x.status === 'WAITING');
    const item = [{ userId: u.e3.id, amount: '1000000', requestId: ask3.id }];
    const r = await Promise.all([confirm(t.kt, item), confirm(t.kt2, item)]);
    assert.deepEqual(r.map((x) => x.status).sort(), [201, 409], JSON.stringify(r.map((x) => x.json)));
    assert.equal(r.find((x) => x.status === 409)!.json.code, 'REQUEST_HANDLED');
    assert.equal((await advancesOf(orgA)).filter((a) => a.userId === u.e3.id).length, 1);
    assert.equal((await confirm(t.kt, item)).status, 409);
    assert.equal((await advancesOf(orgA)).filter((a) => a.userId === u.e3.id).length, 1);
  });

  await test('an ask cannot be tied to another person or company (404) and then nothing is created', async () => {
    const ask3 = (await asksOf(orgA)).find((x) => x.userId === u.e3.id && x.status === 'WAITING');
    const before = (await advancesOf(orgA)).length;
    assert.equal((await confirm(t.kt, [{ userId: u.e1.id, amount: '1000000', requestId: ask3.id }])).status, 404);
    assert.equal((await confirm(t.ktB, [{ userId: u.x.id, amount: '1000000', requestId: ask3.id }])).status, 404);
    assert.equal((await confirm(t.kt, [{ userId: u.e1.id, amount: '1000000', requestId: 'abc' }])).status, 400);
    assert.equal((await advancesOf(orgA)).length, before);
    assert.equal((await advancesOf(orgB)).length, 0);
    assert.equal((await asksOf(orgA)).find((x) => x.id === ask3.id).status, 'WAITING');
  });

  await test('Không duyệt: the ask is refused, the employee is told in the app once, pressing again changes nothing; 404 and 403 for others', async () => {
    const ask3 = (await asksOf(orgA)).find((x) => x.userId === u.e3.id && x.status === 'WAITING');
    assert.equal((await call(t.ktB, 'POST', `/accounting/salary-advances/requests/${ask3.id}/refuse`)).status, 404);
    assert.equal((await call(t.e3, 'POST', `/accounting/salary-advances/requests/${ask3.id}/refuse`)).status, 403);
    const r = await call(t.kt, 'POST', `/accounting/salary-advances/requests/${ask3.id}/refuse`);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.already, false);
    const row = (await asksOf(orgA)).find((x) => x.id === ask3.id);
    assert.deepEqual([row.status, row.decidedBy, row.advanceId], ['REFUSED', u.kt.id, null]);
    const again = await call(t.kt2, 'POST', `/accounting/salary-advances/requests/${ask3.id}/refuse`);
    assert.equal(again.status, 200, again.text);
    assert.equal(again.json.already, true);
    const told = await db.notification.findMany({ where: { userId: u.e3.id, resourceId: ask3.id } });
    assert.equal(told.length, 1);
    assert.equal(told[0].body, 'Kế toán chưa duyệt khoản xin ứng 1.000.000 đ của bạn. Hỏi kế toán nếu cần.');
    assert.equal((await call(t.kt, 'POST', `/accounting/salary-advances/requests/${idA}/refuse`)).status, 409, 'an ask already recorded as an advance');
    assert.ok(!(await askGroup(t.kt)).items.some((i: any) => i.id === ask3.id));
    // the refused ask no longer counts: 2.000.000 - 1.000.000 advanced
    assert.equal((await limitOf(t.e3)).json.max, '1000000');
    assert.equal(await db.auditLog.count({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_REQUEST_REFUSED' } }), 1);
  });

  await test('what is left counts every advance of the month, also one the accountant confirmed with no ask', async () => {
    assert.equal((await limitOf(t.e4)).json.max, '1500000');
    assert.equal((await confirm(t.kt, [{ userId: u.e4.id, amount: '1200000' }])).status, 201);
    assert.equal((await limitOf(t.e4)).json.max, '300000');
    assert.equal((await ask(t.e4, randomUUID(), 500000)).status, 422);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (xin ứng lương trên app; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
