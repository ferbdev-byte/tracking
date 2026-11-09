/**
 * Giai đoạn 3 (Mobile App V1) › Kế toán trên điện thoại, end to end on the real Express app and real PostgreSQL:
 * the "Chứng từ còn thiếu" list, and the exact request sequence the phone sends for a quick expense with a photographed
 * receipt (create → upload photo → record → payment), after which the web sees the same record and the same file.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test" (built from the migrations' SQL).
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/mobile-accounting-http.test.ts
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
const PASSWORD = `MA-${randomUUID().slice(0, 12)}`;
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
// the phone sends a shrunk camera JPEG; the server only accepts real JPG/PNG/PDF content
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(2048), Buffer.from([0xff, 0xd9])]);
async function uploadPhoto(token: string, entryId: string, version: number) {
  const form = new FormData();
  form.append('version', String(version));
  form.append('file', new Blob([JPEG], { type: 'image/jpeg' }), 'chung-tu-1.jpg');
  const r = await fetch(root() + `/accounting/entries/${entryId}/documents`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  return { status: r.status, text: await r.text() };
}
const versionOf = async (token: string, id: string) => (await call(token, 'GET', `/accounting/entries/${id}`)).json.entry.version as number;

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const empRole = await systemRole('EMPLOYEE');
  const accRole = await systemRole('ACCOUNTANT');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `ma-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `ma-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const kt = await mk('kt', orgA, 'ACCOUNTANT', accRole.id);
  const it = await mk('it', orgA, 'IT', itRole.id);
  const e1 = await mk('e1', orgA, 'USER', empRole.id);
  const ktB = await mk('ktb', orgB, 'ACCOUNTANT', accRole.id);
  const tKT = await login(kt.username), tIT = await login(it.username), tE1 = await login(e1.username), tB = await login(ktB.username);

  await test('permissions: an employee and IT cannot read the missing-receipt list', async () => {
    for (const t of [tE1, tIT]) assert.equal((await call(t, 'GET', '/accounting/documents/missing')).status, 403);
  });

  // the phone's quick expense: ids made once on the phone, then create → photo → record → payment
  const entryId = randomUUID(), payId = randomUUID();
  await test('quick expense from the phone with a photographed receipt: recorded, paid, receipt attached; the web opens the same file', async () => {
    const c = await call(tKT, 'POST', '/accounting/entries', { id: entryId, kind: 'EXPENSE', title: 'Mua dây điện', party: 'Cửa hàng điện Test', category: 'Khác', amount: '420000', date: today(), note: '', missingDocumentReason: '' });
    assert.equal(c.status, 201, c.text);
    const up = await uploadPhoto(tKT, entryId, await versionOf(tKT, entryId));
    assert.equal(up.status, 201, up.text);
    const p = await call(tKT, 'POST', `/accounting/entries/${entryId}/transition`, { action: 'POST', version: await versionOf(tKT, entryId), note: '' });
    assert.equal(p.status, 200, p.text);
    const pay = await call(tKT, 'POST', `/accounting/entries/${entryId}/payments`, { id: payId, version: await versionOf(tKT, entryId), amount: '420000', date: today(), method: 'CASH', reference: 'PC-TEST-0001', note: '', bankBalanceAfter: '' });
    assert.equal(pay.status, 200, pay.text);
    // what the web shows: the same record, recorded and paid, with the photo
    const d = await call(tKT, 'GET', `/accounting/entries/${entryId}`);
    assert.equal(d.json.entry.status, 'APPROVED');
    assert.equal(d.json.entry.paid, '420000');
    assert.equal(d.json.documents.length, 1);
    assert.equal(d.json.documents[0].mime, 'image/jpeg');
    const file = await fetch(root() + `/accounting/documents/${d.json.documents[0].id}`, { headers: { authorization: `Bearer ${tKT}` } });
    assert.equal(file.status, 200);
    assert.ok(Buffer.from(await file.arrayBuffer()).equals(JPEG), 'the web opens exactly the file the phone sent');
  });

  await test('a retry of the phone sequence writes nothing twice: the same create is accepted, the same payment is ignored', async () => {
    const again = await call(tKT, 'POST', '/accounting/entries', { id: entryId, kind: 'EXPENSE', title: 'Mua dây điện', party: 'Cửa hàng điện Test', category: 'Khác', amount: '420000', date: today(), note: '', missingDocumentReason: '' });
    assert.equal(again.status, 201, again.text);
    const v = await versionOf(tKT, entryId);
    const payAgain = await call(tKT, 'POST', `/accounting/entries/${entryId}/payments`, { id: payId, version: v, amount: '420000', date: today(), method: 'CASH', reference: 'PC-TEST-0001', note: '', bankBalanceAfter: '' });
    assert.equal(payAgain.status, 200, payAgain.text);
    const d = await call(tKT, 'GET', `/accounting/entries/${entryId}`);
    assert.equal(d.json.entry.paid, '420000', 'paid once');
    assert.equal(d.json.movements.filter((m: any) => m.kind === 'PAYMENT').length, 1);
    assert.equal(d.json.documents.length, 1);
  });

  await test('"Chứng từ còn thiếu": expenses without a receipt; not income, cancelled, attached or salary advances', async () => {
    const need = randomUUID(), income = randomUUID(), cancelled = randomUUID();
    assert.equal((await call(tKT, 'POST', '/accounting/entries', { id: need, kind: 'EXPENSE', title: 'Chi chưa có hóa đơn', party: 'Nhà xe Test', amount: '150000', date: today(), missingDocumentReason: 'Chưa có chứng từ khi ghi; bổ sung sau.' })).status, 201);
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${need}/transition`, { action: 'POST', version: await versionOf(tKT, need), note: '' })).status, 200);
    assert.equal((await call(tKT, 'POST', '/accounting/entries', { id: income, kind: 'INCOME', title: 'Thu không cần chứng từ', party: 'Khách Test', amount: '90000', date: today() })).status, 201);
    assert.equal((await call(tKT, 'POST', '/accounting/entries', { id: cancelled, kind: 'EXPENSE', title: 'Chi đã hủy', party: 'Nhà xe Test', amount: '80000', date: today(), missingDocumentReason: 'x' })).status, 201);
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${cancelled}/transition`, { action: 'CANCEL', version: await versionOf(tKT, cancelled), note: 'nhập nhầm' })).status, 200);
    const adv = await call(tKT, 'POST', '/accounting/salary-advances/batch', { batchId: randomUUID(), items: [{ userId: e1.id, amount: '500000' }] });
    assert.equal(adv.status, 201, adv.text);
    const r = await call(tKT, 'GET', '/accounting/documents/missing');
    assert.equal(r.status, 200, r.text);
    const ids = r.json.data.map((x: any) => x.id);
    assert.ok(ids.includes(need), 'the expense without a receipt is listed');
    for (const x of [income, cancelled, entryId]) assert.ok(!ids.includes(x), x);
    assert.ok(!r.json.data.some((x: any) => x.title.startsWith('Ứng lương')), 'salary advances never ask for an invoice');
    const row = r.json.data.find((x: any) => x.id === need);
    assert.deepEqual([row.kind, row.amount, row.party, row.date], ['EXPENSE', '150000', 'Nhà xe Test', today()]);
    // photographing it later from the phone takes it off the list
    assert.equal((await uploadPhoto(tKT, need, await versionOf(tKT, need))).status, 201);
    assert.ok(!(await call(tKT, 'GET', '/accounting/documents/missing')).json.data.some((x: any) => x.id === need));
  });

  await test('organisations are separate: another company sees neither the record, the list nor the file', async () => {
    const mine = await call(tKT, 'GET', `/accounting/entries/${entryId}`);
    assert.equal((await call(tB, 'GET', `/accounting/entries/${entryId}`)).status, 404);
    const file = await fetch(root() + `/accounting/documents/${mine.json.documents[0].id}`, { headers: { authorization: `Bearer ${tB}` } });
    assert.equal(file.status, 404);
    assert.equal((await uploadPhoto(tB, entryId, 1)).status, 404, 'cannot attach to another company record');
    const list = await call(tB, 'GET', '/accounting/documents/missing');
    assert.equal(list.status, 200, list.text);
    assert.equal(list.json.data.length, 0);
    assert.equal((await call(tKT, 'GET', `/accounting/entries/${entryId}`)).json.documents.length, 1, 'still one receipt');
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (mobile accounting; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
