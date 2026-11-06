/**
 * Hợp đồng bản nhẹ (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 2), end to end on the real Express app and real
 * PostgreSQL: the accountant creates and edits a contract (owner 07/11: the accountant may change prices; every change is
 * audited before/after), a money record and a stored paper are labelled with it, the contract adds up what was recorded and
 * actually paid in and out. Right person, wrong person (403), another company (404), double click, saving at the same moment,
 * a stale version, a bank-checked record staying checked, and the database checks behind the API.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-contracts-http.test.ts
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
process.env.RATE_LIMIT_LOGIN = process.env.RATE_LIMIT_LOGIN || '100000';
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
const PASSWORD = `AC-${randomUUID().slice(0, 12)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.log(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function login(username: string) {
  const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) });
  const j: any = await r.json().catch(() => null);
  assert.equal(r.status, 200, `login ${username}: ${JSON.stringify(j)}`);
  return j.token as string;
}
async function call(token: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
async function upload(token: string, bytes: Buffer, name: string, fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', new Blob([bytes]), name);
  const r = await fetch(root() + '/accounting/files', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const meta = (row: any) => JSON.parse(row?.metadata || '{}');
const pdf = () => Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(300)]);
const LATER = 'Chưa có chứng từ khi ghi; bổ sung sau.';

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { e: await systemRole('EMPLOYEE'), acc: await systemRole('ACCOUNTANT'), it: await systemRole('IT'), sa: await systemRole('SUPER_ADMIN'), mgr: await systemRole('MANAGER') };
  const orgA = (await db.organization.create({ data: { name: `ac-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `ac-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const users = [await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id), await mk('kt2', orgA, 'ACCOUNTANT', roles.acc.id), await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id),
    await mk('it', orgA, 'IT', roles.it.id), await mk('mgr', orgA, 'MANAGER', roles.mgr.id), await mk('e1', orgA, 'USER', roles.e.id), await mk('ktb', orgB, 'ACCOUNTANT', roles.acc.id)];
  const [tKT, tKT2, tSA, tIT, tMGR, tE1, tB] = await Promise.all(users.map((u) => login(u.username)));
  const party = async (t: string, name: string) => {
    const r = await call(t, 'POST', '/accounting/parties', { name });
    assert.equal(r.status, 201, r.text);
    return r.json.data.id as string;
  };
  const binhSon = await party(tKT, `UBND xã Bình Sơn ${tag}`);
  const vinhThong = await party(tKT, `UBND phường Vĩnh Thông ${tag}`);
  const partyB = await party(tB, `UBND xã khác ${tag}`);
  const contractRows = (org: string) => db.$queryRawUnsafe(`SELECT "id","unitPrice"::text AS "unitPrice","version" FROM "AccountingContract" WHERE "organizationId"=$1`, org) as Promise<any[]>;
  const audits = (action: string, id: string) => db.auditLog.findMany({ where: { organizationId: orgA, action, resourceId: id }, orderBy: { timestamp: 'asc' } });
  const version = async (entryId: string) => (await call(tKT, 'GET', `/accounting/entries/${entryId}`)).json.entry.version as number;
  const entry = async (kind: string, title: string, amount: string, extra: Record<string, unknown> = {}) => {
    const id = randomUUID();
    const r = await call(tKT, 'POST', '/accounting/entries', { id, kind, title: `${title} ${tag}`, partyId: binhSon, amount, date: today(), missingDocumentReason: LATER, ...extra });
    assert.equal(r.status, 201, r.text);
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${id}/transition`, { action: 'POST', version: await version(id), note: '' })).status, 200);
    return id;
  };

  await test('wrong person: an employee, a manager and IT can neither list, create, change contracts nor label a record (403)', async () => {
    for (const t of [tE1, tMGR, tIT]) {
      assert.equal((await call(t, 'GET', '/accounting/contracts')).status, 403);
      assert.equal((await call(t, 'POST', '/accounting/contracts', { id: randomUUID(), partyId: binhSon, code: 'X', unitPrice: '1' })).status, 403);
      assert.equal((await call(t, 'PUT', `/accounting/contracts/${randomUUID()}`, { version: 1, unitPrice: '2' })).status, 403);
      assert.equal((await call(t, 'POST', `/accounting/entries/${randomUUID()}/contract`, { version: 1, contractId: null })).status, 403);
    }
    assert.equal((await contractRows(orgA)).length, 0);
  });

  const contractId = randomUUID();
  await test('the accountant creates a contract; the same request again (double click) adds nothing; bad input refused', async () => {
    const body = { id: contractId, partyId: binhSon, code: '12/2026/HĐ-DV', title: 'Thu gom bao gói thuốc BVTV 2026', signedDate: '2026-03-02', endDate: '2026-12-31', unitPrice: '43.900.000', vatIncluded: false, maxKg: '9000', value: '395000000', note: '' };
    const r = await call(tKT, 'POST', '/accounting/contracts', body);
    assert.equal(r.status, 201, r.text);
    const again = await call(tKT, 'POST', '/accounting/contracts', body);
    assert.deepEqual([again.status, again.json.already], [200, true]);
    assert.equal((await contractRows(orgA)).length, 1);
    assert.equal((await contractRows(orgA))[0].unitPrice, '43900000');
    assert.equal((await audits('ACCOUNTING_CONTRACT_CREATE', contractId)).length, 1);
    // same number for the same partner: refused; the same number for another partner: fine
    assert.equal((await call(tKT2, 'POST', '/accounting/contracts', { ...body, id: randomUUID() })).status, 409);
    assert.equal((await call(tKT2, 'POST', '/accounting/contracts', { ...body, id: randomUUID(), partyId: vinhThong })).status, 201);
    for (const bad of [{ partyId: '' }, { code: '' }, { unitPrice: '-5' }, { unitPrice: 'abc' }, { maxKg: '0' }, { signedDate: '2026-05-01', endDate: '2026-04-01' }, { signedDate: '2026-02-30' }])
      assert.equal((await call(tKT, 'POST', '/accounting/contracts', { ...body, id: randomUUID(), code: `K-${randomUUID().slice(0, 4)}`, ...bad })).status, 400, JSON.stringify(bad));
    assert.equal((await call(tKT, 'POST', '/accounting/contracts', { ...body, id: randomUUID(), code: 'B-1', partyId: partyB })).status, 404, "another company's partner");
  });

  await test('the accountant changes the price (no owner approval, by the owner\'s choice); before/after audited; same values write nothing; stale version refused', async () => {
    const list = (await call(tKT, 'GET', '/accounting/contracts')).json.data;
    const c = list.find((x: any) => x.id === contractId);
    assert.deepEqual([c.code, c.partyName, c.unitPrice, c.maxKg, c.value, c.version], ['12/2026/HĐ-DV', `UBND xã Bình Sơn ${tag}`, '43900000', '9000', '395000000', 1]);
    const r = await call(tKT, 'PUT', `/accounting/contracts/${contractId}`, { version: 1, unitPrice: '45000000', value: '405000000' });
    assert.deepEqual([r.status, r.json.version, r.json.already], [200, 2, false], r.text);
    const log = (await audits('ACCOUNTING_CONTRACT_UPDATE', contractId))[0];
    assert.deepEqual([meta(log).before.unitPrice, meta(log).after.unitPrice, meta(log).before.value, meta(log).after.value], ['43900000', '45000000', '395000000', '405000000']);
    const same = await call(tKT, 'PUT', `/accounting/contracts/${contractId}`, { version: 2, unitPrice: '45.000.000' });
    assert.deepEqual([same.status, same.json.already], [200, true]);
    assert.equal((await call(tKT2, 'PUT', `/accounting/contracts/${contractId}`, { version: 1, note: 'cũ' })).status, 409, 'stale version');
    assert.equal((await call(tSA, 'PUT', `/accounting/contracts/${contractId}`, { version: 2, note: 'Chủ ghi chú' })).status, 200, 'SUPER_ADMIN too');
    assert.equal((await audits('ACCOUNTING_CONTRACT_UPDATE', contractId)).length, 2);
  });

  await test('saving at the same moment from two screens on the same version: one lands, the other is told to reload', async () => {
    const v = (await call(tKT, 'GET', `/accounting/contracts/${contractId}`)).json.contract.version;
    const [a, b] = await Promise.all([
      call(tKT, 'PUT', `/accounting/contracts/${contractId}`, { version: v, title: 'Tên A' }),
      call(tKT2, 'PUT', `/accounting/contracts/${contractId}`, { version: v, title: 'Tên B' }),
    ]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  });

  let income = '', fuel = '';
  await test('records are labelled with the contract; the contract adds up recorded and paid money in and out; a bank-checked record stays checked', async () => {
    income = await entry('RECEIVABLE', 'Xã Bình Sơn trả đợt 1', '89540000', { dueDate: today() });
    fuel = await entry('EXPENSE', 'Xăng chuyến Bình Sơn', '1250000');
    const cancelled = await entry('EXPENSE', 'Ghi nhầm', '999');
    for (const id of [income, fuel]) {
      const r = await call(tKT, 'POST', `/accounting/entries/${id}/contract`, { version: await version(id), contractId });
      assert.deepEqual([r.status, r.json.already], [200, false], r.text);
    }
    const again = await call(tKT, 'POST', `/accounting/entries/${fuel}/contract`, { version: await version(fuel), contractId });
    assert.equal(again.json.already, true, 'double click');
    const hist = await db.accountingHistory.findMany({ where: { entryId: fuel, action: 'CONTRACT_LINK' } });
    assert.equal(hist.length, 1);
    // money actually moved: the xã paid 50 million of the receivable, the fuel was paid in cash
    const pay = async (id: string, amount: string, ref: string) =>
      call(tKT, 'POST', `/accounting/entries/${id}/payments`, { id: randomUUID(), version: await version(id), amount, date: today(), method: 'CASH', reference: `${ref}-${tag}`, note: '', bankBalanceAfter: '' });
    const p1 = await pay(income, '50000000', 'PT');
    assert.equal(p1.status, 200, p1.text);
    const p2 = await pay(fuel, '1250000', 'PC');
    assert.equal(p2.status, 200, p2.text);
    // a cancelled record labelled earlier is not counted
    await call(tKT, 'POST', `/accounting/entries/${cancelled}/contract`, { version: await version(cancelled), contractId });
    await db.$executeRawUnsafe(`UPDATE "AccountingEntry" SET "status"='CANCELLED' WHERE "id"=$1`, cancelled);
    const d = (await call(tKT, 'GET', `/accounting/contracts/${contractId}`)).json;
    assert.deepEqual([d.contract.entries, d.contract.inTotal, d.contract.inPaid, d.contract.outTotal, d.contract.outPaid], [2, '89540000', '50000000', '1250000', '1250000']);
    assert.equal(d.entries.length, 3, 'the detail lists every labelled record, the cancelled one too');
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${cancelled}/contract`, { version: await version(cancelled), contractId: null })).status, 409, 'cancelled record');
    // a record checked against the bank at its current version stays checked after the label changes
    const v = await version(fuel);
    await db.$executeRawUnsafe(`UPDATE "AccountingEntry" SET "reconciledVersion"="version" WHERE "id"=$1`, fuel);
    const unlabel = await call(tKT, 'POST', `/accounting/entries/${fuel}/contract`, { version: v, contractId: null });
    assert.equal(unlabel.status, 200, unlabel.text);
    const row = (await db.$queryRawUnsafe(`SELECT "version","reconciledVersion","contractId" FROM "AccountingEntry" WHERE "id"=$1`, fuel) as any[])[0];
    assert.deepEqual([row.version, row.reconciledVersion, row.contractId], [v + 1, v + 1, null]);
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${fuel}/contract`, { version: v, contractId })).status, 409, 'stale version');
  });

  await test('papers of a contract: a stored file takes the contract\'s partner; the store lists the contract\'s papers and its records\' receipts; a wrong partner is refused', async () => {
    const f = await upload(tKT, pdf(), 'Hợp đồng 12-2026.pdf', { kind: 'CONTRACT', contractId });
    assert.equal(f.status, 201, f.text);
    assert.deepEqual([f.json.contractId, f.json.partyId], [contractId, binhSon]);
    const v = await version(income);
    const form = new FormData(); form.append('version', String(v)); form.append('file', new Blob([Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), randomBytes(500)])]), 'Biên nhận xã.jpg');
    assert.equal((await fetch(root() + `/accounting/entries/${income}/documents`, { method: 'POST', headers: { authorization: `Bearer ${tKT}` }, body: form })).status, 201);
    const papers = (await call(tKT, 'GET', `/accounting/library?contractId=${contractId}`)).json.data;
    assert.deepEqual(papers.map((p: any) => p.origin).sort(), ['ENTRY', 'FILE']);
    assert.ok(papers.every((p: any) => p.contractCode === '12/2026/HĐ-DV'));
    const other = await upload(tKT2, pdf(), 'giay.pdf', {});
    assert.equal((await call(tKT, 'PATCH', `/accounting/files/${other.json.id}`, { partyId: vinhThong, contractId })).status, 400, 'partner of another contract');
    assert.equal((await call(tKT, 'GET', '/accounting/contracts')).json.data.find((x: any) => x.id === contractId).documents, 1);
  });

  await test('another company: it sees none of our contracts and cannot read, change or use them (404)', async () => {
    assert.deepEqual((await call(tB, 'GET', '/accounting/contracts')).json.data, []);
    assert.equal((await call(tB, 'GET', `/accounting/contracts/${contractId}`)).status, 404);
    assert.equal((await call(tB, 'PUT', `/accounting/contracts/${contractId}`, { version: 9, note: 'x' })).status, 404);
    const own = await upload(tB, pdf(), 'b.pdf', {});
    assert.equal((await call(tB, 'PATCH', `/accounting/files/${own.json.id}`, { contractId })).status, 404);
    assert.equal((await call(tB, 'POST', `/accounting/entries/${income}/contract`, { version: 1, contractId: null })).status, 404);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingFile" SET "contractId"=$1 WHERE "id"=$2`, contractId, own.json.id), /AccountingFile_contract_fkey|foreign key/i);
  });

  await test('the database itself refuses a negative price, a zero quantity and an end before the signing date', async () => {
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingContract" SET "unitPrice"=-1 WHERE "id"=$1`, contractId), /unitPrice_check|check constraint/i);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingContract" SET "maxKg"=0 WHERE "id"=$1`, contractId), /maxKg_check|check constraint/i);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingContract" SET "endDate"='2026-01-01' WHERE "id"=$1`, contractId), /dates_check/);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (hợp đồng; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
