/**
 * Unexpected failures behind the money APIs are written to the server log (so a 503 can be diagnosed), with every value
 * masked; expected business errors are not logged; the user still gets the same safe answer.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL. The test breaks a table on purpose (renames it, then puts it back).
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/money-error-log-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { dbObjects, codeLocation, unexpectedErrorLine } from '../src/utils/safeErrorLog';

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
const PASSWORD = `EL-${randomUUID().slice(0, 12)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.log(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
// capture what the server writes with console.error while a request runs
const logged: string[] = [];
const realError = console.error;
console.error = (...args: unknown[]) => { logged.push(args.map(String).join(' ')); };
const SECRET_NAME = 'NHÀ CUNG CẤP BÍ MẬT';
const SECRET_DIGITS = '0912345678';

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const org = (await db.organization.create({ data: { name: `el-${tag}` } })).id as string;
  const u = await db.user.create({ data: { username: `sa_${tag}`, password: await bcrypt.hash(PASSWORD, 10), organizationId: org, role: 'SUPER_ADMIN', fullName: 'SA', employeeCode: `SA${tag}`.toUpperCase() } });
  const login = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
  const token = (await login.json()).token as string;
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const broken = async (table: string, fn: () => Promise<void>) => {
    await db.$executeRawUnsafe(`ALTER TABLE "${table}" RENAME TO "${table}_errlog_tmp"`);
    try { await fn(); } finally { await db.$executeRawUnsafe(`ALTER TABLE "${table}_errlog_tmp" RENAME TO "${table}"`); }
  };

  await test('the line holds only whitelisted technical facts: never headers, cookies, body, URL, query or message text', async () => {
    assert.deepEqual(dbObjects('Raw query failed. Code: `23514`. Message: `new row for relation "AccountingBankTransaction" violates check constraint "AccountingBankTransaction_class_chk"`'),
      ['relation:AccountingBankTransaction', 'constraint:AccountingBankTransaction_class_chk']);
    assert.deepEqual(dbObjects('Key (email)=(a@b.vn) already exists. Failing row contains (NGUYỄN VĂN A, 0912345678).'), [], 'row values are never picked up');
    assert.equal(codeLocation('Error: x\n    at f (C:\\app\\node_modules\\x\\y.js:1:1)\n    at g (C:\\app\\apps\\api-server\\src\\services\\accounting\\workflow.ts:380:12)'), 'services/accounting/workflow.ts:380');
    // B255: the Prisma middleware of db.ts (Server-Timing) is in every query's stack; the line is still the code that sent the query
    assert.equal(codeLocation('Error: x\n    at async C:\\app\\apps\\api-server\\src\\db.ts:25:31\n    at async h (/app/apps/api-server/dist/services/accounting/parties.js:44:5)'), 'services/accounting/parties.js:44');
    const secrets = ['eyJhbGciOiJIUzI1NiJ9.SECRET-TOKEN', 'session=SECRET-COOKIE', '0912345678', 'NGUYỄN VĂN A', 'CHUYEN TIEN HOC PHI', 'MatKhau@123', 'postgresql://postgres:pw@db.example:5432/postgres'];
    const req = {
      method: 'POST', baseUrl: '/api/v1/accounting', route: { path: '/entries/:id/payments' },
      originalUrl: `/api/v1/accounting/entries/1/payments?search=${secrets[3]}`, url: `/entries/1/payments?search=${secrets[3]}`,
      headers: { authorization: `Bearer ${secrets[0]}`, cookie: secrets[1] }, body: { accountNumber: secrets[2], payer: secrets[3], description: secrets[4], password: secrets[5] },
    } as any;
    const error = Object.assign(new Error(`Raw query failed. Code: \`23505\`. Message: \`Key (reference)=(${secrets[2]} ${secrets[3]} ${secrets[4]}) already exists\` ${secrets[6]} ${secrets[5]}`), { name: 'PrismaClientKnownRequestError', code: 'P2010', meta: { code: '23505', message: secrets[4] } });
    const line = unexpectedErrorLine('accounting', req, error);
    assert.match(line, /^\[accounting\] POST \/api\/v1\/accounting\/entries\/:id\/payments failed: name=PrismaClientKnownRequestError code=P2010 db=23505( at=\S+)?$/);
    for (const s of secrets) assert.ok(!line.includes(s), `leaked: ${s}`);
    assert.doesNotMatch(line, /search|Bearer|cookie|Key \(|already exists/);
    assert.equal(unexpectedErrorLine('bank', { method: 'GET', baseUrl: '/api/v1/bank-integration', route: { path: /x/ as any }, originalUrl: `/api/v1/bank-integration/x/${secrets[2]}?q=${secrets[3]}` }, 'boom'), '[bank] GET /api/v1/bank-integration/x/:param failed: name=string');
    // a plain Error (no code, no meta) — e.g. Google Drive not answering — is logged, never throws inside the catch handler
    assert.match(unexpectedErrorLine('storage', { method: 'GET', originalUrl: `/api/v1/storage/google/callback?code=${secrets[2]}` }, new Error(secrets[3])), /^\[storage\] GET \/api\/v1\/storage\/google\/callback failed: name=Error( at=\S+)?$/);
  });

  await test('an unexpected database failure on a money API is logged once, without the request values; the user gets the safe 503', async () => {
    logged.length = 0;
    await broken('AccountingParty', async () => {
      const r = await call('POST', '/accounting/parties', { name: `${SECRET_NAME} ${SECRET_DIGITS}`, kind: 'SUPPLIER', phone: SECRET_DIGITS });
      assert.equal(r.status, 503);
      assert.equal(r.json?.error, 'Chưa xác nhận xử lý. Tải lại để kiểm tra trước khi thử tiếp.');
    });
    // a search term in the query string must not reach the error line either (the route pattern is logged, not the URL)
    await broken('AccountingParty', async () => {
      const r = await call('GET', `/accounting/parties?search=${encodeURIComponent(SECRET_NAME)}`);
      assert.equal(r.status, 503);
    });
    const lines = logged.filter((l) => l.startsWith('[accounting]'));
    assert.equal(lines.length, 2, logged.join('\n'));
    assert.match(lines[0], /^\[accounting\] POST \/api\/v1\/accounting\/parties failed: name=PrismaClientKnownRequestError code=P2010 db=42P01 objects=relation:AccountingParty at=services\/accounting\/parties\.ts:\d+$/);
    assert.match(lines[1], /^\[accounting\] GET \/api\/v1\/accounting\/parties failed: name=\S+/);
    for (const l of logged) assert.doesNotMatch(l, new RegExp(`${SECRET_DIGITS}|BÍ MẬT|${tag}|${token.slice(-20)}|search`), `a value leaked into the log: ${l}`);
  });

  await test('the bank-integration API logs its unexpected failures the same way', async () => {
    logged.length = 0;
    await broken('BankConnection', async () => {
      const r = await call('GET', '/bank-integration/connections');
      assert.equal(r.status, 503);
    });
    const lines = logged.filter((l) => l.startsWith('[bank]'));
    assert.equal(lines.length, 1, logged.join('\n'));
    assert.match(lines[0], /^\[bank\] GET \/api\/v1\/bank-integration\/connections failed: /);
  });

  await test('expected business errors and successful work are answered as before and write no error line', async () => {
    logged.length = 0;
    const bad = await call('POST', '/accounting/parties', { name: '' });
    assert.equal(bad.status, 400);
    const created = await call('POST', '/accounting/parties', { name: `Đối tác thử ${tag}` });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const list = await call('GET', '/accounting/parties');
    assert.equal(list.status, 200, 'the table is back and the API works again');
    const conns = await call('GET', '/bank-integration/connections');
    assert.equal(conns.status, 200);
    assert.equal(logged.filter((l) => /^\[(accounting|bank)\]/.test(l)).length, 0, logged.join('\n'));
  });
}

main()
  .catch((e) => { results.push(['setup', false]); console.log(e?.stack || e); })
  .finally(async () => {
    console.error = realError;
    const passed = results.filter(([, ok]) => ok).length;
    console.log(`\n${passed}/${results.length} passed (money API error logging; real PostgreSQL)`);
    server.close();
    await db.$disconnect();
    process.exit(passed === results.length ? 0 : 1);
  });
