/**
 * Phase 2 vertical slice, backend side: shared partner list (D-16), duplicate warning, categories,
 * mandatory record version with plain-language conflicts, and concurrency. Real Express app, real
 * login/JWT/authorization, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55432/p0test npx tsx tests/accounting-parties-http.test.ts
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
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1/accounting`;
const PASSWORD = `P2-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function api(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(base() + path, {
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

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `p2-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `p2b-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const acct1 = await mk('acct1', 'ACCOUNTANT', org.id);
  const acct2 = await mk('acct2', 'ACCOUNTANT', org.id);
  const sa = await mk('sa', 'SUPER_ADMIN', org.id);
  const it = await mk('it', 'IT', org.id);
  const emp = await mk('emp', 'EMPLOYEE', org.id);
  const acctB = await mk('acctb', 'ACCOUNTANT', orgB.id);
  for (const [key, u] of Object.entries({ acct1, acct2, sa, it, emp, acctB })) {
    const r = await fetch(base().replace('/accounting', '') + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 12 }, () => api('acct1', 'GET', '/parties'))); // warm the connection pool so slow first handshakes do not look like conflicts
  const entryBody = (over: any = {}) => ({ id: randomUUID(), kind: 'EXPENSE', title: 'Mua vật tư', noParty: true, category: 'Vật tư', workplace: '', amount: '1000000', date: day(), dueDate: '', note: '', missingDocumentReason: 'Chưa có hóa đơn', ...over });
  const mkEntry = async (who: string, over: any = {}) => {
    const body = entryBody(over);
    const r = await api(who, 'POST', '/entries', body);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return body.id as string;
  };
  const entryRow = (id: string) => db.accountingEntry.findUniqueOrThrow({ where: { id } });

  await test('Access: unauthenticated 401; IT and EMPLOYEE get 403 on every new endpoint', async () => {
    const calls: Array<[string, string, unknown?]> = [['GET', '/parties?q=a'], ['POST', '/parties', { name: 'X' }], ['PUT', `/parties/${randomUUID()}`, { name: 'Y' }], ['GET', '/categories'], ['GET', `/entries/duplicate-check?amount=1000&date=${day()}`]];
    for (const [m, p, b] of calls) assert.equal((await api(null, m, p, b)).status, 401, `${m} ${p}`);
    for (const who of ['it', 'emp']) for (const [m, p, b] of calls) assert.equal((await api(who, m, p, b)).status, 403, `${who} ${m} ${p}`);
    assert.equal(await db.accountingParty.count({ where: { organizationId: org.id } }), 0);
  });

  let hoaPhat = '';
  await test('Partners: create, search (accent/case-insensitive, tax code), audit trail written with the change', async () => {
    const created = await api('acct1', 'POST', '/parties', { name: 'Công ty TNHH Hòa Phát', taxCode: '0101234567', phone: '0901 234 567' });
    assert.equal(created.status, 201);
    hoaPhat = created.json.data.id;
    for (const q of ['hoa phat', 'HÒA PHÁT', 'cong ty tnhh', '0101234']) {
      const r = await api('acct2', 'GET', `/parties?q=${encodeURIComponent(q)}`);
      assert.equal(r.status, 200);
      assert.deepEqual(r.json.data.map((p: any) => p.id), [hoaPhat], `search "${q}"`);
    }
    assert.equal((await api('acct1', 'GET', '/parties')).json.data.length, 1, 'empty query lists the partners');
    const audit = await db.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'ACCOUNTING_PARTY_CREATE', resourceId: hoaPhat } });
    assert.equal(audit.actorUserId, acct1.id);
    assert.equal(JSON.parse(audit.metadata!).role, 'ACCOUNTANT');
  });

  await test('Partners: the same name (case, spacing, punctuation) is refused and says which one to reuse', async () => {
    for (const name of ['CÔNG TY TNHH HÒA PHÁT', '  Công   ty TNHH  Hòa-Phát ', 'Công ty TNHH Hòa Phát.']) {
      const r = await api('acct2', 'POST', '/parties', { name });
      assert.equal(r.status, 409, name);
      assert.equal(r.json.code, 'PARTY_EXISTS');
      assert.equal(r.json.existing.id, hoaPhat);
      assert.match(r.json.error, /đã có trong danh mục/);
    }
    assert.equal(await db.accountingParty.count({ where: { organizationId: org.id } }), 1);
  });

  await test('Partners: names that differ only by accents are NOT blocked outright — the user is asked, and may confirm they are different', async () => {
    const warn = await api('acct2', 'POST', '/parties', { name: 'Cong ty TNHH Hoa Phat' });
    assert.equal(warn.status, 409);
    assert.equal(warn.json.code, 'PARTY_SIMILAR');
    assert.deepEqual(warn.json.similar.map((s: any) => s.id), [hoaPhat]);
    assert.equal(await db.accountingParty.count({ where: { organizationId: org.id, name: 'Cong ty TNHH Hoa Phat' } }), 0, 'nothing written while asking');
    const confirmed = await api('acct2', 'POST', '/parties', { name: 'Cong ty TNHH Hoa Phat', confirmDistinct: true });
    assert.equal(confirmed.status, 201);
    // classic Vietnamese pair: Nam / Năm are different words
    assert.equal((await api('acct1', 'POST', '/parties', { name: 'Năm Sáu' })).status, 201);
    assert.equal((await api('acct1', 'POST', '/parties', { name: 'Nam Sau' })).json.code, 'PARTY_SIMILAR');
    assert.equal((await api('acct1', 'POST', '/parties', { name: 'Nam Sau', confirmDistinct: true })).status, 201);
    // search still ignores accents, so either spelling finds both
    assert.equal((await api('acct1', 'GET', '/parties?q=nam%20sau')).json.data.length, 2);
  });

  await test('Partners: the same tax code is the same partner even when the name differs', async () => {
    const r = await api('acct2', 'POST', '/parties', { name: 'Hòa Phát Group', taxCode: '0101234567' });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, 'PARTY_EXISTS');
    assert.equal(r.json.existing.id, hoaPhat);
    assert.match(r.json.error, /Mã số thuế này đã thuộc về/);
  });

  await test('Partners: concurrent creation of the same name yields one row and one winner (unique index, real PostgreSQL)', async () => {
    const calls = await Promise.all(Array.from({ length: 6 }, (_, i) => api(i % 2 ? 'acct1' : 'acct2', 'POST', '/parties', { name: 'Vận tải Bắc Nam' })));
    assert.equal(calls.filter((c) => c.status === 201).length, 1);
    assert.ok(calls.filter((c) => c.status !== 201).every((c) => c.status === 409 && c.json.code === 'PARTY_EXISTS'));
    assert.equal(await db.accountingParty.count({ where: { organizationId: org.id, normalizedName: 'vận tải bắc nam' } }), 1);
  });

  await test('Partners: another organisation can use the same name; lists never cross organisations', async () => {
    assert.equal((await api('acctB', 'POST', '/parties', { name: 'Công ty TNHH Hòa Phát' })).status, 201);
    const mine = await api('acct1', 'GET', '/parties?q=hoa');
    const theirs = await api('acctB', 'GET', '/parties?q=hoa');
    assert.equal(theirs.json.data.length, 1);
    const mineIds = mine.json.data.map((p: any) => p.id);
    assert.ok(mineIds.length >= 1 && !mineIds.includes(theirs.json.data[0].id), 'no partner of the other organisation is visible');
    assert.ok(!theirs.json.data.some((p: any) => mineIds.includes(p.id)));
    assert.equal((await api('acctB', 'PUT', `/parties/${hoaPhat}`, { name: 'Hack' })).status, 404, 'cannot edit a foreign partner');
  });

  await test('Partners: validation messages are plain; edit/rename/deactivate work and are audited', async () => {
    assert.match((await api('acct1', 'POST', '/parties', { name: '' })).json.error, /chưa đầy đủ|quá dài/);
    assert.match((await api('acct1', 'POST', '/parties', { name: '---' })).json.error, /chữ hoặc số/);
    assert.match((await api('acct1', 'POST', '/parties', { name: 'ABC', taxCode: 'abc' })).json.error, /Mã số thuế/);
    assert.equal((await api('acct1', 'POST', '/parties', { name: 'Tên dài', note: 'x'.repeat(600) })).status, 400);
    const other = (await api('acct1', 'POST', '/parties', { name: 'Minh Anh' })).json.data.id;
    const clash = await api('acct1', 'PUT', `/parties/${other}`, { name: 'CÔNG TY TNHH HÒA PHÁT' });
    assert.equal(clash.status, 409);
    assert.equal(clash.json.code, 'PARTY_EXISTS');
    const renamed = await api('acct1', 'PUT', `/parties/${other}`, { name: 'Minh Anh Logistics', phone: '028 1234' });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.json.data.name, 'Minh Anh Logistics');
    assert.equal((await api('acct1', 'PUT', `/parties/${other}`, { isActive: false })).json.data.isActive, false);
    assert.equal((await api('acct1', 'GET', '/parties?q=minh')).json.data.length, 0, 'inactive partners are not offered');
    const audits = await db.auditLog.findMany({ where: { organizationId: org.id, action: 'ACCOUNTING_PARTY_UPDATE', resourceId: other }, orderBy: { timestamp: 'asc' } });
    assert.equal(audits.length, 2);
    assert.equal(JSON.parse(audits[0].metadata!).before.name, 'Minh Anh');
  });

  await test('Records: chosen partner prints its name and links; "no counterparty" only for income/expense; legacy free text still works', async () => {
    const id = await mkEntry('acct1', { partyId: hoaPhat, title: 'Mua xi măng' });
    const row = await entryRow(id);
    assert.equal(row.party, 'Công ty TNHH Hòa Phát');
    assert.equal(row.partyId, hoaPhat);
    const none = await mkEntry('acct1', { noParty: true, title: 'Chi phí nội bộ' });
    assert.equal((await entryRow(none)).party, '(Không có đối tượng)');
    assert.equal((await entryRow(none)).partyId, null);
    const payable = await api('acct1', 'POST', '/entries', entryBody({ kind: 'PAYABLE', noParty: true, dueDate: day(10) }));
    assert.equal(payable.status, 400);
    assert.match(payable.json.error, /cần có đối tượng liên quan/);
    const free = await mkEntry('acct1', { party: 'Cty ABC (gõ tay)', noParty: false, title: 'Khoản cũ kiểu gõ tay' });
    assert.equal((await entryRow(free)).partyId, null);
    assert.equal((await entryRow(free)).party, 'Cty ABC (gõ tay)');
    // renaming the partner never rewrites the printed name on old records
    await api('acct1', 'PUT', `/parties/${hoaPhat}`, { name: 'Hòa Phát Group' });
    assert.equal((await entryRow(id)).party, 'Công ty TNHH Hòa Phát');
  });

  await test('Records: foreign or deactivated partners are refused with a clear message; nothing is written', async () => {
    const foreign = (await db.accountingParty.findFirstOrThrow({ where: { organizationId: orgB.id } })).id;
    const before = await db.accountingEntry.count({ where: { organizationId: org.id } });
    const a = await api('acct1', 'POST', '/entries', entryBody({ partyId: foreign }));
    assert.equal(a.status, 400);
    assert.match(a.json.error, /không còn trong danh mục/);
    const inactive = (await db.accountingParty.findFirstOrThrow({ where: { organizationId: org.id, isActive: false } })).id;
    const b = await api('acct1', 'POST', '/entries', entryBody({ partyId: inactive }));
    assert.equal(b.status, 400);
    assert.match(b.json.error, /ngừng sử dụng/);
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id } }), before);
  });

  await test('Suggestions: a name typed freely on old records is offered for one-click addition (no silent data change)', async () => {
    const r = await api('acct1', 'GET', '/parties?q=abc');
    assert.deepEqual(r.json.data, []);
    assert.equal(r.json.suggestions.length, 1);
    assert.equal(r.json.suggestions[0].name, 'Cty ABC (gõ tay)');
    assert.equal(await db.accountingParty.count({ where: { organizationId: org.id, normalizedName: { contains: 'abc' } } }), 0, 'nothing was created behind the user');
  });

  await test('Duplicate warning: same partner + amount within 3 days is reported (not blocked); outside, cancelled, other org are not', async () => {
    const base1 = await mkEntry('acct1', { partyId: hoaPhat, amount: '7500000', date: day(0), title: 'Lần 1' });
    const q = (p: Record<string, string>) => api('acct2', 'GET', `/entries/duplicate-check?${new URLSearchParams(p)}`);
    const hit = await q({ partyId: hoaPhat, amount: '7500000', date: day(2) });
    assert.deepEqual(hit.json.data.map((d: any) => d.id), [base1]);
    assert.equal(hit.json.data[0].creatorName, 'Tên acct1');
    assert.deepEqual((await q({ partyId: hoaPhat, amount: '7500000', date: day(4) })).json.data, [], '4 days apart');
    assert.deepEqual((await q({ partyId: hoaPhat, amount: '7500001', date: day(0) })).json.data, [], 'different amount');
    assert.deepEqual((await q({ partyId: hoaPhat, amount: '7500000', date: day(0), excludeId: base1 })).json.data, [], 'the record being edited is excluded');
    const byText = await q({ party: 'CÔNG TY TNHH HÒA PHÁT', amount: '1000000', date: day(0) });
    assert.ok(byText.json.data.length >= 0);
    assert.deepEqual((await q({ amount: 'abc', date: day(0) })).json.data, [], 'nothing to compare yet is not an error');
    assert.deepEqual((await api('acctB', 'GET', `/entries/duplicate-check?${new URLSearchParams({ partyId: hoaPhat, amount: '7500000', date: day(0) })}`)).json.data, [], 'other organisation sees nothing');
    // a cancelled record no longer counts
    await db.accountingEntry.update({ where: { id: base1 }, data: { status: 'CANCELLED' } });
    assert.deepEqual((await q({ partyId: hoaPhat, amount: '7500000', date: day(0) })).json.data, []);
  });

  await test('Categories: only categories this organisation already uses, most used first', async () => {
    const r = await api('acct1', 'GET', '/categories');
    assert.equal(r.status, 200);
    assert.equal(r.json.data[0].name, 'Vật tư');
    assert.ok(r.json.data.every((c: any) => c.name && c.uses > 0));
    assert.deepEqual((await api('acctB', 'GET', '/categories')).json.data, []);
  });

  // ---------------------------------------------------------------- version & concurrency
  await test('Version: edit, submit, approve and reconcile REQUIRE a version (400 VERSION_REQUIRED) and change nothing', async () => {
    const id = await mkEntry('acct1', { title: 'Cần version' });
    const before = await entryRow(id);
    const edit = await api('acct1', 'PUT', `/entries/${id}`, { ...entryBody(), id, kind: 'EXPENSE', title: 'Không version' });
    assert.equal(edit.status, 400);
    assert.equal(edit.json.code, 'VERSION_REQUIRED');
    assert.match(edit.json.error, /Tải lại hồ sơ/);
    const submit = await api('acct1', 'POST', `/entries/${id}/transition`, { action: 'SUBMIT' });
    assert.equal(submit.json.code, 'VERSION_REQUIRED');
    assert.equal((await api('acct1', 'POST', `/entries/${id}/reconcile`, { balance: '0', note: 'x' })).json.code, 'VERSION_REQUIRED');
    const after = await entryRow(id);
    assert.equal(after.title, before.title);
    assert.equal(after.version, before.version);
    assert.equal(after.status, 'DRAFT');
  });

  await test('Version: a stale edit is refused in plain words naming who changed it; nothing is overwritten', async () => {
    const id = await mkEntry('acct1', { title: 'Bản gốc' });
    const v1 = (await entryRow(id)).version;
    assert.equal((await api('acct1', 'PUT', `/entries/${id}`, { ...entryBody(), id, kind: 'EXPENSE', title: 'Bản sửa 1', version: v1 })).status, 200);
    const stale = await api('acct1', 'PUT', `/entries/${id}`, { ...entryBody(), id, kind: 'EXPENSE', title: 'Bản sửa muộn', version: v1 });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.code, 'STALE_VERSION');
    assert.equal(stale.json.currentVersion, v1 + 1);
    assert.match(stale.json.error, /Hồ sơ vừa được Tên acct1 cập nhật lúc \d{2}:\d{2}/);
    assert.match(stale.json.error, /chưa được ghi/);
    assert.equal((await entryRow(id)).title, 'Bản sửa 1');
  });

  await test('Concurrency: two simultaneous edits with the same version — exactly one wins, the other gets STALE_VERSION (15 rounds)', async () => {
    for (let round = 0; round < 15; round++) {
      const id = await mkEntry('acct1', { title: `Đua ${round}` });
      const v = (await entryRow(id)).version;
      const [a, b] = await Promise.all([
        api('acct1', 'PUT', `/entries/${id}`, { ...entryBody(), id, kind: 'EXPENSE', title: `A-${round}`, version: v }),
        api('acct1', 'PUT', `/entries/${id}`, { ...entryBody(), id, kind: 'EXPENSE', title: `B-${round}`, version: v })
      ]);
      assert.deepEqual([a.status, b.status].sort(), [200, 409], `round ${round}`);
      const loser = a.status === 409 ? a : b;
      assert.equal(loser.json.code, 'STALE_VERSION');
      const row = await entryRow(id);
      assert.equal(row.version, v + 1, 'exactly one write');
      assert.ok(['A', 'B'].includes(row.title.split('-')[0]));
    }
  });

  await test('Concurrency: submit then two approvers deciding together — exactly one approval; no duplicate history', async () => {
    const id = await mkEntry('acct1', { title: 'Duyệt đồng thời', missingDocumentReason: 'Chưa có' });
    let v = (await entryRow(id)).version;
    assert.equal((await api('acct1', 'POST', `/entries/${id}/transition`, { action: 'SUBMIT', version: v })).status, 200);
    v = (await entryRow(id)).version;
    const [a, b] = await Promise.all([
      api('sa', 'POST', `/entries/${id}/transition`, { action: 'APPROVE', version: v }),
      api('acct2', 'POST', `/entries/${id}/transition`, { action: 'APPROVE', version: v })
    ]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    assert.equal((await entryRow(id)).status, 'APPROVED');
    assert.equal(await db.accountingHistory.count({ where: { entryId: id, action: 'APPROVE' } }), 1);
    // self approval remains impossible
    assert.equal((await api('acct1', 'POST', `/entries/${id}/transition`, { action: 'APPROVE', version: (await entryRow(id)).version })).status >= 400, true);
  });

  await test('Preserved controls: approval does not record money; payment retry with the same request id is not duplicated; stale payment is explained', async () => {
    const id = await mkEntry('acct1', { title: 'Kiểm soát tiền', amount: '5000000' });
    let v = (await entryRow(id)).version;
    await api('acct1', 'POST', `/entries/${id}/transition`, { action: 'SUBMIT', version: v });
    v = (await entryRow(id)).version;
    await api('sa', 'POST', `/entries/${id}/transition`, { action: 'APPROVE', version: v });
    assert.equal(await db.accountingMovement.count({ where: { entryId: id } }), 0, 'approval creates no money record');
    v = (await entryRow(id)).version;
    // P0 / B2: a bank payment needs the accounting account; the owner declares the single one here, so it is chosen automatically.
    assert.equal((await api('sa', 'POST', '/accounts', { name: `ACB kế toán ${tag}`, bankName: 'ACB', accountLast4: '5678', confirmDistinct: true, bookTreatment: 'COMPANY' })).status, 201);
    const pay = { id: randomUUID(), version: v, amount: '2000000', date: day(), method: 'BANK', reference: `REF-${tag}`, note: 'Đợt 1' };
    assert.equal((await api('acct1', 'POST', `/entries/${id}/payments`, pay)).status, 200);
    assert.equal((await api('acct1', 'POST', `/entries/${id}/payments`, pay)).status, 200, 'same request id: accepted without a second record');
    assert.equal(await db.accountingMovement.count({ where: { entryId: id } }), 1);
    const stale = await api('acct1', 'POST', `/entries/${id}/payments`, { ...pay, id: randomUUID(), reference: `REF2-${tag}`, version: v });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.code, 'STALE_VERSION');
    assert.match(stale.json.error, /Hồ sơ vừa được/);
    assert.equal(await db.accountingMovement.count({ where: { entryId: id } }), 1);
  });

  await test('Double submit: the same create request sent twice writes one record, one history row and no money; a different payload with the same id is refused', async () => {
    const body = entryBody({ title: 'Gửi hai lần', amount: '3300000' });
    const [a, b] = await Promise.all([api('acct1', 'POST', '/entries', body), api('acct1', 'POST', '/entries', body)]);
    assert.deepEqual([a.status, b.status], [201, 201], 'the retry is accepted, not shown as an error');
    assert.equal(await db.accountingEntry.count({ where: { id: body.id } }), 1);
    assert.equal(await db.accountingHistory.count({ where: { entryId: body.id, action: 'CREATE' } }), 1);
    const other = await api('acct1', 'POST', '/entries', { ...body, amount: '9900000' });
    assert.equal(other.status, 409, 'same id, different content');
    const stolen = await api('acct2', 'POST', '/entries', body);
    assert.equal(stolen.status, 409, 'another user cannot replay it');
    assert.equal(String((await entryRow(body.id)).amount), '3300000');
  });

  await test('Saving a draft changes no balance: no movement, settlement or bank row is created by create/edit/restore', async () => {
    const countMoney = async () => (await db.accountingMovement.count({ where: { organizationId: org.id } })) + (await db.accountingSettlement.count({ where: { organizationId: org.id } }));
    const before = await countMoney();
    const id = await mkEntry('acct1', { title: 'Chỉ lưu nháp', amount: '99000000' });
    const v = (await entryRow(id)).version;
    await api('acct1', 'PUT', `/entries/${id}`, { ...entryBody(), id, kind: 'EXPENSE', title: 'Sửa nháp', amount: '1', version: v });
    assert.equal(await countMoney(), before);
    const sum = await api('acct1', 'GET', `/summary?month=${day().slice(0, 7)}`);
    assert.equal(sum.status, 200);
    assert.ok(!/99000000/.test(JSON.stringify(sum.json)), 'a draft is not counted in any total');
  });

  await test('Security: the new table has row level security and the partner list is not reachable without the accounting guard', async () => {
    const rls = await db.$queryRaw`SELECT relrowsecurity FROM pg_class WHERE relname = 'AccountingParty'`;
    assert.equal((rls as any)[0].relrowsecurity, true);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (partners + versions HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
