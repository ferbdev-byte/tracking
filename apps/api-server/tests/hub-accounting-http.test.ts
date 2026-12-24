/**
 * Read-only hub gate: GET /api/v1/hub/accounting over real HTTP and real PostgreSQL. Off without a key, 401 on a wrong key,
 * counts of the whole organisation and nothing but { id, title, total }, never another organisation, nothing written; and
 * the totals equal what GET /accounting/tasks shows the SUPER_ADMIN, which this change must leave as it was.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/hub-accounting-http.test.ts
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
delete process.env.HUB_READ_TOKEN;
delete process.env.HUB_ORG_ID;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { countGroups } = require('../src/routes/hubAccounting');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `P1-${randomUUID().slice(0, 12)}`;
const KEY = `hub-${randomUUID()}-${randomUUID()}`;

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function hub(key?: string | null, init: { method?: string; path?: string } = {}) {
  const r = await fetch(base() + '/hub/accounting' + (init.path ?? ''), { method: init.method ?? 'GET', headers: key ? { authorization: `Bearer ${key}` } : {} });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text, cache: r.headers.get('cache-control') || '' };
}
const total = (json: any, id: string) => json.groups.find((g: any) => g.id === id)?.total;
const roleRow = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (offset: number) => new Date(Date.now() + 7 * 3600 * 1000 + offset * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `hub-${tag}` } });
  // only a fresh database holds exactly one organisation; elsewhere this case is reported as not run
  const alone = (await db.organization.count()) === 1;
  if (alone) {
    await test('No HUB_ORG_ID and exactly one organisation in the database: it is the one counted', async () => {
      process.env.HUB_READ_TOKEN = KEY;
      const r = await hub(KEY);
      assert.equal(r.status, 200);
      assert.ok(Array.isArray(r.json.groups));
      delete process.env.HUB_READ_TOKEN;
    });
  } else console.log('⏭  NOT RUN: "exactly one organisation" (this database already holds others)');

  const orgB = await db.organization.create({ data: { name: `hub-b-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Nguoi-${key}-${tag}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const acct1 = await mk('hacct1', 'ACCOUNTANT', org.id);
  const acct2 = await mk('hacct2', 'ACCOUNTANT', org.id);
  const sa = await mk('hsa', 'SUPER_ADMIN', org.id);
  const emp = await mk('hemp', 'EMPLOYEE', org.id);
  const acctB = await mk('hacctb', 'ACCOUNTANT', orgB.id);
  const tokens: Record<string, string> = {};
  for (const [key, u] of Object.entries({ acct2, sa })) {
    const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const tasks = async (who: string) => (await fetch(base() + '/accounting/tasks', { headers: { authorization: `Bearer ${tokens[who]}` } })).json();

  const PARTY = `Khach-bi-mat-${tag}`;
  // B116 e7708d4b: a "Xin chi" above 5.000.000 waits for the owner only (not in an accountant's REVIEW); keep under the limit, still a distinctive amount for the leak check.
  const entry = (over: any) => db.accountingEntry.create({ data: { id: randomUUID(), organizationId: org.id, createdBy: acct1.id, kind: 'EXPENSE', title: `Phieu-${tag}`, party: PARTY, category: 'Khác', amount: BigInt(4_987_651), date: new Date(day(0)), status: 'APPROVED', ...over } });
  await entry({ status: 'SUBMITTED', createdBy: acct1.id });
  await entry({ status: 'SUBMITTED', createdBy: acct2.id });
  await entry({ status: 'REJECTED', createdBy: acct2.id });
  await entry({ status: 'DRAFT', createdBy: acct2.id });
  const unpaid = await entry({}); // approved, nothing paid: PAYMENT
  await entry({ kind: 'PAYABLE', dueDate: new Date(day(-1)) }); // DEBT_DUE
  const mv = await db.accountingMovement.create({ data: { id: randomUUID(), entryId: unpaid.id, organizationId: org.id, createdBy: acct1.id, kind: 'PAYMENT', direction: 'OUT', amount: BigInt(1), method: 'BANK', reference: `HUB-${tag}`, date: new Date(day(0)), note: '', requestHash: randomUUID() } });
  await db.accountingAdjustment.create({ data: { id: randomUUID(), entryId: unpaid.id, organizationId: org.id, requestedBy: acct1.id, targetType: 'MOVEMENT', targetId: mv.id, reason: `Ly-do-${tag}` } });
  const period = await db.payrollPeriod.create({ data: { organizationId: org.id, name: 'Kỳ', month: 10, year: 2026, createdById: acct1.id, salaryStatus: 'PUBLISHED' } });
  const slip = await db.payrollSlip.create({ data: { organizationId: org.id, periodId: period.id, userId: emp.id, salaryStatus: 'PUBLISHED', netSalary: BigInt(6_500_000) } });
  await db.payrollAdjustment.create({ data: { organizationId: org.id, slipId: slip.id, periodId: period.id, reason: 'Bổ sung', requestedById: acct1.id, originalNetSalary: BigInt(6_500_000), deltaNetSalary: BigInt(500_000) } });
  await db.accountingEntry.create({ data: { id: randomUUID(), organizationId: orgB.id, createdBy: acctB.id, kind: 'EXPENSE', title: 'x', party: 'x', category: 'Khác', amount: BigInt(1), date: new Date(day(0)), status: 'SUBMITTED' } });

  await test('Off: no HUB_READ_TOKEN, or one shorter than 32 characters, answers 404 to every call', async () => {
    assert.equal((await hub()).status, 404);
    assert.equal((await hub(KEY)).status, 404);
    const short = 'x'.repeat(31);
    process.env.HUB_READ_TOKEN = short;
    assert.equal((await hub(short)).status, 404, 'a 31-character key does not open the gate, even when presented');
    assert.equal((await hub(short, { method: 'POST' })).status, 404);
  });

  process.env.HUB_READ_TOKEN = KEY;
  process.env.HUB_ORG_ID = org.id;

  await test('Wrong or missing key: 401, and no counts in the answer', async () => {
    for (const key of [null, 'wrong', KEY.slice(0, -1) + 'X', KEY + 'x', tokens.sa]) {
      const r = await hub(key);
      assert.equal(r.status, 401, String(key).slice(0, 8));
      assert.equal(r.json.groups, undefined);
    }
    const inQuery = await fetch(base() + `/hub/accounting?token=${KEY}`);
    assert.equal(inQuery.status, 401, 'the key is only read from the Authorization header');
    const notBearer = await fetch(base() + '/hub/accounting', { headers: { authorization: KEY } });
    assert.equal(notBearer.status, 401);
  });

  let answer: any = null;
  await test('Right key: { v, at, groups } with only id, title, total; counts are of the whole organisation; no personal group', async () => {
    const r = await hub(KEY);
    assert.equal(r.status, 200);
    assert.match(r.cache, /no-store/);
    assert.deepEqual(Object.keys(r.json).sort(), ['at', 'groups', 'v']);
    assert.equal(r.json.v, 1);
    assert.equal(new Date(r.json.at).toISOString(), r.json.at);
    assert.ok(r.json.groups.length > 0);
    for (const g of r.json.groups) {
      assert.deepEqual(Object.keys(g).sort(), ['id', 'title', 'total'], g.id);
      assert.ok(typeof g.title === 'string' && g.title.length > 0);
      assert.ok(Number.isInteger(g.total) && g.total >= 0, g.id);
    }
    assert.equal(total(r.json, 'REVIEW'), 2, 'both accountants\' submitted records: nobody\'s own is left out');
    assert.equal(total(r.json, 'ENTRY_ADJUSTMENT'), 1);
    assert.equal(total(r.json, 'PAYROLL_ADJUSTMENT_REVIEW'), 1);
    assert.equal(total(r.json, 'DEBT_DUE'), 1);
    assert.equal(total(r.json, 'PAYMENT'), 1);
    for (const id of ['RETURNED', 'DRAFT', 'PAYROLL_ADJUSTMENT_WAITING']) assert.equal(total(r.json, id), undefined, `${id} only means something to one person`);
    // amounts also as people write them (4.987.651, 4,987,651), the payslip and its adjustment too, and the employee codes (upper case)
    const amounts = [4_987_651, 6_500_000, 500_000].flatMap((n) => [String(n), n.toLocaleString('vi-VN'), n.toLocaleString('en-US')]);
    for (const secret of [PARTY, `Phieu-${tag}`, ...amounts, `Ly-do-${tag}`, `Nguoi-`, tag, tag.toUpperCase(), org.id, unpaid.id]) assert.ok(!r.text.includes(secret), `the answer must not carry "${secret}"`);
    answer = r.json;
  });

  await test('Same totals as GET /accounting/tasks shows the SUPER_ADMIN (who made none of the records)', async () => {
    const t = await tasks('sa');
    assert.ok(t.groups.length >= 5);
    for (const g of t.groups) assert.equal(total(answer, g.id), g.total, g.id);
    const shown = new Set(t.groups.map((g: any) => g.id));
    for (const g of answer.groups) if (g.total > 0) assert.ok(shown.has(g.id), `${g.id} is a group of the task list`);
  });

  await test('/accounting/tasks keeps its personal groups and its shape', async () => {
    const t = await tasks('acct2');
    assert.deepEqual(Object.keys(t).sort(), ['generatedAt', 'groups', 'role', 'total']);
    const of = (id: string) => t.groups.find((g: any) => g.id === id);
    assert.equal(of('REVIEW').total, 1, 'own submitted record is still not offered for approval');
    assert.equal(of('RETURNED').total, 1);
    assert.equal(of('DRAFT').total, 1);
    assert.deepEqual(Object.keys(of('REVIEW')).sort(), ['hint', 'id', 'items', 'owner', 'title', 'total']);
    assert.equal(of('REVIEW').items[0].party, PARTY);
  });

  await test('Organisation: HUB_ORG_ID decides; another organisation is never mixed in; unknown or ambiguous is 404', async () => {
    process.env.HUB_ORG_ID = orgB.id;
    const b = await hub(KEY);
    assert.equal(b.status, 200);
    assert.equal(total(b.json, 'REVIEW'), 1);
    assert.equal(b.json.groups.reduce((n: number, g: any) => n + g.total, 0), 1, 'nothing of the first organisation');
    process.env.HUB_ORG_ID = randomUUID();
    assert.equal((await hub(KEY)).status, 404, 'an organisation that does not exist');
    delete process.env.HUB_ORG_ID;
    assert.equal((await hub(KEY)).status, 404, 'two or more organisations, no HUB_ORG_ID and no single active website connection');
    process.env.HUB_ORG_ID = org.id;
  });

  await test('GET only, no sub-path, and nothing is written', async () => {
    const count = async () => ({
      entries: await db.accountingEntry.count(), movements: await db.accountingMovement.count(), history: await db.accountingHistory.count(),
      audit: await db.auditLog.count(), adjustments: await db.accountingAdjustment.count(), notifications: await db.notification.count(),
    });
    const before = await count();
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await hub(KEY, { method })).status, 404, method);
    assert.equal((await hub(KEY, { path: '/tasks' })).status, 404);
    assert.equal((await hub(KEY)).status, 200);
    assert.deepEqual(await count(), before);
  });

  await test('One group that fails is left out; the others still answer', async () => {
    const error = console.error;
    const logged: string[] = [];
    console.error = (...args: any[]) => { logged.push(args.join(' ')); };
    try {
      const groups = await countGroups([
        ['REVIEW', 'Chờ duyệt', '', Promise.resolve({ total: 4, items: [{ party: PARTY }] })],
        ['PAYMENT', 'x', '', Promise.reject(Object.assign(new Error(`row of ${PARTY}`), { code: 'P2010' }))],
        ['PAPER_EXPIRING', 'x', '', Promise.resolve(null)],
        ['DRAFT', 'x', '', Promise.resolve({ total: 9, items: [] })],
        ['DEBT_DUE', 'Công nợ', '', Promise.resolve({ total: 0, items: [] })],
      ]);
      assert.deepEqual(groups, [{ id: 'REVIEW', title: 'Chờ duyệt', total: 4 }, { id: 'DEBT_DUE', title: 'Công nợ', total: 0 }]);
      assert.equal(logged.length, 1);
      assert.ok(logged[0].includes('PAYMENT') && logged[0].includes('P2010') && !logged[0].includes(PARTY), 'the log names the group and the code, not the message');
    } finally { console.error = error; }
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (hub accounting HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
