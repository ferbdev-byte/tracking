/**
 * Nhắc giấy tờ sắp hết hạn (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 5), end to end on the real Express app and
 * real PostgreSQL: a paper says when it stops being valid; papers ending within 30 days (or already ended) and contracts ending
 * within 30 days show in the accountant's work list and in one reminder a day (counts only); another company's never do.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-expiry-http.test.ts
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
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { reminderCounts, runAccountingReminders } = require('../src/services/accounting/reminders');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `AE-${randomUUID().slice(0, 12)}`;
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
async function upload(token: string, name: string, fields: Record<string, string>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', new Blob([Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(300)])]), name);
  const r = await fetch(root() + '/accounting/files', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const day = (offset: number) => new Date(Date.now() + 25200000 + offset * 86400000).toISOString().slice(0, 10);

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const acc = await systemRole('ACCOUNTANT');
  const orgA = (await db.organization.create({ data: { name: `ae-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `ae-b-${tag}` } })).id as string;
  const mk = (key: string, org: string) => db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role: 'ACCOUNTANT', roleId: acc.id, fullName: `Người dùng ${key.toUpperCase()}` } });
  const kt = await mk('kt', orgA), ktB = await mk('ktb', orgB);
  const [tKT, tB] = await Promise.all([kt, ktB].map((u) => login(u.username)));
  const xa = (await call(tKT, 'POST', '/accounting/parties', { name: `UBND xã ${tag}` })).json.data.id;
  const permit = await upload(tKT, 'Giấy phép môi trường.pdf', { kind: 'PERMIT', expiresAt: day(20) });
  const guarantee = await upload(tKT, 'Bảo lãnh hết hạn hôm qua.pdf', { kind: 'GUARANTEE', expiresAt: day(-1) });
  const later = await upload(tKT, 'Hợp đồng còn lâu.pdf', { kind: 'CONTRACT', expiresAt: day(60) });
  assert.deepEqual([permit.status, guarantee.status, later.status], [201, 201, 201]);
  const soon = randomUUID(), far = randomUUID();
  assert.equal((await call(tKT, 'POST', '/accounting/contracts', { id: soon, partyId: xa, code: 'HĐ-SẮP', unitPrice: '1', signedDate: day(-100), endDate: day(10) })).status, 201);
  assert.equal((await call(tKT, 'POST', '/accounting/contracts', { id: far, partyId: xa, code: 'HĐ-XA', unitPrice: '1', signedDate: day(-100), endDate: day(90) })).status, 201);
  await upload(tB, 'cua-b.pdf', { kind: 'PERMIT', expiresAt: day(5) });

  await test('a paper keeps its expiry date; it can be changed or cleared; a bad date is refused (and by the database)', async () => {
    assert.equal(permit.json.expiresAt, day(20));
    const row = (await call(tKT, 'GET', '/accounting/library')).json.data.find((f: any) => f.id === permit.json.id);
    assert.equal(row.expiresAt, day(20));
    assert.equal((await call(tKT, 'PATCH', `/accounting/files/${later.json.id}`, { expiresAt: day(61) })).json.expiresAt, day(61));
    assert.equal((await call(tKT, 'PATCH', `/accounting/files/${later.json.id}`, { expiresAt: '2026-02-30' })).status, 400);
    assert.equal((await upload(tKT, 'x.pdf', { expiresAt: 'mai' })).status, 400);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "AccountingFile" SET "expiresAt"='1999-01-01' WHERE "id"=$1`, permit.json.id), /expiresAt_check/);
  });

  await test('the store lists the papers ending within 30 days or already ended (expiring=1)', async () => {
    const ids = (await call(tKT, 'GET', '/accounting/library?expiring=1')).json.data.map((f: any) => f.id).sort();
    assert.deepEqual(ids, [permit.json.id, guarantee.json.id].sort());
  });

  await test("the accountant's work list shows the papers and the contract ending soon, nothing of another company", async () => {
    const tasks = (await call(tKT, 'GET', '/accounting/tasks')).json;
    const papers = tasks.groups.find((g: any) => g.id === 'PAPER_EXPIRING');
    assert.ok(papers, 'papers group');
    assert.deepEqual([papers.total, papers.items.map((i: any) => i.title)], [2, ['Bảo lãnh hết hạn hôm qua.pdf', 'Giấy phép môi trường.pdf']]);
    assert.equal(papers.items[0].overdue, true);
    assert.deepEqual(papers.items[0].action.target, { type: 'PAPER', id: guarantee.json.id });
    const contracts = tasks.groups.find((g: any) => g.id === 'CONTRACT_ENDING');
    assert.deepEqual([contracts.total, contracts.items[0].title, contracts.items[0].action.target], [1, 'Hợp đồng HĐ-SẮP', { type: 'CONTRACT', id: soon }]);
    const theirs = (await call(tB, 'GET', '/accounting/tasks')).json.groups.find((g: any) => g.id === 'PAPER_EXPIRING');
    assert.deepEqual(theirs.items.map((i: any) => i.title), ['cua-b.pdf']);
    assert.equal((await call(tB, 'GET', '/accounting/tasks')).json.groups.find((g: any) => g.id === 'CONTRACT_ENDING'), undefined);
  });

  await test('one reminder a day with the count only (papers + contracts); a second run the same day sends nothing', async () => {
    assert.equal((await reminderCounts(db, orgA)).PAPER_EXPIRING, 3);
    const sent: any[] = [];
    const push = async (userId: string, title: string, body: string) => { sent.push({ userId, title, body }); };
    const run1 = await runAccountingReminders(db, { push });
    const mine = run1.created.filter((c: any) => c.organizationId === orgA && c.kind === 'PAPER_EXPIRING');
    assert.deepEqual(mine.map((c: any) => [c.userId, c.count]), [[kt.id, 3]]);
    const text = sent.find((s) => s.userId === kt.id && s.title === 'Nhắc giấy tờ hết hạn');
    assert.equal(text.body, 'Có 3 giấy tờ hoặc hợp đồng hết hạn trong 30 ngày tới. Mở Kế toán để xem.');
    assert.ok(!/Giấy phép|HĐ-SẮP|Bảo lãnh/.test(text.body), 'no name in the push');
    const run2 = await runAccountingReminders(db, { push });
    assert.equal(run2.created.filter((c: any) => c.organizationId === orgA).length, 0);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (giấy tờ sắp hết hạn; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
