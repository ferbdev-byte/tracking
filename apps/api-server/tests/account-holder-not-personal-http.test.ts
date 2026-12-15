/**
 * ACB accounts in a PERSON's name carry company business (owner, 06/11/2026): who holds an account is not what its
 * transactions are. Real Express app, real login/JWT/roles, real PostgreSQL (built from the migrations).
 * Proves: lines on accounts declared "Cá nhân" (the accountant's COMPANY account, the funder's FUNDING_SOURCE account) arrive
 * UNCLASSIFIED, never PERSONAL, and wait for the SUPER_ADMIN; nothing counts as the holder's own money until then; the funding
 * between the two accounts is found and confirmed by the existing flow (two presses at once: one transfer); company spending
 * there counts as company money; a rule never says PERSONAL and is never made of the account's own name, number or holder;
 * a line becomes PERSONAL only by the SUPER_ADMIN's explicit, logged action; the accountant's read-only list, IT, employees
 * and other organisations see no more than before; importing again adds nothing.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/account-holder-not-personal-http.test.ts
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
const PASSWORD = `HP-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const api = (who: string | null, method: string, path: string, body?: unknown) => call(who, method, '/accounting' + path, body);
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600 * 1000 + o * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `hp-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `hpb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    // no "_" in the login name: the login lookup compares with ILIKE, where "_" matches any letter (sa_x would also find SABx)
    return db.user.create({ data: { username: `${key}-${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id), acct: await mk('acct', 'ACCOUNTANT', org.id), it: await mk('it', 'IT', org.id),
    emp: await mk('emp', 'EMPLOYEE', org.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const ok = async (p: Promise<any>) => { const r = await p; assert.ok(r.status >= 200 && r.status < 300, `${r.status} ${r.text}`); return r; };

  // Both accounts are in a person's name: the accountant's carries company business, the funder's funds it.
  const D = day(-6);
  const accountant = (await ok(api('sa', 'POST', '/accounts', { name: 'ACB kế toán Ngọc', bankName: 'ACB', accountLast4: '7002', confirmDistinct: true, holderType: 'PERSONAL', holderNote: 'Trần Thị Ngọc', bookTreatment: 'COMPANY', openingBalance: '1000000', openingDate: D, companyOpeningBalance: '1000000' }))).json.data;
  const funder = (await ok(api('sa', 'POST', '/accounts', { name: 'ACB Lê Thanh Duy', bankName: 'ACB', accountLast4: '7001', confirmDistinct: true, holderType: 'PERSONAL', holderNote: 'Lê Thanh Duy', bookTreatment: 'FUNDING_SOURCE' }))).json.data;
  assert.deepEqual([accountant.holderType, accountant.bookTreatment, funder.holderType, funder.bookTreatment], ['PERSONAL', 'COMPANY', 'PERSONAL', 'FUNDING_SOURCE']);

  const ref = (k: string) => `${k}-${tag}`;
  const accountantRows = [
    { date: day(-3), reference: ref('FT'), direction: 'IN', amount: '50000000', description: 'LE THANH DUY CHUYEN TIEN CHO KE TOAN' },
    { date: day(-2), reference: ref('SMS'), direction: 'OUT', amount: '11000', description: 'PHI SMS BANKING THANG 10' },
    { date: day(-2), reference: ref('VT'), direction: 'OUT', amount: '2500000', description: 'TRAN THI NGOC CHUYEN TIEN MUA VAT TU CONG TRINH' },
    { date: day(-1), reference: ref('RIENG'), direction: 'OUT', amount: '300000', description: 'TRAN THI NGOC CHUYEN TIEN' },
  ];
  const funderRows = [{ date: day(-3), reference: ref('FT'), direction: 'OUT', amount: '50000000', description: 'LE THANH DUY CHUYEN TIEN CHO KE TOAN' }];
  const imp = (accountId: string, rows: any[]) => ok(api('sa', 'POST', '/bank/import', { accountId, rows }));
  await imp(accountant.id, accountantRows);
  await imp(funder.id, funderRows);

  const lineOf = async (accountId: string, reference: string) => ((await db.$queryRaw`SELECT "id","classification","classifiedByRuleId","movementId" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "accountId"=${accountId} AND "reference"=${reference}`) as any[])[0];
  const L = {
    in: (await lineOf(accountant.id, ref('FT'))).id as string, sms: (await lineOf(accountant.id, ref('SMS'))).id as string,
    vt: (await lineOf(accountant.id, ref('VT'))).id as string, rieng: (await lineOf(accountant.id, ref('RIENG'))).id as string,
    out: (await lineOf(funder.id, ref('FT'))).id as string,
  };
  const label = async (id: string) => ((await db.$queryRaw`SELECT "classification" FROM "AccountingBankTransaction" WHERE "id"=${id}`) as any[])[0].classification as string;
  const labels = async () => Object.fromEntries(await Promise.all(Object.entries(L).map(async ([k, id]) => [k, await label(id)])));
  const range = `?month=${day(0).slice(0, 7)}&from=${day(-30)}&to=${day(0)}`;
  const metrics = async () => (await ok(call('sa', 'GET', `/bank-integration/metrics${range}`))).json;
  const accountantList = async () => (await ok(api('acct', 'GET', `/bank${range}`))).json;
  const money = async () => ((await db.$queryRaw`SELECT (SELECT COUNT(*)::int FROM "AccountingEntry" WHERE "organizationId"=${org.id}) AS entries,(SELECT COUNT(*)::int FROM "AccountingMovement" WHERE "organizationId"=${org.id}) AS movements`) as any[])[0];
  const count = async (sql: TemplateStringsArray, ...v: unknown[]) => ((await db.$queryRaw(sql, ...v)) as any[])[0].n as number;

  await test("Lines on accounts in a person's name arrive UNCLASSIFIED, never PERSONAL, and wait for the SUPER_ADMIN; nothing counts as personal money", async () => {
    assert.deepEqual(await labels(), { in: 'UNCLASSIFIED', sms: 'UNCLASSIFIED', vt: 'UNCLASSIFIED', rieng: 'UNCLASSIFIED', out: 'UNCLASSIFIED' });
    const t = (await ok(api('sa', 'GET', '/tasks'))).json;
    const waiting = t.groups.find((g: any) => g.id === 'BANK_UNCLASSIFIED');
    assert.ok(waiting, JSON.stringify(t.groups.map((g: any) => g.id)));
    for (const k of ['in', 'sms', 'vt', 'rieng'] as const) assert.ok(waiting.items.some((i: any) => i.id === L[k] && !i.masked), `${k} waits for the SUPER_ADMIN, readable`);
    const m = await metrics();
    assert.equal(m.personal.lines, 0, "no line is the holder's own money until someone says so");
    assert.equal(m.s4.amount, null);
    assert.ok(m.s4.blockers.some((b: any) => b.code === 'LINES_UNEXPLAINED'), JSON.stringify(m.s4.blockers));
    assert.equal((await accountantList()).total, 0, "the accountant's read-only list shows no unclassified line of a personal account (unchanged)");
  });

  await test("Funding from the funder's account to the accountant's is found and confirmed by the existing flow; two presses at once make one transfer", async () => {
    const s = (await ok(call('sa', 'GET', '/bank-integration/funding/suggestions'))).json;
    const pair = s.pairs.find((p: any) => p.out.id === L.out && p.in.id === L.in);
    assert.ok(pair, JSON.stringify(s.pairs.map((p: any) => [p.out.id, p.in.id, p.strength])));
    assert.equal(pair.strength, 'STRONG');
    const denied = await call('acct', 'POST', '/bank-integration/funding/confirm', { outTxId: L.out, inTxId: L.in, confirm: true, note: 'thử' });
    assert.equal(denied.status, 403, denied.text);
    const body = { outTxId: L.out, inTxId: L.in, confirm: true, note: 'Tiền nạp cho kế toán' };
    const both = await Promise.all([call('sa', 'POST', '/bank-integration/funding/confirm', body), call('sa', 'POST', '/bank-integration/funding/confirm', body)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 409], both.map((r) => r.text).join(' | '));
    assert.equal(await count`SELECT COUNT(*)::int AS n FROM "AccountingFundingTransfer" WHERE "organizationId"=${org.id}`, 1);
    assert.equal(await label(L.in), 'FUNDING'); assert.equal(await label(L.out), 'FUNDING');
    const m = await metrics();
    assert.equal(m.s1.amount, '50000000', 'counted once, as funding');
    assert.equal(m.personal.lines, 0);
  });

  await test("Rules: never PERSONAL, never made of the account's own name, number or holder; a rule only labels (no record, no money, no match)", async () => {
    const before = await money();
    const rule = (body: Record<string, unknown>, who = 'sa') => api(who, 'POST', '/bank/rules', { id: randomUUID(), accountId: accountant.id, direction: 'OUT', classification: 'EXPENSE', ...body });
    for (const pattern of ['tran thi ngoc', 'acb ke toan ngoc', 'Trần Thị Ngọc 7002']) {
      const r = await rule({ pattern });
      assert.equal(r.status, 400, `${pattern}: ${r.text}`); assert.equal(r.json.code, 'RULE_ACCOUNT_NAME_ONLY', pattern);
    }
    const onFunder = await rule({ accountId: funder.id, pattern: 'le thanh duy' });
    assert.equal(onFunder.status, 400, onFunder.text); assert.equal(onFunder.json.code, 'RULE_ACCOUNT_NAME_ONLY');
    assert.equal((await rule({ pattern: 'chuyen tien', classification: 'PERSONAL' })).json.code, 'RULE_NO_PERSONAL');
    const byAccountant = await rule({ pattern: 'phi sms banking' }, 'acct');
    assert.equal(byAccountant.status, 403, byAccountant.text);
    assert.equal(await count`SELECT COUNT(*)::int AS n FROM "AccountingBankRule" WHERE "organizationId"=${org.id}`, 0, 'nothing saved by a refused request');

    const id = randomUUID();
    const body = { id, accountId: accountant.id, direction: 'OUT', classification: 'EXPENSE', pattern: 'phi sms banking', fromLineId: L.sms };
    const three = await Promise.all([1, 2, 3].map(() => api('sa', 'POST', '/bank/rules', body)));
    assert.ok(three.every((r) => [200, 201].includes(r.status)), three.map((r) => r.text).join(' | '));
    assert.equal(await count`SELECT COUNT(*)::int AS n FROM "AccountingBankRule" WHERE "organizationId"=${org.id}`, 1, 'three presses, one rule');
    assert.deepEqual(await labels(), { in: 'FUNDING', sms: 'EXPENSE', vt: 'UNCLASSIFIED', rieng: 'UNCLASSIFIED', out: 'FUNDING' });
    const sms = await lineOf(accountant.id, ref('SMS'));
    assert.equal(sms.classifiedByRuleId, id); assert.equal(sms.movementId, null, 'not matched');
    assert.deepEqual(await money(), before, 'no record and no money written');
    assert.equal(await count`SELECT COUNT(*)::int AS n FROM "AuditLog" WHERE "organizationId"=${org.id} AND "action"='ACCOUNTING_BANK_RULE_CREATE' AND "resourceId"=${id} AND "actorUserId"=${users.sa.id}`, 1);
  });

  await test("A line becomes PERSONAL only by the SUPER_ADMIN's explicit, logged action; company spending on the same account stays company money", async () => {
    const byAccountant = await api('acct', 'POST', '/bank/classify', { ids: [L.rieng], classification: 'PERSONAL', confirmPersonal: true, note: 'thử' });
    assert.equal(byAccountant.status, 403, byAccountant.text);
    const unconfirmed = await api('sa', 'POST', '/bank/classify', { ids: [L.rieng], classification: 'PERSONAL', note: 'Tiền riêng' });
    assert.equal(unconfirmed.status, 400, unconfirmed.text); assert.equal(unconfirmed.json.code, 'CONFIRM_PERSONAL');
    assert.equal(await label(L.rieng), 'UNCLASSIFIED');
    await ok(api('sa', 'POST', '/bank/classify', { ids: [L.rieng], classification: 'PERSONAL', confirmPersonal: true, note: 'Tiền riêng của chủ tài khoản' }));
    await ok(api('sa', 'POST', '/bank/classify', { ids: [L.vt], classification: 'EXPENSE' }));
    assert.deepEqual(await labels(), { in: 'FUNDING', sms: 'EXPENSE', vt: 'EXPENSE', rieng: 'PERSONAL', out: 'FUNDING' });
    const h = (await db.$queryRaw`SELECT "actorId","detail" FROM "AccountingBankHistory" WHERE "transactionId"=${L.rieng} AND "action"='CLASSIFY'`) as any[];
    assert.equal(h.length, 1); assert.equal(h[0].actorId, users.sa.id);
    assert.deepEqual([h[0].detail.before, h[0].detail.after], ['UNCLASSIFIED', 'PERSONAL']);
    const m = await metrics();
    assert.equal(m.personal.lines, 1); assert.equal(m.personal.out, '300000');
    assert.equal(m.s4.amount, '48489000', 'opening 1.000.000 + funding 50.000.000 − SMS 11.000 − materials 2.500.000; the 300.000 personal line is not company money');
  });

  await test("Permissions unchanged: the accountant reads company-labelled lines only (no personal line, total or balance); other statement work, IT, employees and other organisations stay out", async () => {
    const mine = await accountantList();
    assert.deepEqual(mine.rows.map((r: any) => r.id).sort(), [L.in, L.out, L.sms, L.vt].sort(), 'company lines only; the PERSONAL one is not there');
    assert.ok(mine.rows.every((r: any) => r.balanceAfter === null));
    assert.deepEqual([mine.summary.personalIn, mine.summary.personalOut], ['0', '0']);
    for (const [method, path] of [['GET', '/bank/worklist'], ['GET', '/bank/rules'], ['GET', `/bank/${L.vt}/candidates`]]) {
      const r = await api('acct', method, path);
      assert.equal(r.status, 403, `${path}: ${r.text}`); assert.equal(r.json.code, 'OWNER_ONLY', path);
    }
    assert.equal((await call('acct', 'GET', `/bank-integration/metrics${range}`)).status, 403);
    for (const who of ['it', 'emp']) assert.equal((await api(who, 'GET', `/bank${range}`)).status, 403, who);
    assert.equal((await ok(api('saB', 'GET', `/bank${range}`))).json.total, 0, 'another organisation sees none of these lines');
    assert.equal((await api('saB', 'POST', '/bank/classify', { ids: [L.vt], classification: 'PERSONAL', confirmPersonal: true, note: 'x' })).status, 404);
    assert.equal((await api('saB', 'POST', '/bank/rules', { id: randomUUID(), accountId: accountant.id, direction: 'OUT', classification: 'EXPENSE', pattern: 'mua vat tu' })).status, 404);
    assert.equal(await label(L.vt), 'EXPENSE');
  });

  await test('Importing the same statements again adds nothing and changes no label or figure', async () => {
    const before = await metrics();
    const again = (await imp(accountant.id, accountantRows)).json;
    assert.deepEqual([again.imported, again.duplicate], [0, 4], JSON.stringify(again));
    assert.equal((await imp(funder.id, funderRows)).json.imported, 0);
    assert.equal(await count`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id}`, 5);
    assert.deepEqual(await labels(), { in: 'FUNDING', sms: 'EXPENSE', vt: 'EXPENSE', rieng: 'PERSONAL', out: 'FUNDING' });
    const after = await metrics();
    assert.deepEqual([after.s4.amount, after.s1.amount, after.personal.lines], [before.s4.amount, before.s1.amount, before.personal.lines]);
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
