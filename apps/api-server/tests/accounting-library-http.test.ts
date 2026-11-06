/**
 * Kho tài liệu (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 1), end to end on the real Express app and real
 * PostgreSQL: a paper is stored with its kind, partner, date and note without any money record; documents uploaded straight
 * onto a record show up in the same list; filters (status, kind, partner, month, words without accents, amount); changing the
 * description (same values twice → nothing written, every change audited); permissions (right person, wrong person 403,
 * another company 404), resending, saving at the same moment, and the database checks behind the API.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test". Run it on a database built by
 * `prisma migrate deploy`: the kind CHECK and the partner/organisation foreign key exist only there.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-library-http.test.ts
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
const PASSWORD = `AL-${randomUUID().slice(0, 12)}`;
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
async function uploadToEntry(token: string, entryId: string, version: number, bytes: Buffer, name: string) {
  const form = new FormData();
  form.append('version', String(version));
  form.append('file', new Blob([bytes]), name);
  const r = await fetch(root() + `/accounting/entries/${entryId}/documents`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  return { status: r.status, text: await r.text() };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const meta = (row: any) => JSON.parse(row?.metadata || '{}'); // AuditLog.metadata is a JSON string
const pdf = () =>Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(400)]);
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(800), Buffer.from([0xff, 0xd9])]);

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { e: await systemRole('EMPLOYEE'), acc: await systemRole('ACCOUNTANT'), it: await systemRole('IT'), sa: await systemRole('SUPER_ADMIN'), mgr: await systemRole('MANAGER') };
  const orgA = (await db.organization.create({ data: { name: `al-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `al-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  // uploads are limited to 10 a minute per person: spread them over several accountants of the same company
  const kt = await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id);
  const kt2 = await mk('kt2', orgA, 'ACCOUNTANT', roles.acc.id);
  const kt3 = await mk('kt3', orgA, 'ACCOUNTANT', roles.acc.id);
  const sa = await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id);
  const it = await mk('it', orgA, 'IT', roles.it.id);
  const mgr = await mk('mgr', orgA, 'MANAGER', roles.mgr.id);
  const e1 = await mk('e1', orgA, 'USER', roles.e.id);
  const ktB = await mk('ktb', orgB, 'ACCOUNTANT', roles.acc.id);
  const [tKT, tKT2, tKT3, tSA, tIT, tMGR, tE1, tB] = await Promise.all([kt, kt2, kt3, sa, it, mgr, e1, ktB].map((u) => login(u.username)));
  const party = async (t: string, name: string) => {
    const r = await call(t, 'POST', '/accounting/parties', { name });
    assert.equal(r.status, 201, r.text);
    return (r.json.data?.id ?? r.json.id) as string;
  };
  const xa = await party(tKT, `UBND xã Bình Sơn ${tag}`);
  const lo = await party(tKT, `Cơ sở xử lý ${tag}`);
  const partyB = await party(tB, `UBND xã khác ${tag}`);
  const lib = async (t: string, qs = '') => {
    const r = await call(t, 'GET', `/accounting/library${qs}`);
    assert.equal(r.status, 200, r.text);
    return r.json.data as any[];
  };
  const fileRows = (org: string) => db.$queryRawUnsafe(`SELECT "id","kind","partyId","note" FROM "AccountingFile" WHERE "organizationId"=$1`, org) as Promise<any[]>;
  const describes = (id: string) => db.auditLog.count({ where: { organizationId: orgA, action: 'ACCOUNTING_FILE_DESCRIBE', resourceId: id } });

  await test('wrong person: an employee, a manager and IT can neither list the store, describe nor upload a described file (403)', async () => {
    for (const t of [tE1, tMGR, tIT]) {
      assert.equal((await call(t, 'GET', '/accounting/library')).status, 403);
      assert.equal((await call(t, 'PATCH', `/accounting/files/${randomUUID()}`, { kind: 'CONTRACT' })).status, 403);
      assert.equal((await upload(t, pdf(), 'x.pdf', { kind: 'CONTRACT' })).status, 403);
    }
    assert.equal((await fileRows(orgA)).length, 0);
  });

  const contract = pdf();
  let contractId = '';
  await test('a contract is kept with its kind, partner, date and note, linked to no money record; resending keeps one copy and its description', async () => {
    const r = await upload(tKT, contract, 'Hợp đồng thu gom 2026.pdf', { kind: 'CONTRACT', partyId: xa, docDate: '2026-03-01', note: 'HĐ số 12' });
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.kind, r.json.partyId, r.json.docDate, r.json.note, r.json.already], ['CONTRACT', xa, '2026-03-01', 'HĐ số 12', false]);
    contractId = r.json.id;
    const again = await upload(tKT, contract, 'ban-khac.pdf', { kind: 'INVOICE', note: 'gửi lại' });
    assert.equal(again.status, 200, again.text);
    assert.deepEqual([again.json.id, again.json.already, again.json.kind, again.json.note], [contractId, true, 'CONTRACT', 'HĐ số 12']);
    assert.equal((await fileRows(orgA)).length, 1, 'one stored copy');
    const row = (await lib(tKT)).find((f) => f.id === contractId);
    assert.deepEqual([row.origin, row.kind, row.partyName, row.docDate, row.note, row.links, row.uploadedByName, row.name],
      ['FILE', 'CONTRACT', `UBND xã Bình Sơn ${tag}`, '2026-03-01', 'HĐ số 12', [], 'Người dùng KT', 'Hợp đồng thu gom 2026.pdf']);
    const audit = await db.auditLog.findFirst({ where: { organizationId: orgA, action: 'ACCOUNTING_FILE_UPLOAD', resourceId: contractId } });
    assert.equal(meta(audit).kind, 'CONTRACT');
  });

  await test('a bad description stores nothing: unknown kind, impossible date, a partner of another company', async () => {
    const before = (await fileRows(orgA)).length;
    assert.equal((await upload(tKT2, pdf(), 'a.pdf', { kind: 'BOGUS' })).status, 400);
    assert.equal((await upload(tKT2, pdf(), 'b.pdf', { docDate: '2026-02-30' })).status, 400);
    assert.equal((await upload(tKT2, pdf(), 'c.pdf', { docDate: '2026-13-01' })).status, 400);
    assert.equal((await upload(tKT2, pdf(), 'd.pdf', { partyId: partyB })).status, 404);
    assert.equal((await fileRows(orgA)).length, before);
  });

  let entryId = '';
  const receipt = jpeg();
  await test('a receipt uploaded straight onto a record shows up in the store with that record, its partner and who uploaded it', async () => {
    entryId = randomUUID();
    const c = await call(tKT, 'POST', '/accounting/entries', { id: entryId, kind: 'EXPENSE', title: 'Xăng chuyến Bình Sơn', partyId: xa, amount: '1250000', date: today() });
    assert.equal(c.status, 201, c.text);
    const v = (await call(tKT, 'GET', `/accounting/entries/${entryId}`)).json.entry.version;
    const u = await uploadToEntry(tKT3, entryId, v, receipt, 'Biên lai xăng.jpg');
    assert.equal(u.status, 201, u.text);
    const row = (await lib(tKT)).find((f) => f.origin === 'ENTRY');
    assert.ok(row, 'record document listed');
    assert.deepEqual([row.kind, row.partyId, row.partyName, row.uploadedByName, row.links.map((l: any) => [l.entryId, l.title, l.amount])],
      [null, xa, `UBND xã Bình Sơn ${tag}`, 'Người dùng KT3', [[entryId, 'Xăng chuyến Bình Sơn', '1250000']]]);
  });

  await test('filters: waiting / linked, kind, partner (the file\'s or a linked record\'s), month of the paper, words without accents, amount', async () => {
    const ids = (rows: any[]) => rows.map((r) => r.id).sort();
    assert.deepEqual(ids(await lib(tKT, '?status=waiting')), [contractId]);
    assert.equal((await lib(tKT, '?status=linked')).every((r) => r.links.length > 0), true);
    assert.deepEqual(ids(await lib(tKT, '?kind=CONTRACT')), [contractId]);
    assert.equal((await lib(tKT, `?partyId=${xa}`)).length, 2);
    assert.equal((await lib(tKT, `?partyId=${lo}`)).length, 0);
    assert.deepEqual(ids(await lib(tKT, '?month=2026-03')), [contractId]);
    assert.deepEqual(ids(await lib(tKT, `?q=${encodeURIComponent('hop dong')}`)), [contractId], 'no accents typed');
    assert.deepEqual(ids(await lib(tKT, `?q=${encodeURIComponent('HĐ SỐ')}`)), [contractId], 'note, upper case');
    assert.equal((await lib(tKT, `?q=${encodeURIComponent('bình sơn')}`)).length, 2, 'partner name');
    const byAmount = await lib(tKT, `?q=${encodeURIComponent('1.250.000')}`);
    assert.deepEqual(byAmount.map((r) => r.origin), ['ENTRY']);
    for (const qs of ['?kind=BOGUS', '?month=2026-13', `?partyId=x`, '?page=-1'])
      assert.equal((await call(tKT, 'GET', `/accounting/library${qs}`)).status, 400, qs);
    // linking the contract to the record moves it from "waiting" to "linked"
    const v = (await call(tKT, 'GET', `/accounting/entries/${entryId}`)).json.entry.version;
    assert.equal((await call(tKT, 'POST', `/accounting/files/${contractId}/link`, { entryId, version: v })).status, 200);
    assert.deepEqual(await lib(tKT, '?status=waiting'), []);
    assert.equal((await lib(tKT, '?status=linked')).length, 2);
  });

  await test('describe: the accountant and SUPER_ADMIN change kind/date/note/partner; the same values again write nothing; bad input refused', async () => {
    const r = await call(tKT, 'PATCH', `/accounting/files/${contractId}`, { kind: 'ACCEPTANCE', docDate: '2026-04-15', note: 'Nghiệm thu đợt 1', partyId: lo });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual([r.json.kind, r.json.docDate, r.json.note, r.json.partyId, r.json.already], ['ACCEPTANCE', '2026-04-15', 'Nghiệm thu đợt 1', lo, false]);
    const same = await call(tKT, 'PATCH', `/accounting/files/${contractId}`, { kind: 'ACCEPTANCE', note: 'Nghiệm thu đợt 1' });
    assert.equal(same.json.already, true, 'double click');
    assert.equal(await describes(contractId), 1);
    const cleared = await call(tSA, 'PATCH', `/accounting/files/${contractId}`, { partyId: '', docDate: null });
    assert.deepEqual([cleared.status, cleared.json.partyId, cleared.json.docDate], [200, null, null]);
    assert.equal(await describes(contractId), 2);
    const log = await db.auditLog.findFirst({ where: { organizationId: orgA, action: 'ACCOUNTING_FILE_DESCRIBE', resourceId: contractId, actorUserId: sa.id } });
    assert.deepEqual([meta(log).before?.partyId, meta(log).after?.partyId], [lo, null]);
    for (const body of [{ kind: 'BOGUS' }, { note: 'x'.repeat(501) }, { docDate: '1999-12-31' }])
      assert.equal((await call(tKT, 'PATCH', `/accounting/files/${contractId}`, body)).status, 400, JSON.stringify(body).slice(0, 40));
    assert.equal((await call(tKT, 'PATCH', `/accounting/files/${randomUUID()}`, { kind: 'OTHER' })).status, 404);
    assert.equal(await describes(contractId), 2);
  });

  await test('another company: its store never lists ours; it cannot describe our file (404) nor give its file our partner (404, and the database refuses it too)', async () => {
    const own = await upload(tB, pdf(), 'cua-b.pdf', { kind: 'PERMIT', partyId: partyB });
    assert.equal(own.status, 201, own.text);
    const theirs = await lib(tB);
    assert.deepEqual(theirs.map((r) => r.id), [own.json.id]);
    assert.equal((await call(tB, 'PATCH', `/accounting/files/${contractId}`, { kind: 'OTHER' })).status, 404);
    assert.equal((await call(tB, 'PATCH', `/accounting/files/${own.json.id}`, { partyId: xa })).status, 404);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingFile" SET "partyId"=$1 WHERE "id"=$2`, xa, own.json.id), /AccountingFile_party_fkey|foreign key/i);
    assert.equal((await lib(tKT)).some((r) => r.id === own.json.id), false);
  });

  await test('the database itself refuses an unknown kind and a note over 500 characters', async () => {
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingFile" SET "kind"='BOGUS' WHERE "id"=$1`, contractId), /AccountingFile_kind_check/);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingFile" SET "note"=$1 WHERE "id"=$2`, 'x'.repeat(501), contractId), /AccountingFile_note_check/);
  });

  await test('at the same moment: two descriptions both land (one after the other, both audited); the same new file from two people is stored once', async () => {
    const before = await describes(contractId);
    const [a, b] = await Promise.all([
      call(tKT, 'PATCH', `/accounting/files/${contractId}`, { kind: 'INVOICE' }),
      call(tKT2, 'PATCH', `/accounting/files/${contractId}`, { kind: 'PERMIT' }),
    ]);
    assert.deepEqual([a.status, b.status], [200, 200]);
    const final = (await fileRows(orgA)).find((f) => f.id === contractId).kind;
    assert.ok(['INVOICE', 'PERMIT'].includes(final));
    assert.equal(await describes(contractId), before + 2);
    const bytes = pdf();
    const count = (await fileRows(orgA)).length;
    const [x, y] = await Promise.all([upload(tKT2, bytes, 'cung-luc-1.pdf', { kind: 'HANDOVER' }), upload(tKT3, bytes, 'cung-luc-2.pdf', { kind: 'WEIGH_TICKET' })]);
    assert.deepEqual([x.status, y.status].sort(), [200, 201]);
    assert.equal(x.json.id, y.json.id);
    assert.equal((await fileRows(orgA)).length, count + 1);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (kho tài liệu; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
