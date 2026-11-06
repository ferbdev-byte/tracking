/**
 * Gate 1 of spec 34: the ONE money-figure source (S1–S11) at GET /bank-integration/metrics. Read-only.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL. Numbers follow the worked examples of spec 34 / drawing row 10.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55437/p0test npx tsx tests/accounting-metrics-http.test.ts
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
const PASSWORD = `MT-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null, text = '';
  try { text = await r.text(); json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const orgs: Record<string, any> = {};
  const mkUser = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(res.status, 200, `login ${key}`);
    tokens[key] = (await res.json()).token;
    return u;
  };
  orgs.a = await db.organization.create({ data: { name: `mt-${tag}` } });
  orgs.p = await db.organization.create({ data: { name: `mtp-${tag}` } });
  await mkUser('sa', 'SUPER_ADMIN', orgs.a.id); await mkUser('acct', 'ACCOUNTANT', orgs.a.id);
  await mkUser('it', 'IT', orgs.a.id); await mkUser('emp', 'EMPLOYEE', orgs.a.id);
  await mkUser('saP', 'SUPER_ADMIN', orgs.p.id); await mkUser('acctP', 'ACCOUNTANT', orgs.p.id);

  const api = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
  const metrics = async (who = 'sa', q = '') => { const r = await call(who, 'GET', `/bank-integration/metrics${q}`); assert.equal(r.status, 200, r.text); return r.json; };
  const count = async (table: string, org: string) => Number(((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "${table}" WHERE "organizationId"=$1`, org)) as any)[0].n);
  const ledgerCount = async (org: string) => ({
    entries: await count('AccountingEntry', org),
    movements: await count('AccountingMovement', org),
    settlements: await count('AccountingSettlement', org),
    lines: await count('AccountingBankTransaction', org),
  });
  let n = 0;
  const importLine = async (who: string, org: string, accountId: string, d: string, direction: 'IN' | 'OUT', amount: string, balanceAfter?: string) => {
    const reference = `MT-${tag}-${++n}`;
    const r = await api(who, 'POST', '/bank/import', { accountId, rows: [{ date: d, reference, direction, amount, description: `Nội dung ${reference}`, ...(balanceAfter ? { balanceAfter } : {}) }] });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org} AND "reference"=${reference}`) as any)[0].id as string;
  };
  const classify = async (who: string, id: string, c: string) => { const r = await api(who, 'POST', '/bank/classify', { ids: [id], classification: c }); assert.equal(r.status, 200, r.text); };

  await test('Access: 401 without login, 403 for IT and EMPLOYEE; with no accounting account nothing is invented', async () => {
    assert.equal((await call(null, 'GET', '/bank-integration/metrics')).status, 401);
    for (const who of ['it', 'emp']) assert.equal((await call(who, 'GET', '/bank-integration/metrics')).status, 403);
    const m = await metrics();
    assert.equal(m.hasCompanyAccount, false);
    assert.equal(m.s4.amount, null); assert.equal(m.s4.blockers[0].code, 'NO_COMPANY_ACCOUNT');
    assert.equal(m.s2.amount, null); assert.equal(m.s7.amount, null);
    // owner decision 06/11/2026: the money figures are the SUPER_ADMIN's; the accountant is refused, not shown a partial page
    const a = await call('acct', 'GET', '/bank-integration/metrics');
    assert.equal(a.status, 403); assert.equal(a.json.code, 'OWNER_ONLY');
    assert.equal((await call('acctP', 'GET', '/bank-integration/metrics')).status, 403);
  });

  // Company-owned account, conversion day D = 10 days ago, 20.000.000 at D (spec 34 drawing numbers).
  const D = day(-10);
  const acc = (await api('sa', 'POST', '/accounts', { name: 'ACB kế toán MT', bankName: 'ACB', accountLast4: '5678', confirmDistinct: true, holderType: 'COMPANY', bookTreatment: 'COMPANY', openingBalance: '20000000', openingDate: D })).json.data.id as string;
  const funder = (await api('sa', 'POST', '/accounts', { name: 'ACB người cấp MT', bankName: 'ACB', accountLast4: '1234', confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'FUNDING_SOURCE' })).json.data?.id;
  const ids: Record<string, string> = {};

  await test('Unexplained lines block S4 with the reason; the last fully explained day is still shown; nothing is guessed', async () => {
    ids.purchase = await importLine('sa', orgs.a.id, acc, day(-9), 'OUT', '3000000', '17000000'); await classify('sa', ids.purchase, 'PURCHASE');
    ids.advance = await importLine('sa', orgs.a.id, acc, day(-8), 'OUT', '4000000', '13000000'); await classify('sa', ids.advance, 'ADVANCE');
    ids.debt = await importLine('sa', orgs.a.id, acc, day(-8), 'OUT', '6000000', '7000000'); await classify('sa', ids.debt, 'EXPENSE');
    ids.funding = await importLine('sa', orgs.a.id, acc, day(-7), 'IN', '50000000', '57000000'); await classify('sa', ids.funding, 'FUNDING');
    ids.back = await importLine('sa', orgs.a.id, acc, day(-7), 'IN', '1000000', '58000000'); // left unclassified
    ids.power = await importLine('sa', orgs.a.id, acc, day(-7), 'OUT', '1850000', '56150000'); await classify('sa', ids.power, 'EXPENSE');
    const m = await metrics();
    assert.equal(m.hasCompanyAccount, true);
    assert.ok(funder === undefined || m.funders.some((f: any) => f.last4 === '1234'), 'the funder account is named for the flow diagram');
    assert.equal(m.s1.amount, '50000000');
    assert.equal(m.s2.amount, '14850000', 'every money-out line is explained');
    assert.equal(m.s3.amount, null); assert.equal(m.s3.blockers[0].count, 1);
    assert.equal(m.s4.amount, null);
    const b = m.s4.blockers.find((x: any) => x.code === 'LINES_UNEXPLAINED'); assert.ok(b, JSON.stringify(m.s4.blockers));
    assert.equal(b.count, 1); assert.equal(b.firstDate, day(-7));
    assert.equal(m.s4.certainThrough, day(-8)); assert.equal(m.s4.certainAmount, '7000000', '20 − 3 − 4 − 6 at the end of the last explained day');
    assert.equal(m.s5.amount, '56150000', 'the bank balance is the last statement line');
    assert.equal(m.s7.amount, null); assert.match(m.s7.reason, /Chưa (so được|đủ dữ liệu)/);
    assert.equal(m.balanceCheck.state, 'INSUFFICIENT', 'Đợt 1: never "Khớp" while company money is unknown');
    assert.equal(m.s11.amount, null);
  });

  await test('Once explained: S4 = company at D + S1 + S3 − S2; S6 = 0 for a company-owned account; S7 = S5 − (S4 + S6) = 0; history per day', async () => {
    await classify('sa', ids.back, 'REVENUE');
    const m = await metrics();
    assert.equal(m.s3.amount, '1000000');
    assert.equal(m.s4.amount, '56150000', '20 + 50 + 1 − 14,85');
    assert.equal(m.s6.amount, '0'); assert.equal(m.s7.amount, '0'); assert.equal(m.s11.amount, '56150000');
    const h = m.accounts[0].history;
    assert.equal(h[0].date, day(-7)); assert.equal(h[0].lines, 3); assert.equal(h[0].bankBalance, '56150000'); assert.equal(h[0].company, '56150000'); assert.equal(h[0].difference, '0');
    assert.equal(h[h.length - 1].date, day(-9)); assert.equal(h[h.length - 1].company, '17000000');
    const groups = Object.fromEntries(m.s2.groups.map((g: any) => [g.key, g.out]));
    assert.deepEqual(groups, { PURCHASE: '3000000', EXPENSE: '7850000', ADVANCE: '4000000' });
  });

  await test('Settling an advance with receipts moves no money: S2 and S4 stay, S8 grows, S9 shrinks', async () => {
    const before = await metrics();
    const party = await api('acct', 'POST', '/parties', { name: `Nguyễn Văn A ${tag}`, kind: 'EMPLOYEE' });
    const partyId = party.json?.data?.id ?? party.json?.id;
    const e = await api('sa', 'POST', `/bank/${ids.advance}/create-entry`, { id: randomUUID(), partyId });
    assert.equal(e.status, 201, e.text);
    const mid = await metrics();
    assert.equal(mid.s9.amount, '4000000'); assert.equal(mid.s9.people.length, 1);
    const ver = ((await db.$queryRaw`SELECT "version" FROM "AccountingEntry" WHERE "id"=${e.json.entryId}`) as any)[0].version;
    const lines = (await ledgerCount(orgs.a.id)).movements;
    const s = await api('acct', 'POST', `/entries/${e.json.entryId}/settlements`, { id: randomUUID(), version: ver, kind: 'EXPENSE', amount: '3000000', date: day(0), note: 'Quyết toán', missingDocumentReason: 'Chờ hóa đơn' });
    assert.equal(s.status, 200, s.text);
    assert.equal((await ledgerCount(orgs.a.id)).movements, lines, 'settlement creates no money movement');
    const after = await metrics();
    assert.equal(after.s2.amount, before.s2.amount, 'money paid out did not change');
    assert.equal(after.s4.amount, before.s4.amount, 'company money held did not change');
    assert.equal(BigInt(after.s8.amount) - BigInt(before.s8.amount), BigInt(3000000), 'final expense grows by the settled amount');
    assert.equal(after.s9.amount, '1000000', '4 paid − 3 settled');
  });

  await test('A missing statement line shows as a non-zero difference and a broken balance chain', async () => {
    const fee = await importLine('sa', orgs.a.id, acc, day(-6), 'OUT', '100000', '56039000'); // 11.000 fee line is missing before it
    await classify('sa', fee, 'EXPENSE');
    const m = await metrics();
    assert.equal(m.s4.amount, '56050000');
    assert.equal(m.s5.amount, '56039000');
    assert.equal(m.s7.amount, '-11000');
    assert.equal(m.s7.balanceGaps, 1);
    assert.equal(m.accounts[0].history[0].balanceGap, true);
  });

  await test('S10/S11: a bank payment recorded in the books but not on any statement yet', async () => {
    const entryId = randomUUID();
    assert.equal((await api('acct', 'POST', '/entries', { id: entryId, kind: 'EXPENSE', title: 'Mua dầu', noParty: false, party: 'Cây xăng', category: 'Vận hành', amount: '1500000', date: day(0), missingDocumentReason: 'Chờ hóa đơn' })).status, 201);
    let e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    assert.equal((await api('acct', 'POST', `/entries/${entryId}/transition`, { version: e.version, action: 'POST' })).status, 200);
    e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    assert.equal((await api('acct', 'POST', `/entries/${entryId}/payments`, { id: randomUUID(), version: e.version, amount: '1500000', date: day(0), method: 'BANK', reference: `DAU-${tag}`, note: '' })).status, 200);
    const m = await metrics();
    assert.equal(m.s10.count, 1); assert.equal(m.s10.out, '1500000');
    assert.equal(m.s11.amount, String(56050000 - 1500000));
    assert.equal(m.s4.amount, '56050000', 'S4 is bank facts only');
  });

  await test('Period filter applies to S1/S2/S3 only; S4 is always "as of now"', async () => {
    const m = await metrics('sa', `?from=${day(-8)}&to=${day(-8)}`);
    assert.equal(m.s1.amount, '0'); assert.equal(m.s2.amount, '10000000'); assert.equal(m.s4.amount, '56050000');
    assert.equal((await call('sa', 'GET', `/bank-integration/metrics?from=${day(0)}&to=${day(-1)}`)).status, 400);
  });

  await test('Accountant\'s personal account: company money is NOT taken from the bank balance; S4/S6/S7 wait for the opening split', async () => {
    const accP = (await call('saP', 'POST', '/accounting/accounts', { name: 'ACB cá nhân kế toán', bankName: 'ACB', accountLast4: '7777', confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'COMPANY', openingBalance: '21200000', openingDate: D })).json.data.id;
    const f = await importLine('saP', orgs.p.id, accP, day(-5), 'IN', '50000000', '71200000'); await classify('saP', f, 'FUNDING');
    const m = await metrics('saP');
    assert.equal(m.s1.amount, '50000000'); assert.equal(m.s5.amount, '71200000');
    assert.equal(m.s4.amount, null); assert.ok(m.s4.blockers.some((b: any) => b.code === 'OPENING_NOT_SPLIT'));
    assert.equal(m.s6.amount, null); assert.equal(m.s7.amount, null);
    const other = await metrics('sa'); assert.ok(!JSON.stringify(other).includes('71200000'), 'another organisation never sees it');
  });

  await test('Private (HELD) lines block the figure without revealing their amount or count', async () => {
    const h = await importLine('sa', orgs.a.id, acc, day(-1), 'OUT', '424242', '1');
    await db.$executeRaw`UPDATE "AccountingBankTransaction" SET "visibility"='HELD' WHERE "id"=${h}`;
    const m = await metrics();
    assert.equal(m.s4.amount, null);
    const p = m.s4.blockers.find((b: any) => b.code === 'PRIVATE_LINES'); assert.ok(p && p.count === undefined);
    assert.ok(!JSON.stringify(m).includes('424242'));
  });

  await test('Reading the figures writes nothing', async () => {
    const before = await ledgerCount(orgs.a.id);
    await metrics(); await metrics('sa', `?from=${D}`);
    assert.equal((await call('acct', 'GET', `/bank-integration/metrics?from=${D}`)).status, 403);
    assert.deepEqual(await ledgerCount(orgs.a.id), before);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['main', false]); })
  .finally(async () => {
    server.close(); await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
