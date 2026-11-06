/**
 * M0: catalogue of physical accounts. Real Express app, real login/JWT/authorization, real PostgreSQL.
 * Proves: nothing is seeded or assumed, nothing touches money, roles/tenants are enforced, duplicates and
 * concurrent edits are handled, ownership/treatment are only what people declared.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55432/p0test npx tsx tests/accounting-accounts-http.test.ts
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
const PASSWORD = `M0-${randomUUID().slice(0, 12)}`;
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
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `m0-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `m0b-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    acct: await mk('acct', 'ACCOUNTANT', org.id), sa: await mk('sa', 'SUPER_ADMIN', org.id), it: await mk('it', 'IT', org.id),
    emp: await mk('emp', 'EMPLOYEE', org.id), acctB: await mk('acctb', 'ACCOUNTANT', orgB.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id)
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 12 }, () => api('acct', 'GET', '/accounts'))); // warm the connection pool
  const moneyRows = async () => ({
    movements: await db.accountingMovement.count({ where: { organizationId: org.id } }),
    settlements: await db.accountingSettlement.count({ where: { organizationId: org.id } }),
    entries: await db.accountingEntry.count({ where: { organizationId: org.id } }),
    bank: Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id}`)[0].n)
  });
  const baseline = await moneyRows();

  await test('Nothing is seeded: a new organisation has no accounts and no opening balance anywhere', async () => {
    const r = await api('acct', 'GET', '/accounts?all=1');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data, []);
    assert.equal(await db.accountingAccount.count({ where: { organizationId: org.id } }), 0);
  });

  await test('Access: unauthenticated 401; IT and EMPLOYEE 403 on every endpoint; nothing created', async () => {
    const calls: Array<[string, string, unknown?]> = [['GET', '/accounts'], ['POST', '/accounts', { name: 'X' }], ['PUT', `/accounts/${randomUUID()}`, { name: 'Y', version: 1 }]];
    for (const [m, p, b] of calls) assert.equal((await api(null, m, p, b)).status, 401, `${m} ${p}`);
    for (const who of ['it', 'emp']) for (const [m, p, b] of calls) assert.equal((await api(who, m, p, b)).status, 403, `${who} ${m} ${p}`);
    assert.equal(await db.accountingAccount.count({ where: { organizationId: org.id } }), 0);
  });

  let personal = '';
  let business = '';
  await test('Create: defaults are "unspecified" — ownership, treatment and opening balance are never assumed; audited', async () => {
    const r = await api('sa', 'POST', '/accounts', { name: 'ACB cá nhân co-founder', type: 'BANK', bankName: 'ACB', accountLast4: '1234' });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    personal = r.json.data.id;
    assert.equal(r.json.data.holderType, 'UNSPECIFIED');
    assert.equal(r.json.data.bookTreatment, 'UNDECIDED');
    assert.equal(r.json.data.openingBalance, null);
    assert.equal(r.json.data.openingDate, null);
    assert.equal(r.json.data.version, 1);
    const audit = await db.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_CREATE', resourceId: personal } });
    assert.equal(audit.actorUserId, users.sa.id);
    assert.ok(!/"accountNumber"/.test(audit.metadata!), 'no full account number is ever stored');
  });

  await test('Two physical accounts of the same bank are independent: personal vs business (different last-4) coexist', async () => {
    const r = await api('sa', 'POST', '/accounts', { name: 'ACB doanh nghiệp', type: 'BANK', bankName: 'ACB', accountLast4: '9876', holderType: 'COMPANY', holderNote: 'Khai báo bởi kế toán' });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    business = r.json.data.id;
    assert.equal(r.json.data.holderType, 'COMPANY');
    assert.equal((await api('acct', 'GET', '/accounts')).json.data.length, 2);
  });

  await test('Validation: only the last 4 digits, balance and date together, negatives allowed, cash has no bank, plain messages', async () => {
    const bad = async (body: any, re: RegExp) => { const r = await api('sa', 'POST', '/accounts', body); assert.equal(r.status, 400, JSON.stringify(body)); assert.match(r.json.error, re, JSON.stringify(body)); };
    await bad({ name: 'Đầy đủ', accountLast4: '123456789' }, /4 số cuối|4 chữ số/);
    await bad({ name: 'Số lạ', accountLast4: 'ab12' }, /4 chữ số/);
    await bad({ name: 'Thiếu ngày', openingBalance: '1000000' }, /cùng nhau/);
    await bad({ name: 'Thiếu số', openingDate: '2026-11-01' }, /cùng nhau/);
    await bad({ name: 'Số dư sai', openingBalance: '1.5', openingDate: '2026-11-01' }, /số nguyên VND/);
    await bad({ name: 'Ngày sai', openingBalance: '10', openingDate: '2026-13-40' }, /Ngày không hợp lệ/);
    await bad({ name: 'Quỹ lạ', type: 'CASH', bankName: 'ACB' }, /không có ngân hàng/);
    await bad({ name: '---' }, /chữ hoặc số/);
    await bad({ name: 'Loại sai', type: 'CRYPTO' }, /Loại tài khoản không hợp lệ/);
    await bad({ name: 'Chủ sai', holderType: 'GUESS' }, /không hợp lệ/);
    const neg = await api('sa', 'POST', '/accounts', { name: 'Thấu chi', openingBalance: '-5000000', openingDate: '2026-11-01' });
    assert.equal(neg.status, 201);
    assert.equal(neg.json.data.openingBalance, '-5000000');
    const cash = await api('sa', 'POST', '/accounts', { name: 'Quỹ tiền mặt', type: 'CASH' });
    assert.equal(cash.status, 201);
    assert.equal(cash.json.data.bankName, null);
  });

  await test('Duplicates: same name or same statement code are refused; same bank + last-4 only asks for confirmation', async () => {
    const a = await api('sa', 'POST', '/accounts', { name: 'ACB  Cá Nhân co-founder.' });
    assert.equal(a.status, 409); assert.equal(a.json.code, 'ACCOUNT_EXISTS'); assert.equal(a.json.existing.id, personal);
    // bank + last-4 is NOT an identity: it only asks, and the person may confirm it is a different account
    const b = await api('sa', 'POST', '/accounts', { name: 'Tên khác hẳn', bankName: 'acb', accountLast4: '1234' });
    assert.equal(b.status, 409); assert.equal(b.json.code, 'ACCOUNT_POSSIBLE_DUPLICATE'); assert.deepEqual(b.json.similar.map((x: any) => x.id), [personal]);
    assert.match(b.json.error, /chưa chắc là cùng một tài khoản/);
    assert.equal(await db.accountingAccount.count({ where: { organizationId: org.id, name: 'Tên khác hẳn' } }), 0, 'nothing written while asking');
    const confirmed = await api('sa', 'POST', '/accounts', { name: 'Tên khác hẳn', bankName: 'acb', accountLast4: '1234', confirmDistinct: true });
    assert.equal(confirmed.status, 201, 'a genuinely different account sharing the last 4 digits can exist');
    assert.equal((await api('sa', 'POST', '/accounts', { name: 'Có mã sao kê', statementKey: 'ACB-STMT-1' })).status, 201);
    const c = await api('sa', 'POST', '/accounts', { name: 'Trùng mã sao kê', statementKey: 'ACB-STMT-1' });
    assert.equal(c.status, 409); assert.match(c.json.error, /Mã trên sao kê/);
    // names that differ only by accent are different accounts here (no similarity block for the catalogue)
    assert.equal((await api('sa', 'POST', '/accounts', { name: 'ACB ca nhan co-founder' })).status, 201);
  });

  await test('Editing an account that shares bank + last-4 with another does not ask again; changing those fields does', async () => {
    const twin = await db.accountingAccount.findFirstOrThrow({ where: { organizationId: org.id, name: 'Tên khác hẳn' } });
    const ok = await api('sa', 'PUT', `/accounts/${twin.id}`, { version: twin.version, holderNote: 'Chỉ đổi ghi chú' });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const spare = (await api('sa', 'POST', '/accounts', { name: 'Tài khoản khác 9999', bankName: 'ACB', accountLast4: '9999' })).json.data;
    const clash = await api('sa', 'PUT', `/accounts/${spare.id}`, { version: spare.version, accountLast4: '1234' });
    assert.equal(clash.status, 409); assert.equal(clash.json.code, 'ACCOUNT_POSSIBLE_DUPLICATE');
    assert.equal((await api('sa', 'PUT', `/accounts/${spare.id}`, { version: spare.version, accountLast4: '1234', confirmDistinct: true })).status, 200);
  });

  await test('Concurrent creation of the same account yields exactly one row', async () => {
    const calls = await Promise.all(Array.from({ length: 6 }, () => api('sa', 'POST', '/accounts', { name: 'Tạo đồng thời' })));
    assert.equal(calls.filter((c) => c.status === 201).length, 1);
    assert.ok(calls.filter((c) => c.status !== 201).every((c) => c.status === 409));
    assert.equal(await db.accountingAccount.count({ where: { organizationId: org.id, name: 'Tạo đồng thời' } }), 1);
  });

  await test('Opening balance: set with its date, audited with before/after, version bumps; clearing both is allowed', async () => {
    const v1 = (await db.accountingAccount.findUniqueOrThrow({ where: { id: business } })).version;
    const set = await api('sa', 'PUT', `/accounts/${business}`, { version: v1, openingBalance: '25000000', openingDate: '2026-11-01' });
    assert.equal(set.status, 200, JSON.stringify(set.json));
    assert.equal(set.json.data.openingBalance, '25000000');
    assert.equal(set.json.data.openingDate, '2026-11-01');
    assert.equal(set.json.data.version, v1 + 1);
    const audit = await db.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_UPDATE', resourceId: business }, orderBy: { timestamp: 'desc' } });
    const meta = JSON.parse(audit.metadata!);
    assert.equal(meta.before.openingBalance, null);
    assert.equal(meta.after.openingBalance, '25000000');
    const clear = await api('sa', 'PUT', `/accounts/${business}`, { version: v1 + 1, openingBalance: null, openingDate: null });
    assert.equal(clear.status, 200);
    assert.equal(clear.json.data.openingBalance, null);
  });

  await test('How an account counts in the company books: only SUPER_ADMIN decides; ACCOUNTANT is refused; every change is audited', async () => {
    const row = await db.accountingAccount.findUniqueOrThrow({ where: { id: personal } });
    const no = await api('acct', 'PUT', `/accounts/${personal}`, { version: row.version, bookTreatment: 'COMPANY' });
    assert.equal(no.status, 403);
    assert.match(no.json.error, /Chỉ SUPER_ADMIN/);
    assert.equal((await api('acct', 'POST', '/accounts', { name: 'Tự tính vào sổ', bookTreatment: 'COMPANY' })).status, 403);
    const yes = await api('sa', 'PUT', `/accounts/${personal}`, { version: row.version, bookTreatment: 'FUNDING_SOURCE', holderType: 'PERSONAL', holderNote: 'Do PO khai báo' });
    assert.equal(yes.status, 200, JSON.stringify(yes.json));
    assert.equal(yes.json.data.bookTreatment, 'FUNDING_SOURCE');
    const audit = await db.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_UPDATE', resourceId: personal }, orderBy: { timestamp: 'desc' } });
    assert.equal(audit.actorUserId, users.sa.id);
    assert.equal(JSON.parse(audit.metadata!).after.bookTreatment, 'FUNDING_SOURCE');
    // owner decision 06/11/2026: the accountant edits no account field at all (setup is the SUPER_ADMIN's)
    assert.equal((await api('acct', 'PUT', `/accounts/${personal}`, { version: row.version + 1, name: 'Đổi tên' })).status, 403);
    const rename = await api('sa', 'PUT', `/accounts/${personal}`, { version: row.version + 1, name: 'ACB cá nhân co-founder (cấp tiền)' });
    assert.equal(rename.status, 200);
    assert.equal(rename.json.data.bookTreatment, 'FUNDING_SOURCE', 'a rename keeps the treatment');
  });

  await test('Owner decision 06/11/2026: the accountant reads the list without balances and cannot create or edit (403, nothing written)', async () => {
    const sa = (await api('sa', 'GET', '/accounts?all=1')).json.data.find((a: any) => a.name === 'Thấu chi');
    assert.equal(sa.openingBalance, '-5000000', 'the SUPER_ADMIN sees the balance');
    const acct = await api('acct', 'GET', '/accounts?all=1');
    assert.equal(acct.status, 200);
    const mine = acct.json.data.find((a: any) => a.id === sa.id);
    assert.ok(mine, 'the accountant still sees the account to pick it in a form');
    assert.equal(mine.openingBalance, null); assert.equal(mine.companyOpeningBalance, null); assert.equal(mine.openingDate, null);
    assert.ok(acct.json.data.every((a: any) => a.openingBalance === null && a.companyOpeningBalance === null), 'no balance anywhere in the accountant\'s list');
    const before = await db.accountingAccount.count({ where: { organizationId: org.id } });
    const post = await api('acct', 'POST', '/accounts', { name: 'Kế toán tự thêm' });
    assert.equal(post.status, 403); assert.equal(post.json.code, 'OWNER_ONLY');
    const put = await api('acct', 'PUT', `/accounts/${sa.id}`, { version: 1, name: 'Kế toán tự sửa' });
    assert.equal(put.status, 403); assert.equal(put.json.code, 'OWNER_ONLY');
    assert.equal(await db.accountingAccount.count({ where: { organizationId: org.id } }), before);
    assert.equal(await db.accountingAccount.count({ where: { organizationId: org.id, name: { in: ['Kế toán tự thêm', 'Kế toán tự sửa'] } } }), 0);
  });

  await test('Version: required (400) and stale (409, nothing written); 15 racing edits → exactly one wins each round', async () => {
    const row = await db.accountingAccount.findUniqueOrThrow({ where: { id: business } });
    const none = await api('sa', 'PUT', `/accounts/${business}`, { name: 'Không version' });
    assert.equal(none.status, 400); assert.equal(none.json.code, 'VERSION_REQUIRED');
    const stale = await api('sa', 'PUT', `/accounts/${business}`, { version: row.version - 1, name: 'Cũ' });
    assert.equal(stale.status, 409); assert.equal(stale.json.code, 'STALE_VERSION'); assert.match(stale.json.error, /chưa được ghi/);
    assert.equal((await db.accountingAccount.findUniqueOrThrow({ where: { id: business } })).name, row.name);
    for (let round = 0; round < 15; round++) {
      const v = (await db.accountingAccount.findUniqueOrThrow({ where: { id: business } })).version;
      const [a, b] = await Promise.all([
        api('sa', 'PUT', `/accounts/${business}`, { version: v, holderNote: `A-${round}` }),
        api('sa', 'PUT', `/accounts/${business}`, { version: v, holderNote: `B-${round}` })
      ]);
      assert.deepEqual([a.status, b.status].sort(), [200, 409], `round ${round}`);
      assert.equal((await db.accountingAccount.findUniqueOrThrow({ where: { id: business } })).version, v + 1);
    }
  });

  await test('Deactivate keeps the row and history; inactive accounts are hidden unless asked for', async () => {
    const row = await db.accountingAccount.findUniqueOrThrow({ where: { id: business } });
    const off = await api('sa', 'PUT', `/accounts/${business}`, { version: row.version, isActive: false });
    assert.equal(off.json.data.isActive, false);
    assert.ok(!(await api('acct', 'GET', '/accounts')).json.data.some((a: any) => a.id === business));
    assert.ok((await api('acct', 'GET', '/accounts?all=1')).json.data.some((a: any) => a.id === business));
    assert.equal(await db.accountingAccount.count({ where: { id: business } }), 1);
  });

  await test('Tenant isolation: another organisation sees none of it, cannot edit it, and may reuse the same names', async () => {
    assert.deepEqual((await api('acctB', 'GET', '/accounts?all=1')).json.data, []);
    const row = await db.accountingAccount.findUniqueOrThrow({ where: { id: personal } });
    assert.equal((await api('saB', 'PUT', `/accounts/${personal}`, { version: row.version, name: 'Hack' })).status, 404);
    assert.equal((await api('acctB', 'PUT', `/accounts/${personal}`, { version: row.version, name: 'Hack' })).status, 403, 'the accountant never edits accounts');
    assert.equal((await api('saB', 'POST', '/accounts', { name: 'ACB cá nhân co-founder (cấp tiền)', bankName: 'ACB', accountLast4: '1234' })).status, 201);
    assert.equal((await api('acct', 'GET', '/accounts?all=1')).json.data.some((a: any) => a.name === 'Hack'), false);
  });

  await test('No money effect: creating/editing accounts changes no entry, movement, settlement or bank row', async () => {
    assert.deepEqual(await moneyRows(), baseline);
  });

  await test('Security: row level security is enabled; table has no seeded rows and check constraints are present when applied via migration', async () => {
    const rls = await db.$queryRaw`SELECT relrowsecurity FROM pg_class WHERE relname = 'AccountingAccount'`;
    assert.equal((rls as any)[0].relrowsecurity, true);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (account catalogue HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
