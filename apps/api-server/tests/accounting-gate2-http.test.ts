/**
 * Gate 2 of spec 34:
 *  B2 — a BANK payment/refund records which bank account it went through (the one accounting account by default).
 *  B5 — the task inbox lists the work in the order a person does it: import statement → confirm funding → classify → book →
 *       not-on-statement → missing documents → money still to pay.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55437/p0test npx tsx tests/accounting-gate2-http.test.ts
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
const PASSWORD = `G2-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null, text = '';
  try { text = await r.text(); json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `g2-${tag}` } });
  const mkUser = async (key: string, role: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org.id, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    tokens[key] = (await res.json()).token;
    return u;
  };
  await mkUser('sa', 'SUPER_ADMIN'); await mkUser('acct', 'ACCOUNTANT');
  const api = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
  const tasks = async (who = 'acct') => { const r = await api(who, 'GET', '/tasks'); assert.equal(r.status, 200, r.text); return r.json; };
  // owner decision 06/11/2026: statement steps are the SUPER_ADMIN's; the accountant's list never carries them
  const BANK_GROUPS = ['IMPORT_STATEMENT', 'FUNDING_CONFIRM', 'BANK_UNCLASSIFIED', 'BANK_TO_BOOK', 'BANK_NOT_ON_STATEMENT'];
  const noBankForAccountant = async () => { const t = await tasks('acct'); for (const id of BANK_GROUPS) assert.equal(t.groups.find((g: any) => g.id === id), undefined, `accountant sees ${id}`); };
  const group = (json: any, id: string) => json.groups.find((g: any) => g.id === id);
  const movementAccount = async (entryId: string) => ((await db.$queryRaw`SELECT "accountId" FROM "AccountingMovement" WHERE "entryId"=${entryId} ORDER BY "createdAt" DESC LIMIT 1`) as any)[0]?.accountId ?? null;
  const entryVersion = async (id: string) => ((await db.$queryRaw`SELECT "version" FROM "AccountingEntry" WHERE "id"=${id}`) as any)[0].version;
  const postedExpense = async (amount = '700000') => {
    const id = randomUUID();
    const c = await api('acct', 'POST', '/entries', { id, kind: 'EXPENSE', title: `Chi ${amount}`, noParty: false, party: 'Cửa hàng', category: 'Vận hành', amount, date: day(-1), missingDocumentReason: 'Chờ hóa đơn' });
    assert.equal(c.status, 201, c.text);
    assert.equal((await api('acct', 'POST', `/entries/${id}/transition`, { version: await entryVersion(id), action: 'POST' })).status, 200);
    return id;
  };
  const pay = async (id: string, extra: any = {}) => api('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: await entryVersion(id), amount: '700000', date: day(-1), method: 'BANK', reference: `P-${randomUUID().slice(0, 6)}`, note: '', ...extra });

  await test('B2 (P0): before any accounting account is declared, a bank payment is refused (never recorded without an account); cash still works', async () => {
    const e = await postedExpense();
    const r = await pay(e); assert.equal(r.status, 400, r.text); assert.equal(r.json.code, 'NO_COMPANY_ACCOUNT');
    assert.equal(await movementAccount(e), null, 'nothing written');
    assert.equal((await pay(e, { method: 'CASH' })).status, 200);
  });

  const acc = (await api('sa', 'POST', '/accounts', { name: 'ACB kế toán G2', bankName: 'ACB', accountLast4: '5678', confirmDistinct: true, holderType: 'COMPANY', bookTreatment: 'COMPANY', openingBalance: '0', openingDate: day(-10) })).json.data.id as string;

  await test('B2: with one accounting account, a bank payment records it by default; cash records no account', async () => {
    const e = await postedExpense();
    assert.equal((await pay(e)).status, 200);
    assert.equal(await movementAccount(e), acc);
    const c = await postedExpense();
    assert.equal((await pay(c, { method: 'CASH' })).status, 200);
    assert.equal(await movementAccount(c), null);
  });

  await test('B2: an account from another organisation or an unknown id is refused, nothing is written', async () => {
    const e = await postedExpense();
    const before = Number(((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingMovement" WHERE "entryId"=${e}`) as any)[0].n);
    const r = await pay(e, { accountId: randomUUID() });
    assert.equal(r.status, 400); assert.equal(r.json.code, 'ACCOUNT_INVALID');
    assert.equal(Number(((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingMovement" WHERE "entryId"=${e}`) as any)[0].n), before);
  });

  const acc2 = (await api('sa', 'POST', '/accounts', { name: 'ACB kế toán G2 thứ hai', bankName: 'ACB', accountLast4: '9999', confirmDistinct: true, holderType: 'COMPANY', bookTreatment: 'COMPANY' })).json.data.id as string;

  await test('B2: with two accounting accounts the person must choose; the chosen one is recorded', async () => {
    const e = await postedExpense();
    const r = await pay(e); assert.equal(r.status, 400); assert.equal(r.json.code, 'ACCOUNT_REQUIRED'); assert.match(r.json.error, /Chọn tài khoản/);
    assert.equal((await pay(e, { accountId: acc2 })).status, 200);
    assert.equal(await movementAccount(e), acc2);
  });
  await db.$executeRaw`UPDATE "AccountingAccount" SET "isActive"=FALSE WHERE "id"=${acc2}`;

  await test('B5: "Nhập sao kê" is asked (of the SUPER_ADMIN) for an accounting account with no statement imported in the last 7 days, and disappears after importing', async () => {
    await noBankForAccountant();
    let t = await tasks('sa');
    const g = group(t, 'IMPORT_STATEMENT'); assert.ok(g, JSON.stringify(t.groups.map((x: any) => x.id)));
    assert.equal(g.total, 1); assert.equal(g.items[0].action.target.type, 'IMPORT'); assert.equal(g.owner, 'SUPER_ADMIN');
    const imp = await api('sa', 'POST', '/bank/import', { accountId: acc, rows: [{ date: day(-1), reference: `G2-${tag}-1`, direction: 'OUT', amount: '120000', description: 'Phí' }, { date: day(-1), reference: `G2-${tag}-2`, direction: 'OUT', amount: '3000000', description: 'Mua vật tư' }] });
    assert.equal(imp.status, 201, imp.text);
    t = await tasks('sa');
    assert.equal(group(t, 'IMPORT_STATEMENT'), undefined);
    assert.match(g.hint, /Mỗi tuần/);
    // once a week (owner 09/11/2026): six days after the import nothing is asked; eight days after, it is asked again
    await db.$executeRaw`UPDATE "AccountingBankImport" SET "createdAt"=NOW()-INTERVAL '6 days' WHERE "accountId"=${acc}`;
    assert.equal(group(await tasks('sa'), 'IMPORT_STATEMENT'), undefined, 'not again within the week');
    await db.$executeRaw`UPDATE "AccountingBankImport" SET "createdAt"=NOW()-INTERVAL '8 days' WHERE "accountId"=${acc}`;
    assert.ok(group(await tasks('sa'), 'IMPORT_STATEMENT'), 'asked again a week after the last import');
    await db.$executeRaw`UPDATE "AccountingBankImport" SET "createdAt"=NOW() WHERE "accountId"=${acc}`;
  });

  await test('B5: bank lines appear once (for the SUPER_ADMIN), in the step that is missing (classify, then book)', async () => {
    let t = await tasks('sa');
    assert.equal(group(t, 'BANK_UNCLASSIFIED').total, 2);
    assert.equal(group(t, 'BANK_TO_BOOK'), undefined);
    const line = ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "reference"=${`G2-${tag}-2`}`) as any)[0].id;
    assert.equal((await api('acct', 'POST', '/bank/classify', { ids: [line], classification: 'PURCHASE' })).status, 403, 'the accountant never labels a statement line');
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [line], classification: 'PURCHASE' })).status, 200);
    t = await tasks('sa');
    assert.equal(group(t, 'BANK_UNCLASSIFIED').total, 1);
    assert.equal(group(t, 'BANK_TO_BOOK').total, 1); assert.equal(group(t, 'BANK_TO_BOOK').items[0].action.label, 'Ghi sổ');
    await noBankForAccountant();
  });

  await test('B5: a bank payment older than 3 days with no statement line, and spending without a receipt for over 7 days, are listed', async () => {
    const e = await postedExpense('450000');
    assert.equal((await api('acct', 'POST', `/entries/${e}/payments`, { id: randomUUID(), version: await entryVersion(e), amount: '450000', date: day(-5), method: 'BANK', reference: `OLD-${tag}`, note: '' })).status, 200);
    await db.$executeRaw`UPDATE "AccountingEntry" SET "createdAt"=NOW()-INTERVAL '9 days' WHERE "id"=${e}`;
    const t = await tasks('sa');
    assert.ok(group(t, 'BANK_NOT_ON_STATEMENT').items.some((i: any) => i.action.target.id === e));
    assert.ok(group(t, 'MISSING_DOCUMENT').items.some((i: any) => i.id === e || i.action?.target?.id === e), JSON.stringify(group(t, 'MISSING_DOCUMENT')));
    // the accountant still gets the receipt task (records are theirs), never the statement one
    const mine = await tasks('acct');
    assert.ok(group(mine, 'MISSING_DOCUMENT').items.some((i: any) => i.id === e || i.action?.target?.id === e));
    assert.equal(group(mine, 'BANK_NOT_ON_STATEMENT'), undefined);
  });

  await test('weekly statements: a bank payment the imported statements do not reach yet is not reported; it is once they do', async () => {
    const e = await postedExpense('230000');
    assert.equal((await api('acct', 'POST', `/entries/${e}/payments`, { id: randomUUID(), version: await entryVersion(e), amount: '230000', date: day(-6), method: 'BANK', reference: `WK-${tag}`, note: '' })).status, 200);
    const lines = `G2-${tag}-%`;
    // the last imported statement stops the day before the payment: wait for next week's import, report nothing
    await db.$executeRaw`UPDATE "AccountingBankTransaction" SET "date"=${day(-7)}::date WHERE "accountId"=${acc} AND "reference" LIKE ${lines}`;
    let t = await tasks('sa');
    assert.ok(!(group(t, 'BANK_NOT_ON_STATEMENT')?.items ?? []).some((i: any) => i.action.target.id === e), 'the statement does not reach the payment yet');
    // a statement reaching two days past the payment: now it is a missing line or a wrong record
    await db.$executeRaw`UPDATE "AccountingBankTransaction" SET "date"=${day(-1)}::date WHERE "accountId"=${acc} AND "reference" LIKE ${lines}`;
    t = await tasks('sa');
    assert.ok(group(t, 'BANK_NOT_ON_STATEMENT').items.some((i: any) => i.action.target.id === e), 'reported once a statement covers the day');
  });

  await test('B5: groups come in the order of the work, and every group says who acts', async () => {
    const t = await tasks('sa');
    const ORDER = ['PAYROLL_ADJUSTMENT_REVIEW', 'REVIEW', 'ENTRY_ADJUSTMENT', 'IMPORT_STATEMENT', 'FUNDING_CONFIRM', 'BANK_UNCLASSIFIED', 'BANK_TO_BOOK', 'BANK_NOT_ON_STATEMENT', 'MISSING_DOCUMENT', 'PAYMENT', 'SETTLEMENT', 'DEBT_DUE', 'RETURNED', 'DRAFT', 'PAYROLL_ADJUSTMENT_WAITING'];
    const seen = t.groups.map((g: any) => ORDER.indexOf(g.id));
    assert.ok(seen.every((x: number) => x >= 0), JSON.stringify(t.groups.map((g: any) => g.id)));
    assert.deepEqual(seen, [...seen].sort((a: number, b: number) => a - b));
    for (const g of t.groups) assert.ok(g.owner, g.id);
    assert.equal(t.total, t.groups.reduce((n: number, g: any) => n + g.total, 0));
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
