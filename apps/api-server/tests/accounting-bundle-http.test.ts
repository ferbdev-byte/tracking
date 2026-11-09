/**
 * Tải bộ hồ sơ (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 3), end to end on the real Express app and real
 * PostgreSQL: the filtered papers come back as one ZIP — every file byte for byte, numbered oldest first, with a table of
 * contents — and the audit log says who took which bundle. Filters (contract, record, year), wrong person (403), another
 * company (its papers never in our bundle), nothing to bundle (404), too large (413, nothing sent, nothing logged).
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-bundle-http.test.ts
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
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { crc32 } = require('../src/services/accounting/zip');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `AB-${randomUUID().slice(0, 12)}`;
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
  const json: any = await r.json().catch(() => null);
  assert.ok([200, 201].includes(r.status), JSON.stringify(json));
  return json;
}
async function bundle(token: string, qs: string) {
  const r = await fetch(root() + `/accounting/library/bundle${qs}`, { headers: { authorization: `Bearer ${token}` } });
  return { status: r.status, type: r.headers.get('content-type') || '', disposition: r.headers.get('content-disposition') || '', body: Buffer.from(await r.arrayBuffer()) };
}
/** Read a stored (not compressed) ZIP: every entry's name and bytes, checking each CRC. */
function unzip(z: Buffer) {
  const end = z.length - 22;
  assert.equal(z.readUInt32LE(end), 0x06054b50, 'end of central directory');
  const count = z.readUInt16LE(end + 10), dirOffset = z.readUInt32LE(end + 16);
  const out: { name: string; data: Buffer }[] = [];
  let p = dirOffset;
  for (let i = 0; i < count; i++) {
    assert.equal(z.readUInt32LE(p), 0x02014b50);
    const crc = z.readUInt32LE(p + 16), size = z.readUInt32LE(p + 24), nameLen = z.readUInt16LE(p + 28), local = z.readUInt32LE(p + 42);
    const name = z.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const localName = z.readUInt16LE(local + 26);
    const data = z.subarray(local + 30 + localName, local + 30 + localName + size);
    assert.equal(crc32(data), crc, `crc of ${name}`);
    out.push({ name, data });
    p += 46 + nameLen;
  }
  return out;
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const pdf = () => Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(700)]);
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(600), Buffer.from([0xff, 0xd9])]);

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { e: await systemRole('EMPLOYEE'), acc: await systemRole('ACCOUNTANT'), it: await systemRole('IT'), mgr: await systemRole('MANAGER'), sa: await systemRole('SUPER_ADMIN') };
  const orgA = (await db.organization.create({ data: { name: `ab-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `ab-b-${tag}` } })).id as string;
  const orgC = (await db.organization.create({ data: { name: `ab-c-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const users = [await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id), await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id), await mk('it', orgA, 'IT', roles.it.id),
    await mk('mgr', orgA, 'MANAGER', roles.mgr.id), await mk('e1', orgA, 'USER', roles.e.id), await mk('ktb', orgB, 'ACCOUNTANT', roles.acc.id), await mk('ktc', orgC, 'ACCOUNTANT', roles.acc.id)];
  const [tKT, tSA, tIT, tMGR, tE1, tB, tC] = await Promise.all(users.map((u) => login(u.username)));
  const xa = (await call(tKT, 'POST', '/accounting/parties', { name: `UBND xã Bình Sơn ${tag}` })).json.data.id;
  const contractId = randomUUID();
  assert.equal((await call(tKT, 'POST', '/accounting/contracts', { id: contractId, partyId: xa, code: '12/2026', unitPrice: '43900000' })).status, 201);
  const original = new Map<string, string>(); // file name → sha of its bytes
  const keep = async (t: string, bytes: Buffer, name: string, fields: Record<string, string>) => { original.set(name, sha(bytes)); return upload(t, bytes, name, fields); };
  await keep(tKT, pdf(), 'Hợp đồng 12-2026.pdf', { kind: 'CONTRACT', contractId, docDate: '2026-03-02', note: 'HĐ số 12' });
  await keep(tKT, pdf(), 'Biên bản nghiệm thu đợt 1.pdf', { kind: 'ACCEPTANCE', contractId, docDate: '2026-07-20' });
  await keep(tSA, jpeg(), 'Phiếu cân 18-07 tại xã.jpg', { kind: 'WEIGH_TICKET', contractId, docDate: '2026-07-18' });
  await upload(tKT, pdf(), 'Không thuộc hợp đồng.pdf', { docDate: '2025-12-01' });
  // a receipt uploaded straight onto a record of the contract is part of the contract's bundle too
  const entryId = randomUUID();
  assert.equal((await call(tKT, 'POST', '/accounting/entries', { id: entryId, kind: 'EXPENSE', title: `Xăng chuyến ${tag}`, partyId: xa, amount: '1250000', date: today(), missingDocumentReason: '' })).status, 201);
  const v = (await call(tKT, 'GET', `/accounting/entries/${entryId}`)).json.entry.version;
  assert.equal((await call(tKT, 'POST', `/accounting/entries/${entryId}/contract`, { version: v, contractId })).status, 200);
  const receipt = jpeg();
  original.set('Biên lai xăng.jpg', sha(receipt));
  const form = new FormData(); form.append('version', String(v + 1)); form.append('file', new Blob([receipt]), 'Biên lai xăng.jpg');
  assert.equal((await fetch(root() + `/accounting/entries/${entryId}/documents`, { method: 'POST', headers: { authorization: `Bearer ${tKT}` }, body: form })).status, 201);
  const bundles = () => db.auditLog.findMany({ where: { organizationId: orgA, action: 'ACCOUNTING_LIBRARY_BUNDLE' }, orderBy: { timestamp: 'asc' } });

  await test('wrong person: an employee, a manager and IT cannot take a bundle (403), and nothing is logged', async () => {
    for (const t of [tE1, tMGR, tIT]) assert.equal((await bundle(t, `?contractId=${contractId}`)).status, 403);
    assert.equal((await bundles()).length, 0);
  });

  await test("a contract's bundle: every paper byte for byte (its receipt too), numbered oldest first, a table of contents; who took it is logged", async () => {
    const r = await bundle(tKT, `?contractId=${contractId}`);
    assert.equal(r.status, 200);
    assert.match(r.type, /application\/zip/);
    assert.match(r.disposition, /attachment; filename="bo-ho-so-\d{8}\.zip"/);
    const entries = unzip(r.body);
    assert.equal(entries[0].name, '00-MUC-LUC.csv');
    const papers = entries.slice(1);
    assert.deepEqual(papers.map((e) => e.name), ['001 - Hợp đồng 12-2026.pdf', '002 - Biên bản nghiệm thu đợt 1.pdf', '003 - Phiếu cân 18-07 tại xã.jpg', '004 - Biên lai xăng.jpg']);
    for (const e of papers) {
      const name = e.name.slice(6);
      assert.equal(sha(e.data), original.get(name), `bytes of ${name}`);
    }
    const toc = entries[0].data.toString('utf8');
    assert.ok(toc.startsWith('﻿"STT","Tên trong gói","Tên tệp","Loại"'), 'UTF-8 with BOM for Excel');
    const lines = toc.trim().split('\r\n');
    assert.equal(lines.length, 5);
    assert.ok(lines[1].includes('"Hợp đồng, phụ lục"') && lines[1].includes('"HĐ số 12"') && lines[1].includes('"12/2026"') && lines[1].includes(`"UBND xã Bình Sơn ${tag}"`));
    assert.ok(lines[4].includes('"Chứng từ của khoản thu chi"') && lines[4].includes(`Xăng chuyến ${tag} · 1250000 đ`));
    const log = await bundles();
    assert.equal(log.length, 1);
    assert.equal(log[0].actorUserId, users[0].id);
    assert.deepEqual(JSON.parse(log[0].metadata as string), { filters: { contractId }, files: 4, bytes: papers.reduce((s, e) => s + e.data.length, 0) });
  });

  await test('other filters: one record\'s papers, one year; SUPER_ADMIN too; nothing matching → 404 and nothing logged', async () => {
    const one = unzip((await bundle(tSA, `?entryId=${entryId}`)).body);
    assert.deepEqual(one.slice(1).map((e) => e.name), ['001 - Biên lai xăng.jpg']);
    const lastYear = unzip((await bundle(tKT, '?year=2025')).body);
    assert.deepEqual(lastYear.slice(1).map((e) => e.name), ['001 - Không thuộc hợp đồng.pdf']);
    const before = (await bundles()).length;
    assert.equal((await bundle(tKT, '?year=2030')).status, 404);
    for (const qs of ['?year=19', '?entryId=x', '?kind=BOGUS']) assert.equal((await bundle(tKT, qs)).status, 400, qs);
    assert.equal((await bundles()).length, before);
  });

  await test("another company: our contract filter finds nothing of its own (404); its bundle never holds our papers", async () => {
    assert.equal((await bundle(tB, `?contractId=${contractId}`)).status, 404);
    await upload(tB, pdf(), 'cua-b.pdf', {});
    const theirs = unzip((await bundle(tB, '')).body);
    assert.deepEqual(theirs.slice(1).map((e) => e.name), ['001 - cua-b.pdf']);
  });

  await test('too large: over 200 papers → 413 before anything is sent, and nothing is logged', async () => {
    const kt = users[6];
    await db.$executeRawUnsafe(`INSERT INTO "AccountingFile" ("id","organizationId","name","mime","content","sha256","source","uploadedBy")
      SELECT gen_random_uuid()::text,$1,'giay-'||g||'.pdf','application/pdf',convert_to('%PDF-'||g,'UTF8'),encode(sha256(convert_to('%PDF-'||g||$2,'UTF8')),'hex'),'WEB',$3
      FROM generate_series(1,201) g`, orgC, tag, kt.id);
    const r = await bundle(tC, '');
    assert.equal(r.status, 413);
    assert.match(r.body.toString('utf8'), /Lọc hẹp lại/);
    assert.equal(await db.auditLog.count({ where: { organizationId: orgC, action: 'ACCOUNTING_LIBRARY_BUNDLE' } }), 0);
    assert.equal(unzip((await bundle(tC, '?q=giay-200')).body).length, 2, 'a narrower filter works');
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (bộ hồ sơ; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
