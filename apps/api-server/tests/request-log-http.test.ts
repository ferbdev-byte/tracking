/**
 * The per-request access log keeps method, route, status and duration for monitoring, but never the URL's query string,
 * ids, tokens, cookies or anything typed by the user (search text). Unexpected 503s are logged without values; business
 * errors add no error line; the money APIs answer exactly as before.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL. One test breaks a table on purpose (renames it, then puts it back).
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/request-log-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { requestLine, safeRouteLabel } from '../src/utils/safeErrorLog';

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
const PASSWORD = `RL-${randomUUID().slice(0, 12)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); realLog(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); realLog(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
// capture everything the server writes while requests run
const out: string[] = [];
const realLog = console.log;
const realError = console.error;
console.log = (...a: unknown[]) => { out.push(a.map(String).join(' ')); };
console.error = (...a: unknown[]) => { out.push(a.map(String).join(' ')); };
const access = () => out.filter((l) => /^\[\d{4}-\d\d-\d\dT[\d:.]+Z\] [A-Z]+ \S+ \d{3} - \d+ms$/.test(l));
const errors = () => out.filter((l) => /^\[(accounting|bank)\] /.test(l));
const SECRET_SEARCH = 'NGUYỄN VĂN A chuyen tien 0912345678';

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const org = (await db.organization.create({ data: { name: `rl-${tag}` } })).id as string;
  const u = await db.user.create({ data: { username: `rl_sa_${tag}`, password: await bcrypt.hash(PASSWORD, 10), organizationId: org, role: 'SUPER_ADMIN', fullName: 'SA', employeeCode: `RL${tag}`.toUpperCase() } });
  const login = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
  const token = (await login.json()).token as string;
  const call = async (method: string, path: string, body?: unknown, auth: string | null = `Bearer ${token}`) => {
    const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', cookie: `sid=COOKIE-${tag}`, ...(auth ? { authorization: auth } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);
  const leaks = (secrets: string[]) => out.filter((l) => secrets.some((s) => l.includes(s)));

  await test('route labels: the pattern when a route matched, otherwise words only; never the query', async () => {
    assert.equal(safeRouteLabel({ baseUrl: '/api/v1/accounting', route: { path: '/entries/:id/payments' }, originalUrl: '/api/v1/accounting/entries/abc/payments?x=1' }), '/api/v1/accounting/entries/:id/payments');
    assert.equal(safeRouteLabel({ originalUrl: `/api/v1/files/local/checkins/org-1/u_2/1730000000.jpg?token=${tag}` }), '/api/v1/files/local/checkins/:param/:param/:param');
    assert.equal(safeRouteLabel({ originalUrl: '/api/v1/users/NGUYỄN%20VĂN%20A/a@b.vn' }), '/api/v1/users/:param/:param');
    assert.equal(safeRouteLabel({ originalUrl: '/socket.io/?EIO=4&transport=polling&sid=SECRETSID' }), '/:param');
    assert.equal(requestLine({ method: 'GET', originalUrl: '/api/v1/accounting/bank?search=x' }, 200, 12, new Date('2026-11-05T00:00:00Z')), '[2026-11-05T00:00:00.000Z] GET /api/v1/accounting/bank 200 - 12ms');
  });

  await test('a search with sensitive words succeeds and its access line shows only method, route, status and time', async () => {
    out.length = 0;
    const range = `month=${day(0).slice(0, 7)}&from=${day(-30)}&to=${day(0)}`;
    const bank = await call('GET', `/accounting/bank?${range}&search=${encodeURIComponent(SECRET_SEARCH)}`);
    assert.equal(bank.status, 200, JSON.stringify(bank.json));
    const parties = await call('GET', `/accounting/parties?search=${encodeURIComponent(SECRET_SEARCH)}`);
    assert.equal(parties.status, 200);
    const lines = access();
    assert.ok(lines.some((l) => / GET \/api\/v1\/accounting\/bank 200 - \d+ms$/.test(l)), out.join('\n'));
    assert.ok(lines.some((l) => / GET \/api\/v1\/accounting\/parties 200 - \d+ms$/.test(l)), out.join('\n'));
    assert.deepEqual(leaks(['NGUY', 'chuyen', '0912345678', 'search', encodeURIComponent(SECRET_SEARCH).slice(0, 12), token.slice(-16), `COOKIE-${tag}`]), []);
    assert.equal(errors().length, 0, 'success writes no error line');
  });

  await test('ids in the path, tokens and unmatched URLs never reach the access log', async () => {
    out.length = 0;
    const id = randomUUID();
    const one = await call('GET', `/accounting/entries/${id}`);
    assert.ok([400, 404].includes(one.status), String(one.status));
    const unmatched = await call('GET', `/accounting/khong-co/${id}?token=${tag}`);
    assert.equal(unmatched.status, 404);
    const forged = await call('GET', '/accounting/parties', undefined, `Bearer FORGED-${tag}.x.y`);
    assert.equal(forged.status, 401);
    assert.ok(access().some((l) => / GET \/api\/v1\/accounting\/entries\/:id 40[04] - /.test(l)), out.join('\n'));
    assert.ok(access().some((l) => / GET \/api\/v1\/accounting\/:param\/:param 404 - |GET \/api\/v1\/accounting\/khong-co\/:param 404 - /.test(l)), out.join('\n'));
    assert.deepEqual(leaks([id, tag, 'FORGED', 'token=']), []);
  });

  await test('an unexpected 503 is logged (access line + one masked error line); a business error adds no error line', async () => {
    out.length = 0;
    await db.$executeRawUnsafe('ALTER TABLE "AccountingParty" RENAME TO "AccountingParty_rl_tmp"');
    try {
      const r = await call('POST', '/accounting/parties', { name: SECRET_SEARCH, phone: '0912345678' });
      assert.equal(r.status, 503);
      assert.equal(r.json?.error, 'Chưa xác nhận xử lý. Tải lại để kiểm tra trước khi thử tiếp.');
    } finally {
      await db.$executeRawUnsafe('ALTER TABLE "AccountingParty_rl_tmp" RENAME TO "AccountingParty"');
    }
    assert.ok(access().some((l) => / POST \/api\/v1\/accounting\/parties 503 - /.test(l)), out.join('\n'));
    assert.equal(errors().length, 1, out.join('\n'));
    assert.match(errors()[0], /^\[accounting\] POST \/api\/v1\/accounting\/parties failed: name=\S+ code=P2010 db=42P01 objects=relation:AccountingParty/);
    out.length = 0;
    const bad = await call('POST', '/accounting/parties', { name: '' });
    assert.equal(bad.status, 400);
    assert.ok(access().some((l) => / POST \/api\/v1\/accounting\/parties 400 - /.test(l)));
    assert.equal(errors().length, 0, out.join('\n'));
    assert.deepEqual(leaks(['NGUY', '0912345678', token.slice(-16), `COOKIE-${tag}`]), []);
  });
}

main()
  .catch((e) => { results.push(['setup', false]); realLog(e?.stack || e); })
  .finally(async () => {
    console.log = realLog; console.error = realError;
    const passed = results.filter(([, ok]) => ok).length;
    console.log(`\n${passed}/${results.length} passed (request access log; real PostgreSQL)`);
    server.close();
    await db.$disconnect();
    process.exit(passed === results.length ? 0 : 1);
  });
