/**
 * P0 / B2: every BANK payment or refund records the accounting account it went through; never recorded without one.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL. Three organisations: no account, one account, several accounts.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55437/p0test npx tsx tests/accounting-p0-bank-account-http.test.ts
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
const PASSWORD = `P0-${randomUUID().slice(0, 12)}`;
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
const q = async (sql: string, ...args: unknown[]) => (await db.$queryRawUnsafe(sql, ...args)) as any[];

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const mkUser = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(res.status, 200, `login ${key}`);
    tokens[key] = (await res.json()).token;
  };
  const orgs: Record<string, string> = {};
  for (const k of ['none', 'one', 'many']) {
    orgs[k] = (await db.organization.create({ data: { name: `p0-${k}-${tag}` } })).id;
    await mkUser(`sa_${k}`, 'SUPER_ADMIN', orgs[k]); await mkUser(`ac_${k}`, 'ACCOUNTANT', orgs[k]);
  }
  await mkUser('it', 'IT', orgs.one); await mkUser('emp', 'EMPLOYEE', orgs.one);

  const api = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
  const account = async (k: string, name: string, extra: any) => {
    const r = await api(`sa_${k}`, 'POST', '/accounts', { name, bankName: 'ACB', accountLast4: String(1000 + Math.floor(Math.random() * 8999)), confirmDistinct: true, ...extra });
    assert.equal(r.status, 201, r.text); return r.json.data.id as string;
  };
  const version = async (id: string) => (await q('SELECT "version" FROM "AccountingEntry" WHERE "id"=$1', id))[0].version;
  const movements = async (entryId: string) => q('SELECT "kind","direction","amount"::text AS amount,"method","accountId" FROM "AccountingMovement" WHERE "entryId"=$1 ORDER BY "createdAt"', entryId);
  const orgMovementCount = async (k: string) => Number((await q('SELECT COUNT(*)::int AS n FROM "AccountingMovement" WHERE "organizationId"=$1', orgs[k]))[0].n);
  /** A posted (recorded) entry of the given kind, ready for payments. */
  const posted = async (k: string, kind: string, amount: string, extra: any = {}) => {
    const id = randomUUID();
    const c = await api(`ac_${k}`, 'POST', '/entries', { id, kind, title: `${kind} ${amount}`, noParty: false, party: 'Đối tác', category: 'Khác', amount, date: day(-2), missingDocumentReason: 'Chờ chứng từ', ...extra });
    assert.equal(c.status, 201, c.text);
    const t = await api(`ac_${k}`, 'POST', `/entries/${id}/transition`, { version: await version(id), action: 'POST' });
    assert.equal(t.status, 200, t.text);
    return id;
  };
  const pay = async (k: string, id: string, extra: any = {}, who = `ac_${k}`) => api(who, 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: await version(id), amount: extra.amount ?? '100000', date: day(-1), method: 'BANK', reference: `R-${randomUUID().slice(0, 8)}`, note: '', ...extra });

  // ── organisation "one": one valid account plus accounts that must never be used ──
  const oneAcc = await account('one', 'ACB kế toán', { bookTreatment: 'COMPANY', holderType: 'PERSONAL' });
  const oneFunder = await account('one', 'ACB người cấp', { bookTreatment: 'FUNDING_SOURCE' });
  const oneUndecided = await account('one', 'ACB chưa quyết', {});
  const oneOld = await account('one', 'ACB cũ', { bookTreatment: 'COMPANY' });
  const oldRow = (await q('SELECT "version" FROM "AccountingAccount" WHERE "id"=$1', oneOld))[0];
  assert.equal((await api('sa_one', 'PUT', `/accounts/${oneOld}`, { version: oldRow.version, isActive: false })).status, 200);
  // ── organisation "many": two valid accounts ──
  const manyA = await account('many', 'ACB kế toán A', { bookTreatment: 'COMPANY' });
  const manyB = await account('many', 'ACB kế toán B', { bookTreatment: 'COMPANY' });

  await test('1. No accounting account: a bank payment is refused with how to set it up, nothing is written; cash still works', async () => {
    const e = await posted('none', 'EXPENSE', '500000');
    const before = await orgMovementCount('none');
    const r = await pay('none', e, { amount: '200000' });
    assert.equal(r.status, 400); assert.equal(r.json.code, 'NO_COMPANY_ACCOUNT'); assert.match(r.json.error, /Thiết lập › Tài khoản/);
    assert.equal(await orgMovementCount('none'), before, 'nothing written');
    const c = await pay('none', e, { amount: '200000', method: 'CASH' });
    assert.equal(c.status, 200, c.text);
    const m = await movements(e); assert.equal(m.length, 1); assert.equal(m[0].method, 'CASH'); assert.equal(m[0].accountId, null);
  });

  await test('2. One valid account: chosen automatically, or explicitly; inactive / non-company accounts are ignored for the default', async () => {
    const e = await posted('one', 'EXPENSE', '500000');
    assert.equal((await pay('one', e, { amount: '100000' })).status, 200);
    assert.equal((await pay('one', e, { amount: '100000', accountId: oneAcc })).status, 200);
    const m = await movements(e);
    assert.deepEqual(m.map((x) => x.accountId), [oneAcc, oneAcc]);
  });

  await test('3. Several valid accounts: must choose; the chosen one is recorded', async () => {
    const e = await posted('many', 'EXPENSE', '500000');
    const r = await pay('many', e);
    assert.equal(r.status, 400); assert.equal(r.json.code, 'ACCOUNT_REQUIRED');
    assert.equal((await pay('many', e, { accountId: manyB })).status, 200);
    assert.equal((await movements(e))[0].accountId, manyB);
  });

  await test('4. A deactivated account is refused, nothing written', async () => {
    const e = await posted('one', 'EXPENSE', '500000');
    const r = await pay('one', e, { accountId: oneOld });
    assert.equal(r.status, 400); assert.equal(r.json.code, 'ACCOUNT_INACTIVE');
    assert.equal((await movements(e)).length, 0);
  });

  await test('5. Accounts not declared as company books (funder, undecided) and accounts of another organisation are refused', async () => {
    const e = await posted('one', 'EXPENSE', '500000');
    for (const acc of [oneFunder, oneUndecided]) { const r = await pay('one', e, { accountId: acc }); assert.equal(r.status, 400); assert.equal(r.json.code, 'ACCOUNT_NOT_COMPANY'); }
    const other = await pay('one', e, { accountId: manyA }); assert.equal(other.status, 400); assert.equal(other.json.code, 'ACCOUNT_INVALID');
    const junk = await pay('one', e, { accountId: 'not-a-uuid' }); assert.equal(junk.status, 400);
    assert.equal((await movements(e)).length, 0);
  });

  await test('6. "Đã trả" by bank: money out, recorded on the accounting account', async () => {
    const e = await posted('one', 'EXPENSE', '300000');
    assert.equal((await pay('one', e, { amount: '300000' })).status, 200);
    const [m] = await movements(e); assert.equal(m.direction, 'OUT'); assert.equal(m.method, 'BANK'); assert.equal(m.accountId, oneAcc);
  });

  await test('7. "Đã thu" by bank and an advance refund by bank are recorded on the account; a cash refund carries none', async () => {
    const inc = await posted('one', 'INCOME', '800000');
    assert.equal((await pay('one', inc, { amount: '800000' })).status, 200);
    const [mi] = await movements(inc); assert.equal(mi.direction, 'IN'); assert.equal(mi.accountId, oneAcc);
    const adv = await posted('one', 'ADVANCE', '4000000');
    assert.equal((await pay('one', adv, { amount: '4000000' })).status, 200);
    const back = await api('ac_one', 'POST', `/entries/${adv}/settlements`, { id: randomUUID(), version: await version(adv), kind: 'CASH_RETURN', amount: '1000000', date: day(0), method: 'BANK', reference: `HU-${tag}`, note: 'Hoàn ứng' });
    assert.equal(back.status, 200, back.text);
    const cash = await api('ac_one', 'POST', `/entries/${adv}/settlements`, { id: randomUUID(), version: await version(adv), kind: 'CASH_RETURN', amount: '500000', date: day(0), method: 'CASH', reference: `TM-${tag}`, note: 'Hoàn tiền mặt' });
    assert.equal(cash.status, 200, cash.text);
    const ms = await movements(adv);
    assert.deepEqual(ms.map((x) => [x.kind, x.method, x.accountId]), [['PAYMENT', 'BANK', oneAcc], ['ADVANCE_RETURN', 'BANK', oneAcc], ['ADVANCE_RETURN', 'CASH', null]]);
    const noAcc = await posted('none', 'ADVANCE', '1000000');
    assert.equal((await pay('none', noAcc, { amount: '1000000', method: 'CASH' })).status, 200);
    const refused = await api('ac_none', 'POST', `/entries/${noAcc}/settlements`, { id: randomUUID(), version: await version(noAcc), kind: 'CASH_RETURN', amount: '100000', date: day(0), method: 'BANK', reference: `X-${tag}`, note: 'x' });
    assert.equal(refused.status, 400); assert.equal(refused.json.code, 'NO_COMPANY_ACCOUNT');
  });

  await test('8. Partial payment of a supplier debt by bank: each part on the account, the rest still open', async () => {
    // B116 e7708d4b: accountant entries above 5.000.000 need owner approval; keep the debt at the limit here.
    const debt = await posted('one', 'PAYABLE', '5000000', { dueDate: day(10) });
    assert.equal((await pay('one', debt, { amount: '2000000' })).status, 200);
    let row = (await api('ac_one', 'GET', `/entries/${debt}`)).json;
    const remaining = row?.entry?.remaining ?? row?.data?.remaining;
    assert.equal(remaining, '3000000', JSON.stringify(row?.entry ?? row).slice(0, 200));
    assert.equal((await pay('one', debt, { amount: '3000000' })).status, 200);
    assert.deepEqual((await movements(debt)).map((x) => [x.amount, x.accountId]), [['2000000', oneAcc], ['3000000', oneAcc]]);
  });

  await test('9. Settling an advance with receipts needs no account and moves no money, even where a bank payment would be refused', async () => {
    for (const k of ['none', 'many']) {
      const adv = await posted(k, 'ADVANCE', '2000000');
      assert.equal((await pay(k, adv, { amount: '2000000', method: 'CASH' })).status, 200);
      const before = (await movements(adv)).length;
      const s = await api(`ac_${k}`, 'POST', `/entries/${adv}/settlements`, { id: randomUUID(), version: await version(adv), kind: 'EXPENSE', amount: '1500000', date: day(0), note: 'Quyết toán', missingDocumentReason: 'Hóa đơn giấy', method: 'BANK' });
      assert.equal(s.status, 200, `${k}: ${s.text}`);
      assert.equal((await movements(adv)).length, before, 'no money movement for a settlement with receipts');
    }
  });

  await test('10. Cash payments work in every organisation and never carry an account, even if one is sent', async () => {
    for (const k of ['none', 'one', 'many']) {
      const e = await posted(k, 'EXPENSE', '90000');
      const r = await pay(k, e, { amount: '90000', method: 'CASH', accountId: k === 'none' ? undefined : k === 'one' ? oneAcc : manyA });
      assert.equal(r.status, 200, `${k}: ${r.text}`);
      assert.equal((await movements(e))[0].accountId, null);
    }
  });

  await test('11. Pressing save several times (same request, also in parallel) writes ONE movement', async () => {
    const e = await posted('one', 'EXPENSE', '700000');
    const body = { id: randomUUID(), version: await version(e), amount: '700000', date: day(-1), method: 'BANK', reference: `DUP-${tag}`, note: '' };
    const rs = await Promise.all([1, 2, 3].map(() => api('ac_one', 'POST', `/entries/${e}/payments`, body)));
    assert.ok(rs.every((r) => r.status === 200), rs.map((r) => r.status).join(','));
    assert.equal((await api('ac_one', 'POST', `/entries/${e}/payments`, body)).status, 200, 'a retry after success is accepted');
    assert.equal((await movements(e)).length, 1);
  });

  await test('Access: unauthenticated 401, IT and EMPLOYEE 403; the account catalogue the form reads is limited to accounting roles', async () => {
    const e = await posted('one', 'EXPENSE', '100000');
    assert.equal((await call(null, 'POST', `/accounting/entries/${e}/payments`, {})).status, 401);
    for (const who of ['it', 'emp']) {
      assert.equal((await pay('one', e, {}, who)).status, 403, who);
      assert.equal((await call(who, 'GET', '/accounting/accounts')).status, 403, who);
    }
    assert.equal((await call('ac_one', 'GET', '/accounting/accounts')).status, 200);
    assert.equal((await movements(e)).length, 0);
  });

  await test('History is untouched: existing movements keep their (possibly empty) account', async () => {
    const e = await posted('one', 'EXPENSE', '100000');
    await db.$executeRawUnsafe(`INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","requestHash") SELECT $1,$2,"organizationId","createdBy",'PAYMENT','OUT',50000,'BANK',$3,CURRENT_DATE,'cũ','legacy' FROM "AccountingEntry" WHERE "id"=$2`, randomUUID(), e, `OLD-${tag}`);
    assert.equal((await pay('one', e, { amount: '50000' })).status, 200);
    assert.deepEqual((await movements(e)).map((x) => x.accountId), [null, oneAcc], 'the old movement stays without account; only the new one gets it');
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
