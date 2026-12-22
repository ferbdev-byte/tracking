/**
 * "Chứng từ & dữ liệu" › nhập thu chi / công nợ từ Excel, end to end on the real Express app, real login/JWT/RBAC and real
 * PostgreSQL: preview writes nothing; the confirmed import writes ordinary records through the normal workflow; errors and
 * duplicates are counted and logged; the same file, the same confirmation or the same row in another file never creates a
 * second record; rows that look like records already in the books wait for an explicit "Vẫn nhập"; every record can be traced
 * back to its file and row; permissions and organisation isolation.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test" (built from the migrations' SQL).
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/entry-import-http.test.ts
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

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
const PASSWORD = `IM-${randomUUID().slice(0, 12)}`;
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
const fileHash = (s: string) => createHash('sha256').update(s).digest('hex');
const entriesOf = (org: string) => db.$queryRawUnsafe(`SELECT "id","kind","title","party","partyId","amount"::text AS amount,to_char("date",'YYYY-MM-DD') AS date,"status","postedDirectly","missingDocumentReason","category" FROM "AccountingEntry" WHERE "organizationId"=$1 ORDER BY "createdAt","id"`, org) as Promise<any[]>;
const movesOf = (entryId: string) => db.$queryRawUnsafe(`SELECT "kind","method","amount"::text AS amount,"reference","accountId" FROM "AccountingMovement" WHERE "entryId"=$1`, entryId) as Promise<any[]>;
const historyOf = (entryId: string) => db.$queryRawUnsafe(`SELECT "action","detail" FROM "AccountingHistory" WHERE "entryId"=$1 ORDER BY "createdAt","id"`, entryId) as Promise<any[]>;

// a past date (paid rows cannot be in the future)
const D = '2026-10-15';
const row = (line: number, o: Record<string, unknown> = {}) => ({
  line, kind: 'EXPENSE', date: D, title: `Mua văn phòng phẩm ${line}`, party: 'Nhà sách Hòa Bình', amount: '150000',
  category: 'Văn phòng', dueDate: '', paid: false, method: '', reference: '', note: '', ...o,
});
const FILE1 = [
  row(2, { kind: 'INCOME', title: 'Thu tiền dịch vụ tháng 10', party: 'Công ty Ánh Dương', amount: '12000000', category: 'Doanh thu', paid: true, method: 'CASH' }),
  row(3, { title: 'Mua giấy in', amount: '350000', paid: true, method: 'CASH', reference: 'HD-0012' }),
  row(4, { title: 'Cước internet tháng 10', party: 'Nhà mạng Test', amount: '880000', paid: true, method: 'BANK' }),
  // B116 e7708d4b: accountant entries above 5.000.000 need owner approval; keep this row under the limit.
  row(5, { kind: 'PAYABLE', title: 'Nợ tiền vật tư', party: 'Cửa hàng Vật tư Minh', amount: '4500000', dueDate: '2026-11-30' }),
  row(6, { kind: 'RECEIVABLE', title: 'Khách còn nợ', party: 'Công ty Ánh Dương', amount: '3000000', dueDate: '2026-11-20' }),
  row(7, { kind: 'KHAC', title: 'Loại sai' }),
  row(8, { amount: '1500.5' }),
  row(9, { kind: 'PAYABLE', title: 'Nợ không hạn', party: 'Cửa hàng Vật tư Minh', amount: '100000', dueDate: '' }),
  row(10, { title: '', amount: '200000' }),
  row(11, { title: 'Đã trả mà không rõ cách', amount: '90000', paid: true, method: '' }),
];
const H1 = fileHash('file-1');

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const empRole = await systemRole('EMPLOYEE');
  const accRole = await systemRole('ACCOUNTANT');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `im-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `im-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const kt = await mk('kt', orgA, 'ACCOUNTANT', accRole.id);
  const sa = await mk('sa', orgA, 'SUPER_ADMIN', null);
  const it = await mk('it', orgA, 'IT', itRole.id);
  const e1 = await mk('e1', orgA, 'USER', empRole.id);
  const ktB = await mk('ktb', orgB, 'ACCOUNTANT', accRole.id);
  const tKT = await login(kt.username), tSA = await login(sa.username), tIT = await login(it.username), tE1 = await login(e1.username), tB = await login(ktB.username);
  const party = await db.accountingParty.create({ data: { organizationId: orgA, name: 'Cửa hàng Vật tư Minh', normalizedName: 'cửa hàng vật tư minh', searchName: 'cua hang vat tu minh', createdBy: sa.id } });

  await test('permissions: an employee and IT cannot preview, import or read the import log', async () => {
    for (const t of [tE1, tIT]) {
      assert.equal((await call(t, 'POST', '/accounting/imports/preview', { fileHash: H1, rows: FILE1 })).status, 403);
      assert.equal((await call(t, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'a.xlsx', fileHash: H1, rows: FILE1 })).status, 403);
      assert.equal((await call(t, 'GET', '/accounting/imports')).status, 403);
    }
    assert.equal((await entriesOf(orgA)).length, 0);
  });

  await test('preview: tells each row what will happen and writes nothing', async () => {
    const r = await call(tKT, 'POST', '/accounting/imports/preview', { fileHash: H1, rows: FILE1 });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json.summary, { total: 10, new: 5, duplicate: 0, suspect: 0, invalid: 5 });
    const byLine = new Map(r.json.items.map((i: any) => [i.line, i]));
    assert.match((byLine.get(7) as any).message, /Thu, Chi, Phải thu hoặc Phải trả/);
    assert.match((byLine.get(8) as any).message, /số nguyên dương/);
    assert.match((byLine.get(9) as any).message, /hạn thanh toán/);
    assert.match((byLine.get(10) as any).message, /Thiếu nội dung/);
    assert.match((byLine.get(11) as any).message, /tiền mặt hay chuyển khoản/);
    // the bank row is recorded but its money waits: no company bank account yet
    assert.match((byLine.get(4) as any).warnings.join(' '), /chưa khai báo tài khoản ngân hàng/);
    assert.equal(r.json.sameFileBefore, null);
    assert.equal((await entriesOf(orgA)).length, 0);
    assert.equal(((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingImport" WHERE "organizationId"=$1`, orgA)) as any[])[0].n, 0);
  });

  await test('input guards: no rows, too many rows, repeated row numbers, missing file hash', async () => {
    const many = Array.from({ length: 501 }, (_, i) => row(i + 2));
    for (const body of [{ fileHash: H1, rows: [] }, { fileHash: H1, rows: many }, { fileHash: H1, rows: [row(2), row(2)] }, { rows: [row(2)] }]) {
      const r = await call(tKT, 'POST', '/accounting/imports/preview', body);
      assert.equal(r.status, 400, r.text);
    }
  });

  const batch1 = randomUUID();
  let first: any;
  await test('import: valid rows become ordinary recorded records; errors are counted and skipped', async () => {
    const r = await call(tKT, 'POST', '/accounting/imports', { batchId: batch1, fileName: 'thu-chi-thang-10.xlsx', fileHash: H1, source: 'EXCEL', mapping: { kind: 'Loại', amount: 'Số tiền' }, rows: FILE1 });
    assert.equal(r.status, 201, r.text);
    first = r.json;
    assert.deepEqual([first.created, first.duplicates, first.failed, first.rowCount], [5, 0, 5, 10]);
    const list = await entriesOf(orgA);
    assert.equal(list.length, 5);
    assert.ok(list.every((e) => e.status === 'APPROVED' && e.postedDirectly === true), 'recorded directly, like a hand-typed daily record');
    const giay = list.find((e) => e.title === 'Mua giấy in');
    assert.equal(giay.missingDocumentReason, 'Nhập từ tệp thu-chi-thang-10.xlsx, dòng 3; chứng từ gốc bổ sung sau.');
    assert.deepEqual((await movesOf(giay.id)).map((m) => [m.kind, m.method, m.amount, m.reference]), [['PAYMENT', 'CASH', '350000', 'HD-0012']]);
    const thu = list.find((e) => e.kind === 'INCOME');
    const thuMoves = await movesOf(thu.id);
    assert.equal(thuMoves.length, 1);
    assert.match(thuMoves[0].reference, /^PT-20261015-[0-9A-F]{6}$/);
    assert.equal(thu.missingDocumentReason, '', 'income needs no document reason');
    const net = list.find((e) => e.title === 'Cước internet tháng 10');
    assert.equal((await movesOf(net.id)).length, 0, 'no company bank account: the record is written, the money line waits');
    assert.match(first.rows.find((x: any) => x.line === 4).message, /chưa khai báo tài khoản ngân hàng/);
    const debt = list.find((e) => e.kind === 'PAYABLE');
    assert.equal(debt.partyId, party.id, 'the name matches a partner of the catalogue: linked');
    assert.equal((await movesOf(debt.id)).length, 0);
    // one transaction: every history row has the same timestamp, so compare the set
    assert.deepEqual((await historyOf(giay.id)).map((h) => h.action).sort(), ['CREATE', 'IMPORT', 'PAYMENT', 'POST_DIRECT']);
    const imp = (await historyOf(giay.id)).find((h) => h.action === 'IMPORT');
    assert.equal(imp.detail.fileName, 'thu-chi-thang-10.xlsx'); assert.equal(imp.detail.line, 3); assert.equal(imp.detail.fileHash, H1);
    const audit = await db.auditLog.findMany({ where: { organizationId: orgA, action: 'ACCOUNTING_ENTRY_IMPORT' } });
    assert.equal(audit.length, 1);
  });

  await test('a row the page could not read is logged as an error with the reason the page gave, never imported', async () => {
    const r = await call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'doc-loi.xlsx', fileHash: fileHash('file-6'), rows: [row(2, { title: 'Đọc lỗi', amount: '777000', problem: 'Không hiểu hình thức “séc”.' })] });
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.created, r.json.failed], [0, 1]);
    assert.equal(r.json.rows[0].message, 'Không hiểu hình thức “séc”.');
    assert.ok(!(await entriesOf(orgA)).some((e) => e.title === 'Đọc lỗi'));
  });

  await test('the same confirmation sent again (double click, retry) returns the first result and writes nothing', async () => {
    const r = await call(tKT, 'POST', '/accounting/imports', { batchId: batch1, fileName: 'thu-chi-thang-10.xlsx', fileHash: H1, rows: FILE1 });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.already, true);
    assert.deepEqual([r.json.created, r.json.failed], [5, 5]);
    assert.equal((await entriesOf(orgA)).length, 5);
  });

  await test('the same file again: preview says it was imported, every valid row is a duplicate, nothing new is created', async () => {
    const p = await call(tKT, 'POST', '/accounting/imports/preview', { fileHash: H1, rows: FILE1 });
    assert.equal(p.status, 200, p.text);
    assert.equal(p.json.sameFileBefore.fileName, 'thu-chi-thang-10.xlsx');
    assert.deepEqual(p.json.summary, { total: 10, new: 0, duplicate: 5, suspect: 0, invalid: 5 });
    assert.match(p.json.items.find((i: any) => i.line === 3).message, /Đã nhập ngày .* từ tệp “thu-chi-thang-10.xlsx” \(dòng 3\)/);
    const r = await call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'thu-chi-thang-10 (1).xlsx', fileHash: H1, rows: FILE1 });
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.created, r.json.duplicates, r.json.failed], [0, 5, 5]);
    assert.equal((await entriesOf(orgA)).length, 5);
  });

  await test('one row of an old file inside a new file (now marked paid) is still the same record: skipped', async () => {
    const again = { ...FILE1[3], line: 2, paid: true, method: 'CASH' }; // the payable, now "paid"
    const r = await call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'cong-no.xlsx', fileHash: fileHash('file-2'), rows: [again, row(3, { title: 'Phí gửi xe', amount: '60000', party: '' })] });
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.created, r.json.duplicates], [1, 1]);
    const noParty = (await entriesOf(orgA)).find((e) => e.title === 'Phí gửi xe');
    assert.equal(noParty.party, '(Không có đối tượng)');
  });

  await test('a row that looks like a record typed by hand waits for "Vẫn nhập"; identical rows in one file too', async () => {
    const hand = await call(tKT, 'POST', '/accounting/entries', { id: randomUUID(), kind: 'EXPENSE', title: 'Tiền điện tháng 10', party: 'Điện lực Test', amount: '2300000', date: '2026-10-20', category: 'Điện nước', missingDocumentReason: 'Chờ hóa đơn' });
    assert.equal(hand.status, 201, hand.text);
    const rows = [
      row(2, { title: 'Điện tháng 10', party: 'Điện lực Test', amount: '2300000', date: '2026-10-21' }),
      row(3, { title: 'Nước uống', party: 'Đại lý nước', amount: '45000' }),
      row(4, { title: 'Nước uống', party: 'Đại lý nước', amount: '45000' }),
    ];
    const p = await call(tKT, 'POST', '/accounting/imports/preview', { fileHash: fileHash('file-3'), rows });
    assert.equal(p.status, 200, p.text);
    assert.deepEqual(p.json.summary, { total: 3, new: 1, duplicate: 0, suspect: 2, invalid: 0 });
    assert.match(p.json.items[0].message, /Có thể đã ghi: “Tiền điện tháng 10”/);
    assert.equal(p.json.items[0].entryId, hand.json.id);
    assert.match(p.json.items[2].message, /Giống hệt dòng 3/);
    const before = (await entriesOf(orgA)).length;
    const r1 = await call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'c.xlsx', fileHash: fileHash('file-3'), rows });
    assert.deepEqual([r1.json.created, r1.json.duplicates], [1, 2]);
    assert.equal((await entriesOf(orgA)).length, before + 1);
    // ticked: the second identical row and the look-alike are real separate costs
    const r2 = await call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'c.xlsx', fileHash: fileHash('file-3'), rows, includeSuspects: [2, 4] });
    assert.equal(r2.status, 201, r2.text);
    assert.deepEqual([r2.json.created, r2.json.duplicates], [2, 1]);
    assert.equal((await entriesOf(orgA)).filter((e) => e.title === 'Nước uống').length, 2);
  });

  await test('with one company bank account, a "chuyển khoản" row gets its money line on that account', async () => {
    const acc = await db.accountingAccount.create({ data: { organizationId: orgA, name: 'TK công ty test', normalizedName: `tk cong ty test ${tag}`, type: 'BANK', bankName: 'Test', accountLast4: '9999', holderType: 'COMPANY', bookTreatment: 'COMPANY', isActive: true, createdBy: sa.id } });
    // B116 e7708d4b: accountant entries above 5.000.000 need owner approval; keep this row under the limit.
    const r = await call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'ck.xlsx', fileHash: fileHash('file-4'), rows: [row(2, { title: 'Thuê kho tháng 10', party: 'Kho Test', amount: '3000000', paid: true, method: 'BANK' })] });
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.created, 1);
    const e = (await entriesOf(orgA)).find((x) => x.title === 'Thuê kho tháng 10');
    const m = await movesOf(e.id);
    assert.deepEqual(m.map((x) => [x.method, x.amount, x.accountId]), [['BANK', '3000000', acc.id]]);
  });

  await test('two imports of the same rows at the same moment create each record once', async () => {
    const rows = [row(2, { title: 'Sửa máy in', party: 'Tin học Test', amount: '650000' }), row(3, { kind: 'INCOME', title: 'Bán phế liệu', party: 'Ve chai Test', amount: '120000' })];
    const before = (await entriesOf(orgA)).length;
    const [a, b] = await Promise.all([1, 2].map(() => call(tKT, 'POST', '/accounting/imports', { batchId: randomUUID(), fileName: 'x.xlsx', fileHash: fileHash('file-5'), rows })));
    assert.equal(a.status, 201, a.text); assert.equal(b.status, 201, b.text);
    assert.equal(a.json.created + b.json.created, 2);
    assert.equal((await entriesOf(orgA)).length, before + 2);
  });

  await test('trace: the import log, the rows of one import and the source of a record', async () => {
    const l = await call(tSA, 'GET', '/accounting/imports');
    assert.equal(l.status, 200, l.text);
    const mine = l.json.data.find((i: any) => i.id === first.importId);
    assert.deepEqual([mine.fileName, mine.created, mine.duplicates, mine.failed, mine.byName], ['thu-chi-thang-10.xlsx', 5, 0, 5, 'Người dùng KT']);
    const d = await call(tKT, 'GET', `/accounting/imports/${first.importId}`);
    assert.equal(d.status, 200, d.text);
    assert.equal(d.json.rows.length, 10);
    assert.deepEqual(d.json.mapping, { kind: 'Loại', amount: 'Số tiền' });
    const errorRow = d.json.rows.find((x: any) => x.line === 8);
    assert.equal(errorRow.outcome, 'ERROR');
    const created = d.json.rows.find((x: any) => x.line === 3);
    assert.equal(created.title, 'Mua giấy in');
    const s = await call(tKT, 'GET', `/accounting/entries/${created.entryId}/source`);
    assert.equal(s.status, 200, s.text);
    assert.deepEqual([s.json.data.fileName, s.json.data.line, s.json.data.byName], ['thu-chi-thang-10.xlsx', 3, 'Người dùng KT']);
    const hand = (await entriesOf(orgA)).find((e) => e.title === 'Tiền điện tháng 10');
    assert.equal((await call(tKT, 'GET', `/accounting/entries/${hand.id}/source`)).json.data, null);
  });

  await test('organisations are separate: the same rows are new for another company, and its log is not readable', async () => {
    const p = await call(tB, 'POST', '/accounting/imports/preview', { fileHash: H1, rows: FILE1 });
    assert.equal(p.status, 200, p.text);
    assert.equal(p.json.summary.new, 5);
    assert.equal(p.json.sameFileBefore, null);
    assert.equal((await call(tB, 'GET', `/accounting/imports/${first.importId}`)).status, 404);
    const giay = (await entriesOf(orgA)).find((e) => e.title === 'Mua giấy in');
    assert.equal((await call(tB, 'GET', `/accounting/entries/${giay.id}/source`)).json.data, null);
    assert.ok(!(await call(tB, 'GET', '/accounting/imports')).json.data.some((i: any) => i.id === first.importId));
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (Excel import; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
