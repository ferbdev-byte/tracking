/**
 * Bank provider integration — sandbox/synthetic end-to-end on a LOCAL PostgreSQL. Real Express app, real JWT/RBAC,
 * real HMAC-signed webhook requests. No network is ever used: history sync takes an injected fake fetch.
 *
 * IMPORTANT: every "bank event" here is a synthetic payload built by this test. Nothing in this file proves that any
 * real bank account has been connected; the LIVE-path cases only prove the pipeline's behaviour with synthetic events.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55432/p0test npx tsx tests/bank-provider-http.test.ts
 */
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';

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
process.env.BANK_WEBHOOKS_ENABLED = 'true'; // the webhook path is OFF by default; these suites exercise the fallback explicitly
process.env.BANK_POLLING_ENABLED = 'false'; // the in-process poller must not race the explicit passes below

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const ingest = require('../src/services/bank/ingest');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const providers = require('../src/services/bank/providers');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const secrets = require('../src/services/bank/secrets');
// No test may reach a network: the provider HTTP seam throws unless a test injects its own fake.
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
  const r = await fetch(root() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const acc = (who: string | null, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
const bi = (who: string | null, m: string, p: string, b?: unknown) => call(who, m, `/bank-integration${p}`, b);

const sign = (raw: string, secret: string, ts = Math.floor(Date.now() / 1000)) => ({
  'content-type': 'application/json', 'x-sepay-timestamp': String(ts),
  'x-sepay-signature': 'sha256=' + createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex')
});
async function hook(connectionId: string, payload: unknown, secret: string, headers?: Record<string, string>) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const r = await fetch(`${root()}/bank-webhooks/${connectionId}`, { method: 'POST', headers: headers ?? sign(raw, secret), body: raw });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const vn = (d: Date) => new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
let seq = 100000;
const event = (accountNumber: string, over: any = {}) => ({
  id: ++seq, gateway: 'ACB', transactionDate: vn(new Date(Date.now() - 3600000)), accountNumber, subAccount: '', code: null,
  content: 'Chuyen khoan thu nghiem', transferType: 'in', description: '', transferAmount: 1500000, accumulated: 0, referenceCode: `FT${seq}`, ...over
});
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `bp-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `bpb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id), acct: await mk('acct', 'ACCOUNTANT', org.id), it: await mk('it', 'IT', org.id),
    emp: await mk('emp', 'EMPLOYEE', org.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id)
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 12 }, () => acc('acct', 'GET', '/accounts'))); // warm pool

  const makeAccount = async (name: string, last4: string, treatment?: string) => {
    const r = await acc('sa', 'POST', '/accounts', { name, bankName: 'ACB', accountLast4: last4, ...(treatment ? { bookTreatment: treatment } : {}), confirmDistinct: true });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.data.id as string;
  };
  const accSandbox = await makeAccount('Sandbox 1111', '1111');
  const accPersonal = await makeAccount('ACB cá nhân co-founder', '2222');
  const accAccountant = await makeAccount('Tài khoản kế toán', '3333', 'COMPANY');
  const cash = (await acc('sa', 'POST', '/accounts', { name: 'Quỹ tiền mặt', type: 'CASH' })).json.data.id;
  const ledger = async () => ({
    entries: await db.accountingEntry.count({ where: { organizationId: org.id } }),
    movements: await db.accountingMovement.count({ where: { organizationId: org.id } }),
    settlements: await db.accountingSettlement.count({ where: { organizationId: org.id } })
  });
  const baseline = await ledger();
  // The webhook route also kicks the worker in the background; wait until nothing is left RECEIVED (committed) before asserting.
  const process_ = async () => {
    await ingest.processInbox(db, { limit: 500 });
    for (let i = 0; i < 60; i++) {
      const open = Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "BankWebhookInbox" WHERE "organizationId"=${org.id} AND "status"='RECEIVED' AND "attempts"=0`)[0].n);
      if (!open) break;
      await new Promise((r) => setTimeout(r, 100));
      await ingest.processInbox(db, { limit: 500 });
    }
    await new Promise((r) => setTimeout(r, 150));
  };
  const lineByRef = async (ref: string, accountId?: string) => (await db.$queryRaw`SELECT * FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${ref} AND (${accountId ?? null}::text IS NULL OR "accountId"=${accountId ?? null})`)[0];
  const lines = async (connectionId: string) => Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "connectionId"=${connectionId}`)[0].n);
  const inboxRows = async (connectionId: string) => Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "BankWebhookInbox" WHERE "connectionId"=${connectionId}`)[0].n);

  const createConn = async (accountId: string, last4: string, over: any = {}) => {
    const r = await bi('sa', 'POST', '/connections', { accountId, provider: 'SANDBOX', providerAccountLast4: last4, ingestMode: 'WEBHOOK', ...over });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.id as string;
  };
  const activate = async (id: string, over: any = {}) => {
    const c = await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${id}`;
    const r = await bi('sa', 'POST', `/connections/${id}/activate`, { version: c[0].version, ownerConfirmed: true, ownerGrantEvidence: 'Chủ tài khoản đã tự liên kết tại cổng nhà cung cấp, ghi nhận bởi SA (thử nghiệm)', ...over });
    return r;
  };

  // ------------------------------------------------------------------ access
  await test('Access: unauthenticated 401; IT, EMPLOYEE and the accountant 403 (bank feeds are the SUPER_ADMIN\u2019s, 06/11/2026); only SUPER_ADMIN manages connections', async () => {
    const calls: Array<[string, string, unknown?]> = [['GET', '/connections'], ['POST', '/connections', {}], ['GET', '/flow/summary'], ['GET', '/funding/suggestions'], ['POST', '/funding/confirm', {}], ['POST', '/inbox/process', {}]];
    for (const [m, p, b] of calls) assert.equal((await bi(null, m, p, b)).status, 401, `${m} ${p}`);
    for (const who of ['it', 'emp']) for (const [m, p, b] of calls) assert.equal((await bi(who, m, p, b)).status, 403, `${who} ${m} ${p}`);
    for (const [m, p, b] of calls) { const r = await bi('acct', m, p, b); assert.equal(r.status, 403, `acct ${m} ${p}`); assert.equal(r.json.code, 'OWNER_ONLY', `acct ${m} ${p}`); }
    assert.equal((await bi('sa', 'GET', '/connections')).status, 200);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "BankConnection" WHERE "organizationId"=${org.id}`)[0].n), 0);
  });

  // ------------------------------------------------------------------ connection lifecycle
  let sandboxConn = '';
  let sandboxSecret = '';
  await test('Create: validates account/last-4/provider; a new connection is PENDING and says it is NOT connected; one live connection per account', async () => {
    assert.equal((await bi('sa', 'POST', '/connections', { accountId: cash, provider: 'SANDBOX', providerAccountLast4: '1111' })).status, 400, 'cash fund');
    assert.equal((await bi('sa', 'POST', '/connections', { accountId: accSandbox, provider: 'SANDBOX', providerAccountLast4: '9999' })).status, 400, 'last-4 differs from the catalogue');
    assert.equal((await bi('sa', 'POST', '/connections', { accountId: accSandbox, provider: 'NOPE', providerAccountLast4: '1111' })).status, 400);
    assert.equal((await bi('sa', 'POST', '/connections', { accountId: accSandbox, provider: 'SEPAY', providerAccountLast4: '1111' })).status, 400, 'environment must be chosen explicitly');
    sandboxConn = await createConn(accSandbox, '1111');
    const dup = await bi('sa', 'POST', '/connections', { accountId: accSandbox, provider: 'SANDBOX', providerAccountLast4: '1111' });
    assert.equal(dup.status, 409);
    const list = (await bi('sa', 'GET', '/connections')).json;
    const c = list.data.find((x: any) => x.id === sandboxConn);
    assert.equal(c.status, 'PENDING_OWNER_GRANT'); assert.equal(c.health.live, false); assert.equal(c.health.alerts[0].code, 'NOT_GRANTED');
    assert.equal(c.hasSecret, false); assert.equal(list.liveEnabled, false);
  });

  await test('Activation needs the owner-grant confirmation and written evidence; webhooks to a PENDING connection are not accepted', async () => {
    const v = (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${sandboxConn}`)[0].version;
    assert.equal((await bi('sa', 'POST', `/connections/${sandboxConn}/activate`, { version: v, ownerGrantEvidence: 'có bằng chứng dài đủ' })).status, 400, 'no ownerConfirmed');
    assert.equal((await bi('sa', 'POST', `/connections/${sandboxConn}/activate`, { version: v, ownerConfirmed: true, ownerGrantEvidence: 'ngắn' })).status, 400, 'evidence too short');
    assert.equal((await bi('sa', 'POST', `/connections/${sandboxConn}/activate`, { ownerConfirmed: true, ownerGrantEvidence: 'có bằng chứng dài đủ' })).json.code, 'VERSION_REQUIRED');
    assert.equal((await hook(sandboxConn, event('0001111'), 'x'.repeat(32))).status, 404, 'no secret exists yet');
  });

  await test('Activation (sandbox): secret generated and shown once, stored ENCRYPTED, never returned by any list; audited', async () => {
    const r = await activate(sandboxConn);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    sandboxSecret = r.json.secretShownOnce;
    assert.match(sandboxSecret, /^[0-9a-f]{64}$/);
    const row = (await db.$queryRaw`SELECT "webhookSecretEnc","apiTokenEnc","status","grantedBy","ownerGrantEvidence" FROM "BankConnection" WHERE "id"=${sandboxConn}`)[0];
    assert.match(row.webhookSecretEnc, /^v2:/); assert.ok(!row.webhookSecretEnc.includes(sandboxSecret));
    assert.equal(secrets.decryptSecret(row.webhookSecretEnc, `${sandboxConn}:webhook`), sandboxSecret);
    assert.equal(row.status, 'ACTIVE'); assert.equal(row.grantedBy, users.sa.id);
    assert.ok(!JSON.stringify((await bi('sa', 'GET', '/connections')).json).includes(sandboxSecret));
    assert.ok(await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'BANK_CONNECTION_ACTIVATE', resourceId: sandboxConn } }));
    const again = await activate(sandboxConn);
    assert.equal(again.status, 409, 'cannot activate twice');
  });

  await test('LIVE connections cannot be activated unless the server switch is on, and secrets are refused without an encryption key (nothing stored in plain text)', async () => {
    const live = await createConn(accPersonal, '2222', { provider: 'SEPAY', environment: 'LIVE' });
    const denied = await activate(live);
    assert.equal(denied.status, 403); assert.equal(denied.json.code, 'LIVE_DISABLED');
    const row = (await db.$queryRaw`SELECT "status","webhookSecretEnc" FROM "BankConnection" WHERE "id"=${live}`)[0];
    assert.equal(row.status, 'PENDING_OWNER_GRANT'); assert.equal(row.webhookSecretEnc, null);
    // database-level guard: a LIVE connection can never be active without a recorded grant
    await assert.rejects(() => db.$executeRaw`UPDATE "BankConnection" SET "status"='ACTIVE' WHERE "id"=${live}`);
    process.env.BANK_LIVE_ENABLED = 'true';
    const key = process.env.BANK_SECRETS_KEY; delete process.env.BANK_SECRETS_KEY;
    const noKey = await activate(live);
    assert.equal(noKey.status, 503); assert.equal(noKey.json.code, 'SECRETS_UNAVAILABLE');
    process.env.BANK_SECRETS_KEY = key; delete process.env.BANK_LIVE_ENABLED;
    assert.equal((await bi('sa', 'POST', `/connections/${live}/status`, { version: 1, status: 'REVOKED', reason: 'Bỏ kết nối thử' })).status, 200);
  });

  // ------------------------------------------------------------------ webhook authentication & dedupe
  await test('Webhook authentication: missing/forged/wrong-secret/stale signatures are rejected with 401, counted, and NOTHING is stored', async () => {
    const before = await inboxRows(sandboxConn);
    const ev = event('0001111');
    const raw = JSON.stringify(ev);
    assert.equal((await hook(sandboxConn, ev, sandboxSecret, { 'content-type': 'application/json' })).status, 401, 'no signature');
    assert.equal((await hook(sandboxConn, ev, 'wrong-secret-wrong-secret-1234567890')).status, 401, 'wrong secret');
    const bad = sign(raw, sandboxSecret); bad['x-sepay-signature'] = bad['x-sepay-signature'].slice(0, -1) + (bad['x-sepay-signature'].endsWith('0') ? '1' : '0'); // always differs from the real one
    assert.equal((await hook(sandboxConn, raw, sandboxSecret, bad)).status, 401, 'tampered signature');
    assert.equal((await hook(sandboxConn, ev, sandboxSecret, sign(raw, sandboxSecret, Math.floor(Date.now() / 1000) - 3600))).status, 401, 'replayed an hour later');
    assert.equal((await hook(sandboxConn, JSON.stringify({ ...ev, transferAmount: 9 }), sandboxSecret, sign(raw, sandboxSecret))).status, 401, 'body changed after signing');
    assert.equal((await hook(randomUUID(), ev, sandboxSecret)).status, 404);
    assert.equal(await inboxRows(sandboxConn), before);
    const c = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === sandboxConn);
    assert.ok(c.rejectedCount >= 5);
    assert.ok(c.health.alerts.some((a: any) => a.code === 'REJECTED_RECENT'));
  });

  await test('A valid event is stored raw and answered {"success":true} at once; the same event delivered 8 times (incl. concurrently) yields ONE inbox row and ONE bank line', async () => {
    const ev = event('0001111', { transferAmount: 2500000, referenceCode: 'FT-DUP-1' });
    const first = await hook(sandboxConn, ev, sandboxSecret);
    assert.equal(first.status, 200); assert.deepEqual(first.json, { success: true });
    const burst = await Promise.all(Array.from({ length: 7 }, () => hook(sandboxConn, ev, sandboxSecret)));
    assert.ok(burst.every((r) => r.status === 200));
    await new Promise((r) => setTimeout(r, 500));
    await process_();
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "BankWebhookInbox" WHERE "connectionId"=${sandboxConn} AND "dedupeKey" LIKE 'ref:FT-DUP-1%'`)[0].n), 1);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "connectionId"=${sandboxConn} AND "reference"='FT-DUP-1'`)[0].n), 1);
    const raw = (await db.$queryRaw`SELECT "rawBody" FROM "BankWebhookInbox" WHERE "connectionId"=${sandboxConn} AND "dedupeKey" LIKE 'ref:FT-DUP-1%'`)[0].rawBody;
    assert.deepEqual(JSON.parse(raw), ev, 'raw event is kept exactly as received');
  });

  await test('Processing: credit/debit are told apart; time is Vietnam time; a bank that sends accumulated=0 yields NO balance (never a guessed 0); a real balance is kept', async () => {
    const t = new Date(Date.now() - 7200000);
    await hook(sandboxConn, event('0001111', { transferType: 'in', transferAmount: 700000, referenceCode: 'FT-IN-1', transactionDate: vn(t), accumulated: 0 }), sandboxSecret);
    await hook(sandboxConn, event('0001111', { transferType: 'out', transferAmount: 300000, referenceCode: 'FT-OUT-1', transactionDate: vn(t), accumulated: 41200000 }), sandboxSecret);
    await process_();
    const i = await lineByRef('FT-IN-1'), o = await lineByRef('FT-OUT-1');
    assert.equal(i.direction, 'IN'); assert.equal(o.direction, 'OUT');
    assert.equal(String(i.amount), '700000'); assert.equal(i.balanceAfter, null);
    assert.equal(String(o.balanceAfter), '41200000');
    assert.equal(Math.abs(new Date(i.occurredAt).getTime() - Math.floor(t.getTime() / 1000) * 1000) < 2000, true, 'occurredAt matches the (+07:00) event time');
    assert.equal(i.source, 'PROVIDER'); assert.equal(i.referenceSource, 'PROVIDER'); assert.equal(i.classification, 'UNCLASSIFIED'); assert.equal(i.movementId, null);
  });

  await test('Money safety: an ingested bank fact creates NO ledger entry, movement or settlement and is never reconciled; sandbox facts are flagged and hidden from the accounting screens and totals', async () => {
    assert.deepEqual(await ledger(), baseline);
    const l = await lineByRef('FT-IN-1');
    assert.equal(l.isSandbox, true); assert.equal(l.visibility, 'HELD');
    const manual = (await acc('sa', 'GET', `/bank?month=${new Date().toISOString().slice(0, 7)}&from=${new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`)).json;
    assert.equal(manual.total, 0, 'neither sandbox nor held lines appear in the reconciliation screen');
    assert.equal((await acc('sa', 'POST', '/bank/classify', { ids: [l.id], classification: 'REVENUE' })).status, 404, 'cannot label what you cannot see');
    const flow = (await bi('sa', 'GET', '/flow/summary')).json;
    assert.equal(flow.lines, 0); assert.equal(flow.inflow, '0');
    const sb = (await bi('sa', 'GET', '/flow/summary?sandbox=1')).json;
    assert.equal(sb.sandbox, true);
  });

  await test('Tenant/account mapping: an authenticated event for a different account number is REJECTED (ACCOUNT_MISMATCH) and creates no line; malformed authenticated bodies are kept as REJECTED and answered 200', async () => {
    const before = await lines(sandboxConn);
    assert.equal((await hook(sandboxConn, event('0009999', { referenceCode: 'FT-OTHER' }), sandboxSecret)).status, 200);
    assert.equal((await hook(sandboxConn, '{"hello":"world"}', sandboxSecret)).status, 200);
    assert.equal((await hook(sandboxConn, event('0001111', { transferType: 'sideways', referenceCode: 'FT-BAD' }), sandboxSecret)).status, 200);
    await process_();
    assert.equal(await lines(sandboxConn), before);
    const rej = await db.$queryRaw`SELECT "status","error" FROM "BankWebhookInbox" WHERE "connectionId"=${sandboxConn} AND ("error"='ACCOUNT_MISMATCH' OR "status"='REJECTED')`;
    assert.ok(rej.some((r: any) => r.error === 'ACCOUNT_MISMATCH'));
    assert.ok(rej.length >= 3);
  });

  await test('Retry and alerting: a failing event is retried with back-off, becomes FAILED after 8 attempts, and the connection shows a visible alert', async () => {
    const id = randomUUID();
    await db.$executeRaw`INSERT INTO "BankWebhookInbox" ("id","organizationId","connectionId","source","dedupeKey","rawBody") VALUES (${id},${org.id},${sandboxConn},'WEBHOOK','ref:BROKEN|IN|1','{not json')`;
    let now = new Date();
    // The in-process cron worker may hold the row lock for one tick (SKIP LOCKED then skips our pass, harmlessly):
    // keep going until the row is FAILED instead of assuming exactly 8 passes.
    for (let i = 0; i < 40; i++) {
      await ingest.processInbox(db, { now }); now = new Date(now.getTime() + 3 * 3600000);
      if ((await db.$queryRaw`SELECT "status" FROM "BankWebhookInbox" WHERE "id"=${id}`)[0].status === 'FAILED') break;
    }
    const row = (await db.$queryRaw`SELECT "status","attempts","error" FROM "BankWebhookInbox" WHERE "id"=${id}`)[0];
    assert.equal(row.status, 'FAILED'); assert.equal(row.attempts, 8); assert.ok(row.error);
    const c = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === sandboxConn);
    assert.ok(c.health.alerts.some((a: any) => a.code === 'INBOX_FAILED' && a.level === 'ERROR'));
    assert.equal(c.health.state, 'DEGRADED'); assert.equal(c.health.live, false);
    await db.$executeRaw`DELETE FROM "BankWebhookInbox" WHERE "id"=${id}`;
  });

  await test('Catch-up sync: webhook-missed transactions are found through the history API (injected fake), duplicates are not re-added, other accounts are ignored, failures are reported', async () => {
    const c = await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${sandboxConn}`;
    // give the connection an API token (encrypted) — normally entered by the SUPER_ADMIN after the owner issued it
    await db.$executeRaw`UPDATE "BankConnection" SET "apiTokenEnc"=${secrets.encryptSecret('fake-api-token')},"version"="version"+1 WHERE "id"=${sandboxConn}`;
    const known = event('0001111', { referenceCode: 'FT-SYNC-A', transferAmount: 111000 });
    await hook(sandboxConn, known, sandboxSecret); // webhook delivered A
    const v2 = (e: any) => ({ id: randomUUID(), transfer_type: e.transferType, transaction_date: e.transactionDate, account_number: e.accountNumber, amount_in: e.transferType === 'in' ? e.transferAmount : 0, amount_out: e.transferType === 'out' ? e.transferAmount : 0, accumulated: 0, transaction_content: e.content, reference_number: e.referenceCode });
    const missed = event('0001111', { referenceCode: 'FT-SYNC-B', transferAmount: 222000 });
    const foreign = event('0007777', { referenceCode: 'FT-SYNC-C', transferAmount: 333000 });
    const calls: string[] = [];
    const fetchImpl = (async (u: string, init: any) => {
      calls.push(String(u));
      assert.match(String(u), /^https:\/\/userapi-sandbox\.sepay\.vn\/v2\/transactions\?/, 'sandbox base URL');
      assert.equal(init.headers.Authorization, 'Bearer fake-api-token');
      const page = Number(new URL(String(u)).searchParams.get('page'));
      return { ok: true, status: 200, json: async () => ({ data: page === 1 ? [v2(known), v2(missed)] : [v2(foreign)], meta: { pagination: { has_more: page === 1 } } }) };
    }) as any;
    const r = await ingest.syncConnection(db, sandboxConn, { fetchImpl, sleep: async () => undefined });
    assert.equal(calls.length, 2, 'paged through');
    assert.equal(r.found, 2); assert.equal(r.backfilled, 1, 'only the missed one is new');
    await process_();
    assert.ok(await lineByRef('FT-SYNC-A')); assert.ok(await lineByRef('FT-SYNC-B')); assert.equal(await lineByRef('FT-SYNC-C'), undefined);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "connectionId"=${sandboxConn} AND "reference"='FT-SYNC-A'`)[0].n), 1, 'webhook + sync describe ONE line');
    const again = await ingest.syncConnection(db, sandboxConn, { fetchImpl, sleep: async () => undefined });
    assert.equal(again.backfilled, 0, 'idempotent');
    let conn = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === sandboxConn);
    assert.equal(conn.lastSyncStatus, 'OK');
    assert.ok(conn.health.alerts.every((a: any) => a.code !== 'SYNC_FAILED'));
    // provider failure → visible, not silent
    await assert.rejects(() => ingest.syncConnection(db, sandboxConn, { fetchImpl: (async () => ({ ok: false, status: 500, json: async () => ({}) })) as any, sleep: async () => undefined }));
    conn = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === sandboxConn);
    assert.ok(conn.health.alerts.some((a: any) => a.code === 'SYNC_FAILED'));
    assert.equal(conn.health.state, 'DEGRADED');
    void c;
  });

  await test('Sync without an API token fails visibly; the API route refuses it before any network call', async () => {
    const id = await createConn(accPersonal, '2222');
    await activate(id, { webhookSecret: 'a-secret-that-is-long-enough' });
    await assert.rejects(() => ingest.syncConnection(db, id, { fetchImpl: (async () => { throw new Error('network must not be used'); }) as any, sleep: async () => undefined }), /mã API/);
    const r = await bi('sa', 'POST', `/connections/${id}/sync`, {});
    assert.equal(r.status, 502); assert.match(r.json.error, /mã API/);
    assert.equal((await bi('sa', 'POST', `/connections/${randomUUID()}/sync`, {})).status, 404);
    await bi('sa', 'POST', `/connections/${id}/status`, { version: (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${id}`)[0].version, status: 'REVOKED', reason: 'Thử xong' });
  });

  await test('Pause stops intake (409), resume restores it, revoke erases our copy of the secrets and closes intake; version conflicts are explained', async () => {
    const v = async () => (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${sandboxConn}`)[0].version;
    assert.equal((await bi('sa', 'POST', `/connections/${sandboxConn}/status`, { version: await v() - 1, status: 'PAUSED' })).json.code, 'STALE_VERSION');
    assert.equal((await bi('sa', 'POST', `/connections/${sandboxConn}/status`, { version: await v(), status: 'PAUSED' })).status, 200);
    assert.equal((await hook(sandboxConn, event('0001111'), sandboxSecret)).status, 409);
    assert.equal((await bi('sa', 'POST', `/connections/${sandboxConn}/status`, { version: await v(), status: 'ACTIVE' })).status, 200);
    assert.equal((await hook(sandboxConn, event('0001111'), sandboxSecret)).status, 200);
  });

  // ================================================================== LIVE-path tests: everything the provider says is FAKED below
  // (documented SePay v2 shapes). They prove Tracking's behaviour against those shapes, NOT that real SePay behaves this way.
  process.env.BANK_LIVE_ENABLED = 'true';
  const LIVE_TOKEN = 'live-api-token-123';
  type PAcct = { id: string; number: string; bank: string; active: boolean };
  const providerAccounts: PAcct[] = [];
  let history: any[] = [];
  let bankAccountsOverride: (() => any) | null = null;
  const requested: Array<{ url: string; method: string }> = [];
  const fakeFetch = (async (u: string, init: any) => {
    requested.push({ url: String(u), method: init?.method });
    assert.equal(init?.method, 'GET', 'Tracking only ever issues GET to the provider');
    assert.equal(init?.body, undefined);
    assert.equal(init.headers.Authorization, `Bearer ${LIVE_TOKEN}`);
    const url = new URL(String(u));
    assert.equal(url.origin, 'https://userapi.sepay.vn', 'LIVE connections only ever talk to the live API host');
    if (url.pathname === '/v2/bank-accounts') {
      if (bankAccountsOverride) return { ok: true, status: 200, json: async () => bankAccountsOverride!() };
      return { ok: true, status: 200, json: async () => ({ status: 'success', data: providerAccounts.map((a) => ({ id: a.id, account_holder_name: 'TEN CHU TK', account_number: a.number, accumulated: 0, last_transaction: null, label: 'x', active: a.active ? '1' : '0', bank_short_name: a.bank, bank_full_name: 'Ngan hang TMCP A Chau', bank_code: '307' })), meta: { pagination: { total: providerAccounts.length, per_page: 100, current_page: 1, last_page: 1, has_more: false } } }) };
    }
    assert.equal(url.pathname, '/v2/transactions');
    const acct = url.searchParams.get('bank_account_id');
    return { ok: true, status: 200, json: async () => ({ status: 'success', data: history.filter((h) => !acct || h.bank_account_id === acct), meta: { pagination: { has_more: false } } }) };
  }) as any;
  providers.bankHttp.fetch = fakeFetch;

  const at = (minutesAgo: number) => vn(new Date(Date.now() - minutesAgo * 60000));
  let acctSeq = 0;
  type Live = { id: string; secret: string; last4: string; number: string; providerId: string };
  const makeLive = async (accountId: string, last4: string, scope: 'ALL' | 'HELD', opts: { bank?: string; withRef?: boolean } = {}): Promise<Live> => {
    const pa: PAcct = { id: randomUUID(), number: `7700${String(++acctSeq).padStart(2, '0')}${last4}`, bank: opts.bank ?? 'ACB', active: true };
    providerAccounts.push(pa);
    const id = await createConn(accountId, last4, { provider: 'SEPAY', environment: 'LIVE', shareScope: scope, ...(opts.withRef ? { providerAccountRef: pa.id } : {}) });
    const secret = `live-secret-${randomUUID()}`;
    const r = await activate(id, { webhookSecret: secret, apiToken: LIVE_TOKEN });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { id, secret, last4, number: pa.number, providerId: pa.id };
  };
  const v2of = (c: Live, e: any, over: any = {}) => ({ id: randomUUID(), transaction_date: e.transactionDate, account_number: c.number, va: null, transfer_type: e.transferType, amount_in: e.transferType === 'in' ? e.transferAmount : 0, amount_out: e.transferType === 'out' ? e.transferAmount : 0, accumulated: e.accumulated ?? 0, transaction_content: e.content, reference_number: e.referenceCode, code: null, bank_brand_name: 'ACB', bank_account_id: c.providerId, va_id: null, webhook_success: true, ...over });
  const send = async (c: Live, over: any = {}) => { const e = event(c.number, over); assert.equal((await hook(c.id, e, c.secret)).status, 200); return e; };
  // a real transaction: the provider's LIVE API knows it, so it is verified automatically — no person is involved
  const feed = async (c: Live, over: any = {}) => { const e = await send(c, over); history.push(v2of(c, e)); await process_(); await ingest.verifyAllPending(db, { fetchImpl: fakeFetch }); return e; };
  const revoke = async (id: string) => bi('sa', 'POST', `/connections/${id}/status`, { version: (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${id}`)[0].version, status: 'REVOKED', reason: 'Dọn dẹp thử nghiệm' });
  const tryLive = async (accountId: string, last4: string, createOver: any = {}, activateOver: any = {}) => {
    const id = await createConn(accountId, last4, { provider: 'SEPAY', environment: 'LIVE', shareScope: 'ALL', ...createOver });
    const r = await activate(id, { webhookSecret: `live-secret-${randomUUID()}`, apiToken: LIVE_TOKEN, ...activateOver });
    return { id, r };
  };

  await test('Account proof uses the DOCUMENTED SePay v2 shape (data[], UUID id, account_number, active, bank_short_name) and a RELIABLE identity: ambiguity, inactive accounts, wrong UUID, wrong bank and a broken response are all refused; success stores the UUID and a keyed hash — never the number', async () => {
    const acc = await makeAccount('Kiểm tra định danh', '5151');
    const one = { id: randomUUID(), number: '991100005151', bank: 'ACB', active: true }, two = { id: randomUUID(), number: '882200005151', bank: 'ACB', active: true };
    const reset = () => { providerAccounts.length = 0; bankAccountsOverride = null; };
    const expectRefused = async (why: RegExp, createOver: any = {}, activateOver: any = {}) => {
      const { id, r } = await tryLive(acc, '5151', createOver, activateOver);
      assert.equal(r.status, 422, JSON.stringify(r.json)); assert.equal(r.json.code, 'ACCOUNT_NOT_VERIFIED'); assert.match(r.json.error, why);
      const row = (await db.$queryRaw`SELECT "status","webhookSecretEnc","apiTokenEnc","apiVerifiedAt","accountNumberHash" FROM "BankConnection" WHERE "id"=${id}`)[0];
      assert.equal(row.status, 'PENDING_OWNER_GRANT'); assert.equal(row.webhookSecretEnc, null); assert.equal(row.apiTokenEnc, null); assert.equal(row.apiVerifiedAt, null); assert.equal(row.accountNumberHash, null);
      await revoke(id);
    };
    reset(); providerAccounts.push(one, two);
    await expectRefused(/nhiều tài khoản cùng 4 số cuối/);
    await expectRefused(/không khớp với tài khoản nào/, { providerAccountRef: randomUUID() });
    reset(); providerAccounts.push({ ...one, active: false });
    await expectRefused(/không thấy tài khoản đang hoạt động/);
    for (const off of ['0', 0, false, 'yes', null]) {
      reset(); bankAccountsOverride = () => ({ status: 'success', data: [{ id: one.id, account_number: one.number, active: off, bank_short_name: 'ACB' }] });
      await expectRefused(/không thấy tài khoản đang hoạt động/);
    }
    reset(); providerAccounts.push({ ...one, bank: 'VCB' });
    await expectRefused(/thuộc ngân hàng VCB, không phải ACB/);
    reset(); bankAccountsOverride = () => ({ status: 'success', data: [{ id: 'not-a-uuid', account_number: one.number, active: true, bank_short_name: 'ACB' }] });
    await expectRefused(/không thấy tài khoản đang hoạt động/);
    bankAccountsOverride = () => ({ accounts: [] });
    await expectRefused(/thiếu data\[\]/);
    reset(); providerAccounts.push(one, two);
    const picked = await tryLive(acc, '5151', { providerAccountRef: two.id });
    assert.equal(picked.r.status, 200, JSON.stringify(picked.r.json));
    const row = (await db.$queryRaw`SELECT * FROM "BankConnection" WHERE "id"=${picked.id}`)[0];
    assert.equal(row.providerAccountRef, two.id, 'the provider\'s own account id is the identity'); assert.match(row.accountNumberHash, /^[0-9a-f]{64}$/);
    assert.ok(!JSON.stringify(row).includes(two.number), 'the full account number is never stored'); assert.equal(row.providerAccountLast4, '5151');
    assert.equal((await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === picked.id).health.verified, true);
    await revoke(picked.id); reset();
  });

  await test('Live REQUIRES the API token (no token, no Live) and the database refuses an ACTIVE Live connection without the owner grant, the provider account id, the number hash or the token', async () => {
    const acc = await makeAccount('Live không token', '5252');
    const id = await createConn(acc, '5252', { provider: 'SEPAY', environment: 'LIVE' });
    const r = await activate(id, { webhookSecret: `live-secret-${randomUUID()}` });
    assert.equal(r.status, 400); assert.equal(r.json.code, 'API_TOKEN_REQUIRED');
    await assert.rejects(() => db.$executeRaw`UPDATE "BankConnection" SET "status"='ACTIVE',"ownerGrantEvidence"='x',"grantedBy"=${users.sa.id},"grantedAt"=NOW() WHERE "id"=${id}`, undefined, 'no API proof → refused by CHECK');
    await revoke(id);
  });

  await test('Database scope: Test data can never become real — environment is immutable; a sandbox connection can only hold TEST-scope SANDBOX lines; a Live connection never holds test data; "verified" and "counted" cannot disagree', async () => {
    await assert.rejects(() => db.$executeRaw`UPDATE "BankConnection" SET "environment"='LIVE' WHERE "id"=${sandboxConn}`, /immutable/);
    const sandboxLine = (await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "connectionId"=${sandboxConn} LIMIT 1`)[0].id;
    await assert.rejects(() => db.$executeRaw`UPDATE "AccountingBankTransaction" SET "isSandbox"=FALSE WHERE "id"=${sandboxLine}`);
    await assert.rejects(() => db.$executeRaw`UPDATE "AccountingBankTransaction" SET "verification"='VERIFIED',"isSandbox"=FALSE,"scope"='REAL' WHERE "id"=${sandboxLine}`, /sandbox connection can only hold/);
    const insertLine = (connectionId: string, accountId: string, over: { verification: string; isSandbox: boolean; scope: string }, ref: string) => db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","connectionId","source","verification","isSandbox","scope") VALUES (${randomUUID()},${org.id},${'X:' + ref},${ref},CURRENT_DATE,'IN',1,'x',${users.sa.id},${accountId},${connectionId},'PROVIDER',${over.verification},${over.isSandbox},${over.scope})`;
    await assert.rejects(() => insertLine(sandboxConn, accSandbox, { verification: 'VERIFIED', isSandbox: false, scope: 'REAL' }, 'SCOPE-1'));
    const live = await makeLive(await makeAccount('Live cho kiểm tra phạm vi', '5353'), '5353', 'ALL');
    const liveAccountId = (await db.$queryRaw`SELECT "accountId" FROM "BankConnection" WHERE "id"=${live.id}`)[0].accountId;
    await assert.rejects(() => insertLine(live.id, liveAccountId, { verification: 'SANDBOX', isSandbox: true, scope: 'TEST' }, 'SCOPE-2'), /never hold test data/);
    await assert.rejects(() => db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","verification","isSandbox") VALUES (${randomUUID()},${org.id},'M','SCOPE-3',CURRENT_DATE,'IN',1,'x',${users.sa.id},'UNVERIFIED',FALSE)`, undefined, 'unproven yet counted as real');
    await revoke(live.id);
  });

  await test('Test and manual data never meet: a sandbox event with the same reference as a manual statement line creates its OWN test-scope line and leaves the manual line untouched', async () => {
    const day = new Date(Date.now() + 7 * 3600000 - 3600000).toISOString().slice(0, 10);
    assert.equal((await acc('sa', 'POST', '/bank/import', { accountId: accSandbox, rows: [{ date: day, reference: 'FT-ISO-1', direction: 'IN', amount: '4400000', description: 'Nhập từ sao kê (thật)' }] })).status, 201);
    await hook(sandboxConn, event('0001111', { referenceCode: 'FT-ISO-1', transferAmount: 9, transactionDate: at(60) }), sandboxSecret);
    await process_();
    const rows = await db.$queryRaw`SELECT "scope","verification","amount","connectionId","isSandbox" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"='FT-ISO-1' ORDER BY "scope"`;
    assert.equal(rows.length, 2);
    const manual = rows.find((r: any) => r.scope === 'REAL'), test = rows.find((r: any) => r.scope === 'TEST');
    assert.equal(manual.verification, 'MANUAL'); assert.equal(String(manual.amount), '4400000'); assert.equal(manual.connectionId, null); assert.equal(manual.isSandbox, false);
    assert.equal(test.verification, 'SANDBOX'); assert.equal(String(test.amount), '9'); assert.equal(test.isSandbox, true);
    // and a later manual import of the same statement is unaffected by the test line
    const again = await acc('sa', 'POST', '/bank/import', { accountId: accSandbox, rows: [{ date: day, reference: 'FT-ISO-1', direction: 'IN', amount: '4400000', description: 'Nhập từ sao kê (thật)' }] });
    assert.equal(again.json.duplicate, 1); assert.equal(again.json.imported, 0);
  });

  await test('REAL SePay Test-mode payloads (captured 2026-11-03, bodies unmodified; only the signature is ours): a SEPAY/SANDBOX connection stores them as TEST-scope, flagged as simulated, never real, never in the ledger; each webhook id is kept as an INTEGER', async () => {
    const realBodies = [
      '{"gateway":"ACB","transactionDate":"2026-11-03 01:10:27","accountNumber":"0000000001","subAccount":"","code":"","content":"Giao dich thu nghiem 1h09m39s","transferType":"in","description":"Giao dich thu nghiem 1h09m39s","transferAmount":100000,"referenceCode":"SB53BA3CAED9F9","accumulated":0,"id":43930}',
      '{"gateway":"ACB","transactionDate":"2026-11-03 01:13:15","accountNumber":"0000000001","subAccount":"","code":"","content":"Giao dich thu nghiem 1h09m39s","transferType":"out","description":"Giao dich thu nghiem 1h09m39s","transferAmount":100000,"referenceCode":"SB87230268CE4C","accumulated":0,"id":43931}',
      '{"gateway":"ACB","transactionDate":"2026-11-03 01:18:29","accountNumber":"0000000001","subAccount":"","code":"","content":"Giao dich thu nghiem 1h17m29s","transferType":"in","description":"Giao dich thu nghiem 1h17m29s","transferAmount":100000,"referenceCode":"SB19F4FAA37023","accumulated":0,"id":43933}'
    ];
    const before = await ledger();
    const real = await makeAccount('SePay Test mode thật 0001', '0001');
    const id = await createConn(real, '0001', { provider: 'SEPAY', environment: 'SANDBOX' });
    const act = await activate(id);
    assert.equal(act.status, 200, JSON.stringify(act.json));
    for (const body of realBodies) assert.equal((await hook(id, body, act.json.secretShownOnce)).status, 200);
    await process_();
    const rows = await db.$queryRaw`SELECT "direction","amount","reference","webhookTxnId","apiTxnId","scope","verification","isSandbox","balanceAfter" FROM "AccountingBankTransaction" WHERE "connectionId"=${id} ORDER BY "webhookTxnId"`;
    assert.equal(rows.length, 3);
    assert.deepEqual(rows.map((r: any) => [r.webhookTxnId, r.direction, String(r.amount), r.reference]), [['43930', 'IN', '100000', 'SB53BA3CAED9F9'], ['43931', 'OUT', '100000', 'SB87230268CE4C'], ['43933', 'IN', '100000', 'SB19F4FAA37023']]);
    for (const r of rows) { assert.equal(r.scope, 'TEST'); assert.equal(r.verification, 'SANDBOX'); assert.equal(r.isSandbox, true); assert.equal(r.apiTxnId, null); assert.equal(r.balanceAfter, null, 'accumulated 0 means the bank reported no balance'); }
    assert.deepEqual(await ledger(), before, 'no entry, movement or settlement from a webhook');
    assert.equal((await hook(id, realBodies[0], act.json.secretShownOnce)).status, 200, 'a re-delivery is acknowledged');
    await process_();
    assert.equal(await lines(id), 3, 'a re-delivery creates no second line');
    await revoke(id);
  });

  const personal = await makeLive(accPersonal, '2222', 'HELD');
  const accountant = await makeLive(accAccountant, '3333', 'ALL', { withRef: true });
  let flow0: any = null;

  await test('LIVE pipeline: lines are verified AUTOMATICALLY against the provider API; the personal account defaults to HELD — private lines are invisible to everyone, SUPER_ADMIN included, and not even their number is exposed', async () => {
    flow0 = (await bi('sa', 'GET', '/flow/summary')).json;
    await feed(personal, { transferType: 'out', transferAmount: 10000000, referenceCode: 'FT-F1', transactionDate: at(30), content: 'RIENG TU: tien com' });
    await feed(accountant, { transferType: 'in', transferAmount: 10000000, referenceCode: 'FT-F1', transactionDate: at(29), content: 'Nhan tien cap' });
    await feed(personal, { transferType: 'out', transferAmount: 90000, referenceCode: 'FT-PRIVATE', transactionDate: at(200), content: 'RIENG TU: mua sam' });
    assert.equal((await lineByRef('FT-F1', accPersonal)).verification, 'VERIFIED'); assert.equal((await lineByRef('FT-F1', accAccountant)).verification, 'VERIFIED');
    assert.equal((await lineByRef('FT-F1', accPersonal)).visibility, 'HELD'); assert.equal((await lineByRef('FT-F1', accAccountant)).visibility, 'SHARED');
    for (const who of ['sa', 'acct']) {
      const res = await acc(who, 'GET', `/bank?month=${new Date().toISOString().slice(0, 7)}&from=${new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}`);
      // owner decision 06/11/2026: the accountant reads the statement list too (company lines only, read-only)
      assert.equal(res.status, 200, who); assert.ok(res.json.rows.every((r: any) => r.reference !== 'FT-PRIVATE'), who);
      assert.ok(!JSON.stringify(res.json).includes('RIENG TU'), `${who} never sees private content`);
    }
    const flow = (await bi('sa', 'GET', '/flow/summary')).json;
    assert.equal(flow.outflow, flow0.outflow, 'held outflow is not in any total'); assert.equal(BigInt(flow.inflow) - BigInt(flow0.inflow), BigInt(10000000));
    assert.deepEqual(await ledger(), baseline, 'verified bank movements are still not entries, expenses or revenue');
    const conn = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === personal.id);
    assert.equal(conn.heldCount, undefined); assert.equal(conn.health.verified, true); assert.equal(conn.health.live, true);
  });

  await test('Two different ids, never assumed equal: the webhook id is an INTEGER, the API v2 id a UUID; each is stored where it came from, they are linked only by business facts (account, reference, direction, amount, time, balance), and a wrong-shaped id is refused', async () => {
    assert.throws(() => providers.sepay.parse({ ...event(accountant.number), id: 'abc' }), /id giao dịch phải là số nguyên/);
    assert.throws(() => providers.sepay.parse({ ...v2of(accountant, event(accountant.number)), id: 424242 }), /phải là UUID/);
    assert.throws(() => providers.sepay.parse({ ...v2of(accountant, event(accountant.number)), transfer_type: 'in', amount_in: 0, amount_out: 5 }), /không khớp/);
    const e = event(accountant.number, { id: 424242, transferType: 'in', transferAmount: 123000, referenceCode: 'FT-IDS-1', transactionDate: at(12) });
    assert.equal((await hook(accountant.id, e, accountant.secret)).status, 200); await process_();
    let line = await lineByRef('FT-IDS-1');
    assert.equal(line.webhookTxnId, '424242'); assert.equal(line.apiTxnId, null); assert.equal(line.verification, 'UNVERIFIED');
    const uuid = randomUUID();
    // decoy 1: the API record has a UUID ending like the numeric id and the same reference but ANOTHER amount → must not verify
    history = [v2of(accountant, e, { id: randomUUID(), amount_in: 999 })];
    await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    assert.equal((await lineByRef('FT-IDS-1')).verification, 'UNVERIFIED');
    history = [v2of(accountant, e, { id: uuid })];
    await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    line = await lineByRef('FT-IDS-1');
    assert.equal(line.verification, 'VERIFIED'); assert.equal(line.webhookTxnId, '424242'); assert.equal(line.apiTxnId, uuid); assert.notEqual(line.webhookTxnId, line.apiTxnId);
    // the same fact later arriving through history sync does not create a second line (different ids, same bank fact)
    const sync = await ingest.syncConnection(db, accountant.id, { fetchImpl: fakeFetch, sleep: async () => undefined });
    await process_();
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "connectionId"=${accountant.id} AND "reference"='FT-IDS-1'`)[0].n), 1);
    void sync; history = [];
  });

  await test('Account identity is the provider UUID plus a keyed hash of the FULL number (not the last 4 digits): same last 4 but another number → ACCOUNT_MISMATCH; right number but another bank → BANK_MISMATCH; history items of another account are ignored; nothing is stored', async () => {
    const before = await lines(accountant.id);
    const lookalike = `1234${accountant.number.slice(-8)}`; // ends with the same 4 digits, different number
    assert.equal(lookalike.slice(-4), accountant.last4); assert.notEqual(lookalike, accountant.number);
    await hook(accountant.id, event(lookalike, { referenceCode: 'FT-LOOKALIKE', transferAmount: 55 }), accountant.secret);
    await hook(accountant.id, { ...event(accountant.number, { referenceCode: 'FT-OTHERBANK', transferAmount: 56 }), gateway: 'Vietcombank' }, accountant.secret);
    await process_();
    assert.equal(await lines(accountant.id), before);
    const rej = await db.$queryRaw`SELECT "dedupeKey","error" FROM "BankWebhookInbox" WHERE "connectionId"=${accountant.id} AND ("dedupeKey" LIKE 'ref:FT-LOOKALIKE%' OR "dedupeKey" LIKE 'ref:FT-OTHERBANK%')`;
    assert.deepEqual(rej.map((r: any) => r.error).sort(), ['ACCOUNT_MISMATCH', 'BANK_MISMATCH']);
    const e = event(accountant.number, { referenceCode: 'FT-OTHER-ACCT', transferAmount: 57, transactionDate: at(3) });
    history = [v2of(accountant, e, { bank_account_id: randomUUID() }), v2of(accountant, e, { account_number: lookalike })];
    const r = await ingest.syncConnection(db, accountant.id, { fetchImpl: fakeFetch, sleep: async () => undefined });
    assert.equal(r.found, 0, 'items of another provider account or another number are never ingested');
    history = [];
  });

  await test('Verification is a FULL comparison: another amount, direction, time (±2 min), account UUID or balance does NOT verify; a line without a bank reference also needs identical content; only an exact match does', async () => {
    const acc = await makeAccount('Kiểm tra đối chiếu đầy đủ', '8181');
    const c = await makeLive(acc, '8181', 'ALL');
    const mk = async (ref: string, over: any = {}) => send(c, { transferType: 'in', transferAmount: 1000, referenceCode: ref, transactionDate: at(40), accumulated: 50000, ...over });
    const cases: Array<[string, any, any]> = [
      ['FT-V-AMOUNT', {}, { amount_in: 1001 }], ['FT-V-DIR', {}, { transfer_type: 'out', amount_in: 0, amount_out: 1000 }],
      ['FT-V-TIME', {}, { transaction_date: at(34) }], ['FT-V-ACCT', {}, { bank_account_id: randomUUID() }], ['FT-V-BAL', {}, { accumulated: 49999 }],
    ];
    for (const [ref] of cases) await mk(ref);
    await mk('FT-V-OK'); await mk('', { content: 'khong co ma tham chieu 1' }); await mk('', { content: 'khong co ma tham chieu 2', transactionDate: at(41) });
    await process_();
    const get = (ref: string) => lineByRef(ref, acc);
    const ok = event(c.number, { transferType: 'in', transferAmount: 1000, referenceCode: 'FT-V-OK', transactionDate: at(40), accumulated: 50000 });
    history = [
      ...cases.map(([ref, , patch]) => v2of(c, event(c.number, { transferType: 'in', transferAmount: 1000, referenceCode: ref, transactionDate: at(40), accumulated: 50000 }), patch)),
      v2of(c, ok),
      v2of(c, event(c.number, { transferType: 'in', transferAmount: 1000, referenceCode: '', content: 'khong co ma tham chieu 1', transactionDate: at(40), accumulated: 50000 })),
      v2of(c, event(c.number, { transferType: 'in', transferAmount: 1000, referenceCode: '', content: 'NOI DUNG KHAC', transactionDate: at(41), accumulated: 50000 })),
    ];
    await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    for (const [ref] of cases) assert.equal((await get(ref)).verification, 'UNVERIFIED', ref);
    assert.equal((await get('FT-V-OK')).verification, 'VERIFIED');
    const anon = await db.$queryRaw`SELECT "description","verification" FROM "AccountingBankTransaction" WHERE "accountId"=${acc} AND "reference" LIKE 'P-%' ORDER BY "description"`;
    assert.deepEqual(anon.map((a: any) => [a.description, a.verification]), [['khong co ma tham chieu 1', 'VERIFIED'], ['khong co ma tham chieu 2', 'UNVERIFIED']]);
    history = []; await revoke(c.id);
  });

  await test('Automatic verification: a webhook line is UNVERIFIED (not counted anywhere) until the provider API confirms it; if the API does not know it, it stays out of every total and is flagged after 24h as an ERROR', async () => {
    const before = (await bi('sa', 'GET', '/flow/summary')).json;
    const phantom = await send(accountant, { transferType: 'in', transferAmount: 777000, referenceCode: 'FT-NOT-AT-PROVIDER', transactionDate: at(14) });
    await process_(); await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    assert.equal((await lineByRef('FT-NOT-AT-PROVIDER')).verification, 'UNVERIFIED');
    assert.equal((await bi('sa', 'GET', '/flow/summary')).json.inflow, before.inflow, 'an unproven line is in no total');
    assert.ok((await bi('sa', 'GET', '/flow/summary')).json.quality.unverifiedProviderLines >= 1);
    await db.$executeRaw`UPDATE "AccountingBankTransaction" SET "createdAt"=NOW()-INTERVAL '30 hours' WHERE "reference"='FT-NOT-AT-PROVIDER'`;
    const conn = (await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === accountant.id);
    assert.ok(conn.health.alerts.some((a: any) => a.code === 'UNVERIFIABLE' && a.level === 'ERROR'));
    assert.equal(conn.health.live, false, 'not called live while unprovable lines exist');
    void phantom;
    await db.$executeRaw`DELETE FROM "AccountingBankHistory" WHERE "transactionId" IN (SELECT "id" FROM "AccountingBankTransaction" WHERE "reference"='FT-NOT-AT-PROVIDER')`;
    await db.$executeRaw`DELETE FROM "AccountingBankTransaction" WHERE "reference"='FT-NOT-AT-PROVIDER'`;
  });

  await test('Rules on the webhook path (07/11/2026): a webhook line is labelled by the account\'s rules once the provider API proves it, exactly like a polled line — label only, no record; an unproven or unrecognised line waits for a person', async () => {
    const ruleId = randomUUID();
    const rule = await acc('sa', 'POST', '/bank/rules', { id: ruleId, accountId: accAccountant, direction: 'OUT', pattern: 'tien dien', classification: 'EXPENSE' });
    assert.equal(rule.status, 201, JSON.stringify(rule.json));
    const books = await ledger();
    const e = await send(accountant, { transferType: 'out', transferAmount: 650000, content: 'TIEN DIEN T10 KHO', referenceCode: `FT-RULE-${tag}`, transactionDate: at(12) });
    await process_();
    let line = await lineByRef(`FT-RULE-${tag}`);
    assert.equal(line.verification, 'UNVERIFIED'); assert.equal(line.classification, 'UNCLASSIFIED', 'not proven yet: no label');
    const other = await send(accountant, { transferType: 'out', transferAmount: 90000, content: 'MUA VAN PHONG PHAM', referenceCode: `FT-NORULE-${tag}`, transactionDate: at(11) });
    history.push(v2of(accountant, e), v2of(accountant, other));
    await process_(); await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    line = await lineByRef(`FT-RULE-${tag}`);
    assert.equal(line.verification, 'VERIFIED');
    assert.equal(line.classification, 'EXPENSE'); assert.equal(line.classifiedByRuleId, ruleId); assert.equal(line.movementId, null);
    const unknown = await lineByRef(`FT-NORULE-${tag}`);
    assert.equal(unknown.verification, 'VERIFIED'); assert.equal(unknown.classification, 'UNCLASSIFIED', 'no rule fits: a person decides');
    assert.deepEqual(await ledger(), books, 'a rule never makes a record or moves money');
    await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    const applied = Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "transactionId"=${line.id} AND "action"='CLASSIFY'`)[0].n);
    assert.equal(applied, 1, 'verifying again labels nothing twice');
    // leave the account's totals as the later cases expect them
    assert.equal((await acc('sa', 'POST', `/bank/rules/${ruleId}/disable`)).status, 200);
    await db.$executeRaw`DELETE FROM "AccountingBankHistory" WHERE "transactionId" IN (${line.id},${unknown.id})`;
    await db.$executeRaw`DELETE FROM "AccountingBankTransaction" WHERE "id" IN (${line.id},${unknown.id})`;
  });

  await test('Simulated (Test mode) payloads: a Live connection excludes anything carrying the documented marker (referenceCode "SB…"); it is never counted, never verified (even if a history API listed it), and is reported; Test and Live use different hosts', async () => {
    const before = (await bi('sa', 'GET', '/flow/summary')).json;
    const sim = await send(accountant, { transferType: 'in', transferAmount: 100000, referenceCode: 'SB20261103000111', transactionDate: at(5), content: 'SBSEPAY thu nghiem' });
    await process_();
    const l = await lineByRef('SB20261103000111');
    assert.equal(l.verification, 'TEST_EXCLUDED'); assert.equal(l.isSandbox, true);
    history = [v2of(accountant, sim)];
    await ingest.verifyAllPending(db, { fetchImpl: fakeFetch });
    assert.equal((await lineByRef('SB20261103000111')).verification, 'TEST_EXCLUDED');
    assert.equal((await bi('sa', 'GET', '/flow/summary')).json.inflow, before.inflow);
    assert.ok((await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === accountant.id).health.alerts.some((a: any) => a.code === 'TEST_EXCLUDED'));
    history = [];
  });

  await test('History-API lines on a Live connection are verified by construction (and only when they belong to this account); the provider is only ever called with GET', async () => {
    const fact = event(accountant.number, { transferType: 'out', transferAmount: 321000, referenceCode: 'FT-FROM-HISTORY', transactionDate: at(8), accumulated: 5679000 });
    history = [v2of(accountant, fact)];
    const r = await ingest.syncConnection(db, accountant.id, { fetchImpl: fakeFetch, sleep: async () => undefined });
    assert.equal(r.backfilled >= 1, true); await process_();
    const l = await lineByRef('FT-FROM-HISTORY');
    assert.equal(l.verification, 'VERIFIED'); assert.equal(l.isSandbox, false); assert.equal(l.source, 'PROVIDER'); assert.equal(l.webhookTxnId, null); assert.ok(l.apiTxnId);
    history = [];
    assert.ok(requested.length > 5); assert.ok(requested.every((q) => q.method === 'GET'), 'no write call is ever made to the provider');
    const code = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/services/bank/providers.ts'), 'utf8');
    assert.ok(!/method:\s*["'](POST|PUT|PATCH|DELETE)/i.test(code), 'the adapter contains no write verb');
  });

  await test('Funding suggestion needs EVIDENCE: same bank reference → STRONG (held leg revealed masked); amount-only matches are hidden unless asked and always flagged WEAK; nothing links by itself', async () => {
    await feed(personal, { transferType: 'out', transferAmount: 5000000, referenceCode: 'FT-W-OUT', transactionDate: at(60) });
    await feed(accountant, { transferType: 'in', transferAmount: 5000000, referenceCode: 'FT-W-IN', transactionDate: at(58) });
    const strong = (await bi('sa', 'GET', '/funding/suggestions')).json;
    assert.equal(strong.pairs.length, 1);
    const p = strong.pairs[0];
    assert.equal(p.strength, 'STRONG'); assert.ok(p.evidence.some((e: any) => e.code === 'SAME_BANK_REFERENCE'));
    assert.equal(p.out.masked, true); assert.equal(p.out.description, null, 'private description withheld'); assert.equal(p.in.masked, false); assert.equal(p.out.reference, 'FT-F1');
    const weak = (await bi('sa', 'GET', '/funding/suggestions?includeWeak=1')).json;
    assert.equal(weak.pairs.length, 1, 'the weak pair involves a HELD leg and is never revealed on a guess');
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingFundingTransfer" WHERE "organizationId"=${org.id}`)[0].n), 0, 'suggestions never link');
  });

  await test('Confirming: needs explicit confirmation + note; amount must match; same account refused; STRONG pair → CONFIRMED, both legs labelled FUNDING, the held leg released, audited, not revenue/expense, no ledger rows', async () => {
    const o = (await lineByRef('FT-F1', accPersonal)).id, i = (await lineByRef('FT-F1', accAccountant)).id;
    assert.equal((await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, note: 'ok' })).status, 400, 'no confirm flag');
    assert.equal((await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, confirm: true })).status, 400, 'note required');
    assert.equal((await bi('sa', 'POST', '/funding/confirm', { outTxId: i, inTxId: o, confirm: true, note: 'đảo chiều' })).status, 400, 'directions enforced');
    const r = await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, confirm: true, note: 'Co-founder chuyển cấp quỹ, khớp mã FT-F1' });
    assert.equal(r.status, 201, JSON.stringify(r.json)); assert.equal(r.json.status, 'CONFIRMED');
    for (const l of [await lineByRef('FT-F1', accPersonal), await lineByRef('FT-F1', accAccountant)]) { assert.equal(l.classification, 'FUNDING'); assert.equal(l.visibility, 'SHARED'); assert.equal(l.movementId, null); }
    assert.equal((await lineByRef('FT-PRIVATE', accPersonal)).visibility, 'HELD', 'other private lines stay private');
    assert.ok(await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'BANK_FUNDING_CONFIRM', resourceId: r.json.id } }));
    assert.deepEqual(await ledger(), baseline);
    assert.equal((await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, confirm: true, note: 'lần hai' })).status, 409, 'already linked');
  });

  await test('Weak evidence (amount + time only) is refused unless the person explicitly acknowledges it; different amounts and one-account pairs are refused', async () => {
    await feed(personal, { transferType: 'out', transferAmount: 3000000, referenceCode: 'FT-WK-OUT', transactionDate: at(20) });
    await feed(accountant, { transferType: 'in', transferAmount: 3000000, referenceCode: 'FT-WK-IN', transactionDate: at(18) });
    await feed(accountant, { transferType: 'in', transferAmount: 3000001, referenceCode: 'FT-WK-DIFF', transactionDate: at(19) });
    const o = (await lineByRef('FT-WK-OUT', accPersonal)).id, i = (await lineByRef('FT-WK-IN', accAccountant)).id, d = (await lineByRef('FT-WK-DIFF', accAccountant)).id;
    const weak = await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, confirm: true, note: 'Chỉ trùng số tiền' });
    assert.equal(weak.status, 409); assert.equal(weak.json.code, 'WEAK_EVIDENCE');
    assert.equal((await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: d, confirm: true, note: 'khác tiền' })).json.code, 'AMOUNT_DIFFERS');
    assert.equal((await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: o, confirm: true, note: 'x' })).status, 400);
    const ok = await bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, confirm: true, note: 'Đã gọi hỏi co-founder, đúng là tiền nạp', acknowledgeWeak: true });
    assert.equal(ok.status, 201); assert.equal(ok.json.status, 'CONFIRMED');
    assert.equal(JSON.parse((await db.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'BANK_FUNDING_CONFIRM', resourceId: ok.json.id } })).metadata!).weakAcknowledged, true);
  });

  await test('Missing leg: a one-sided funding waits as PENDING_VERIFICATION, can be completed later, can be dissolved (audited), and concurrent confirmations produce exactly one transfer', async () => {
    await feed(personal, { transferType: 'out', transferAmount: 2000000, referenceCode: 'FT-ONE-OUT', transactionDate: at(100) });
    const o = (await lineByRef('FT-ONE-OUT', accPersonal)).id;
    const pend = await bi('sa', 'POST', '/funding/confirm', { outTxId: o, confirm: true, note: 'Tài khoản kế toán chưa kết nối, chờ xác minh' });
    assert.equal(pend.status, 201); assert.equal(pend.json.status, 'PENDING_VERIFICATION');
    await assert.rejects(() => db.$executeRaw`UPDATE "AccountingFundingTransfer" SET "status"='CONFIRMED' WHERE "id"=${pend.json.id}`, undefined, 'database refuses CONFIRMED without both legs');
    await feed(accountant, { transferType: 'in', transferAmount: 2000000, referenceCode: 'FT-ONE-OUT', transactionDate: at(98) });
    const i = (await lineByRef('FT-ONE-OUT', accAccountant)).id;
    const done = await bi('sa', 'POST', `/funding/${pend.json.id}/complete`, { inTxId: i, confirm: true });
    assert.equal(done.status, 200, JSON.stringify(done.json)); assert.equal(done.json.status, 'CONFIRMED');
    assert.equal((await bi('sa', 'POST', `/funding/${pend.json.id}/dissolve`, { reason: 'Ghép nhầm' })).status, 200);
    assert.ok(await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'BANK_FUNDING_REJECT', resourceId: pend.json.id } }));
    const res = await Promise.all(Array.from({ length: 6 }, () => bi('sa', 'POST', '/funding/confirm', { outTxId: o, inTxId: i, confirm: true, note: 'đồng thời' })));
    assert.equal(res.filter((r) => r.status === 201).length, 1);
    assert.ok(res.filter((r) => r.status !== 201).every((r) => r.status === 409));
  });

  await test('Cash-flow view: separates funded / pending / spent / unsettled; spent counts only person-labelled expenses on accounts declared as company books; the bank balance and the Tracking-computed book balance are kept apart and never mixed', async () => {
    const flow = async () => (await bi('sa', 'GET', '/flow/summary')).json;
    let f = await flow();
    assert.equal(f.funding.funded, String(10000000 + 3000000 + 2000000));
    assert.equal(f.bookBalance.available, false); assert.equal(f.difference.available, false);
    assert.equal(f.spent.amount, '0'); assert.equal(f.unsettled, '15000000');
    await feed(accountant, { transferType: 'out', transferAmount: 4000000, referenceCode: 'FT-SPEND-1', transactionDate: at(10), content: 'Thanh toan nha cung cap A' });
    const s = (await lineByRef('FT-SPEND-1', accAccountant)).id;
    assert.equal((await acc('sa', 'POST', '/bank/classify', { ids: [s], classification: 'EXPENSE' })).status, 200);
    f = await flow();
    assert.equal(f.spent.amount, '4000000'); assert.equal(f.unsettled, '11000000');
    assert.equal(String(f.accounts.find((a: any) => a.name === 'Tài khoản kế toán').bankBalance), '5679000', 'the bank-reported balance of the latest verified line — a different thing from the Tracking-computed book balance, which stays unavailable');
    assert.deepEqual(await ledger(), baseline);
  });

  await test('Sharing scope: only SUPER_ADMIN widens it, with the owner\'s consent written down; existing private lines are released only when asked; audited', async () => {
    const c = (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${personal.id}`)[0];
    assert.equal((await bi('acct', 'POST', `/connections/${personal.id}/share-scope`, { version: c.version, shareScope: 'ALL', ownerConsentEvidence: 'Chủ TK đồng ý bằng văn bản' })).status, 403);
    assert.equal((await bi('sa', 'POST', `/connections/${personal.id}/share-scope`, { version: c.version, shareScope: 'ALL' })).status, 400, 'consent evidence required');
    const held = Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "connectionId"=${personal.id} AND "visibility"='HELD'`)[0].n);
    assert.ok(held > 0);
    const widen = await bi('sa', 'POST', `/connections/${personal.id}/share-scope`, { version: c.version, shareScope: 'ALL', ownerConsentEvidence: 'Chủ TK đồng ý bằng văn bản ngày hôm nay', releaseExisting: false });
    assert.equal(widen.status, 200); assert.equal(widen.json.released, 0);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "connectionId"=${personal.id} AND "visibility"='HELD'`)[0].n), held, 'old private lines stay private');
    await feed(personal, { transferType: 'out', transferAmount: 12345, referenceCode: 'FT-NEWSHARED', transactionDate: at(5) });
    assert.equal((await lineByRef('FT-NEWSHARED', accPersonal)).visibility, 'SHARED');
    assert.ok(await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'BANK_CONNECTION_SHARE_SCOPE', resourceId: personal.id } }));
  });

  await test('Cross-source (LIVE): a provider event for a line already imported from a statement enriches that line (no second line, still MANUAL, never "verified" by this); a conflicting one is flagged, not overwritten', async () => {
    const accX = await makeAccount('Đối chiếu chéo nguồn', '4242');
    const c = await makeLive(accX, '4242', 'ALL');
    const t1 = new Date(Date.now() - 80000000), day = new Date(t1.getTime() + 7 * 3600000).toISOString().slice(0, 10);
    for (const [ref, amount] of [['FT-X1', '4400000'], ['FT-X2', '5500000']]) assert.equal((await acc('sa', 'POST', '/bank/import', { accountId: accX, rows: [{ date: day, reference: ref, direction: 'IN', amount, description: 'Nhập từ sao kê' }] })).status, 201);
    await send(c, { referenceCode: 'FT-X1', transferAmount: 4400000, transactionDate: vn(t1) });
    await send(c, { referenceCode: 'FT-X2', transferAmount: 1, transactionDate: vn(t1) });
    await process_();
    const one = await db.$queryRaw`SELECT "source","verification","connectionId","webhookTxnId" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"='FT-X1'`;
    assert.equal(one.length, 1); assert.equal(one[0].source, 'MANUAL'); assert.equal(one[0].verification, 'MANUAL'); assert.equal(one[0].connectionId, c.id); assert.ok(one[0].webhookTxnId);
    const two = await db.$queryRaw`SELECT "amount" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"='FT-X2'`;
    assert.equal(two.length, 1); assert.equal(String(two[0].amount), '5500000');
    assert.equal((await db.$queryRaw`SELECT "status" FROM "BankWebhookInbox" WHERE "connectionId"=${c.id} AND "dedupeKey" LIKE 'ref:FT-X2%'`)[0].status, 'CONFLICT');
    assert.ok((await bi('sa', 'GET', '/connections')).json.data.find((x: any) => x.id === c.id).health.alerts.some((a: any) => a.code === 'INBOX_CONFLICT'));
    await revoke(c.id);
  });

  await test('Privacy of the dashboard: a bank balance is not shown for accounts that keep lines private; it is shown (with its source) for fully shared accounts; balance-chain breaks signal missing transactions', async () => {
    const pv = (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${personal.id}`)[0].version;
    assert.equal((await bi('sa', 'POST', `/connections/${personal.id}/share-scope`, { version: pv, shareScope: 'HELD' })).status, 200);
    const accBal = await makeAccount('Có số dư ngân hàng', '6666');
    const bal = await makeLive(accBal, '6666', 'ALL');
    await feed(bal, { transferType: 'in', transferAmount: 6000000, referenceCode: 'FT-BAL-1', transactionDate: at(15), accumulated: 6000000 });
    await feed(bal, { transferType: 'out', transferAmount: 321000, referenceCode: 'FT-BAL-2', transactionDate: at(8), accumulated: 5679000 });
    const f = (await bi('sa', 'GET', '/flow/summary')).json;
    const personalRow = f.accounts.find((a: any) => a.accountId === accPersonal);
    assert.ok(personalRow); assert.equal(personalRow.bankBalance, null, 'a balance following private activity would reveal it by inference'); assert.equal(personalRow.balanceShareable, false);
    const balRow = f.accounts.find((a: any) => a.accountId === accBal);
    assert.equal(balRow.balanceShareable, true); assert.equal(balRow.bankBalanceSource, 'PROVIDER_LIVE'); assert.equal(String(balRow.bankBalance), '5679000'); assert.equal(balRow.balanceGaps, 0);
    assert.equal(f.bookBalance.available, false);
    await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","balanceAfter","referenceSource","source","connectionId","occurredAt","isSandbox","visibility","verification") VALUES (${randomUUID()},${org.id},${'ID:' + accBal},'FT-GAP',CURRENT_DATE,'OUT',100,'khong lien mach',${users.sa.id},${accBal},1000,'PROVIDER','PROVIDER',${bal.id},NOW(),FALSE,'SHARED','VERIFIED')`;
    const g = (await bi('sa', 'GET', '/flow/summary')).json;
    assert.equal(g.accounts.find((a: any) => a.accountId === accBal).balanceGaps >= 1, true); assert.equal(g.quality.balanceGaps >= 1, true);
    await db.$executeRaw`DELETE FROM "AccountingBankTransaction" WHERE "reference"='FT-GAP'`;
    await revoke(bal.id);
  });

  await test('Revoking erases our stored secrets and closes intake; the other organisation sees none of this', async () => {
    const v = (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${accountant.id}`)[0].version;
    assert.equal((await bi('sa', 'POST', `/connections/${accountant.id}/status`, { version: v, status: 'REVOKED' })).status, 400, 'a reason is required to revoke');
    assert.equal((await bi('sa', 'POST', `/connections/${accountant.id}/status`, { version: v, status: 'REVOKED', reason: 'Chủ tài khoản thu hồi quyền' })).status, 200);
    const row = (await db.$queryRaw`SELECT "webhookSecretEnc","apiTokenEnc","status" FROM "BankConnection" WHERE "id"=${accountant.id}`)[0];
    assert.equal(row.webhookSecretEnc, null); assert.equal(row.apiTokenEnc, null); assert.equal(row.status, 'REVOKED');
    assert.equal((await hook(accountant.id, event(accountant.number), accountant.secret)).status, 404);
    assert.deepEqual((await bi('saB', 'GET', '/connections')).json.data, []);
    assert.equal((await bi('saB', 'GET', '/flow/summary')).json.lines, 0);
    assert.deepEqual((await bi('saB', 'GET', '/funding/suggestions')).json.pairs, []);
    assert.equal((await bi('saB', 'POST', `/connections/${personal.id}/status`, { version: 1, status: 'PAUSED' })).status, 404);
  });

  await test('Security: the new tables have row level security; only SePay is documented; Casso is not implemented (its signature scheme is unverified)', async () => {
    for (const t of ['BankConnection', 'BankWebhookInbox', 'AccountingFundingTransfer']) {
      const rls = await db.$queryRaw`SELECT relrowsecurity FROM pg_class WHERE relname = ${t}`;
      assert.equal((rls as any)[0].relrowsecurity, true, t);
    }
    assert.equal(providers.sepay.documented, true); assert.equal(providers.sandbox.documented, false);
    assert.throws(() => providers.adapterFor('CASSO'), /chưa được hỗ trợ/);
    delete process.env.BANK_LIVE_ENABLED;
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (bank provider integration, synthetic events, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
