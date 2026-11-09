/**
 * Giai đoạn 4 › hộp chứng từ chờ gắn, end to end on the real Express app and real PostgreSQL: a file is stored once per
 * organisation (what its bytes are, not its name), waits in the inbox, is linked to one or more records without a second copy,
 * satisfies the "chứng từ hoặc lý do" rule like an uploaded document, opens on the web with the same bytes; retries, stale
 * versions, cancelled records, the 5-document limit, concurrent links, permissions and organisation isolation.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test". Run it on a database built by
 * `prisma migrate deploy` too: that one has the CHECK constraints production has.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-files-http.test.ts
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
const PASSWORD = `AF-${randomUUID().slice(0, 12)}`;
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
async function upload(token: string, bytes: Buffer, name: string, source?: string) {
  const form = new FormData();
  if (source) form.append('source', source);
  form.append('file', new Blob([bytes]), name);
  const r = await fetch(root() + '/accounting/files', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(1500), Buffer.from([0xff, 0xd9])]);
// office files are zip packages; the server reads the part names inside to tell Excel from Word
const office = (part: string) => Buffer.concat([Buffer.from('PK\u0003\u0004', 'latin1'), randomBytes(64), Buffer.from(`[Content_Types].xml ${part}`, 'latin1'), randomBytes(64)]);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const empRole = await systemRole('EMPLOYEE');
  const accRole = await systemRole('ACCOUNTANT');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `af-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `af-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const kt = await mk('kt', orgA, 'ACCOUNTANT', accRole.id);
  // uploads are limited to 10 a minute per person: spread them over three accountants of the same company
  const kt2 = await mk('kt2', orgA, 'ACCOUNTANT', accRole.id);
  const kt3 = await mk('kt3', orgA, 'ACCOUNTANT', accRole.id);
  const it = await mk('it', orgA, 'IT', itRole.id);
  const e1 = await mk('e1', orgA, 'USER', empRole.id);
  const ktB = await mk('ktb', orgB, 'ACCOUNTANT', accRole.id);
  const tKT = await login(kt.username), tIT = await login(it.username), tE1 = await login(e1.username), tB = await login(ktB.username);
  const tKT2 = await login(kt2.username), tKT3 = await login(kt3.username);
  const entry = async (title: string, extra: Record<string, unknown> = {}) => {
    const id = randomUUID();
    const r = await call(tKT, 'POST', '/accounting/entries', { id, kind: 'EXPENSE', title, party: 'Nhà cung cấp Test', amount: '250000', date: today(), ...extra });
    assert.equal(r.status, 201, r.text);
    return id;
  };
  const view = (id: string, t = tKT) => call(t, 'GET', `/accounting/entries/${id}`);
  const filesOf = (org: string) => db.$queryRawUnsafe(`SELECT "id","sha256","mime","source" FROM "AccountingFile" WHERE "organizationId"=$1`, org) as Promise<any[]>;

  await test('permissions: an employee and IT can neither upload, list, open nor link files', async () => {
    for (const t of [tE1, tIT]) {
      assert.equal((await upload(t, jpeg(), 'x.jpg')).status, 403);
      assert.equal((await call(t, 'GET', '/accounting/files')).status, 403);
      assert.equal((await call(t, 'POST', `/accounting/files/${randomUUID()}/link`, { entryId: randomUUID(), version: 1 })).status, 403);
    }
    assert.equal((await filesOf(orgA)).length, 0);
  });

  const receipt = jpeg();
  let fileId = '';
  await test('upload without a record: "đã nhận", stored once (same bytes again → the same file), waits in the inbox', async () => {
    const r = await upload(tKT, receipt, '../../Biên nhận 01.jpg', 'MOBILE');
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.mime, r.json.name, r.json.already, r.json.size], ['image/jpeg', 'Biên nhận 01.jpg', false, receipt.length]);
    fileId = r.json.id;
    const again = await upload(tKT, receipt, 'ten-khac.jpg');
    assert.equal(again.status, 200, again.text);
    assert.deepEqual([again.json.id, again.json.already], [fileId, true]);
    const stored = await filesOf(orgA);
    assert.equal(stored.length, 1, 'one stored copy');
    assert.equal(stored[0].source, 'MOBILE');
    const list = await call(tKT, 'GET', '/accounting/files');
    assert.equal(list.status, 200, list.text);
    const row = list.json.data.find((f: any) => f.id === fileId);
    assert.deepEqual([row.name, row.uploadedByName, row.links], ['Biên nhận 01.jpg', 'Người dùng KT', []]);
    const audit = await db.auditLog.findMany({ where: { organizationId: orgA, action: 'ACCOUNTING_FILE_UPLOAD' } });
    assert.equal(audit.length, 1);
  });

  await test('types from the bytes: PDF, PNG, Excel, Word accepted; text, old .xls/.doc and a disguised file refused; over 5 MB refused', async () => {
    const pdf = await upload(tKT2, Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(100)]), 'hoa-don.pdf');
    assert.equal(pdf.json.mime, 'application/pdf');
    const png = await upload(tKT2, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), randomBytes(100)]), 'anh');
    assert.deepEqual([png.json.mime, png.json.name], ['image/png', 'anh.png']);
    const xlsx = await upload(tKT2, office('xl/workbook.xml'), 'bang-ke.xlsx');
    assert.deepEqual([xlsx.status, xlsx.json.mime, xlsx.json.name], [201, XLSX, 'bang-ke.xlsx']);
    const docx = await upload(tKT2, office('word/document.xml'), 'hop-dong.docx');
    assert.deepEqual([docx.status, docx.json.mime], [201, DOCX]);
    for (const [bytes, name] of [[Buffer.from('xin chào'), 'ghi-chu.txt'], [Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), randomBytes(50)]), 'cu.xls'], [Buffer.from('not really a jpeg'), 'gia.jpg']] as [Buffer, string][]) {
      const r = await upload(tKT2, bytes, name);
      assert.equal(r.status, 400, `${name}: ${r.text}`);
      assert.equal(r.json.code, 'FILE_TYPE');
    }
    const big = await upload(tKT2, Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(5 * 1024 * 1024)]), 'lon.pdf');
    assert.equal(big.status, 400, big.text);
  });

  await test('a Vietnamese file name stays readable, also on the record upload the web already had', async () => {
    const id = await entry('Tên tệp tiếng Việt');
    const form = new FormData();
    form.append('version', String((await view(id)).json.entry.version));
    form.append('file', new Blob([jpeg()]), 'Hóa đơn điện tháng 10.jpg');
    const r = await fetch(root() + `/accounting/entries/${id}/documents`, { method: 'POST', headers: { authorization: `Bearer ${tKT2}` }, body: form });
    assert.equal(r.status, 201, await r.text());
    assert.equal((await view(id)).json.documents[0].name, 'Hóa đơn điện tháng 10.jpg');
  });

  let first = '', second = '';
  await test('link to a record: counts as its document (recording works without a reason), web opens the same bytes, no second copy', async () => {
    first = await entry('Mua vật tư có biên nhận sau');
    const before = await view(first);
    const r = await call(tKT, 'POST', `/accounting/files/${fileId}/link`, { entryId: first, version: before.json.entry.version });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.already, false);
    const after = await view(first);
    assert.equal(after.json.entry.version, before.json.entry.version + 1);
    assert.deepEqual(after.json.documents.map((d: any) => [d.name, d.mime]), [['Biên nhận 01.jpg', 'image/jpeg']]);
    // the rule "a document or a reason" is met by the linked file
    const post = await call(tKT, 'POST', `/accounting/entries/${first}/transition`, { action: 'POST', version: after.json.entry.version, note: '' });
    assert.equal(post.status, 200, post.text);
    const file = await fetch(root() + `/accounting/documents/${after.json.documents[0].id}`, { headers: { authorization: `Bearer ${tKT}` } });
    assert.equal(file.status, 200);
    assert.ok(Buffer.from(await file.arrayBuffer()).equals(receipt), 'the web opens the stored bytes');
    const hist: any[] = await db.$queryRawUnsafe(`SELECT "action","detail" FROM "AccountingHistory" WHERE "entryId"=$1 AND "action"='DOCUMENT_LINK'`, first);
    assert.equal(hist.length, 1);
    assert.equal(hist[0].detail.fileId, fileId);
    const rows: any[] = await db.$queryRawUnsafe(`SELECT "content" IS NULL AS "noCopy","fileId" FROM "AccountingDocument" WHERE "entryId"=$1`, first);
    assert.deepEqual(rows.map((x) => [x.noCopy, x.fileId]), [[true, fileId]], 'the record points to the stored file');
    assert.ok(!(await call(tKT, 'GET', '/accounting/files')).json.data.some((f: any) => f.id === fileId), 'no longer waiting');
    // the open-file route (inbox) serves it too, and logs the view
    const open = await fetch(root() + `/accounting/files/${fileId}`, { headers: { authorization: `Bearer ${tKT}` } });
    assert.equal(open.status, 200);
    assert.ok(Buffer.from(await open.arrayBuffer()).equals(receipt));
  });

  await test('one file, two records: both show it, still one stored copy; "all" lists both records', async () => {
    second = await entry('Chi phí vận chuyển cùng biên nhận');
    const r = await call(tKT, 'POST', `/accounting/files/${fileId}/link`, { entryId: second, version: (await view(second)).json.entry.version });
    assert.equal(r.status, 200, r.text);
    assert.equal((await view(second)).json.documents.length, 1);
    assert.equal((await filesOf(orgA)).filter((f) => f.id === fileId).length, 1);
    const all = await call(tKT, 'GET', '/accounting/files?status=all');
    const row = all.json.data.find((f: any) => f.id === fileId);
    assert.deepEqual(row.links.map((l: any) => l.entryId).sort(), [first, second].sort());
  });

  await test('a retry links nothing twice (even with the old version); a stale version for a new link is refused', async () => {
    const v = (await view(second)).json.entry.version;
    const again = await call(tKT, 'POST', `/accounting/files/${fileId}/link`, { entryId: second, version: v - 1 });
    assert.equal(again.status, 200, again.text);
    assert.equal(again.json.already, true);
    assert.equal((await view(second)).json.entry.version, v, 'nothing changed');
    const other = await upload(tKT, jpeg(), 'b.jpg');
    const stale = await call(tKT, 'POST', `/accounting/files/${other.json.id}/link`, { entryId: second, version: v - 1 });
    assert.equal(stale.status, 409, stale.text);
    assert.equal(stale.json.code, 'STALE_VERSION');
    assert.equal((await view(second)).json.documents.length, 1);
  });

  await test('two links of the same file to the same record at the same moment: one document', async () => {
    const id = await entry('Gắn đồng thời');
    const f = await upload(tKT, jpeg(), 'c.jpg');
    const v = (await view(id)).json.entry.version;
    const [a, b] = await Promise.all([1, 2].map(() => call(tKT, 'POST', `/accounting/files/${f.json.id}/link`, { entryId: id, version: v })));
    assert.equal(a.status, 200, a.text); assert.equal(b.status, 200, b.text);
    assert.equal((await view(id)).json.documents.length, 1);
    assert.equal([a.json.already, b.json.already].filter(Boolean).length, 1);
  });

  await test('a cancelled record takes no file; a record with 5 documents takes no more', async () => {
    const gone = await entry('Hồ sơ hủy', { missingDocumentReason: 'x' });
    assert.equal((await call(tKT, 'POST', `/accounting/entries/${gone}/transition`, { action: 'CANCEL', version: (await view(gone)).json.entry.version, note: 'nhầm' })).status, 200);
    const f = await upload(tKT3, jpeg(), 'd.jpg');
    const r = await call(tKT, 'POST', `/accounting/files/${f.json.id}/link`, { entryId: gone, version: (await view(gone)).json.entry.version });
    assert.equal(r.status, 409, r.text);
    const full = await entry('Hồ sơ đầy chứng từ');
    for (let i = 0; i < 5; i++) {
      const x = await upload(tKT3, jpeg(), `e${i}.jpg`);
      assert.equal((await call(tKT, 'POST', `/accounting/files/${x.json.id}/link`, { entryId: full, version: (await view(full)).json.entry.version })).status, 200);
    }
    const sixth = await upload(tKT3, jpeg(), 'f.jpg');
    const over = await call(tKT, 'POST', `/accounting/files/${sixth.json.id}/link`, { entryId: full, version: (await view(full)).json.entry.version });
    assert.equal(over.status, 409, over.text);
    assert.match(over.json.error, /tối đa 5 chứng từ/);
  });

  await test('organisations are separate: no list, no open, no link across companies', async () => {
    assert.ok(!(await call(tB, 'GET', '/accounting/files?status=all')).json.data.some((f: any) => f.id === fileId));
    assert.equal((await fetch(root() + `/accounting/files/${fileId}`, { headers: { authorization: `Bearer ${tB}` } })).status, 404);
    const own = await upload(tB, jpeg(), 'b-own.jpg');
    assert.equal(own.status, 201, own.text);
    assert.equal((await call(tB, 'POST', `/accounting/files/${fileId}/link`, { entryId: first, version: 1 })).status, 404, "another company's file");
    assert.equal((await call(tB, 'POST', `/accounting/files/${own.json.id}/link`, { entryId: first, version: 1 })).status, 404, "another company's record");
    // the same bytes in another company are a separate file there
    const same = await upload(tB, receipt, 'cung-anh.jpg');
    assert.equal(same.status, 201, same.text);
    assert.notEqual(same.json.id, fileId);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (document inbox; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
