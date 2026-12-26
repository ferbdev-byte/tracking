/**
 * B249 hub gate: GET /api/v1/hub/accounting/app-errors over real HTTP and real PostgreSQL. Reports go in through the real
 * POST /support/report. Off without a key, 401 on a wrong key; crash reports grouped by screen and masked error line, reports people
 * wrote counted by category only, distinct people per group; only the hub's organisation; the since window and its 7-day floor;
 * never a name, a user id or the text a person wrote in the answer.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres@127.0.0.1:55433/p0test_b249 RATE_LIMIT_LOGIN=100000 npx tsx tests/hub-app-errors-http.test.ts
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
delete process.env.HUB_READ_TOKEN;
delete process.env.HUB_WRITE_TOKEN;
delete process.env.HUB_ORG_ID;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { maskError } = require('../src/routes/hubAccounting');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `P1-${randomUUID().slice(0, 12)}`;
const KEY = `hub-${randomUUID()}-${randomUUID()}`;

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function errors(key?: string | null, query = '') {
  const r = await fetch(base() + '/hub/accounting/app-errors' + query, { headers: key ? { authorization: `Bearer ${key}` } : {} });
  const text = await r.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const roleRow = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
// the crash report ScreenErrorBoundary sends (apps/mobile/src/components/ScreenErrorBoundary.tsx, errorDetails)
const crash = (screen: string, error: string) =>
  `App tự gửi khi màn gặp lỗi.\nNơi lỗi: ${screen} · Bản cài 1.0.8 · Bản đi kèm APK\n${error}\nat render (index.bundle:1:2)\n\nat HomeScreen`;

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `b249-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `b249-b-${tag}` } });
  const employee = await roleRow('EMPLOYEE');
  const mk = (key: string, organizationId: string) => db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role: 'EMPLOYEE', roleId: employee.id, fullName: `Nguoi-${key}-${tag}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  const [a, b, c] = [await mk('b249a', org.id), await mk('b249b', org.id), await mk('b249c', orgB.id)];
  const token: Record<string, string> = {};
  for (const u of [a, b, c]) {
    const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${u.username}`);
    token[u.id] = (await r.json()).token;
  }
  const PRIVATE = `Nguyen Van Bi Mat ${tag} 0912345678`;
  const send = async (u: any, category: string, message: string) => {
    const r = await fetch(base() + '/support/report', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token[u.id]}` }, body: JSON.stringify({ category, message, appVersion: '1.0.8 · OTA abc123 · production', platform: 'android 34' }) });
    assert.equal(r.status, 201, `report from ${u.username}`);
  };
  await send(a, 'BUG', crash('Chấm công', "TypeError: Cannot read property 'name' of undefined (row 12)"));
  await send(a, 'BUG', crash('Chấm công', "TypeError: Cannot read property 'name' of undefined (row 40)"));
  await send(b, 'BUG', crash('Chấm công', "TypeError: Cannot read property 'name' of undefined (row 7)"));
  await send(b, 'BUG', crash('Ứng lương', `Error: Network request failed https://tracking-sg.onrender.com/api/v1/x?u=${tag}`));
  await send(a, 'BUG', `App bị đứng khi mở lương. Tôi là ${PRIVATE}`);
  await send(b, 'FEEDBACK', `Góp ý của ${PRIVATE}`);
  await send(c, 'BUG', crash('Chấm công', "TypeError: Cannot read property 'name' of undefined (row 1)"));     // another organisation
  // the audit row is written after the answer: wait until all seven are there
  for (let i = 0; i < 40 && (await db.auditLog.count({ where: { action: 'SUPPORT_REPORT', actorUserId: { in: [a.id, b.id, c.id] } } })) < 7; i++) await new Promise(r => setTimeout(r, 100));
  const old = (days: number) => db.auditLog.create({ data: { organizationId: org.id, actorUserId: a.id, action: 'SUPPORT_REPORT', resourceType: 'SupportReport', resourceId: a.id, metadata: JSON.stringify({ category: 'ACCOUNT', message: 'cu' }), timestamp: new Date(Date.now() - days * 86400000) } });
  await old(3);
  await old(8);

  await test('Off: no hub key answers 404', async () => {
    assert.equal((await errors()).status, 404);
    assert.equal((await errors(KEY)).status, 404);
  });

  process.env.HUB_READ_TOKEN = KEY;
  process.env.HUB_ORG_ID = org.id;

  await test('Wrong or missing key: 401 and no groups; a person\'s login token does not open it', async () => {
    for (const key of [null, 'wrong', KEY + 'x', token[a.id]]) {
      const r = await errors(key);
      assert.equal(r.status, 401, String(key).slice(0, 8));
      assert.equal(r.json?.groups, undefined);
    }
  });

  await test('Right key: crash reports grouped by screen and masked error, people\'s reports by category, distinct people counted', async () => {
    const r = await errors(KEY);
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.json).sort(), ['at', 'groups', 'since', 'v']);
    const g = r.json.groups;
    const name = g.find((x: any) => x.kind === 'auto' && x.screen === 'Chấm công');
    assert.ok(name, JSON.stringify(g));
    assert.equal(name.error, "TypeError: Cannot read property '…' of undefined (row #)");
    assert.equal(name.reports, 3, 'two from one person, one from another; the other organisation\'s is not counted');
    assert.equal(name.users, 2);
    assert.deepEqual(name.versions, ['1.0.8']);
    const net = g.find((x: any) => x.kind === 'auto' && x.screen === 'Ứng lương');
    assert.equal(net.error, 'Error: Network request failed <link>');
    assert.equal(net.reports, 1);
    const bug = g.find((x: any) => x.id === 'user-BUG');
    assert.deepEqual([bug.kind, bug.category, bug.reports, bug.users], ['user', 'BUG', 1, 1]);
    assert.equal(bug.error, undefined, 'what a person wrote is never sent');
    assert.equal(g.find((x: any) => x.id === 'user-FEEDBACK').reports, 1);
    assert.equal(g.find((x: any) => x.id === 'user-ACCOUNT'), undefined, 'a report older than the default day is not counted');
    for (const k of Object.keys(name)) assert.ok(['id', 'kind', 'screen', 'error', 'category', 'reports', 'users', 'first', 'last', 'versions'].includes(k), k);
    for (const leak of [PRIVATE, 'Nguyen', '0912345678', tag, a.id, b.id, a.username, 'Nguoi-']) assert.ok(!r.text.includes(leak), `answer holds ${leak}`);
  });

  await test('since: a window of 4 days counts the 3-day-old report; 10 days back stops at 7, so the 8-day-old one stays out', async () => {
    const four = await errors(KEY, `?since=${new Date(Date.now() - 4 * 86400000).toISOString()}`);
    assert.equal(four.json.groups.find((x: any) => x.id === 'user-ACCOUNT').reports, 1);
    const ten = await errors(KEY, `?since=${new Date(Date.now() - 10 * 86400000).toISOString()}`);
    assert.equal(ten.json.groups.find((x: any) => x.id === 'user-ACCOUNT').reports, 1);
    assert.ok(Date.parse(ten.json.since) >= Date.now() - 7 * 86400000 - 60000);
    const junk = await errors(KEY, '?since=not-a-date');
    assert.equal(junk.status, 200);
    assert.equal(junk.json.groups.find((x: any) => x.id === 'user-ACCOUNT'), undefined, 'an unreadable since falls back to the last day');
  });

  await test('Masking: links, e-mails, quoted text and numbers', async () => {
    assert.equal(maskError('Error: "Nguyen Van A" at a@b.vn, 0912345678 https://x.y/z?q=1'), "Error: '…' at <email>, # <link>");
    assert.equal(maskError('x'.repeat(300)).length, 120);
  });

  await test('Only GET: a POST to the path is 404 and writes nothing', async () => {
    const before = await db.auditLog.count();
    const r = await fetch(base() + '/hub/accounting/app-errors', { method: 'POST', headers: { authorization: `Bearer ${KEY}` } });
    assert.equal(r.status, 404);
    assert.equal(await db.auditLog.count(), before);
  });
}

main()
  .catch((error) => { results.push(['setup', false]); console.error(error); })
  .finally(async () => {
    await db.$disconnect();
    server.close();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
