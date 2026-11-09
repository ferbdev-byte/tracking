/**
 * Release fixes for feat/salary-advance (audit of 1101950b), server side. Real Express app, real login/JWT/RBAC, real PostgreSQL.
 *   1–3: the server rules the web screens must follow (unchanged here; the web fixes send what these rules need):
 *        "no party" must be stated (noParty), an expense needs a document or a reason before "Ghi nhận",
 *        "Khoản riêng" needs confirmPersonal.
 *   4:   the list behind the "Công nợ đến hạn hoặc quá hạn" task (filter DUE_SOON) shows exactly the debts the task counts.
 * Web side of the same rules: web-admin/tests/release-fixes.test.ts.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/accounting-release-fixes-http.test.ts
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
const PASSWORD = `RF-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + '/accounting' + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null, text = '';
  try { text = await r.text(); json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);
/** The automatic reason the web form writes when an expense is saved without a file (web: quickEntry.MISSING_DOCUMENT_LATER). */
const MISSING_DOCUMENT_LATER = 'Chưa có chứng từ khi ghi; bổ sung sau.';
/** A small real JPEG (the server reads the content, not the name); each call gives different bytes. */
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(1500), Buffer.from([0xff, 0xd9])]);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `relfix-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `relfix-b-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(res.status, 200, `login ${key}`);
    tokens[key] = (await res.json()).token;
  };
  await mk('acct', 'ACCOUNTANT', org.id);
  await mk('sa', 'SUPER_ADMIN', org.id);
  await mk('emp', 'EMPLOYEE', org.id);
  await mk('acctb', 'ACCOUNTANT', orgB.id);
  await mk('sab', 'SUPER_ADMIN', orgB.id);

  const body = (over: Record<string, unknown> = {}) => ({ id: randomUUID(), kind: 'EXPENSE', title: `Khoản ${tag}`, category: '', workplace: '', amount: '150000', date: day(), dueDate: '', note: '', missingDocumentReason: '', ...over });
  const create = async (who: string, over: Record<string, unknown>) => {
    const b = body(over);
    const r = await call(who, 'POST', '/entries', b);
    assert.equal(r.status, 201, r.text);
    return b.id as string;
  };
  const version = async (id: string) => (await call('acct', 'GET', `/entries/${id}`)).json.entry.version as number;
  const post = async (id: string) => call('acct', 'POST', `/entries/${id}/transition`, { action: 'POST', version: await version(id), note: '' });

  await test('1. Không chọn người: party rỗng bị từ chối (lỗi cũ của web), noParty được nhận và in “(Không có đối tượng)”', async () => {
    const empty = await call('acct', 'POST', '/entries', body({ party: '' }));
    assert.equal(empty.status, 400);
    assert.equal(empty.json.error, 'Thông tin chưa đầy đủ hoặc quá dài.');
    const id = await create('acct', { noParty: true, title: `Phí ngân hàng ${tag}`, missingDocumentReason: MISSING_DOCUMENT_LATER });
    const got = await call('acct', 'GET', `/entries/${id}`);
    assert.equal(got.json.entry.party, '(Không có đối tượng)');
    assert.equal((await post(id)).status, 200, 'and it can be recorded');
    const debt = await call('acct', 'POST', '/entries', body({ kind: 'PAYABLE', noParty: true, dueDate: day(5) }));
    assert.equal(debt.status, 400, 'a debt still needs a person');
  });

  await test('2. Khoản chi lưu nháp không chứng từ: thiếu lý do thì “Ghi nhận” bị từ chối; có lý do tự động thì ghi nhận được', async () => {
    const bare = await create('acct', { noParty: true, title: `Nháp không lý do ${tag}` });
    const refused = await post(bare);
    assert.equal(refused.status, 409, refused.text);
    assert.match(refused.json.error, /Bổ sung chứng từ hoặc ghi lý do chưa có trước khi ghi nhận/);
    const withReason = await create('acct', { noParty: true, title: `Nháp có lý do ${tag}`, missingDocumentReason: MISSING_DOCUMENT_LATER });
    const ok = await post(withReason);
    assert.equal(ok.status, 200, ok.text);
    const e = (await call('acct', 'GET', `/entries/${withReason}`)).json.entry;
    assert.equal(e.status, 'APPROVED');
    assert.equal(e.missingDocumentReason, MISSING_DOCUMENT_LATER);
  });

  // Database: UNIQUE ("entryId","sha256") already stops a second copy; before this fix a resend got 409 and the screen could never finish.
  await test('2b. Gửi lại đúng tệp đã có trên hồ sơ (mất câu trả lời rồi gửi lại): máy chủ báo “đã có” (200) thay vì lỗi 409, không thành 2 chứng từ; tệp khác vẫn thêm; nhân viên 403; tổ chức khác 404', async () => {
    const id = await create('acct', { noParty: true, title: `Có biên nhận ${tag}` });
    const send = async (who: string, bytes: Buffer, name: string) => {
      const form = new FormData();
      form.append('version', String(await version(id)));
      form.append('file', new Blob([bytes], { type: 'image/jpeg' }), name);
      const r = await fetch(root() + `/accounting/entries/${id}/documents`, { method: 'POST', headers: { authorization: `Bearer ${tokens[who]}` }, body: form });
      return { status: r.status, json: await r.json().catch(() => null) };
    };
    const a = jpeg(), b = jpeg();
    assert.equal((await send('acct', a, 'hoa-don.jpg')).status, 201);
    const before = await version(id);
    const again = await send('acct', a, 'hoa-don.jpg');
    assert.equal(again.status, 200, JSON.stringify(again.json));
    assert.equal(again.json.already, true, 'the server says it is already there');
    assert.equal(await version(id), before, 'nothing changed on the record');
    assert.equal((await send('acct', b, 'phieu-xuat.jpg')).status, 201, 'a different file is still added');
    const e = (await call('acct', 'GET', `/entries/${id}`)).json;
    assert.deepEqual(e.documents.map((d: any) => d.name).sort(), ['hoa-don.jpg', 'phieu-xuat.jpg']);
    assert.equal(e.history.filter((h: any) => h.action === 'DOCUMENT_ADD').length, 2, 'one history line per real document');
    assert.equal((await send('emp', a, 'x.jpg')).status, 403);
    assert.equal((await send('acctb', b, 'x.jpg')).status, 404, 'another company cannot attach to this record');
  });

  await test('3. Khoản riêng: thiếu xác nhận → 400 CONFIRM_PERSONAL; có confirmPersonal → đổi loại; nhân viên và kế toán 403 (sao kê chỉ SUPER_ADMIN); tổ chức khác 404', async () => {
    const acc = await call('sa', 'POST', '/accounts', { name: `VCB công ty ${tag}`, bankName: 'VCB', accountLast4: '7788', confirmDistinct: true, holderType: 'COMPANY', bookTreatment: 'COMPANY' });
    assert.equal(acc.status, 201, acc.text);
    const reference = `RF-${tag}`;
    const imp = await call('sa', 'POST', '/bank/import', { accountId: acc.json.data.id, rows: [{ date: day(-1), reference, direction: 'OUT', amount: '1250000', description: 'Chuyen tien rieng' }] });
    assert.equal(imp.status, 201, imp.text);
    const line = ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${reference}`) as any)[0].id as string;
    const bare = await call('sa', 'POST', '/bank/classify', { ids: [line], classification: 'PERSONAL' });
    assert.equal(bare.status, 400);
    assert.equal(bare.json.code, 'CONFIRM_PERSONAL');
    assert.equal((await call('emp', 'POST', '/bank/classify', { ids: [line], classification: 'PERSONAL', confirmPersonal: true })).status, 403);
    assert.equal((await call('acct', 'POST', '/bank/classify', { ids: [line], classification: 'PERSONAL', confirmPersonal: true })).status, 403);
    assert.equal((await call('sab', 'POST', '/bank/classify', { ids: [line], classification: 'PERSONAL', confirmPersonal: true })).status, 404);
    const ok = await call('sa', 'POST', '/bank/classify', { ids: [line], classification: 'PERSONAL', confirmPersonal: true, note: 'Tiền riêng của chủ tài khoản' });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.json.updated, 1);
    const row = ((await db.$queryRaw`SELECT "classification","classificationNote" FROM "AccountingBankTransaction" WHERE "id"=${line}`) as any)[0];
    assert.deepEqual([row.classification, row.classificationNote], ['PERSONAL', 'Tiền riêng của chủ tài khoản']);
  });

  // Debts for item 4, all through the real API. Due dates relative to today (Asia/Ho_Chi_Minh).
  const debt = async (title: string, dueIn: number, opts: { date?: number; kind?: string; posted?: boolean; paid?: boolean } = {}) => {
    const id = await create('acct', { kind: opts.kind ?? 'PAYABLE', party: `NCC ${tag}`, title: `${title} ${tag}`, amount: '1000000', date: day(opts.date ?? 0), dueDate: day(dueIn), missingDocumentReason: MISSING_DOCUMENT_LATER });
    if (opts.posted !== false) assert.equal((await post(id)).status, 200);
    if (opts.paid) {
      const p = await call('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: await version(id), amount: '1000000', date: day(), method: 'CASH', reference: `PC-${tag}-${title.length}`, note: '', bankBalanceAfter: '' });
      assert.equal(p.status, 200, p.text);
    }
    return `${title} ${tag}`;
  };
  const overdue = await debt('QUÁ HẠN', -2, { date: -10 });
  const soon = await debt('ĐẾN HẠN 3 NGÀY', 3);
  const edge = await debt('ĐẾN HẠN 7 NGÀY', 7);
  const receivable = await debt('KHÁCH NỢ ĐẾN HẠN', 1, { kind: 'RECEIVABLE' });
  const far = await debt('CÒN XA', 8);
  const paid = await debt('ĐÃ TRẢ ĐỦ', 3, { paid: true });
  const draft = await debt('BẢN NHÁP', 3, { posted: false });
  await db.accountingEntry.create({ data: { id: randomUUID(), organizationId: orgB.id, createdBy: (await db.user.findFirst({ where: { username: `acctb_${tag}` } })).id, kind: 'PAYABLE', title: `TỔ CHỨC KHÁC ${tag}`, party: 'x', category: 'Khác', amount: BigInt(1_000_000), date: new Date(day()), dueDate: new Date(day(2)), status: 'APPROVED' } });
  const list = async (who: string, filter: string) => call(who, 'GET', `/entries?month=${day().slice(0, 7)}&module=debts&filter=${filter}&search=${encodeURIComponent(tag)}`);
  const titles = (r: any) => (r.json.data as any[]).map((e) => e.title).sort();

  await test('4. Danh sách “Đến hạn hoặc quá hạn” (DUE_SOON) có đúng các khoản việc “Công nợ đến hạn” đếm', async () => {
    const tasks = await fetch(root() + '/accounting/tasks', { headers: { authorization: `Bearer ${tokens.acct}` } }).then((r) => r.json());
    const group = tasks.groups.find((g: any) => g.id === 'DEBT_DUE');
    assert.ok(group, 'the task is there');
    const r = await list('acct', 'DUE_SOON');
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(titles(r), [overdue, soon, edge, receivable].sort());
    assert.equal(r.json.data.length, group.total, 'the list shows as many debts as the task counts');
    for (const t of [far, paid, draft]) assert.ok(!titles(r).includes(t), t);
    const old = await list('acct', 'OVERDUE');
    assert.deepEqual(titles(old), [overdue], '“Quá hạn” still shows only what is past due (why the old button hid the others)');
  });

  await test('4. DUE_SOON chỉ trong tổ chức mình; nhân viên 403; bộ lọc lạ vẫn 400', async () => {
    const b = await list('acctb', 'DUE_SOON');
    assert.equal(b.status, 200);
    assert.deepEqual(titles(b), [`TỔ CHỨC KHÁC ${tag}`], 'the other organisation sees only its own debt');
    assert.equal((await list('emp', 'DUE_SOON')).status, 403);
    assert.equal((await list('acct', 'DUE_SOON;DROP')).status, 400);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (release fixes HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main().catch((e) => { console.error(e); process.exit(1); });
