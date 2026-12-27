/**
 * B252b, Chụp giấy tờ (/api/v1/papers), end to end on the real Express app and real PostgreSQL: văn phòng sends a paper of two
 * pages and only hears back about its own paper; kế toán lists the papers the machine read with the one ACB line each could be,
 * saves one (pairing the line it saw) or several ("Đúng hết", only those with no yellow field). Right person, wrong person (403),
 * another company (404), double click, two people at the same moment, and the database checks behind the API.
 * The reading service is a fake fetch: synthetic images and answers only, nothing leaves the machine.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/papers-http.test.ts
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
process.env.GEMINI_API_KEY = 'khoa-gia-lap-cho-bai-kiem';

// the reading service: the answer the test sets, for every request to it; every other request goes out as usual
const realFetch = globalThis.fetch;
let reply: Record<string, unknown> = {};
let reads = 0;
globalThis.fetch = (async (input: any, init?: any) => {
  if (new URL(String(input?.url ?? input)).hostname !== 'generativelanguage.googleapis.com') return realFetch(input, init);
  reads++;
  const body = { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(reply) }] }, finishReason: 'STOP' }] };
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `GT-${randomUUID().slice(0, 12)}`;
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
const parse = async (r: Response) => {
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
};
const call = async (token: string, method: string, path: string, body?: unknown) =>
  parse(await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) }));
const send = async (token: string, id: string, pages: Buffer[]) => {
  const form = new FormData();
  form.append('id', id);
  pages.forEach((b, i) => form.append('pages', new Blob([b], { type: 'image/jpeg' }), `trang-${i + 1}.jpg`));
  return parse(await fetch(root() + '/papers', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form }));
};
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(200)]);
const day = (n: number) => new Date(Date.now() + 25200000 + n * 86400000).toISOString().slice(0, 10);
const dmy = (d: string) => d.split('-').reverse().join('/');
const SURE = { date: 0.97, number: 0.95, party: 0.93, amount: 0.96, content: 0.9 };
const answer = (o: Record<string, unknown>) => ({ kind: 'OTHER', direction: null, date: day(-2), number: null, party: null, amount: null, content: null, ...o, confidence: { ...SURE, ...((o.confidence as object) || {}) } });
const PAYMENT = answer({ kind: 'PAYMENT', direction: 'OUT', number: 'PC-07', party: 'Người nhận (mẫu)', amount: '1750000', content: 'Mua vật tư (mẫu)', confidence: { party: 0.4 } });
const INVOICE = (amount: string) => answer({ kind: 'INVOICE', direction: 'OUT', number: `HD-${amount}`, party: 'Cửa hàng (mẫu)', amount, content: 'Vật tư (mẫu)' });

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { e: await systemRole('EMPLOYEE'), acc: await systemRole('ACCOUNTANT'), it: await systemRole('IT'), sa: await systemRole('SUPER_ADMIN'), mgr: await systemRole('MANAGER'), vp: await systemRole('OFFICE') };
  const orgA = (await db.organization.create({ data: { name: `gt-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `gt-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const users = {
    kt: await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id), kt2: await mk('kt2', orgA, 'ACCOUNTANT', roles.acc.id), sa: await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id),
    vp: await mk('vp', orgA, 'OFFICE', roles.vp.id), vp2: await mk('vp2', orgA, 'OFFICE', roles.vp.id), it: await mk('it', orgA, 'IT', roles.it.id),
    mgr: await mk('mgr', orgA, 'MANAGER', roles.mgr.id), e1: await mk('e1', orgA, 'USER', roles.e.id), ktb: await mk('ktb', orgB, 'ACCOUNTANT', roles.acc.id),
  };
  const t = Object.fromEntries(await Promise.all(Object.entries(users).map(async ([k, u]) => [k, await login(u.username)]))) as Record<keyof typeof users, string>;
  // the company's ACB account, kept by kt; one money-out line of 1.750.000 two days ago, and a line in of the same amount
  const acc = await call(t.sa, 'POST', '/accounting/accounts', { name: `ACB công ty (mẫu) ${tag}`, bankName: 'ACB', accountLast4: '9999', holderType: 'COMPANY', holderNote: '', bookTreatment: 'COMPANY', confirmDistinct: true });
  assert.equal(acc.status, 201, acc.text);
  assert.equal((await call(t.sa, 'POST', `/accounting/accounts/${acc.json.data.id}/keeper`, { userId: users.kt.id, version: acc.json.data.version })).status, 200);
  const line = async (amount: number, direction = 'OUT') => {
    const id = randomUUID();
    await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","classification")
      VALUES (${id},${orgA},${'ACB công ty (mẫu)'},${`GT-${id.slice(0, 13)}`},${day(-2)}::date,${direction},${BigInt(amount)},${'CK MUA VAT TU MAU'},${users.sa.id},${acc.json.data.id},${'UNCLASSIFIED'})`;
    return id;
  };
  const acb = await line(1_750_000);
  await line(1_750_000, 'IN');
  const papers = (org: string) => db.$queryRawUnsafe(`SELECT "id","status","unsure","fileIds","confirmedBy" FROM "AccountingPaper" WHERE "organizationId"=$1`, org) as Promise<any[]>;
  const audits = (action: string, id: string) => db.auditLog.count({ where: { organizationId: orgA, action, resourceId: id } });
  const pairings = async (lineId: string) => ((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "transactionId"=$1 AND "action"='RECEIPT_PAIR'`, lineId)) as any[])[0].n;
  const entriesBefore = await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=$1`, orgA) as any[];

  await test('wrong person: an employee, a manager and IT can neither send, list nor save (403); văn phòng cannot list or save in a batch', async () => {
    for (const who of [t.e1, t.mgr, t.it]) {
      assert.equal((await send(who, randomUUID(), [jpeg()])).status, 403);
      assert.equal((await call(who, 'GET', '/papers')).status, 403);
      assert.equal((await call(who, 'POST', `/papers/${randomUUID()}/confirm`, {})).status, 403);
      assert.equal((await call(who, 'POST', '/papers/confirm', { ids: [randomUUID()] })).status, 403);
    }
    assert.equal((await call(t.vp, 'GET', '/papers')).status, 403);
    assert.equal((await call(t.vp, 'POST', '/papers/confirm', { ids: [randomUUID()] })).status, 403);
    assert.equal(reads, 0, 'nothing was read');
    assert.equal((await papers(orgA)).length, 0);
  });

  await test('no pages: a form without pages, or JSON with a "pages" text, is refused (400); nothing read or kept', async () => {
    const empty = await send(t.vp, randomUUID(), []);
    assert.equal(empty.status, 400, empty.text);
    const text = await call(t.vp, 'POST', '/papers', { id: randomUUID(), pages: 'trang-gia-lap' });
    assert.equal(text.status, 400, text.text);
    assert.equal(reads, 0, 'nothing was read');
    assert.equal((await papers(orgA)).length, 0);
  });

  const pc = randomUUID();
  const pcPages = [jpeg(), jpeg()];
  await test('văn phòng sends a two-page paper: both pages in the inbox, read once, no ACB line for văn phòng; the same request again adds nothing', async () => {
    reply = PAYMENT;
    const r = await send(t.vp, pc, pcPages);
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.status, r.json.kind, r.json.fields.amount, r.json.fields.date, r.json.unsure, r.json.match, r.json.pages.length], ['READ', 'PAYMENT', '1.750.000 đ', dmy(day(-2)), ['party'], null, 2]);
    assert.equal(reads, 1);
    const again = await send(t.vp, pc, pcPages);
    assert.deepEqual([again.status, again.json.id], [200, pc]);
    assert.equal(reads, 1, 'not read twice');
    const rows = await papers(orgA);
    assert.equal(rows.length, 1);
    const inbox = (await call(t.kt, 'GET', '/accounting/files')).json.data.map((f: any) => f.id);
    assert.deepEqual(rows[0].fileIds.map((id: string) => inbox.includes(id)), [true, true], 'both pages wait in the old inbox');
    assert.equal(await audits('ACCOUNTING_PAPER_READ', pc), 1);
  });

  await test('two identical sends at the same moment (double tap): one paper, one file per page', async () => {
    reply = INVOICE('640000');
    const id = randomUUID(), pages = [jpeg()];
    const both = await Promise.all([send(t.vp2, id, pages), send(t.vp2, id, pages)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 201], both.map((r) => r.text).join(' | '));
    assert.equal((await papers(orgA)).filter((p) => p.id === id).length, 1);
    const fileIds = (await papers(orgA)).find((p) => p.id === id).fileIds;
    assert.equal(((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "organizationId"=$1 AND "uploadedBy"=$2`, orgA, users.vp2.id)) as any[])[0].n, fileIds.length);
  });

  await test('another company: lists nothing, cannot save (404), and reusing an id learns nothing; another office worker cannot save the paper (404)', async () => {
    assert.deepEqual((await call(t.ktb, 'GET', '/papers')).json.data, []);
    assert.equal((await call(t.ktb, 'POST', `/papers/${pc}/confirm`, {})).status, 404);
    assert.deepEqual((await call(t.ktb, 'POST', '/papers/confirm', { ids: [pc] })).json, { saved: 0 });
    const reuse = await send(t.ktb, pc, [jpeg()]);
    assert.equal(reuse.status, 409);
    assert.doesNotMatch(reuse.text, /PC-07|Người nhận/);
    assert.equal((await papers(orgB)).length, 0);
    assert.equal((await call(t.vp2, 'POST', `/papers/${pc}/confirm`, {})).status, 404);
    assert.equal((await send(t.vp2, pc, [jpeg()])).status, 409);
  });

  await test('kế toán lists the paper with its one ACB line; an accountant keeping no account sees no line; văn phòng "Đúng, lưu" leaves it waiting', async () => {
    const list = (await call(t.kt, 'GET', '/papers')).json.data;
    const p = list.find((x: any) => x.id === pc);
    assert.deepEqual(p.match, { lineId: acb, text: `${dmy(day(-2))} · 1.750.000 đ · CK MUA VAT TU MAU` });
    assert.equal(p.sentBy, 'Người dùng VP');
    assert.equal((await call(t.kt2, 'GET', '/papers')).json.data.find((x: any) => x.id === pc).match, null);
    const r = await call(t.vp, 'POST', `/papers/${pc}/confirm`, { kind: 'PAYMENT', fields: { ...p.fields, party: 'Người nhận đã sửa (mẫu)' } });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual([r.json.status, r.json.unsure, r.json.match], ['READ', [], null]);
    assert.equal((await papers(orgA)).find((x) => x.id === pc).status, 'READ', 'money waits for kế toán');
  });

  await test('kế toán "Đúng, lưu" with the line it saw: saved and paired once; the second press (double click) changes nothing', async () => {
    const p = (await call(t.kt, 'GET', '/papers')).json.data.find((x: any) => x.id === pc);
    const r = await call(t.kt, 'POST', `/papers/${pc}/confirm`, { kind: p.kind, fields: p.fields, lineId: p.match.lineId });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual([r.json.status, r.json.match.lineId], ['SAVED', acb]);
    const again = await call(t.kt, 'POST', `/papers/${pc}/confirm`, { kind: p.kind, fields: p.fields, lineId: acb });
    assert.deepEqual([again.status, again.json.status], [200, 'SAVED']);
    assert.equal(await pairings(acb), 1);
    assert.equal(await audits('ACCOUNTING_PAPER_CONFIRM', pc), 2, 'văn phòng once, kế toán once');
    const saved = (await papers(orgA)).find((x) => x.id === pc);
    assert.equal(saved.confirmedBy, users.kt.id);
    const file = ((await db.$queryRawUnsafe(`SELECT "note","bankTransactionId",to_char("docDate",'YYYY-MM-DD') AS "docDate" FROM "AccountingFile" WHERE "id"=$1`, saved.fileIds[0])) as any[])[0];
    assert.deepEqual(file, { note: 'Phiếu chi · số PC-07 · Người nhận đã sửa (mẫu) · 1.750.000 đ · Mua vật tư (mẫu)', bankTransactionId: acb, docDate: day(-2) });
  });

  await test('two accountants pressing "Đúng, lưu" at the same moment: saved once, paired once', async () => {
    const lone = await line(2_350_000);
    reply = INVOICE('2350000');
    const id = randomUUID();
    assert.equal((await send(t.kt, id, [jpeg()])).status, 201);
    const p = (await call(t.sa, 'GET', '/papers')).json.data.find((x: any) => x.id === id);
    assert.equal(p.match.lineId, lone);
    const both = await Promise.all([t.kt, t.sa].map((who) => call(who, 'POST', `/papers/${id}/confirm`, { fields: p.fields, lineId: lone })));
    assert.deepEqual(both.map((r) => [r.status, r.json.status]), [[200, 'SAVED'], [200, 'SAVED']]);
    assert.equal(await audits('ACCOUNTING_PAPER_CONFIRM', id), 1);
    assert.equal(await pairings(lone), 1);
  });

  await test('"Đúng hết" saves only the papers with no yellow field, pairs nothing; two batches at the same moment save each paper once', async () => {
    const ids: string[] = [];
    for (const a of [INVOICE('810000'), INVOICE('820000'), PAYMENT]) {
      reply = a;
      const id = randomUUID();
      ids.push(id);
      assert.equal((await send(t.sa, id, [jpeg()])).status, 201);
    }
    const both = await Promise.all([t.kt, t.sa].map((who) => call(who, 'POST', '/papers/confirm', { ids })));
    assert.deepEqual(both.map((r) => r.status), [200, 200]);
    assert.equal(both[0].json.saved + both[1].json.saved, 2, 'each sure paper saved once');
    const rows = (await papers(orgA)).filter((p) => ids.includes(p.id));
    assert.deepEqual(ids.map((id) => rows.find((p) => p.id === id).status), ['SAVED', 'SAVED', 'READ'], 'the one with a yellow field waits for a look');
    for (const id of ids.slice(0, 2)) assert.equal(await audits('ACCOUNTING_PAPER_CONFIRM', id), 1);
    assert.equal((await call(t.kt, 'POST', '/papers/confirm', { ids: [] })).status, 400);
  });

  await test('the database refuses a paper without pages, an unknown kind or status, a saved paper without who saved it; RLS is on', async () => {
    const insert = (kind: string, status: string, pages: string) =>
      db.$executeRawUnsafe(`INSERT INTO "AccountingPaper" ("id","organizationId","kind","status","fileIds","sentBy") VALUES ($1,$2,$3,$4,$5::jsonb,$6)`, randomUUID(), orgA, kind, status, pages, users.vp.id);
    await assert.rejects(insert('OTHER', 'READ', '[]'), /AccountingPaper_pages_check/);
    await assert.rejects(insert('HACK', 'READ', '["x"]'), /AccountingPaper_kind_check/);
    await assert.rejects(insert('OTHER', 'DONE', '["x"]'), /AccountingPaper_status_check/);
    await assert.rejects(insert('OTHER', 'SAVED', '["x"]'), /AccountingPaper_saved_check/);
    const waiting = (await papers(orgA)).find((p) => p.status === 'READ');
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingPaper" SET "status"='SAVED' WHERE "id"=$1`, waiting.id), /AccountingPaper_saved_check/);
    const rls = (await db.$queryRawUnsafe(`SELECT relrowsecurity AS on FROM pg_class WHERE relname='AccountingPaper'`)) as any[];
    assert.equal(rls[0].on, true);
  });

  await test('no money record is written from a paper', async () => {
    const after = (await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=$1`, orgA)) as any[];
    assert.equal(after[0].n, entriesBefore[0].n);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    globalThis.fetch = realFetch;
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (chụp giấy tờ; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
