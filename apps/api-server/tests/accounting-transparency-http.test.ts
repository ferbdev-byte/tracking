/**
 * Minh bạch thu chi (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 4), end to end on the real Express app and real
 * PostgreSQL: for each record of a month, three checks — paper, invoice (a stored file filed as INVOICE), bank statement
 * (money paid by transfer matched to a statement line; cash is cash) — and the counts at the top agree with a hand count.
 * Only SUPER_ADMIN reads it (the accountant gets 403); another company's records never show; it writes nothing.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-transparency-http.test.ts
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
const PASSWORD = `AT-${randomUUID().slice(0, 12)}`;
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
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const LATER = 'Chưa có chứng từ khi ghi; bổ sung sau.';
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(600), Buffer.from([0xff, 0xd9])]);

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { e: await systemRole('EMPLOYEE'), acc: await systemRole('ACCOUNTANT'), it: await systemRole('IT'), sa: await systemRole('SUPER_ADMIN') };
  const orgA = (await db.organization.create({ data: { name: `at-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `at-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const users = [await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id), await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id), await mk('it', orgA, 'IT', roles.it.id),
    await mk('e1', orgA, 'USER', roles.e.id), await mk('sab', orgB, 'SUPER_ADMIN', roles.sa.id)];
  const [kt, sa] = users;
  const [tKT, tSA, tIT, tE1, tSB] = await Promise.all(users.map((u) => login(u.username)));
  const month = today().slice(0, 7);
  const xa = (await call(tKT, 'POST', '/accounting/parties', { name: `UBND xã Bình Sơn ${tag}` })).json.data.id;
  const contractId = randomUUID();
  assert.equal((await call(tKT, 'POST', '/accounting/contracts', { id: contractId, partyId: xa, code: 'HĐ-1', unitPrice: '43900000' })).status, 201);
  const acc = await call(tSA, 'POST', '/accounting/accounts', { name: 'ACB công ty', bankName: 'ACB', accountLast4: '1234', confirmDistinct: true, bookTreatment: 'COMPANY' });
  assert.equal(acc.status, 201, acc.text);
  const accountId = acc.json.data.id as string;
  const version = async (id: string) => (await call(tKT, 'GET', `/accounting/entries/${id}`)).json.entry.version as number;
  const record = async (kind: string, title: string, amount: string, extra: Record<string, unknown> = {}) => {
    const id = randomUUID();
    const r = await call(tKT, 'POST', '/accounting/entries', { id, kind, title: `${title} ${tag}`, partyId: xa, amount, date: today(), ...extra });
    assert.equal(r.status, 201, r.text);
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${id}/transition`, { action: 'POST', version: await version(id), note: '' })).status, 200);
    return id;
  };
  const cash = async (id: string, amount: string) => {
    const r = await call(tKT, 'POST', `/accounting/entries/${id}/payments`, { id: randomUUID(), version: await version(id), amount, date: today(), method: 'CASH', reference: `PC-${randomUUID().slice(0, 6)}`, note: '', bankBalanceAfter: '' });
    assert.equal(r.status, 200, r.text);
  };
  // money paid by transfer (a fixture row, as the bank flow itself is tested elsewhere), optionally matched to a statement line
  const transfer = async (id: string, amount: number, direction: 'IN' | 'OUT', matched: boolean) => {
    const mv = randomUUID();
    await db.accountingMovement.create({ data: { id: mv, entryId: id, organizationId: orgA, createdBy: kt.id, kind: 'PAYMENT', direction, amount: BigInt(amount), method: 'BANK', accountId, reference: `CK-${mv.slice(0, 6)}`, date: new Date(today()), note: '', requestHash: randomUUID() } });
    if (matched)
      await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","movementId")
        VALUES (${randomUUID()},${orgA},'ACB-TEST',${`SK-${mv.slice(0, 8)}`},${new Date(today())},${direction},${BigInt(amount)},'Khớp',${sa.id},${mv})`;
  };

  // 1. fuel: receipt on the record, paid in cash, no invoice
  const fuel = await record('EXPENSE', 'Xăng chuyến', '1250000', { missingDocumentReason: LATER });
  const f1 = new FormData(); f1.append('version', String(await version(fuel))); f1.append('file', new Blob([jpeg()]), 'bien-lai.jpg');
  assert.equal((await fetch(root() + `/accounting/entries/${fuel}/documents`, { method: 'POST', headers: { authorization: `Bearer ${tKT}` }, body: f1 })).status, 201);
  await cash(fuel, '1250000');
  // 2. treatment fee: the invoice from the document store, paid by transfer, matched to the statement
  // B116 e7708d4b: accountant entries above 5.000.000 need owner approval; keep under the limit here (outTotal below follows).
  const fee = await record('EXPENSE', 'Phí xử lý', '4600000', { missingDocumentReason: LATER });
  assert.equal((await call(tKT, 'POST', `/accounting/entries/${fee}/contract`, { version: await version(fee), contractId })).status, 200);
  const inv = new FormData(); inv.append('kind', 'INVOICE'); inv.append('file', new Blob([Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(200)])]), 'hoa-don.pdf');
  const invoice = await (await fetch(root() + '/accounting/files', { method: 'POST', headers: { authorization: `Bearer ${tKT}` }, body: inv })).json();
  assert.equal((await call(tKT, 'POST', `/accounting/files/${invoice.id}/link`, { entryId: fee, version: await version(fee) })).status, 200);
  await transfer(fee, 4600000, 'OUT', true);
  // 3. the xã pays part of the receivable by transfer, not matched yet; no paper (not required for money coming in)
  const recv = await record('RECEIVABLE', 'Xã trả đợt 1', '89556000', { dueDate: today() });
  await transfer(recv, 50000000, 'IN', false);
  // 4. a payable written with a reason for the missing paper, not paid
  const debt = await record('PAYABLE', 'Nợ thuê xe', '4000000', { dueDate: today(), missingDocumentReason: LATER });
  // 5. cancelled: never counted
  const gone = await record('EXPENSE', 'Ghi nhầm', '999', { missingDocumentReason: LATER });
  await db.$executeRawUnsafe(`UPDATE "AccountingEntry" SET "status"='CANCELLED' WHERE "id"=$1`, gone);
  // another company's record in the same month
  const other = randomUUID();
  await db.accountingEntry.create({ data: { id: other, organizationId: orgB, createdBy: users[4].id, kind: 'EXPENSE', title: `Của công ty B ${tag}`, party: 'X', category: 'Khác', amount: BigInt(5), date: new Date(today()), status: 'DRAFT' } });

  await test('only SUPER_ADMIN reads it: the accountant, IT and an employee get 403', async () => {
    for (const t of [tKT, tIT, tE1]) assert.equal((await call(t, 'GET', '/accounting/transparency')).status, 403);
  });

  await test('the three checks of each record and the counts at the top agree with a hand count', async () => {
    const before = await db.auditLog.count({ where: { organizationId: orgA } });
    const r = await call(tSA, 'GET', `/accounting/transparency?month=${month}`);
    assert.equal(r.status, 200, r.text);
    const by = Object.fromEntries(r.json.data.map((x: any) => [x.id, x]));
    assert.equal(r.json.data.length, 4, 'cancelled and other company left out');
    assert.deepEqual([by[fuel].document, by[fuel].invoice, by[fuel].bank, by[fuel].issues], ['ATTACHED', false, 'CASH', ['NO_INVOICE']]);
    assert.deepEqual([by[fee].document, by[fee].invoice, by[fee].bank, by[fee].issues, by[fee].contractCode], ['ATTACHED', true, 'MATCHED', [], 'HĐ-1']);
    assert.deepEqual([by[recv].document, by[recv].invoice, by[recv].bank, by[recv].issues], ['NOT_REQUIRED', false, 'UNMATCHED', ['NO_INVOICE', 'BANK_UNMATCHED']]);
    assert.deepEqual([by[debt].document, by[debt].bank, by[debt].issues], ['REASON', 'NOT_PAID', ['NO_DOCUMENT', 'NO_INVOICE', 'NOT_PAID']]);
    const s = r.json.summary;
    assert.deepEqual([s.records, s.inTotal, s.outTotal, s.withDocument, s.withInvoice, s.bankRecords, s.bankMatched],
      [4, '89556000', '9850000', 2, 1, 2, 1]);
    assert.deepEqual(s.issues, { NO_DOCUMENT: 1, NO_INVOICE: 3, BANK_UNMATCHED: 1, NOT_PAID: 1 });
    assert.equal(await db.auditLog.count({ where: { organizationId: orgA } }), before, 'reading writes nothing');
  });

  await test('filters: one issue, one contract; a month without records is empty; bad filters refused', async () => {
    const unmatched = (await call(tSA, 'GET', `/accounting/transparency?month=${month}&issue=BANK_UNMATCHED`)).json.data;
    assert.deepEqual(unmatched.map((x: any) => x.id), [recv]);
    const ofContract = (await call(tSA, 'GET', `/accounting/transparency?month=${month}&contractId=${contractId}`)).json;
    assert.deepEqual([ofContract.data.map((x: any) => x.id), ofContract.summary.records], [[fee], 1]);
    assert.equal((await call(tSA, 'GET', '/accounting/transparency?month=2020-01')).json.data.length, 0);
    for (const qs of ['?month=2026-13', '?issue=BOGUS', '?contractId=x']) assert.equal((await call(tSA, 'GET', `/accounting/transparency${qs}`)).status, 400, qs);
  });

  await test("another company's SUPER_ADMIN sees only its own records", async () => {
    const r = await call(tSB, 'GET', `/accounting/transparency?month=${month}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data.map((x: any) => x.id), [other], 'its own record, never ours');
    assert.equal((await call(tSB, 'GET', `/accounting/transparency?month=${month}&contractId=${contractId}`)).json.data.length, 0);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (minh bạch thu chi; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
