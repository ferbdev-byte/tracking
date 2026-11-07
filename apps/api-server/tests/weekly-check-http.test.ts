/**
 * Đối chiếu tuần (owner, 07/11/2026) at GET /bank-integration/metrics → accounts[].weeks — real Express app, real login/roles,
 * real PostgreSQL built from the migrations. The owner's words: "số dư đầu + tiền nhận − khoản kế toán đã ghi = số dư phải có,
 * so với số dư ACB thật; lệch thì chỉ ra biến động chưa có hồ sơ".
 *
 * Proves: a week whose movements all have their record matches; a movement with no record makes the week differ by exactly its
 * amount and is listed; one press in Biến động ACB fixes the week; a bank record no movement shows is listed too; declaring the
 * opening balance is one PUT that only the SUPER_ADMIN may send, and a second identical send writes nothing; the accountant and
 * another organisation never see the figures.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/weekly-check-http.test.ts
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
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { weekOf } = require('../src/services/bank/metrics');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `WK-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const plus = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `wk-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `wkb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(res.status, 200, `login ${key}`);
    tokens[key] = (await res.json()).token;
  };
  await mk('sa', 'SUPER_ADMIN', org.id); await mk('acct', 'ACCOUNTANT', org.id); await mk('saB', 'SUPER_ADMIN', orgB.id);
  const acc = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
  const metrics = async (who = 'sa') => { const r = await call(who, 'GET', '/bank-integration/metrics'); assert.equal(r.status, 200, JSON.stringify(r.json)); return r.json; };
  let n = 0;
  const line = async (d: string, direction: 'IN' | 'OUT', amount: string, balanceAfter: string) => {
    const reference = `WK-${tag}-${++n}`;
    const r = await acc('sa', 'POST', '/bank/import', { accountId: account.id, rows: [{ date: d, reference, direction, amount, balanceAfter, description: `Noi dung ${reference}` }] });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${reference}`) as any)[0].id as string;
  };
  const confirm = async (lineId: string, classification: string) => {
    const r = await acc('sa', 'POST', `/bank/${lineId}/confirm`, { id: randomUUID(), classification, category: 'Vận hành', noParty: true });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  };

  // The accountant's own ACB account: in a person's name, counted in the company books (the model the owner described).
  const created = await acc('sa', 'POST', '/accounts', { name: 'ACB kế toán', bankName: 'ACB', accountLast4: '4321', holderType: 'PERSONAL', holderNote: 'Kế toán', bookTreatment: 'COMPANY', confirmDistinct: true });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  let account = created.json.data;
  const thisWeek = weekOf(today);
  const lastWeek = weekOf(plus(thisWeek.from, -1));
  const weeksOf = async (who = 'sa') => (await metrics(who)).accounts.find((a: any) => a.account.id === account.id)?.weeks ?? [];

  await test('Khai số dư đầu: một lần PUT, chỉ SUPER_ADMIN; gửi lại y hệt không ghi thêm', async () => {
    const body = { version: account.version, openingDate: lastWeek.from, openingBalance: '10000000', companyOpeningBalance: '10000000' };
    const byAccountant = await acc('acct', 'PUT', `/accounts/${account.id}`, body);
    assert.equal(byAccountant.status, 403);
    const ok = await acc('sa', 'PUT', `/accounts/${account.id}`, body);
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.data.openingBalance, '10000000'); assert.equal(ok.json.data.openingDate, lastWeek.from);
    const again = await acc('sa', 'PUT', `/accounts/${account.id}`, body);
    assert.equal(again.status, 409); assert.equal(again.json.code, 'STALE_VERSION');
    const audits = await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_UPDATE', resourceId: account.id } });
    assert.equal(audits, 1);
    account = ok.json.data;
  });

  let waiting = '';
  await test('Tuần trước: mọi biến động đều có hồ sơ → Khớp; số dư đầu tuần là số khai', async () => {
    await confirm(await line(lastWeek.from, 'IN', '100000000', '110000000'), 'FUNDING');
    await confirm(await line(plus(lastWeek.from, 1), 'OUT', '20000000', '90000000'), 'EXPENSE');
    const w = (await weeksOf()).find((x: any) => x.from === lastWeek.from);
    assert.ok(w, 'last week is listed');
    assert.equal(w.to, lastWeek.to);
    assert.equal(w.start, '10000000'); assert.equal(w.recordedIn, '100000000'); assert.equal(w.recordedOut, '20000000');
    assert.equal(w.expected, '90000000'); assert.equal(w.end, '90000000'); assert.equal(w.endReported, true);
    assert.equal(w.difference, '0'); assert.equal(w.state, 'MATCH'); assert.equal(w.unrecorded.count, 0);
  });

  await test('Tuần này: một biến động chưa có hồ sơ → lệch đúng số tiền đó và được chỉ ra', async () => {
    waiting = await line(today, 'OUT', '5000000', '85000000');
    const w = (await weeksOf()).find((x: any) => x.from === thisWeek.from);
    assert.equal(w.start, '90000000', 'start = the bank balance at the end of last week');
    assert.equal(w.expected, '90000000'); assert.equal(w.end, '85000000');
    assert.equal(w.difference, '-5000000'); assert.equal(w.state, 'MISMATCH');
    assert.equal(w.unrecorded.count, 1); assert.equal(w.unrecorded.out, '5000000');
    assert.equal(w.unrecorded.items[0].id, waiting); assert.equal(w.unrecorded.items[0].amount, '5000000');
    const lw = (await weeksOf()).find((x: any) => x.from === lastWeek.from);
    assert.equal(lw.state, 'MATCH', 'last week is unchanged');
  });

  await test('Bấm xác nhận ở Biến động ACB → tuần này Khớp; bấm lần hai không ghi thêm', async () => {
    const id = randomUUID();
    const first = await acc('sa', 'POST', `/bank/${waiting}/confirm`, { id, classification: 'EXPENSE', category: 'Vận hành', noParty: true });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    const second = await acc('sa', 'POST', `/bank/${waiting}/confirm`, { id, classification: 'EXPENSE', category: 'Vận hành', noParty: true });
    assert.equal(second.status, 200); assert.equal(second.json.replay, true);
    const w = (await weeksOf()).find((x: any) => x.from === thisWeek.from);
    assert.equal(w.difference, '0'); assert.equal(w.state, 'MATCH'); assert.equal(w.recordedOut, '5000000');
    const entries = await db.accountingEntry.count({ where: { organizationId: org.id } });
    assert.equal(entries, 2, 'two records: the 20 tr and the 5 tr payments (funding makes none)');
  });

  await test('Hồ sơ ghi chuyển khoản mà ACB chưa có biến động → lệch và được chỉ ra', async () => {
    const entryId = randomUUID();
    assert.equal((await acc('acct', 'POST', '/entries', { id: entryId, kind: 'EXPENSE', title: 'Mua dầu', noParty: false, party: 'Cây xăng', category: 'Vận hành', amount: '1500000', date: today, missingDocumentReason: 'Chờ hóa đơn' })).status, 201);
    let e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    assert.equal((await acc('acct', 'POST', `/entries/${entryId}/transition`, { version: e.version, action: 'POST' })).status, 200);
    e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    const paid = await acc('acct', 'POST', `/entries/${entryId}/payments`, { id: randomUUID(), version: e.version, amount: '1500000', date: today, method: 'BANK', accountId: account.id, reference: `DAU-${tag}`, note: '' });
    assert.equal(paid.status, 200, JSON.stringify(paid.json));
    const w = (await weeksOf()).find((x: any) => x.from === thisWeek.from);
    assert.equal(w.recordedOut, '6500000'); assert.equal(w.expected, '83500000'); assert.equal(w.end, '85000000');
    assert.equal(w.difference, '1500000'); assert.equal(w.state, 'MISMATCH');
    assert.equal(w.orphans.count, 1); assert.equal(w.orphans.items[0].entryId, entryId); assert.equal(w.orphans.items[0].amount, '1500000');
  });

  await test('Kế toán không xem số liệu (403); tổ chức khác không thấy tài khoản này', async () => {
    const r = await call('acct', 'GET', '/bank-integration/metrics');
    assert.equal(r.status, 403); assert.equal(r.json.code, 'OWNER_ONLY');
    const other = await metrics('saB');
    assert.ok(!other.accounts.some((a: any) => a.account.id === account.id));
    assert.ok(!JSON.stringify(other).includes('85000000'));
    const put = await call('saB', 'PUT', `/accounting/accounts/${account.id}`, { version: account.version, openingDate: today, openingBalance: '1', companyOpeningBalance: '1' });
    assert.equal(put.status, 404);
  });

  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  return failed.length;
}

main()
  .then(async (failed) => { await db.$disconnect(); server.close(); process.exit(failed ? 1 : 0); })
  .catch(async (e) => { console.error(e); await db.$disconnect(); server.close(); process.exit(1); });
