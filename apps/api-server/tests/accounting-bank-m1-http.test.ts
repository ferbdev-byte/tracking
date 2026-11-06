/**
 * M1: manual bank-statement import per physical account — preview, duplicate protection, classification, filters.
 * Real Express app, real login/JWT/authorization, real PostgreSQL. Includes the full existing match flow to prove
 * M1 neither breaks it nor reconciles anything by itself.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55432/p0test npx tsx tests/accounting-bank-m1-http.test.ts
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
const PASSWORD = `M1-${randomUUID().slice(0, 12)}`;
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
const day = (o = 0) => new Date(Date.now() + 7 * 3600 * 1000 + o * 86400000).toISOString().slice(0, 10);
const sha = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `m1-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `m1b-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    acct: await mk('acct', 'ACCOUNTANT', org.id), acct2: await mk('acct2', 'ACCOUNTANT', org.id), sa: await mk('sa', 'SUPER_ADMIN', org.id), sa2: await mk('sa2', 'SUPER_ADMIN', org.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
    it: await mk('it', 'IT', org.id), emp: await mk('emp', 'EMPLOYEE', org.id), acctB: await mk('acctb', 'ACCOUNTANT', orgB.id)
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 12 }, () => api('sa', 'GET', '/accounts'))); // warm the connection pool

  const money = async () => ({
    entries: await db.accountingEntry.count({ where: { organizationId: org.id } }),
    movements: await db.accountingMovement.count({ where: { organizationId: org.id } }),
    settlements: await db.accountingSettlement.count({ where: { organizationId: org.id } })
  });
  const bankCount = async (accountId?: string) => Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND (${accountId ?? null}::text IS NULL OR "accountId"=${accountId ?? null})`)[0].n);
  const line = (ref: string, direction: 'IN' | 'OUT', amount: string, over: any = {}) => ({ date: day(-2), reference: ref, direction, amount, description: `Nội dung ${ref}`, ...over });

  const calls: Array<[string, string, unknown?]> = [['POST', '/bank/import/preview', { accountId: randomUUID(), rows: [] }], ['POST', '/bank/import', { accountId: randomUUID(), rows: [] }], ['POST', '/bank/classify', { ids: [randomUUID()], classification: 'FUNDING' }], ['GET', '/bank/imports']];
  await test('Access: unauthenticated 401; IT and EMPLOYEE 403 on every new endpoint; nothing stored', async () => {
    for (const [m, p, b] of calls) assert.equal((await api(null, m, p, b)).status, 401, `${m} ${p}`);
    for (const who of ['it', 'emp']) for (const [m, p, b] of calls) assert.equal((await api(who, m, p, b)).status, 403, `${who} ${m} ${p}`);
    assert.equal(await bankCount(), 0);
  });

  await test('Owner decision 06/11/2026: statement work belongs to the SUPER_ADMIN; the accountant gets 403 OWNER_ONLY on import, preview, labelling and the import log (the list itself is read-only for them) and nothing is stored', async () => {
    for (const who of ['acct', 'acctB']) for (const [m, p, b] of calls) {
      const r = await api(who, m, p, b);
      assert.equal(r.status, 403, `${who} ${m} ${p}`); assert.equal(r.json.code, 'OWNER_ONLY', `${who} ${m} ${p}`);
    }
    assert.equal((await api('acct', 'GET', `/bank?month=${day().slice(0, 7)}`)).status, 200, 'reading the list is allowed');
    assert.equal((await api('acct', 'POST', '/bank/import', { account: 'ACB-LEGACY', rows: [line('ACCT-1', 'IN', '1000')] })).status, 403);
    assert.equal(await bankCount(), 0);
  });

  await test('Compatibility: while the organisation has declared no account, the older free-text import still works', async () => {
    const r = await api('sa', 'POST', '/bank/import', { account: 'ACB-LEGACY', rows: [line('LEGACY-1', 'IN', '1000')] });
    assert.equal(r.status, 201); assert.equal(r.json.imported, 1);
    const row = (await db.$queryRaw`SELECT "accountId","classification","balanceAfter" FROM "AccountingBankTransaction" WHERE "reference"='LEGACY-1' AND "organizationId"=${org.id}`)[0];
    assert.equal(row.accountId, null); assert.equal(row.classification, 'UNCLASSIFIED'); assert.equal(row.balanceAfter, null);
  });

  const personal = (await api('sa', 'POST', '/accounts', { name: 'ACB cá nhân co-founder', bankName: 'ACB', accountLast4: '1234' })).json.data.id;
  const business = (await api('sa', 'POST', '/accounts', { name: 'ACB doanh nghiệp', bankName: 'ACB', accountLast4: '1234', confirmDistinct: true })).json.data.id;
  const cash = (await api('sa', 'POST', '/accounts', { name: 'Quỹ tiền mặt', type: 'CASH' })).json.data.id;
  const baseline = await money();

  await test('Once accounts exist, a statement must name one (400 ACCOUNT_REQUIRED); unknown, foreign, cash and inactive accounts are refused', async () => {
    const no = await api('sa', 'POST', '/bank/import', { account: 'ACB-LEGACY', rows: [line('X', 'IN', '5')] });
    assert.equal(no.status, 400); assert.equal(no.json.code, 'ACCOUNT_REQUIRED');
    assert.equal((await api('sa', 'POST', '/bank/import', { accountId: randomUUID(), rows: [line('X', 'IN', '5')] })).status, 404);
    const foreign = (await api('saB', 'POST', '/accounts', { name: 'Của tổ chức khác' })).json.data.id;
    assert.equal((await api('sa', 'POST', '/bank/import', { accountId: foreign, rows: [line('X', 'IN', '5')] })).status, 404);
    assert.equal((await api('sa', 'POST', '/bank/import', { accountId: cash, rows: [line('X', 'IN', '5')] })).status, 400);
    const spare = (await api('sa', 'POST', '/accounts', { name: 'Tạm ngừng' })).json.data;
    await api('sa', 'PUT', `/accounts/${spare.id}`, { version: spare.version, isActive: false });
    assert.equal((await api('sa', 'POST', '/bank/import', { accountId: spare.id, rows: [line('X', 'IN', '5')] })).status, 409);
    assert.equal(await bankCount(spare.id), 0);
  });

  await test('Preview writes nothing and reports NEW / DUPLICATE / CONFLICT / INVALID per line with plain reasons', async () => {
    const before = await bankCount();
    const rows = [line('P-1', 'IN', '1000000', { balanceAfter: '1000000' }), line('P-2', 'OUT', '250000', { balanceAfter: '750000' }), line('P-1', 'IN', '1000000', { balanceAfter: '1000000' }),
      line('P-3', 'IN', '0'), line('P-4', 'SIDEWAYS' as any, '5'), line('P-5', 'IN', '5', { date: '2099-01-01' }), line('P-2', 'OUT', '999', { balanceAfter: '750000' })];
    const r = await api('sa', 'POST', '/bank/import/preview', { accountId: business, rows, fileHash: sha() });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json.items.map((i: any) => i.status), ['NEW', 'NEW', 'DUPLICATE', 'INVALID', 'INVALID', 'INVALID', 'CONFLICT']);
    assert.match(r.json.items[2].message, /Trùng với dòng 1/);
    assert.match(r.json.items[3].message, /lớn hơn 0/);
    assert.match(r.json.items[4].message, /tiền vào hay tiền ra/);
    assert.match(r.json.items[5].message, /tương lai/);
    assert.match(r.json.items[6].message, /nội dung khác/);
    assert.deepEqual(r.json.summary, { total: 7, new: 2, duplicate: 1, conflict: 1, invalid: 3 });
    assert.equal(await bankCount(), before, 'a preview never writes');
  });

  await test('All-or-nothing: a bad line stops the whole import with a plain message and stores nothing', async () => {
    const before = await bankCount();
    const r = await api('sa', 'POST', '/bank/import', { accountId: business, rows: [line('A-1', 'IN', '100'), line('A-2', 'IN', 'abc')] });
    assert.equal(r.status, 400); assert.equal(r.json.code, 'STATEMENT_INVALID');
    assert.match(r.json.error, /chưa có dòng nào được lưu/); assert.equal(r.json.problems[0].line, 2);
    assert.equal(await bankCount(), before);
    assert.equal((await api('sa', 'POST', '/bank/import', { accountId: business, rows: Array.from({ length: 501 }, (_, i) => line(`BIG-${i}`, 'IN', '1')) })).status, 400);
  });

  const statement = [
    line('S-1', 'IN', '50000000', { balanceAfter: '50000000', description: 'Nhận tiền từ cá nhân' }),
    line('S-2', 'OUT', '12000000', { balanceAfter: '38000000', description: 'Thanh toán nhà cung cấp' }),
    line('S-3', 'IN', '3500000', { balanceAfter: '41500000', description: 'Khách hàng thanh toán' }),
    line('S-4', 'OUT', '500000', { description: 'Phí quản lý' })
  ];
  const fileHash = sha();
  await test('Import stores each line on the chosen account with balance after, unclassified and UNRECONCILED, and creates no money records', async () => {
    const r = await api('sa', 'POST', '/bank/import', { accountId: business, rows: statement, fileName: 'sao-ke-thang-10.xlsx', fileHash });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.imported, 4); assert.equal(r.json.duplicate, 0);
    const rows = await db.$queryRaw`SELECT "reference","accountId","balanceAfter","classification","movementId","referenceSource","importId","importedBy" FROM "AccountingBankTransaction" WHERE "accountId"=${business} ORDER BY "reference"`;
    assert.equal(rows.length, 4);
    for (const x of rows) { assert.equal(x.accountId, business); assert.equal(x.classification, 'UNCLASSIFIED'); assert.equal(x.movementId, null); assert.equal(x.referenceSource, 'STATEMENT'); assert.equal(x.importedBy, users.sa.id); }
    assert.equal(String(rows[0].balanceAfter), '50000000'); assert.equal(rows[3].balanceAfter, null);
    assert.deepEqual(await money(), baseline, 'no entry, movement or settlement was created');
    const imp = (await db.$queryRaw`SELECT * FROM "AccountingBankImport" WHERE "id"=${r.json.importId}`)[0];
    assert.equal(imp.rowCount, 4); assert.equal(imp.imported, 4); assert.equal(imp.fileHash, fileHash);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "action"='IMPORT' AND "detail"->>'importId'=${r.json.importId}`)[0].n), 4);
    const audit = await db.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'ACCOUNTING_BANK_IMPORT', resourceId: r.json.importId } });
    assert.equal(audit.actorUserId, users.sa.id); assert.equal(JSON.parse(audit.metadata!).imported, 4);
  });

  await test('Same statement uploaded again (also by a second SUPER_ADMIN): nothing duplicated, reported as duplicates, preview says it was imported before', async () => {
    const before = await bankCount(business);
    const pre = await api('sa2', 'POST', '/bank/import/preview', { accountId: business, rows: statement, fileHash });
    assert.equal(pre.json.summary.duplicate, 4); assert.equal(pre.json.summary.new, 0);
    assert.equal(pre.json.sameFileBefore.fileName, 'sao-ke-thang-10.xlsx');
    const again = await api('sa2', 'POST', '/bank/import', { accountId: business, rows: statement, fileHash });
    assert.equal(again.status, 201); assert.equal(again.json.imported, 0); assert.equal(again.json.duplicate, 4);
    assert.equal(await bankCount(business), before);
    // an overlapping export (2 old lines + 1 new) adds only the new line
    const overlap = await api('sa', 'POST', '/bank/import', { accountId: business, rows: [statement[2], statement[3], line('S-5', 'IN', '700000')] });
    assert.equal(overlap.json.imported, 1); assert.equal(overlap.json.duplicate, 2);
  });

  await test('Same reference with a different amount is a CONFLICT: refused, nothing changed', async () => {
    const r = await api('sa', 'POST', '/bank/import', { accountId: business, rows: [{ ...statement[0], amount: '51000000' }] });
    assert.equal(r.status, 400); assert.match(r.json.error, /nội dung khác|số tiền, ngày hoặc nội dung khác/);
    assert.equal(String((await db.$queryRaw`SELECT "amount" FROM "AccountingBankTransaction" WHERE "accountId"=${business} AND "reference"='S-1'`)[0].amount), '50000000');
  });

  await test('Concurrent upload of the same new file by several SUPER_ADMIN sessions yields every line exactly once', async () => {
    const rows = Array.from({ length: 8 }, (_, i) => line(`C-${i}`, 'IN', String(1000 + i)));
    const res = await Promise.all(Array.from({ length: 6 }, (_, i) => api(i % 2 ? 'sa' : 'sa2', 'POST', '/bank/import', { accountId: business, rows })));
    assert.ok(res.every((r) => r.status === 201), JSON.stringify(res.map((r) => r.status)));
    assert.equal(res.reduce((n, r) => n + r.json.imported, 0), 8);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "accountId"=${business} AND "reference" LIKE 'C-%'`)[0].n), 8);
  });

  await test('The same statement line on two different accounts is two different lines (each physical account has its own history)', async () => {
    const r = await api('sa', 'POST', '/bank/import', { accountId: personal, rows: [line('S-1', 'OUT', '50000000', { description: 'Chuyển cho kế toán' })] });
    assert.equal(r.status, 201); assert.equal(r.json.imported, 1);
    assert.equal(await bankCount(personal), 1);
  });

  await test('Lines without a reference get a stable generated one: re-upload is idempotent, identical lines in one file are kept apart, and they are marked GENERATED', async () => {
    const anon = (d: string) => ({ date: day(-1), direction: 'OUT', amount: '77000', description: d });
    const rows = [anon('Cà phê'), anon('Cà phê'), anon('Taxi')];
    const first = await api('sa', 'POST', '/bank/import', { accountId: personal, rows });
    assert.equal(first.json.imported, 3);
    const stored = await db.$queryRaw`SELECT "reference","referenceSource" FROM "AccountingBankTransaction" WHERE "accountId"=${personal} AND "referenceSource"='GENERATED'`;
    assert.equal(stored.length, 3); assert.equal(new Set(stored.map((s: any) => s.reference)).size, 3);
    assert.ok(stored.every((s: any) => s.reference.startsWith('AUTO-')));
    const second = await api('sa2', 'POST', '/bank/import', { accountId: personal, rows });
    assert.equal(second.json.imported, 0); assert.equal(second.json.duplicate, 3);
    const pre = await api('sa', 'POST', '/bank/import/preview', { accountId: personal, rows: [anon('Taxi')] });
    assert.equal(pre.json.items[0].referenceSource, 'GENERATED');
  });

  const lineId = async (ref: string, accountId = business) => (await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "accountId"=${accountId} AND "reference"=${ref}`)[0].id as string;

  await test('Classification: nothing is guessed (all UNCLASSIFIED); co-founder funding / revenue / expense / internal transfer are explicit human labels with direction rules', async () => {
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "classification"<>'UNCLASSIFIED'`)[0].n), 0);
    const s1 = await lineId('S-1'), s2 = await lineId('S-2'), s3 = await lineId('S-3');
    const funding = await api('sa', 'POST', '/bank/classify', { ids: [s1], classification: 'FUNDING' });
    assert.equal(funding.status, 200); assert.equal(funding.json.updated, 1);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s2], classification: 'FUNDING' })).status, 400, 'money going out cannot be funding');
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s2], classification: 'REVENUE' })).status, 400);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s3], classification: 'EXPENSE' })).status, 400, 'money coming in cannot be an expense');
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s3], classification: 'REVENUE' })).status, 200);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s2], classification: 'EXPENSE' })).status, 200);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s1, s2], classification: 'INTERNAL_TRANSFER' })).json.updated, 2, 'a transfer fits both directions');
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s1], classification: 'BANANA' })).status, 400);
    const again = await api('sa', 'POST', '/bank/classify', { ids: [s1], classification: 'INTERNAL_TRANSFER' });
    assert.equal(again.json.updated, 0); assert.equal(again.json.unchanged, 1);
    const hist = await db.$queryRaw`SELECT "detail" FROM "AccountingBankHistory" WHERE "transactionId"=${s1} AND "action"='CLASSIFY' ORDER BY "createdAt"`;
    assert.deepEqual(hist.map((h: any) => h.detail.after), ['FUNDING', 'INTERNAL_TRANSFER']);
    assert.equal(hist[1].detail.before, 'FUNDING');
    assert.ok(await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'ACCOUNTING_BANK_CLASSIFY' } }));
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [s1], classification: 'UNCLASSIFIED' })).status, 200, 'a label can be removed');
  });

  await test('Bulk classification is all-or-nothing and tenant-safe', async () => {
    const ids = [await lineId('C-0'), await lineId('C-1')];
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids, classification: 'REVENUE' })).json.updated, 2);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [...ids, randomUUID()], classification: 'FUNDING' })).status, 404);
    assert.equal((await api('saB', 'POST', '/bank/classify', { ids, classification: 'FUNDING' })).status, 404, 'another organisation cannot touch them');
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "id"=ANY(${ids}::text[]) AND "classification"='REVENUE'`)[0].n), 2);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: [], classification: 'REVENUE' })).status, 400);
    assert.equal((await api('sa', 'POST', '/bank/classify', { ids: Array.from({ length: 101 }, () => randomUUID()), classification: 'REVENUE' })).status, 400);
  });

  await test('Filters: account, direction, classification, status and date work together; rows carry account name, balance after and classification', async () => {
    const list = async (q: string) => (await api('sa', 'GET', `/bank?month=${day().slice(0, 7)}&from=${day(-30)}&to=${day(0)}&${q}`)).json;
    const all = await list(`accountId=${business}`);
    assert.ok(all.rows.every((r: any) => r.accountId === business && r.accountName === 'ACB doanh nghiệp'));
    assert.equal((await list(`accountId=${personal}`)).total, 4);
    const ins = await list(`accountId=${business}&direction=IN`);
    assert.ok(ins.total > 0 && ins.rows.every((r: any) => r.direction === 'IN'));
    const outs = await list(`accountId=${business}&direction=OUT`);
    assert.ok(outs.rows.every((r: any) => r.direction === 'OUT'));
    assert.equal(ins.total + outs.total, all.total);
    const revenue = await list(`accountId=${business}&classification=REVENUE`);
    assert.deepEqual(revenue.rows.map((r: any) => r.reference).sort(), ['C-0', 'C-1', 'S-3']);
    const unclassified = await list(`accountId=${business}&classification=UNCLASSIFIED`);
    assert.equal(unclassified.summary.unclassified, unclassified.total);
    assert.equal(unclassified.rows.find((r: any) => r.reference === 'S-4').balanceAfter, null);
    assert.equal(String(all.rows.find((r: any) => r.reference === 'S-3').balanceAfter), '41500000');
    assert.equal((await list(`accountId=${business}&state=MATCHED`)).total, 0, 'importing reconciled nothing');
    assert.equal((await list(`accountId=${business}&state=UNMATCHED`)).total, all.total);
    assert.equal((await api('sa', 'GET', `/bank?month=${day().slice(0, 7)}&accountId=not-a-uuid`)).status, 400);
    assert.equal((await api('sa', 'GET', `/bank?month=${day().slice(0, 7)}&direction=SIDE`)).status, 400);
    assert.equal((await api('sa', 'GET', `/bank?month=${day().slice(0, 7)}&classification=BANANA`)).status, 400);
    assert.equal((await api('sa', 'GET', `/bank?month=${day().slice(0, 7)}&from=${day(-1)}&to=${day(-1)}&accountId=${business}`)).json.total, 0);
  });

  await test('Tenant isolation: another organisation sees no lines, no imports, and cannot preview onto this account', async () => {
    assert.equal((await api('saB', 'GET', `/bank?month=${day().slice(0, 7)}&from=${day(-30)}&to=${day(0)}`)).json.total, 0);
    assert.deepEqual((await api('saB', 'GET', '/bank/imports')).json.data, []);
    assert.equal((await api('saB', 'POST', '/bank/import/preview', { accountId: business, rows: [line('Z', 'IN', '5')] })).status, 404);
    const imports = (await api('sa', 'GET', `/bank/imports?accountId=${business}`)).json.data;
    assert.ok(imports.length >= 1 && imports.every((i: any) => i.accountId === business));
  });

  await test('The existing match flow still works on an imported line and a matched line can no longer be re-labelled (record keeps its meaning)', async () => {
    const entryId = randomUUID();
    const make = await api('acct', 'POST', '/entries', { id: entryId, kind: 'EXPENSE', title: 'Phí quản lý tài khoản', noParty: true, category: 'Phí ngân hàng', amount: '500000', date: day(-2), missingDocumentReason: 'Sao kê ngân hàng' });
    assert.equal(make.status, 201, JSON.stringify(make.json));
    const ver = async () => (await db.accountingEntry.findUniqueOrThrow({ where: { id: entryId } })).version;
    assert.equal((await api('acct', 'POST', `/entries/${entryId}/transition`, { action: 'SUBMIT', version: await ver() })).status, 200);
    assert.equal((await api('sa', 'POST', `/entries/${entryId}/transition`, { action: 'APPROVE', version: await ver() })).status, 200);
    // P0 / B2: a bank payment always goes through an accounting account, so the owner declares the line's account as company books first.
    const s4 = await lineId('S-4');
    const s4Account = ((await db.$queryRaw`SELECT "accountId" FROM "AccountingBankTransaction" WHERE "id"=${s4}`) as any)[0].accountId as string;
    const s4Version = ((await db.$queryRaw`SELECT "version" FROM "AccountingAccount" WHERE "id"=${s4Account}`) as any)[0].version;
    assert.equal((await api('sa', 'PUT', `/accounts/${s4Account}`, { version: s4Version, bookTreatment: 'COMPANY' })).status, 200);
    const pay = await api('acct', 'POST', `/entries/${entryId}/payments`, { id: randomUUID(), version: await ver(), amount: '500000', date: day(-2), method: 'BANK', reference: 'PAY-S4', note: 'Phí', accountId: s4Account });
    assert.equal(pay.status, 200, JSON.stringify(pay.json));
    const movement = (await db.accountingMovement.findFirstOrThrow({ where: { entryId } })).id;
    const before = await money();
    const matched = await api('sa', 'POST', `/bank/${s4}/match`, { movementId: movement, confirm: true, note: 'Khớp phí quản lý' });
    assert.equal(matched.status, 200, JSON.stringify(matched.json));
    assert.deepEqual(await money(), before, 'matching creates no money');
    const relabel = await api('sa', 'POST', '/bank/classify', { ids: [s4], classification: 'EXPENSE' });
    assert.equal(relabel.status, 409); assert.match(relabel.json.error, /đã đối soát/);
    assert.equal((await api('sa', 'GET', `/bank?month=${day().slice(0, 7)}&from=${day(-30)}&to=${day(0)}&accountId=${business}&state=MATCHED`)).json.total, 1);
  });

  await test('Importing and classifying changed no entry, movement or settlement (only the explicit match flow did, and it adds none)', async () => {
    const now = await money();
    assert.equal(now.entries, baseline.entries + 1); // the single entry created in the match-flow test
    assert.equal(now.movements, baseline.movements + 1);
    assert.equal(now.settlements, baseline.settlements);
  });

  await test('Security: import table has row level security; account catalogue accepts a confirmed same-last-4 account', async () => {
    const rls = await db.$queryRaw`SELECT relrowsecurity FROM pg_class WHERE relname = 'AccountingBankImport'`;
    assert.equal((rls as any)[0].relrowsecurity, true);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (bank statements M1 HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
