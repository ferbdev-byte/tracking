/**
 * SePay API v2 POLLING — behaviour tests on a LOCAL PostgreSQL with the real Express app, RBAC and the real poller.
 *
 * IMPORTANT: the provider is a FAKE below (documented SePay v2 shapes, injected through providers.bankHttp). Nothing in this
 * file proves that real SePay behaves this way; scripts/sepay-sandbox-check.ts and the real-sandbox run do. No webhook, HMAC secret
 * or public URL is used anywhere in this suite: BANK_WEBHOOKS_ENABLED is deliberately NOT set.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55432/p0test_unit npx tsx tests/bank-polling-http.test.ts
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
process.env.BANK_SECRETS_KEY = randomBytes(32).toString('base64');
delete process.env.BANK_LIVE_ENABLED;
delete process.env.BANK_WEBHOOKS_ENABLED; // the webhook path stays OFF: polling must work without it
process.env.BANK_POLLING_ENABLED = 'false'; // the in-process scheduler must not race the explicit passes below
delete process.env.BANK_POLL_SECONDS;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const providers = require('../src/services/bank/providers');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const poller = require('../src/services/bank/poller');
providers.bankHttp.fetch = (async () => { throw new Error('network is not allowed in tests'); }) as any;

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `BP-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  let text = '';
  try { text = await r.text(); json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const acc = (who: string | null, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
const bi = (who: string | null, m: string, p: string, b?: unknown) => call(who, m, `/bank-integration${p}`, b);
const vn = (d: Date) => new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

// ---------------------------------------------------------------- the FAKE provider (SePay API v2 shapes, one world per host)
const SANDBOX = 'https://userapi-sandbox.sepay.vn', LIVE = 'https://userapi.sepay.vn';
type PAcct = { id: string; number: string; bank: string; active: string };
const world: Record<string, { token: string; accounts: PAcct[]; txns: any[] }> = {
  [SANDBOX]: { token: 'sandbox-token-' + randomUUID().slice(0, 8), accounts: [], txns: [] },
  [LIVE]: { token: 'live-token-' + randomUUID().slice(0, 8), accounts: [], txns: [] },
};
const requests: Array<{ host: string; path: string; method: string; qs: URLSearchParams; auth: string }> = [];
let pageSize = 100;
let delayMs = 0;
let behaviour: null | ((u: URL) => Response | null) = null;
const fakeFetch = (async (u: string, init: any) => {
  const url = new URL(String(u));
  requests.push({ host: url.origin, path: url.pathname, method: init?.method, qs: url.searchParams, auth: init?.headers?.Authorization });
  assert.equal(init?.method, 'GET', 'Tracking only ever issues GET to the provider');
  assert.equal(init?.body, undefined);
  const w = world[url.origin];
  assert.ok(w, `unknown provider host ${url.origin}`);
  if (delayMs) await sleep(delayMs);
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  if (behaviour) { const r = behaviour(url); if (r) return r; }
  if (init.headers.Authorization !== `Bearer ${w.token}`) return json(401, { status: 'error', error_code: 'unauthorized' });
  if (url.pathname === '/v2/bank-accounts')
    return json(200, { status: 'success', data: w.accounts.map((a) => ({ id: a.id, account_holder_name: 'TEN CHU TK', account_number: a.number, accumulated: 0, last_transaction: null, label: 'x', active: a.active, bank_short_name: a.bank, bank_full_name: 'Ngan hang TMCP A Chau', bank_code: '307' })), meta: { pagination: { total: w.accounts.length, per_page: 100, current_page: 1, last_page: 1, has_more: false } } });
  assert.equal(url.pathname, '/v2/transactions');
  const from = url.searchParams.get('transaction_date_from'), to = url.searchParams.get('transaction_date_to');
  const acct = url.searchParams.get('bank_account_id');
  const page = Number(url.searchParams.get('page') ?? 1);
  const all = w.txns.filter((t) => (!acct || t.bank_account_id === acct) && (!from || t.transaction_date >= from) && (!to || t.transaction_date <= to));
  const slice = all.slice((page - 1) * pageSize, page * pageSize);
  return json(200, { status: 'success', data: slice, meta: { pagination: { total: all.length, per_page: pageSize, current_page: page, last_page: Math.max(1, Math.ceil(all.length / pageSize)), has_more: page * pageSize < all.length } } });
}) as any;
providers.bankHttp.fetch = fakeFetch;

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `bpoll-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `bpollb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = { sa: await mk('sa', 'SUPER_ADMIN', org.id), acct: await mk('acct', 'ACCOUNTANT', org.id), it: await mk('it', 'IT', org.id), emp: await mk('emp', 'EMPLOYEE', org.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id) };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 12 }, () => acc('acct', 'GET', '/accounts'))); // warm pool

  let seq = 0;
  const ledger = async () => ({
    entries: await db.accountingEntry.count({ where: { organizationId: org.id } }),
    movements: await db.accountingMovement.count({ where: { organizationId: org.id } }),
    settlements: await db.accountingSettlement.count({ where: { organizationId: org.id } }),
  });
  const baseline = await ledger();
  const lines = async (id: string) => (await db.$queryRaw`SELECT "direction","amount","reference","apiTxnId","webhookTxnId","scope","verification","isSandbox","balanceAfter","visibility" FROM "AccountingBankTransaction" WHERE "connectionId"=${id} ORDER BY "occurredAt","reference"`) as any[];
  const conn = async (id: string) => (await db.$queryRaw`SELECT * FROM "BankConnection" WHERE "id"=${id}`)[0];
  const version = async (id: string) => (await conn(id)).version;
  const revoke = async (id: string) => bi('sa', 'POST', `/connections/${id}/status`, { version: await version(id), status: 'REVOKED', reason: 'Dọn dẹp thử nghiệm' });

  /** A connection of the requested environment, polling by default, with a proven provider account. */
  type C = { id: string; host: string; token: string; pa: PAcct; last4: string };
  const mkConn = async (env: 'SANDBOX' | 'LIVE', over: { scope?: 'ALL' | 'HELD'; bank?: string; createOver?: any } = {}): Promise<C> => {
    const host = env === 'LIVE' ? LIVE : SANDBOX;
    const n = ++seq;
    const last4 = String(1000 + n);
    const pa: PAcct = { id: randomUUID(), number: `7711${String(n).padStart(2, '0')}${last4}`, bank: over.bank ?? 'ACB', active: '1' };
    world[host].accounts.push(pa);
    const a = await acc('sa', 'POST', '/accounts', { name: `Poll ${env} ${last4}`, bankName: 'ACB', accountLast4: last4, confirmDistinct: true });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    const c = await bi('sa', 'POST', '/connections', { accountId: a.json.data.id, provider: 'SEPAY', environment: env, providerAccountLast4: last4, shareScope: over.scope ?? 'ALL', ...(over.createOver ?? {}) });
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const id = c.json.id as string;
    const r = await bi('sa', 'POST', `/connections/${id}/activate`, { version: await version(id), ownerConfirmed: true, ownerGrantEvidence: 'Chủ tài khoản đã tự cấp quyền cho môi trường thử nghiệm (kiểm thử)', apiToken: world[host].token });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { id, host, token: world[host].token, pa, last4 };
  };
  /** A transaction in the provider's API v2 shape. */
  const tx = (c: C, o: { type?: 'in' | 'out'; amount?: number; ref?: string; minutesAgo?: number; accumulated?: number; over?: any } = {}) => {
    const type = o.type ?? 'in';
    const amount = o.amount ?? 100000;
    const t = { id: randomUUID(), transaction_date: vn(new Date(Date.now() - (o.minutesAgo ?? 0) * 60000)), account_number: c.pa.number, va: null, transfer_type: type, amount_in: type === 'in' ? amount : 0, amount_out: type === 'out' ? amount : 0, accumulated: o.accumulated ?? 0, transaction_content: 'Giao dich thu nghiem', reference_number: o.ref ?? `FT${Date.now()}${++seq}`, code: null, bank_brand_name: 'ACB', bank_account_id: c.pa.id, va_id: null, webhook_success: false, ...(o.over ?? {}) };
    world[c.host].txns.push(t);
    return t;
  };
  const poll = (c: C, o: any = {}) => poller.pollConnection(db, c.id, { fetchImpl: fakeFetch, sleep: async () => undefined, force: true, ...o });
  const reqsFor = (c: C) => requests.filter((r) => r.host === c.host && r.path === '/v2/transactions' && (r.qs.get('bank_account_id') === c.pa.id));

  // ------------------------------------------------------------------ 1. no webhook, no HMAC, no tunnel
  let s1!: C;
  await test('Polling works WITHOUT any webhook, HMAC secret or public URL: the connection has none, activation needs the API token, the webhook endpoint does not exist', async () => {
    const a = await acc('sa', 'POST', '/accounts', { name: 'Poll gate', bankName: 'ACB', accountLast4: '0999', confirmDistinct: true });
    const created = await bi('sa', 'POST', '/connections', { accountId: a.json.data.id, provider: 'SEPAY', environment: 'SANDBOX', providerAccountLast4: '0999' });
    assert.equal(created.status, 201); assert.equal(created.json.ingestMode, 'POLLING', 'polling is the default'); assert.equal(created.json.webhookPath, undefined);
    const noToken = await bi('sa', 'POST', `/connections/${created.json.id}/activate`, { version: 1, ownerConfirmed: true, ownerGrantEvidence: 'Chủ tài khoản đã tự cấp quyền (kiểm thử)' });
    assert.equal(noToken.status, 400); assert.equal(noToken.json.code, 'API_TOKEN_REQUIRED');
    assert.equal((await conn(created.json.id)).status, 'PENDING_OWNER_GRANT');
    await revoke(created.json.id);
    s1 = await mkConn('SANDBOX');
    const row = await conn(s1.id);
    assert.equal(row.ingestMode, 'POLLING'); assert.equal(row.status, 'ACTIVE'); assert.equal(row.webhookSecretEnc, null, 'no webhook secret exists'); assert.match(row.apiTokenEnc, /^v2:/);
    assert.ok(row.apiVerifiedAt && row.providerAccountRef === s1.pa.id && row.accountNumberHash, 'the API proved the account at activation');
    // the database refuses an active polling connection without its API token
    await assert.rejects(() => db.$executeRaw`UPDATE "BankConnection" SET "apiTokenEnc"=NULL WHERE "id"=${s1.id}`, /polling_token_chk/);
    for (const p of [`/bank-webhooks/${s1.id}`, '/bank-webhooks/x']) { const r = await fetch(`${root()}${p}`, { method: 'POST', body: '{}' }); assert.equal(r.status, 404, 'the webhook path is inactive by default'); }
  });

  // ------------------------------------------------------------------ 2. in and out appear by themselves; nothing else is created
  await test('Money in AND money out appear in Tracking by themselves (no manual entry); they are TEST-scope, never in real totals, and create NO ledger entry, movement or settlement', async () => {
    const inTx = tx(s1, { type: 'in', amount: 500000, ref: 'SB-POLL-IN-1' }), outTx = tx(s1, { type: 'out', amount: 120000, ref: 'SB-POLL-OUT-1' });
    const r = await poll(s1);
    assert.equal(r.status, 'OK'); assert.equal(r.found, 2); assert.equal(r.fresh, 2);
    const l = await lines(s1.id);
    assert.deepEqual(l.map((x: any) => [x.direction, String(x.amount), x.reference]).sort(), [['IN', '500000', 'SB-POLL-IN-1'], ['OUT', '120000', 'SB-POLL-OUT-1']]);
    for (const x of l) { assert.equal(x.scope, 'TEST'); assert.equal(x.verification, 'SANDBOX'); assert.equal(x.isSandbox, true); assert.equal(x.webhookTxnId, null); assert.ok(x.apiTxnId, 'the provider id is kept'); }
    assert.deepEqual(l.map((x: any) => x.apiTxnId).sort(), [inTx.id, outTx.id].sort());
    assert.deepEqual(await ledger(), baseline, 'a bank fact never creates an entry, a movement or a settlement');
    const real = (await bi('sa', 'GET', '/flow/summary')).json, test_ = (await bi('sa', 'GET', '/flow/summary?sandbox=1')).json;
    assert.equal(real.lines, 0, 'Test lines are not in the real flow'); assert.equal(test_.lines, 2);
  });

  // ------------------------------------------------------------------ 3. duplicates
  await test('No duplicates: repeated and overlapping passes, the same fact re-listed under a new provider id, and a direct insert of the same provider id all create nothing new', async () => {
    const before = await lines(s1.id);
    for (let i = 0; i < 3; i++) { const r = await poll(s1); assert.equal(r.status, 'OK'); assert.equal(r.fresh, 0, 'overlap re-reads the same items, none is new'); }
    // the provider re-lists the SAME fact under another UUID: the provider-independent key keeps one line
    const first = world[SANDBOX].txns.find((t) => t.reference_number === 'SB-POLL-IN-1');
    world[SANDBOX].txns.push({ ...first, id: randomUUID() });
    assert.equal((await poll(s1)).status, 'OK');
    assert.equal((await lines(s1.id)).length, before.length);
    world[SANDBOX].txns.pop();
    // the database itself refuses a second line with the same provider transaction id on one connection
    const one = before[0];
    await assert.rejects(() => db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","connectionId","source","apiTxnId","verification","isSandbox","scope") SELECT ${randomUUID()},"organizationId",'TEST:dup','DUP-X',CURRENT_DATE,'IN',1,'x',"importedBy","accountId","connectionId",'PROVIDER',"apiTxnId",'SANDBOX',TRUE,'TEST' FROM "AccountingBankTransaction" WHERE "connectionId"=${s1.id} AND "apiTxnId"=${one.apiTxnId}`, /23505|already exists/);
    assert.deepEqual(await ledger(), baseline);
  });

  // ------------------------------------------------------------------ 4/5. pagination, cursor, overlap, no data before the grant
  await test('Pagination is followed to the end; the window starts at the owner\'s grant (never earlier) and then at the cursor MINUS an overlap; an older transaction is never read', async () => {
    const c = await mkConn('SANDBOX');
    await db.$executeRaw`UPDATE "BankConnection" SET "grantedAt"=NOW()-INTERVAL '2 hours' WHERE "id"=${c.id}`; // the owner granted access two hours ago
    const grantedAt = new Date((await conn(c.id)).grantedAt);
    tx(c, { ref: 'OLD-BEFORE-GRANT', minutesAgo: 150 }); // happened before the owner granted access
    pageSize = 2;
    const made = Array.from({ length: 5 }, (_, i) => tx(c, { ref: `PAGE-${i}`, amount: 1000 * (i + 1), minutesAgo: 1 }));
    const r = await poll(c);
    pageSize = 100;
    assert.equal(r.status, 'OK'); assert.equal(r.found, 5); assert.equal(r.pages, 3, '5 items at 2 per page = 3 pages');
    assert.equal((await lines(c.id)).length, 5);
    assert.ok(!(await lines(c.id)).some((x: any) => x.reference === 'OLD-BEFORE-GRANT'), 'nothing from before the grant');
    const first = reqsFor(c)[0];
    assert.ok(first.qs.get('transaction_date_from')! >= vn(new Date(grantedAt.getTime() - poller.OVERLAP_MS - 1500)), 'first window never starts before the grant (minus the overlap)');
    assert.deepEqual(reqsFor(c).slice(0, 3).map((q) => q.qs.get('page')), ['1', '2', '3']);
    const cursor = new Date((await conn(c.id)).syncCursorAt);
    const newest = new Date(Math.max(...made.map((m) => new Date(`${m.transaction_date.replace(' ', 'T')}+07:00`).getTime())));
    assert.equal(cursor.getTime(), newest.getTime(), 'the cursor is the newest transaction time seen');
    const before = reqsFor(c).length;
    await poll(c);
    assert.equal(reqsFor(c)[before].qs.get('transaction_date_from'), vn(new Date(cursor.getTime() - poller.OVERLAP_MS)), 'next window = cursor minus the overlap');
    assert.ok(reqsFor(c).every((q) => q.method === 'GET'));
    // a late-arriving transaction dated inside the overlap (the bank reported it late) is still found
    tx(c, { ref: 'LATE-ARRIVAL', minutesAgo: 6 });
    assert.equal((await poll(c)).fresh, 1);
    assert.equal((await lines(c.id)).length, 6);
  });

  // ------------------------------------------------------------------ account identity
  await test('Only the granted account is read: items of another provider account or another account number are ignored', async () => {
    const c = await mkConn('SANDBOX');
    const other = { id: randomUUID(), number: '999900009999' };
    tx(c, { ref: 'MINE-1' });
    tx(c, { ref: 'OTHER-ACCT', over: { bank_account_id: other.id } });
    tx(c, { ref: 'OTHER-NUMBER', over: { account_number: other.number } });
    const r = await poll(c);
    assert.equal(r.status, 'OK'); assert.equal(r.found, 1);
    assert.deepEqual((await lines(c.id)).map((x: any) => x.reference), ['MINE-1']);
    assert.ok(reqsFor(c).every((q) => q.qs.get('bank_account_id') === c.pa.id), 'the provider is asked only about the granted account');
  });

  // ------------------------------------------------------------------ 8. errors: 429, 5xx, network, token refused
  await test('Errors: HTTP 429 honours Retry-After, 5xx and network errors back off exponentially (capped), a refused token waits 15 minutes; nothing is hammered, nothing is lost, and the next pass recovers', async () => {
    const c = await mkConn('SANDBOX');
    const t = tx(c, { ref: 'RECOVER-1' });
    const delta = async (since: Date) => (new Date((await conn(c.id)).nextSyncAt).getTime() - since.getTime()) / 1000;
    // 429 with Retry-After: 300
    behaviour = () => new Response('{}', { status: 429, headers: { 'retry-after': '300' } });
    let now = new Date();
    let r = await poll(c, { now }); assert.equal(r.status, 'FAILED'); assert.match(r.message, /429/);
    let row = await conn(c.id);
    assert.match(row.lastSyncStatus, /^FAILED/); assert.equal(row.syncFailures, 1); assert.ok(Math.abs((await delta(now)) - 300) < 2, 'Retry-After is honoured');
    assert.equal(row.syncLeaseUntil, null, 'the lease is released after a failure');
    assert.equal((await lines(c.id)).length, 0);
    // not due yet: a scheduled (non-forced) pass makes NO request at all
    const n = requests.length;
    assert.deepEqual(await poller.pollConnection(db, c.id, { fetchImpl: fakeFetch, now: new Date(now.getTime() + 60000) }), { status: 'SKIPPED', reason: 'NOT_DUE' });
    assert.equal(requests.length, n);
    // 429 without Retry-After: starts at 2 minutes and doubles
    behaviour = () => new Response('{}', { status: 429 });
    now = new Date(); await poll(c, { now }); assert.ok(Math.abs((await delta(now)) - 240) < 2, 'second consecutive failure: 60 s x 2^2');
    // network error, then a server error
    behaviour = () => { throw new Error('ECONNRESET'); };
    now = new Date(); r = await poll(c, { now }); assert.equal(r.status, 'FAILED'); assert.match(r.message, /Không kết nối được tới SePay/);
    behaviour = () => new Response('{}', { status: 503 });
    now = new Date(); r = await poll(c, { now }); assert.match(r.message, /503/);
    // capped
    await db.$executeRaw`UPDATE "BankConnection" SET "syncFailures"=30 WHERE "id"=${c.id}`;
    now = new Date(); await poll(c, { now }); assert.ok((await delta(now)) <= 601, 'back-off never exceeds 10 minutes');
    // a refused token: no hammering, a clear message, an alert on the dashboard
    behaviour = () => new Response('{}', { status: 401 });
    now = new Date(); r = await poll(c, { now }); assert.match(r.message, /từ chối mã API/); assert.ok(Math.abs((await delta(now)) - 900) < 2, 'a refused token waits 15 minutes');
    const dash = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === c.id);
    assert.equal(dash.health.state, 'DEGRADED'); assert.equal(dash.health.sync.status, 'FAILED');
    assert.ok(dash.health.alerts.some((a: any) => a.code === 'POLL_FAILED' && a.level === 'ERROR'));
    // recovery: the provider is back, the pass runs when due, the missed transaction is found, the failure state is cleared
    behaviour = null;
    r = await poll(c, { now: new Date(), force: true }); assert.equal(r.status, 'OK');
    row = await conn(c.id);
    assert.equal(row.syncFailures, 0); assert.equal(row.lastError, null); assert.equal(row.lastSyncStatus, 'OK');
    assert.deepEqual((await lines(c.id)).map((x: any) => x.apiTxnId), [t.id], 'what was missed during the outage is found afterwards');
    assert.deepEqual(await ledger(), baseline);
  });

  // ------------------------------------------------------------------ 9. several workers
  await test('Several workers never poll the same connection at once: an atomic lease lets exactly one run, an expired lease can be taken over, and nothing is duplicated', async () => {
    const c = await mkConn('SANDBOX');
    for (let i = 0; i < 4; i++) tx(c, { ref: `LEASE-${i}`, amount: 5000 + i });
    delayMs = 300;
    const before = reqsFor(c).length;
    const rs = await Promise.all([1, 2, 3, 4, 5].map((i) => poll(c, { workerId: `worker-${i}` })));
    delayMs = 0;
    assert.equal(rs.filter((r: any) => r.status === 'OK').length, 1, 'exactly one worker ran');
    assert.equal(rs.filter((r: any) => r.status === 'SKIPPED' && r.reason === 'LEASED').length, 4);
    assert.equal(reqsFor(c).length - before, 1, 'the provider was asked once, not five times');
    assert.equal((await lines(c.id)).length, 4);
    // a crashed worker leaves a lease behind: after it expires the next worker takes over
    await db.$executeRaw`UPDATE "BankConnection" SET "syncLeaseUntil"=NOW()+INTERVAL '2 minutes',"syncLeaseBy"='dead-worker' WHERE "id"=${c.id}`;
    assert.deepEqual(await poll(c), { status: 'SKIPPED', reason: 'LEASED' });
    await db.$executeRaw`UPDATE "BankConnection" SET "syncLeaseUntil"=NOW()-INTERVAL '1 minute' WHERE "id"=${c.id}`;
    assert.equal((await poll(c)).status, 'OK');
    // the scheduler entry point from several workers at once: still no duplicates
    tx(c, { ref: 'LEASE-LATER' });
    await db.$executeRaw`UPDATE "BankConnection" SET "nextSyncAt"=NOW()-INTERVAL '1 second' WHERE "id"=${c.id}`;
    const due = await Promise.all([1, 2, 3].map((i) => poller.pollDue(db, { fetchImpl: fakeFetch, sleep: async () => undefined, workerId: `sched-${i}` })));
    assert.equal(due.reduce((n: number, d: any) => n + d.ok, 0), 1);
    assert.equal((await lines(c.id)).length, 5);
  });

  // ------------------------------------------------------------------ unreadable items
  await test('An item that cannot be read is never lost silently: it is kept for audit as REJECTED, the pass is reported as failed, and the readable items are still ingested', async () => {
    const c = await mkConn('SANDBOX');
    tx(c, { ref: 'READABLE-1' });
    tx(c, { ref: 'BROKEN', over: { id: 'not-a-uuid' } });
    const r = await poll(c);
    assert.equal(r.status, 'OK'); assert.equal(r.unreadable, 1);
    assert.deepEqual((await lines(c.id)).map((x: any) => x.reference), ['READABLE-1']);
    const inbox = await db.$queryRaw`SELECT "status","error" FROM "BankWebhookInbox" WHERE "connectionId"=${c.id} AND "status"='REJECTED'`;
    assert.equal((inbox as any).length, 1); assert.match((inbox as any)[0].error, /UUID/);
    const dash = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === c.id);
    assert.equal(dash.health.sync.status, 'FAILED'); assert.ok(dash.health.alerts.some((a: any) => a.code === 'POLL_FAILED'));
    assert.equal((await poll(c)).unreadable, 1, 'it keeps being reported while it is inside the window');
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "BankWebhookInbox" WHERE "connectionId"=${c.id} AND "status"='REJECTED'`)[0].n), 1, 'but is stored only once');
  });

  // ------------------------------------------------------------------ pause, resume, revoke
  await test('Pause stops polling, resume does NOT silently back-fill the paused period and starts at once, and revoke erases the token and stops every request', async () => {
    const c = await mkConn('SANDBOX');
    const pause = await bi('sa', 'POST', `/connections/${c.id}/status`, { version: await version(c.id), status: 'PAUSED' });
    assert.equal(pause.status, 200);
    tx(c, { ref: 'DURING-PAUSE', minutesAgo: 2 });
    const n = requests.length;
    assert.deepEqual(await poll(c), { status: 'SKIPPED', reason: 'NOT_POLLING' }); assert.equal(requests.length, n, 'no request while paused');
    await sleep(1100);
    const resume = await bi('sa', 'POST', `/connections/${c.id}/status`, { version: await version(c.id), status: 'ACTIVE' });
    assert.equal(resume.status, 200);
    const after = tx(c, { ref: 'AFTER-RESUME', minutesAgo: 0 });
    assert.equal((await poller.pollDue(db, { fetchImpl: fakeFetch, sleep: async () => undefined })).ok >= 1, true, 'a resumed connection is due immediately');
    assert.deepEqual((await lines(c.id)).map((x: any) => x.apiTxnId), [after.id], 'the paused period was not read automatically');
    const rev = await revoke(c.id); assert.equal(rev.status, 200);
    const row = await conn(c.id);
    assert.equal(row.apiTokenEnc, null); assert.equal(row.webhookSecretEnc, null); assert.equal(row.syncLeaseUntil, null);
    const n2 = requests.length;
    assert.deepEqual(await poll(c), { status: 'SKIPPED', reason: 'NOT_POLLING' }); assert.equal(requests.length, n2);
  });

  // ------------------------------------------------------------------ 10. dashboard, 11. balances, privacy
  await test('Dashboard facts: last successful update, status, interval (30-60 s) and next attempt are reported; a stale connection raises an ERROR alert; no secret or token is ever returned', async () => {
    const c = await mkConn('SANDBOX');
    tx(c, { ref: 'DASH-1' });
    await poll(c);
    let dash = (await bi('sa', 'GET', '/connections')).json;
    let row = dash.data.find((x: any) => x.id === c.id);
    assert.equal(row.health.sync.mode, 'POLLING'); assert.equal(row.health.sync.status, 'OK');
    assert.ok(row.health.sync.intervalSeconds >= 30 && row.health.sync.intervalSeconds <= 60);
    assert.ok(Date.now() - new Date(row.health.sync.lastSuccessAt).getTime() < 30000); assert.ok(row.health.sync.nextAttemptAt);
    assert.equal(row.health.state, 'HEALTHY'); assert.equal(row.lastSyncFound, 1);
    assert.equal(dash.webhooksEnabled, false); assert.ok(dash.pollSeconds >= 30 && dash.pollSeconds <= 60);
    assert.ok(!row.health.alerts.some((a: any) => /webhook/i.test(a.message)), 'polling never talks about webhooks');
    await db.$executeRaw`UPDATE "BankConnection" SET "lastSyncAt"=NOW()-INTERVAL '20 minutes' WHERE "id"=${c.id}`;
    dash = (await bi('sa', 'GET', '/connections')).json; row = dash.data.find((x: any) => x.id === c.id);
    assert.ok(row.health.alerts.some((a: any) => a.code === 'POLL_STALE' && a.level === 'ERROR')); assert.equal(row.health.state, 'DEGRADED');
    const text = JSON.stringify(dash);
    for (const secret of [world[SANDBOX].token, world[LIVE].token, 'apiTokenEnc":"v1', 'webhookSecretEnc":"v1']) assert.ok(!text.includes(secret), 'no secret leaves the server');
    assert.equal(row.hasApiToken, true); assert.equal(row.hasSecret, false);
  });

  await test('A balance is stored only when the bank reports one (accumulated > 0); a 0 is "not reported", never a guessed balance', async () => {
    const c = await mkConn('SANDBOX');
    tx(c, { ref: 'BAL-NONE', accumulated: 0 }); tx(c, { ref: 'BAL-SOME', accumulated: 7654321, minutesAgo: 0 });
    await poll(c);
    const l = await lines(c.id);
    assert.equal(l.find((x: any) => x.reference === 'BAL-NONE').balanceAfter, null);
    assert.equal(String(l.find((x: any) => x.reference === 'BAL-SOME').balanceAfter), '7654321');
    const flow = (await bi('sa', 'GET', '/flow/summary?sandbox=1')).json;
    assert.ok(flow, 'the flow view answers for a polling connection');
  });

  // ------------------------------------------------------------------ 7. RBAC, privacy, audit
  await test('RBAC and privacy: IT/EMPLOYEE are refused; the accountant is refused everything (bank feeds are the SUPER_ADMIN\u2019s, 06/11/2026) while the SUPER_ADMIN reads and syncs; another organisation sees and syncs nothing; private (HELD) lines stay hidden; the audit trail has no token', async () => {
    const c = await mkConn('SANDBOX', { scope: 'HELD' });
    tx(c, { ref: 'PRIVATE-1', amount: 777000 });
    for (const who of ['it', 'emp']) { assert.equal((await bi(who, 'GET', '/connections')).status, 403); assert.equal((await bi(who, 'POST', `/connections/${c.id}/sync`)).status, 403); }
    assert.equal((await bi('acct', 'POST', '/connections', { accountId: randomUUID(), provider: 'SEPAY', environment: 'SANDBOX', providerAccountLast4: '1234' })).status, 403);
    assert.equal((await bi('acct', 'POST', `/connections/${c.id}/activate`, { version: 1 })).status, 403);
    for (const [m, p] of [['GET', '/connections'], ['POST', `/connections/${c.id}/sync`], ['GET', '/flow/summary?sandbox=1']] as const) {
      const r = await bi('acct', m, p); assert.equal(r.status, 403, `acct ${m} ${p}`); assert.equal(r.json.code, 'OWNER_ONLY');
    }
    const now = await bi('sa', 'POST', `/connections/${c.id}/sync`);
    assert.equal(now.status, 200, now.text); assert.equal(now.json.found, 1);
    assert.equal((await bi('saB', 'POST', `/connections/${c.id}/sync`)).status, 404, 'another organisation cannot trigger it');
    assert.deepEqual((await bi('saB', 'GET', '/connections')).json.data, []);
    const hidden = (await bi('sa', 'GET', '/flow/summary?sandbox=1')).json;
    assert.ok(!JSON.stringify(hidden).includes('PRIVATE-1') && !JSON.stringify(hidden).includes('777000'), 'a HELD line stays invisible (provider sharing scope, whatever the role)');
    const audits = await db.auditLog.findMany({ where: { organizationId: org.id, resourceId: c.id } });
    const meta = (a: any) => (typeof a.metadata === 'string' ? JSON.parse(a.metadata) : a.metadata);
    assert.ok(audits.some((a: any) => a.action === 'BANK_CONNECTION_ACTIVATE' && meta(a).ingestMode === 'POLLING' && meta(a).hasApiToken === true));
    assert.ok(!JSON.stringify(audits).includes(world[SANDBOX].token), 'the token is never written to the audit log');
  });

  // ------------------------------------------------------------------ 5. Test and Live apart
  await test('Test and Live stay apart: each connection only ever talks to its own host with its own token; a Test token is refused for Live; Live lines are REAL and verified by construction; a simulated marker on a Live line is excluded; Test lines never reach real totals', async () => {
    process.env.BANK_LIVE_ENABLED = 'true';
    try {
      const a = await acc('sa', 'POST', '/accounts', { name: 'Poll live refuse', bankName: 'ACB', accountLast4: '0777', confirmDistinct: true });
      world[LIVE].accounts.push({ id: randomUUID(), number: '771100000777', bank: 'ACB', active: '1' });
      const refused = await bi('sa', 'POST', '/connections', { accountId: a.json.data.id, provider: 'SEPAY', environment: 'LIVE', providerAccountLast4: '0777' });
      const bad = await bi('sa', 'POST', `/connections/${refused.json.id}/activate`, { version: 1, ownerConfirmed: true, ownerGrantEvidence: 'Chủ tài khoản đã tự cấp quyền (kiểm thử)', apiToken: world[SANDBOX].token });
      assert.equal(bad.status, 422); assert.equal(bad.json.code, 'ACCOUNT_NOT_VERIFIED', 'a Test token does not work against the live host');
      await revoke(refused.json.id);
      const live = await mkConn('LIVE');
      tx(live, { ref: 'REAL-BANK-REF-1', amount: 250000 }); tx(live, { ref: 'SB-SIMULATED-ON-LIVE', amount: 1 });
      const r = await poll(live);
      assert.equal(r.status, 'OK');
      const l = await lines(live.id);
      const real = l.find((x: any) => x.reference === 'REAL-BANK-REF-1'), sim = l.find((x: any) => x.reference === 'SB-SIMULATED-ON-LIVE');
      assert.equal(real.scope, 'REAL'); assert.equal(real.verification, 'VERIFIED'); assert.equal(real.isSandbox, false);
      assert.equal(sim.verification, 'TEST_EXCLUDED', 'the documented simulation marker excludes it'); assert.equal(sim.isSandbox, true);
      for (const q of requests.filter((x) => x.path === '/v2/transactions' && x.qs.get('bank_account_id') === live.pa.id)) { assert.equal(q.host, LIVE); assert.equal(q.auth, `Bearer ${world[LIVE].token}`); }
      for (const q of requests.filter((x) => x.host === SANDBOX)) assert.notEqual(q.auth, `Bearer ${world[LIVE].token}`, 'the live token never goes to the test host');
      assert.deepEqual(await ledger(), baseline);
      await revoke(live.id);
    } finally { delete process.env.BANK_LIVE_ENABLED; }
  });

  await test('The scheduler: the interval is clamped to 30-60 s; it only starts the work that is due; and the old webhook code still exists but answers nothing until an operator turns it on', async () => {
    for (const [env, expected] of [[undefined, 45], ['5', 30], ['600', 60], ['40', 40], ['abc', 45]] as const) { if (env === undefined) delete process.env.BANK_POLL_SECONDS; else process.env.BANK_POLL_SECONDS = env; assert.equal(poller.pollSeconds(), expected, String(env)); }
    delete process.env.BANK_POLL_SECONDS;
    const stop = poller.startBankPoller(db); stop(); // starts and stops without leaking a timer
    const bank = require('../src/services/bank/ingest');
    assert.equal(typeof bank.receiveWebhook, 'function', 'the webhook code is kept as a fallback');
    // even if someone enables the endpoint, a polling connection refuses webhooks
    process.env.BANK_WEBHOOKS_ENABLED = 'true';
    try {
      const c = await mkConn('SANDBOX');
      const r = await bank.receiveWebhook(db, c.id, Buffer.from('{}'), {});
      assert.equal(r.status, 404, 'a polling connection has no webhook secret at all');
    } finally { delete process.env.BANK_WEBHOOKS_ENABLED; }
  });

  await test('Money safety over the whole run: nothing in this suite created a ledger entry, a movement or a settlement', async () => {
    assert.deepEqual(await ledger(), baseline);
    for (const r of requests) assert.equal(r.method, 'GET');
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (bank POLLING, FAKE provider, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
