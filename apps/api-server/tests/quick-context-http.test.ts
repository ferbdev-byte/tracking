/**
 * Làm lại Kế toán, đợt 4 — GET /accounting/quick/context. Real Express app, real login/roles, real PostgreSQL.
 * Proves: read only; one organisation; the partner's LAST method (newest money line) and last group (never "Khác"/empty);
 * a partner with no money yet has nothing learned; IT/EMPLOYEE refused.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/quick-context-http.test.ts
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
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `QC-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function api(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + '/accounting' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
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
  const org = await db.organization.create({ data: { name: `qc-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `qcb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = { acct: await mk('acct', 'ACCOUNTANT', org.id), sa: await mk('sa', 'SUPER_ADMIN', org.id), it: await mk('it', 'IT', org.id), emp: await mk('emp', 'EMPLOYEE', org.id), acctB: await mk('acctb', 'ACCOUNTANT', orgB.id) };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const account = (await api('sa', 'POST', '/accounts', { name: 'ACB doanh nghiệp', bankName: 'ACB', accountLast4: '4321', bookTreatment: 'COMPANY' })).json.data.id as string;
  const party = (await api('acct', 'POST', '/parties', { name: `Nhà xe Thành Công ${tag}` })).json.data.id as string;
  const idle = (await api('acct', 'POST', '/parties', { name: `Cửa hàng Mới ${tag}` })).json.data.id as string;

  const paid = async (date: string, method: 'CASH' | 'BANK', category: string) => {
    const id = randomUUID();
    const c = await api('acct', 'POST', '/entries', { id, kind: 'EXPENSE', title: `Sửa xe ${date}`, partyId: party, category, workplace: '', amount: '1200000', date, dueDate: '', note: '', missingDocumentReason: 'Thử nghiệm' });
    assert.ok([200, 201].includes(c.status), JSON.stringify(c.json));
    let v = (await api('acct', 'GET', `/entries/${id}`)).json.entry.version;
    assert.equal((await api('acct', 'POST', `/entries/${id}/transition`, { action: 'POST', version: v, note: '' })).status, 200);
    v = (await api('acct', 'GET', `/entries/${id}`)).json.entry.version;
    const p = await api('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: v, amount: '1200000', date, method, reference: `PC-${randomUUID().slice(0, 6)}`, note: '', bankBalanceAfter: '', ...(method === 'BANK' ? { accountId: account } : {}) });
    assert.ok([200, 201].includes(p.status), JSON.stringify(p.json));
  };
  await paid(day(-9), 'CASH', 'Khác');           // older, cash, "Khác" (never learned as a group)
  await paid(day(-3), 'BANK', 'Sửa chữa xe');    // newest money line: bank; last real group

  await test('Access: unauthenticated 401; IT and EMPLOYEE 403', async () => {
    assert.equal((await api(null, 'GET', '/quick/context')).status, 401);
    for (const who of ['it', 'emp']) assert.equal((await api(who, 'GET', '/quick/context')).status, 403, who);
  });

  await test('A partner is filled like last time: the newest money line\'s method and the last real group', async () => {
    const r = await api('acct', 'GET', '/quick/context');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const p = r.json.parties.find((x: any) => x.id === party);
    assert.deepEqual([p.lastMethod, p.lastCategory], ['BANK', 'Sửa chữa xe']);
    const fresh = r.json.parties.find((x: any) => x.id === idle);
    assert.deepEqual([fresh.lastMethod, fresh.lastCategory], [null, null], 'nothing learned before any money moved');
  });

  await test('Another organisation never sees these partners; the call writes nothing', async () => {
    const before = await db.accountingEntry.count({ where: { organizationId: org.id } });
    const r = await api('acctB', 'GET', '/quick/context');
    assert.equal(r.status, 200);
    assert.ok(!r.json.parties.some((x: any) => x.id === party || x.id === idle));
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id } }), before);
  });
}

main()
  .catch((error) => { console.error(error); results.push(['main', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
