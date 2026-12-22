/**
 * Làm lại Kế toán, đợt 3 — "Ghép chắc chắn". Real Express app, real login/JWT/roles, real PostgreSQL.
 * Proves: only one-to-one pairs (same direction, amount, company account; ≤1 day apart, or ≤3 with the same bank reference)
 * are listed; listing writes nothing; nothing is matched without the person's confirmation; matching goes through the existing
 * match (history, bank history, basis note); a second press, two presses at once and another organisation never match twice
 * or across organisations; IT/EMPLOYEE are refused; personal lines and ambiguous amounts are never offered.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/bank-sure-match-http.test.ts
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
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `SM-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function api(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + '/accounting' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600 * 1000 + o * 86400000).toISOString().slice(0, 10);
const sha = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `sm-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `smb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    acct: await mk('acct', 'ACCOUNTANT', org.id), sa: await mk('sa', 'SUPER_ADMIN', org.id), it: await mk('it', 'IT', org.id),
    emp: await mk('emp', 'EMPLOYEE', org.id), acctB: await mk('acctb', 'ACCOUNTANT', orgB.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 8 }, () => api('acct', 'GET', '/accounts')));

  // only SUPER_ADMIN decides that an account counts in the company books (bookTreatment COMPANY)
  const created = await api('sa', 'POST', '/accounts', { name: 'ACB doanh nghiệp', bankName: 'ACB', accountLast4: '5678', bookTreatment: 'COMPANY' });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const account = created.json.data.id as string;

  /** An expense recorded and paid by bank transfer through the normal steps (create → post → payment). */
  const paidByBank = async (title: string, amount: string, date: string, reference: string) => {
    const id = randomUUID();
    const c = await api('acct', 'POST', '/entries', { id, kind: 'EXPENSE', title, party: '', noParty: true, category: '', workplace: '', amount, date, dueDate: '', note: '', missingDocumentReason: 'Thử nghiệm ghép chắc chắn' });
    assert.ok([200, 201].includes(c.status), `create ${title}: ${c.status} ${JSON.stringify(c.json)}`);
    let v = (await api('acct', 'GET', `/entries/${id}`)).json.entry.version;
    const p = await api('acct', 'POST', `/entries/${id}/transition`, { action: 'POST', version: v, note: '' });
    assert.ok([200, 201].includes(p.status), `post ${title}: ${p.status} ${JSON.stringify(p.json)}`);
    v = (await api('acct', 'GET', `/entries/${id}`)).json.entry.version;
    const pay = await api('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: v, amount, date, method: 'BANK', reference, note: '', bankBalanceAfter: '', accountId: account });
    assert.ok([200, 201].includes(pay.status), `pay ${title}: ${pay.status} ${JSON.stringify(pay.json)}`);
    const m = await db.accountingMovement.findFirst({ where: { entryId: id, organizationId: org.id } });
    return { entryId: id, movementId: m.id as string };
  };

  // recorded payments
  const fuel = await paidByBank('Đổ dầu', '1250000', day(-3), 'PC-FUEL');                // line 1 day later, other reference → sure (≤1 day)
  // B116 e7708d4b: accountant entries above 5.000.000 need owner approval; keep under the limit here (statement line below matches).
  const iron = await paidByBank('Mua sắt', '4800000', day(-5), 'FT26VCB777');           // line 3 days later, same bank reference → sure
  const late = await paidByBank('Thuê xe', '3300000', day(-6), 'PC-LATE');              // line 2 days later, no reference → not sure
  const twinA = await paidByBank('Sửa máy A', '700000', day(-4), 'PC-TWIN-A');          // two payments of the same amount → ambiguous
  const twinB = await paidByBank('Sửa máy B', '700000', day(-4), 'PC-TWIN-B');
  const mine = await paidByBank('Khoản riêng thử', '450000', day(-4), 'PC-MINE');        // its line is labelled personal → never offered

  const rows = [
    { date: day(-2), reference: 'S-FUEL', direction: 'OUT', amount: '1250000', description: 'Thanh toán dầu' },
    { date: day(-2), reference: 'FT26VCB777', direction: 'OUT', amount: '4800000', description: 'Mua sắt FT26VCB777' },
    { date: day(-4), reference: 'S-LATE', direction: 'OUT', amount: '3300000', description: 'Thuê xe' },
    { date: day(-4), reference: 'S-TWIN', direction: 'OUT', amount: '700000', description: 'Sửa máy' },
    { date: day(-4), reference: 'S-MINE', direction: 'OUT', amount: '450000', description: 'Chuyển cá nhân' },
  ];
  const imp = await api('sa', 'POST', '/bank/import', { accountId: account, rows, fileHash: sha() });
  assert.ok([200, 201].includes(imp.status), `import: ${imp.status} ${JSON.stringify(imp.json)}`);
  const lineId = async (reference: string) => ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${reference}`) as any[])[0].id as string;
  const lines = { fuel: await lineId('S-FUEL'), iron: await lineId('FT26VCB777'), late: await lineId('S-LATE'), twin: await lineId('S-TWIN'), mine: await lineId('S-MINE') };
  // a personal label next to a company payment of the same amount needs a written reason (existing rule)
  const cls = await api('sa', 'POST', '/bank/classify', { ids: [lines.mine], classification: 'PERSONAL', confirmPersonal: true, note: 'Chuyển khoản cá nhân, không phải khoản của công ty' });
  assert.equal(cls.status, 200, `classify personal: ${JSON.stringify(cls.json)}`);
  const matchedTo = async (id: string) => (((await db.$queryRaw`SELECT "movementId" FROM "AccountingBankTransaction" WHERE "id"=${id}`) as any[])[0].movementId as string | null);

  await test('Access: unauthenticated 401; IT, EMPLOYEE and the accountant 403 on both calls (matching is the SUPER_ADMIN\u2019s, 06/11/2026); nothing matched', async () => {
    for (const [m, b] of [['GET', undefined], ['POST', { confirm: true, pairs: [{ lineId: lines.fuel, movementId: fuel.movementId }] }]] as const) {
      assert.equal((await api(null, m, '/bank/sure-matches', b)).status, 401);
      for (const who of ['it', 'emp', 'acct']) assert.equal((await api(who, m, '/bank/sure-matches', b)).status, 403, `${who} ${m}`);
    }
    assert.equal(await matchedTo(lines.fuel), null);
  });

  let listed: any[] = [];
  await test('Only one-to-one pairs are offered: ≤1 day, or ≤3 days with the same bank reference; ambiguous, late and personal lines are not', async () => {
    const r = await api('sa', 'GET', '/bank/sure-matches');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    listed = r.json.data;
    const byLine = new Map(listed.map((p: any) => [p.lineId, p]));
    assert.equal(byLine.get(lines.fuel)?.movementId, fuel.movementId);
    assert.equal(byLine.get(lines.iron)?.movementId, iron.movementId);
    assert.equal(byLine.get(lines.iron)?.sameReference, true);
    assert.ok(!byLine.has(lines.late), 'two days apart without the same reference is not sure');
    assert.ok(!byLine.has(lines.twin), 'two payments of the same amount: ambiguous, never offered');
    assert.ok(!byLine.has(lines.mine), 'a personal line is never matched to company records');
    assert.ok(![twinA.movementId, twinB.movementId, late.movementId, mine.movementId].some((m) => listed.some((p: any) => p.movementId === m)));
    assert.equal(await matchedTo(lines.fuel), null, 'listing matches nothing');
  });

  await test('Nothing is matched without the confirmation', async () => {
    const r = await api('sa', 'POST', '/bank/sure-matches', { pairs: listed.map((p) => ({ lineId: p.lineId, movementId: p.movementId })) });
    assert.equal(r.status, 400);
    assert.equal(await matchedTo(lines.fuel), null);
  });

  await test('Another organisation sees none of the pairs and cannot match them', async () => {
    assert.deepEqual((await api('saB', 'GET', '/bank/sure-matches')).json.data, []);
    const r = await api('saB', 'POST', '/bank/sure-matches', { confirm: true, pairs: [{ lineId: lines.fuel, movementId: fuel.movementId }] });
    assert.equal(r.status, 200);
    assert.equal(r.json.matched, 0);
    assert.equal(r.json.skipped[0].reason, 'NOT_SURE_ANY_MORE');
    assert.equal(await matchedTo(lines.fuel), null);
  });

  await test('Two presses at the same time: each pair is matched exactly once', async () => {
    const body = { confirm: true, pairs: listed.map((p) => ({ lineId: p.lineId, movementId: p.movementId })) };
    const [a, b] = await Promise.all([api('sa', 'POST', '/bank/sure-matches', body), api('sa', 'POST', '/bank/sure-matches', body)]);
    assert.equal(a.status, 200, JSON.stringify(a.json));
    assert.equal(b.status, 200, JSON.stringify(b.json));
    assert.equal(a.json.matched + b.json.matched, listed.length, 'together they matched every pair once');
    assert.equal(await matchedTo(lines.fuel), fuel.movementId);
    assert.equal(await matchedTo(lines.iron), iron.movementId);
    assert.equal(await matchedTo(lines.late), null);
    assert.equal(await matchedTo(lines.twin), null);
    const per = (await db.$queryRaw`SELECT "movementId", COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "movementId" IS NOT NULL GROUP BY "movementId"`) as any[];
    assert.ok(per.every((x) => x.n === 1), 'no payment is matched to two lines');
  });

  await test('A second press later matches nothing more and says why', async () => {
    const r = await api('sa', 'POST', '/bank/sure-matches', { confirm: true, pairs: [{ lineId: lines.fuel, movementId: fuel.movementId }] });
    assert.equal(r.status, 200);
    assert.equal(r.json.matched, 0);
    assert.equal(r.json.skipped[0].reason, 'ALREADY_MATCHED');
  });

  await test('The match leaves the same trail as a manual one, with the reasons as its basis', async () => {
    const bankHistory = (await db.$queryRaw`SELECT "action","detail" FROM "AccountingBankHistory" WHERE "transactionId"=${lines.iron} AND "action"='MATCH'`) as any[];
    assert.equal(bankHistory.length, 1);
    assert.match(bankHistory[0].detail.note, /^Ghép chắc chắn: .*cùng mã tham chiếu, ngày cách 3 ngày/);
    const recordHistory = (await db.$queryRaw`SELECT "action" FROM "AccountingHistory" WHERE "entryId"=${iron.entryId} AND "action"='BANK_MATCH'`) as any[];
    assert.equal(recordHistory.length, 1);
    assert.deepEqual((await api('sa', 'GET', '/bank/sure-matches')).json.data, [], 'nothing left to offer');
  });
}

main()
  .catch((error) => { console.error(error); results.push(['main', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
