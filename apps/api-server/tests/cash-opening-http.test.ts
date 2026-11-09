/**
 * Tiền mặt đầu kỳ (owner 09/11/2026): "Tiền mặt theo sổ" went negative because the cash already in the box before the books
 * started was never written anywhere. The SUPER_ADMIN now declares the cash counted at the start of day D; the figure is that
 * count plus every cash movement from D on (what moved before D is already in the count). Real Express app, real logins and
 * roles, real PostgreSQL built by `prisma migrate deploy`.
 *  - right person (SUPER_ADMIN), wrong person 403 (ACCOUNTANT, IT, EMPLOYEE), another company untouched;
 *  - the same press again changes nothing; two presses at once give one cash fund;
 *  - no future day, no negative count; two funds opened on different days are said, never added up.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/cash-opening-http.test.ts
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

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `CO-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function acc(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(`${root()}/accounting${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const day = (offset = 0) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `cashopen-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `cashopenb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string, fullName: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id, 'Chủ doanh nghiệp'),
    acct: await mk('acct', 'ACCOUNTANT', org.id, 'Trần Thị Ngọc'),
    it: await mk('it', 'IT', org.id, 'Kỹ thuật'),
    emp: await mk('emp', 'EMPLOYEE', org.id, 'Nhân viên kho'),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id, 'Chủ B'),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  /** create → ghi nhận → ghi tiền mặt, as the screens do */
  const recordCash = async (kind: 'INCOME' | 'EXPENSE', amount: string, date: string) => {
    const id = randomUUID();
    const r = await acc('acct', 'POST', '/entries', { id, kind, title: kind === 'INCOME' ? 'Bán sắt' : 'Mua dầu', noParty: true, category: 'Khác', amount, date, note: '', missingDocumentReason: kind === 'EXPENSE' ? 'Chưa có chứng từ khi ghi; bổ sung sau.' : '' });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal((await acc('acct', 'POST', `/entries/${id}/transition`, { action: 'POST', version: 1 })).status, 200);
    assert.equal((await acc('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), amount, date, method: 'CASH', reference: `PT-${randomUUID().slice(0, 8)}`, version: 2 })).status, 200);
  };
  const cash = async (who = 'acct') => (await acc(who, 'GET', '/cash')).json.data;
  const funds = async (orgId = org.id) => db.$queryRaw`SELECT "id","name","type","bookTreatment","holderType","openingBalance"::text AS amount,"openingDate"::text AS date,"version" FROM "AccountingAccount" WHERE "organizationId"=${orgId} AND "type"='CASH' ORDER BY "createdAt"` as Promise<any[]>;
  const audits = async () => db.auditLog.count({ where: { organizationId: org.id, action: { startsWith: 'ACCOUNTING_ACCOUNT_' } } });

  await test('Chưa khai: tiền mặt theo sổ = mọi khoản tiền mặt đã ghi (−3.000.000 khi đã chi mà chưa ghi tiền có sẵn)', async () => {
    await recordCash('EXPENSE', '3000000', day(-2));
    const c = await cash();
    assert.equal(c.balance, '-3000000');
    assert.equal(c.opening, null);
    assert.equal(c.openingProblem, null);
    assert.equal(c.beforeOpening, 0);
    assert.equal(c.since, day(-2));
  });

  await test('Sai người: kế toán, IT, nhân viên không khai được (403), không có gì được ghi', async () => {
    for (const who of ['acct', 'it', 'emp']) {
      const r = await acc(who, 'POST', '/cash/opening', { amount: '5000000', date: day(-2) });
      assert.equal(r.status, 403, `${who}: ${JSON.stringify(r.json)}`);
    }
    assert.equal((await funds()).length, 0);
    assert.equal(await audits(), 0);
  });

  await test('Dữ liệu sai: ngày tương lai, số âm, số có dấu chấm, thiếu số → 400, không có gì được ghi', async () => {
    assert.equal((await acc('sa', 'POST', '/cash/opening', { amount: '5000000', date: day(1) })).status, 400);
    for (const amount of ['-1', '5.000.000', '', undefined, 5000000]) {
      const r = await acc('sa', 'POST', '/cash/opening', { amount, date: day(-2) });
      assert.equal(r.status, 400, `${String(amount)}: ${JSON.stringify(r.json)}`);
      assert.equal(r.json.code, 'OPENING_AMOUNT');
    }
    assert.equal((await funds()).length, 0);
  });

  await test('Đúng người: chủ khai 5.000.000 đếm được đầu ngày D → tạo "Quỹ tiền mặt công ty", số theo sổ = 5tr + các khoản từ ngày D', async () => {
    await recordCash('INCOME', '15000000', day(-5)); // before D: already in the counted cash, left out
    const r = await acc('sa', 'POST', '/cash/opening', { amount: '5000000', date: day(-2) });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json.data.opening, { amount: '5000000', date: day(-2) });
    assert.equal(r.json.data.balance, '2000000', '5.000.000 counted at the start of D, minus the 3.000.000 paid on D');
    assert.equal(r.json.data.beforeOpening, 1, 'the sale before D is not counted twice');
    assert.equal(r.json.data.since, day(-2));
    const f = await funds();
    assert.equal(f.length, 1);
    assert.deepEqual([f[0].name, f[0].bookTreatment, f[0].holderType, f[0].amount, f[0].date], ['Quỹ tiền mặt công ty', 'COMPANY', 'COMPANY', '5000000', day(-2)]);
    const c = await cash('acct');
    assert.equal(c.balance, '2000000', 'the accountant sees the same figure');
    const hidden = (await acc('acct', 'GET', '/accounts')).json.data.find((a: any) => a.type === 'CASH');
    assert.equal(hidden.openingBalance, null, 'account balances stay the owner\'s in the catalogue (06/11)');
    const log = await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_CREATE', actorUserId: users.sa.id } });
    assert.ok(log, 'who and when: AuditLog');
    assert.match(String(log.metadata), /5000000/);
  });

  await test('Bấm lại cùng số và ngày: không đổi gì (không thêm phiên bản, không thêm nhật ký)', async () => {
    const before = await funds(); const logs = await audits();
    const r = await acc('sa', 'POST', '/cash/opening', { amount: '5000000', date: day(-2) });
    assert.equal(r.status, 200);
    assert.equal((await funds())[0].version, before[0].version);
    assert.equal(await audits(), logs);
  });

  await test('Sửa số đầu kỳ: 6.000.000 → số theo sổ 3.000.000, nhật ký giữ số trước và sau', async () => {
    const r = await acc('sa', 'POST', '/cash/opening', { amount: '6000000', date: day(-2) });
    assert.equal(r.status, 200);
    assert.equal(r.json.data.balance, '3000000');
    const log = await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_UPDATE' }, orderBy: { timestamp: 'desc' } });
    assert.match(String(log.metadata), /"before":\{[^}]*"openingBalance":"5000000"/);
    assert.match(String(log.metadata), /"after":\{[^}]*"openingBalance":"6000000"/);
  });

  await test('Công ty khác: chủ B bấm đồng thời hai lần → một quỹ; số của công ty A không đổi', async () => {
    const [x, y] = await Promise.all([
      acc('saB', 'POST', '/cash/opening', { amount: '1000000', date: day(-1) }),
      acc('saB', 'POST', '/cash/opening', { amount: '1000000', date: day(-1) }),
    ]);
    assert.deepEqual([x.status, y.status], [200, 200], JSON.stringify([x.json, y.json]));
    assert.equal((await funds(orgB.id)).length, 1, 'two presses at once: one cash fund');
    assert.equal((await cash('saB')).balance, '1000000');
    assert.equal((await cash('acct')).balance, '3000000', 'company A untouched');
  });

  await test('Hai quỹ tiền mặt khai khác ngày: không cộng đoán, báo rõ; khai nhanh bị chặn (409)', async () => {
    const second = await acc('sa', 'POST', '/accounts', { name: 'Quỹ kho Long Xuyên', type: 'CASH', holderType: 'COMPANY', bookTreatment: 'COMPANY', openingBalance: '1000000', openingDate: day(-1) });
    assert.equal(second.status, 201, JSON.stringify(second.json));
    const c = await cash();
    assert.equal(c.opening, null);
    assert.match(c.openingProblem, /ngày đầu kỳ khác nhau/);
    const r = await acc('sa', 'POST', '/cash/opening', { amount: '6000000', date: day(-2) });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, 'CASH_FUNDS_MANY');
    // same day for both: added up
    const v = second.json.data.version;
    assert.equal((await acc('sa', 'PUT', `/accounts/${second.json.data.id}`, { openingDate: day(-2), version: v })).status, 200);
    const both = await cash();
    assert.deepEqual(both.opening, { amount: '7000000', date: day(-2) });
    assert.equal(both.balance, '4000000');
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
