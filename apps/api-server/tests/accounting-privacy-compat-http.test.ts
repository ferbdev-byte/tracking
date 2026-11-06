/**
 * Privacy-compat release (deployed BEFORE Đợt 1, and the rollback target AFTER it).
 *
 * Owner decision 06/11/2026 (replaces the Đợt 1 rule where only the accountant read a held line): the SUPER_ADMIN reads every line of a
 * personal account in full; the accountant reaches no statement or bank-feed path at all, so a personal transaction never reaches the
 * accountant in detail and no accountant endpoint can touch it. The test runs on both database states:
 *   - before the Đợt 1 migration (only UNCLASSIFIED lines exist);
 *   - after it (PERSONAL and ADVANCE_RETURN lines already written by Đợt 1), i.e. the state after an API rollback.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test npx tsx tests/accounting-privacy-compat-http.test.ts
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
const PASSWORD = `PC-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null, text = '';
  try { text = await r.text(); json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);
const SECRET_UN = 'PC-CHUA-PHAN-LOAI-ZQ1';
const SECRET_PE = 'PC-KHOAN-RIENG-ZQ2';
const SECRET_RE = 'PC-HOAN-UNG-ZQ3';

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  if (!server.address()) throw Error('server did not start');
  // the labels are allowed only once the Đợt 1 migration really committed (a failed migration leaves the old CHECK in place)
  const migrated = Number(((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM pg_constraint WHERE conname='AccountingBankTransaction_class_chk' AND pg_get_constraintdef(oid) LIKE '%PERSONAL%'`)) as any)[0].n) > 0;
  console.log(`database state: ${migrated ? 'AFTER the Đợt 1 migration (rollback case)' : 'BEFORE the Đợt 1 migration'}`);
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = (await db.organization.create({ data: { name: `pc-${tag}` } })).id as string;
  for (const [key, role] of [['sa', 'SUPER_ADMIN'], ['ac', 'ACCOUNTANT'], ['it', 'IT'], ['emp', 'EMPLOYEE']] as const) {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(res.status, 200, `login ${key}`);
    tokens[key] = (await res.json()).token;
  }
  const api = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
  const acc = (await api('sa', 'POST', '/accounts', { name: `ACB kế toán PC ${tag}`, bankName: 'ACB', accountLast4: '4321', confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'COMPANY', openingBalance: '10000000', openingDate: day(-10) })).json.data;
  assert.ok(acc?.id, 'account created');
  const ids: Record<string, string> = {};
  const imp = async (key: string, d: string, direction: string, amount: string, description: string) => {
    const reference = `PC-${tag}-${key}`;
    const r = await api('sa', 'POST', '/bank/import', { accountId: acc.id, rows: [{ date: d, reference, direction, amount, description }] });
    assert.equal(r.status, 201, r.text);
    ids[key] = ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org} AND "reference"=${reference}`) as any)[0].id;
  };
  await imp('un', day(-3), 'OUT', '777000', SECRET_UN);
  await imp('pe', day(-3), 'OUT', '350000', SECRET_PE);
  await imp('re', day(-2), 'IN', '1000000', SECRET_RE);
  if (migrated) {
    // what Đợt 1 left behind before the rollback (written directly: this API version cannot set these labels itself)
    await db.$executeRaw`UPDATE "AccountingBankTransaction" SET "classification"='PERSONAL',"classificationNote"='GHI-CHU-RIENG-ZQ4' WHERE "id"=${ids.pe}`;
    await db.$executeRaw`UPDATE "AccountingBankTransaction" SET "classification"='ADVANCE_RETURN' WHERE "id"=${ids.re}`;
  }
  const secrets = migrated ? [SECRET_UN, SECRET_PE, 'GHI-CHU-RIENG-ZQ4'] : [SECRET_UN, SECRET_PE];
  const range = `month=${day(0).slice(0, 7)}&from=${day(-30)}&to=${day(0)}`;

  await test('Every read path answers (no 500 with the new labels present); the SUPER_ADMIN reads a personal account line in full (owner decision 06/11/2026)', async () => {
    const reads = {
      list: await api('sa', 'GET', `/bank?${range}`),
      export: await api('sa', 'GET', `/bank?${range}&export=1`),
      searchText: await api('sa', 'GET', `/bank?${range}&search=${encodeURIComponent('ZQ1')}`),
      searchText2: await api('sa', 'GET', `/bank?${range}&search=${encodeURIComponent('ZQ2')}`),
      tasks: await api('sa', 'GET', '/tasks'),
      worklist: await api('sa', 'GET', '/bank/worklist'),
      metrics: await call('sa', 'GET', '/bank-integration/metrics'),
      funding: await call('sa', 'GET', '/bank-integration/funding/suggestions?includeWeak=1'),
      cofounder: await call('sa', 'GET', '/bank-integration/cofounder/summary'),
      flow: await call('sa', 'GET', '/bank-integration/flow/summary'),
      accounts: await api('sa', 'GET', '/accounts'),
    };
    for (const [k, r] of Object.entries(reads)) assert.equal(r.status, 200, `${k}: ${r.text.slice(0, 200)}`);
    for (const s of secrets) assert.ok(reads.list.text.includes(s) && reads.export.text.includes(s), `the SUPER_ADMIN sees ${s}`);
    assert.equal(reads.searchText.json.total, 1, 'searching the text finds the line for the SUPER_ADMIN'); assert.equal(reads.searchText2.json.total, 1);
    const row = reads.list.json.rows.find((r: any) => r.id === ids.un);
    assert.equal(row.masked, false); assert.equal(row.description, SECRET_UN); assert.equal(String(row.amount), '777000');
    if (migrated) {
      const re = reads.list.json.rows.find((r: any) => r.id === ids.re);
      assert.ok(re.description.includes(SECRET_RE), 'a refund is company business: readable');
    }
  });

  await test('The accountant reads the company lines only (read-only list, owner 06/11/2026): no personal line, count or total, no balance; every other statement and bank-feed path is refused (403)', async () => {
    for (const q of [`/bank?${range}`, `/bank?${range}&export=1`, `/bank?${range}&search=${encodeURIComponent('ZQ1')}`, `/bank?${range}&search=777000`, `/bank?${range}&classification=PERSONAL`]) {
      const r = await api('ac', 'GET', q);
      assert.equal(r.status, 200, `${q}: ${r.text.slice(0, 200)}`);
      for (const s of [...secrets, '777000', '350000']) assert.ok(!r.text.includes(s), `${q} leaked ${s}`);
      assert.ok(r.json.rows.every((x: any) => x.balanceAfter === null && x.id !== ids.un && x.id !== ids.pe), `${q}: no private row, no balance`);
      assert.equal(r.json.summary.personalIn, '0'); assert.equal(r.json.summary.personalOut, '0');
      assert.equal(r.json.summary.total, r.json.total, `${q}: the count is what is listed`);
    }
    const all = (await api('ac', 'GET', `/bank?${range}`)).json;
    // the refund is company business once labelled (rollback state); before the Đợt 1 labels it is still an unclassified personal-account line
    if (migrated) assert.deepEqual(all.rows.map((x: any) => x.id), [ids.re], 'only the company line'); else assert.deepEqual(all.rows, []);
    assert.equal(all.summary.total, all.rows.length, 'the counts never include a hidden personal line');
    const refused = [
      await api('ac', 'GET', '/bank/worklist'),
      await api('ac', 'GET', `/bank/${ids.un}/candidates`), await api('ac', 'GET', '/bank/imports'), await api('ac', 'GET', '/bank/rules'),
      await api('ac', 'GET', '/bank/sure-matches'), await api('ac', 'GET', '/cashbook/balance'),
      await call('ac', 'GET', '/bank-integration/metrics'), await call('ac', 'GET', '/bank-integration/funding/suggestions?includeWeak=1'),
      await call('ac', 'GET', '/bank-integration/cofounder/summary'), await call('ac', 'GET', '/bank-integration/flow/summary'),
      await call('ac', 'GET', '/bank-integration/connections'),
    ];
    for (const r of refused) { assert.equal(r.status, 403, r.text.slice(0, 200)); assert.equal(r.json.code, 'OWNER_ONLY'); for (const s of secrets) assert.ok(!r.text.includes(s)); }
    for (const p of ['/tasks', '/accounts', `/entries?month=${day(0).slice(0, 7)}`, `/summary?month=${day(0).slice(0, 7)}`]) {
      const r = await api('ac', 'GET', p);
      assert.equal(r.status, 200, `${p}: ${r.text.slice(0, 200)}`);
      for (const s of [...secrets, SECRET_RE, '777000']) assert.ok(!r.text.includes(s), `${p} leaked ${s}`);
    }
    const mine = (await api('ac', 'GET', '/accounts')).json.data.find((x: any) => x.id === acc.id);
    assert.equal(mine.openingBalance, null, 'no balance for the accountant');
  });

  await test('The accountant cannot touch a private line (re-label, suggestions, match, unmatch, import, funding, holder change); nothing changes', async () => {
    for (const id of migrated ? [ids.un, ids.pe] : [ids.un]) {
      assert.equal((await api('ac', 'POST', '/bank/classify', { ids: [id], classification: 'EXPENSE' })).status, 403);
      assert.equal((await api('ac', 'POST', `/bank/${id}/match`, { movementId: randomUUID(), confirm: true, note: 'x' })).status, 403);
      assert.equal((await api('ac', 'POST', `/bank/${id}/unmatch`, { confirm: true, reason: 'x' })).status, 403);
      assert.equal((await api('ac', 'POST', `/bank/${id}/create-entry`, { id: randomUUID(), noParty: true })).status, 403);
    }
    for (const p of ['/bank/import/preview', '/bank/import']) {
      const r = await api('ac', 'POST', p, { accountId: acc.id, rows: [{ date: day(-3), reference: `PC-${tag}-un`, direction: 'OUT', amount: '777000', description: SECRET_UN }] });
      assert.equal(r.status, 403, `${p}: ${r.text}`);
      assert.ok(!r.text.includes(SECRET_UN), 'a refused import confirms nothing about the stored lines');
    }
    assert.equal((await call('ac', 'POST', '/bank-integration/funding/confirm', { inTxId: ids.un, confirm: true, note: 'x' })).status, 403);
    const cur = (await api('sa', 'GET', '/accounts')).json.data.find((x: any) => x.id === acc.id);
    assert.equal((await api('ac', 'PUT', `/accounts/${acc.id}`, { ...cur, holderType: 'COMPANY' })).status, 403, 'account setup is the SUPER_ADMIN’s');
    const h = await api('sa', 'PUT', `/accounts/${acc.id}`, { ...cur, holderType: 'COMPANY' });
    assert.equal(h.status, 409, h.text); assert.equal(h.json.code, 'HOLDER_LOCKED', 'a personal account with private lines keeps its holder, whoever asks');
    const still = ((await db.$queryRaw`SELECT "classification" FROM "AccountingBankTransaction" WHERE "id"=${ids.un}`) as any)[0];
    assert.equal(still.classification, 'UNCLASSIFIED', 'nothing changed');
  });

  await test('IT and employees stay out; the SUPER_ADMIN classifies the private line and sees its candidates', async () => {
    for (const who of ['it', 'emp']) {
      assert.equal((await api(who, 'GET', `/bank?month=${day(0).slice(0, 7)}`)).status, 403, who);
      assert.equal((await call(who, 'GET', '/bank-integration/metrics')).status, 403, who);
    }
    assert.equal((await api('sa', 'GET', `/bank/${ids.un}/candidates`)).status, 200);
    const ok = await api('sa', 'POST', '/bank/classify', { ids: [ids.un], classification: 'EXPENSE' });
    assert.equal(ok.status, 200, ok.text);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['main', false]); })
  .finally(async () => {
    server.close(); await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (privacy-compat; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
