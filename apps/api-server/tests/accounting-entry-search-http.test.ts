/**
 * Searching the record list (GET /accounting/entries?search=): the accountant types without accents, or types an amount or a slip
 * number, and finds the record (owner review 11/11/2026: "tan hiep", "350.000" and "PC-…" found nothing). Real Express app, real
 * login / JWT / authorization, real PostgreSQL. The search only reads: who may read, and which organisation, are unchanged.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/accounting-entry-search-http.test.ts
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
const PASSWORD = `S-${randomUUID().slice(0, 12)}`;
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
  const org = await db.organization.create({ data: { name: `search-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `searchb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users = {
    acct: await mk('acct', 'ACCOUNTANT', org.id),
    sa: await mk('sa', 'SUPER_ADMIN', org.id),
    it: await mk('it', 'IT', org.id),
    emp: await mk('emp', 'EMPLOYEE', org.id),
    acctB: await mk('acctb', 'ACCOUNTANT', orgB.id),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(base().replace('/accounting', '') + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  await Promise.all(Array.from({ length: 8 }, () => api('acct', 'GET', '/parties'))); // warm the connection pool

  const month = day().slice(0, 7);
  const party = async (who: string, name: string) => {
    const r = await api(who, 'POST', '/parties', { name });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.data.id as string;
  };
  /** A record as the one-screen form sends it; `pay` = record it and add one money line with that slip number. */
  const record = async (who: string, over: Record<string, unknown>, pay?: { method: 'CASH'; reference: string }) => {
    const body = { id: randomUUID(), kind: 'EXPENSE', title: 'Khoản thử', category: '', workplace: '', amount: '1000000', date: day(), dueDate: '', note: '', missingDocumentReason: 'Chưa có chứng từ khi ghi; bổ sung sau.', ...over };
    const created = await api(who, 'POST', '/entries', body);
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const posted = await api(who, 'POST', `/entries/${body.id}/transition`, { action: 'POST', version: 1, note: '' });
    assert.equal(posted.status, 200, JSON.stringify(posted.json));
    if (pay) {
      const paid = await api(who, 'POST', `/entries/${body.id}/payments`, { id: randomUUID(), version: 2, amount: body.amount, date: body.date, method: pay.method, reference: pay.reference, note: '', bankBalanceAfter: '' });
      assert.equal(paid.status, 200, JSON.stringify(paid.json));
    }
    return body.id as string;
  };
  const find = async (who: string, search: string, module = 'overview') => {
    const r = await api(who, 'GET', `/entries?month=${month}&module=${module}&filter=ALL&page=0&search=${encodeURIComponent(search)}`);
    assert.equal(r.status, 200, `${search}: ${JSON.stringify(r.json)}`);
    return (r.json.data as any[]).map((e) => e.id).sort();
  };

  const station = await party('acct', 'Cửa hàng xăng dầu Tân Hiệp');
  const depot = await party('acct', 'Vựa phế liệu Tân Hiệp');
  const oil = await record('acct', { title: 'Mua dầu máy cắt sắt', partyId: station, amount: '350000' }, { method: 'CASH', reference: `PC-TEST-${tag}` });
  const iron = await record('acct', { kind: 'INCOME', title: 'Bán sắt phế liệu', partyId: depot, amount: '19200000', missingDocumentReason: '' });
  const toll = await record('acct', { title: 'Phí cầu đường xe 68C-12345', noParty: true, amount: '500000', workplace: 'Tuyến Tri Tôn' }, { method: 'CASH', reference: `PC-TOLL-${tag}` });
  const stationB = await party('acctB', 'Cửa hàng Tân Hiệp B');
  const other = await record('acctB', { title: 'Mua dầu máy bên B', partyId: stationB, amount: '350000' }, { method: 'CASH', reference: `PC-TEST-${tag}` });
  const sorted = (...ids: string[]) => [...ids].sort();

  await test('Typed without accents, any case: found by the partner, the content and the place', async () => {
    assert.deepEqual(await find('acct', 'tan hiep'), sorted(oil, iron), 'partner');
    assert.deepEqual(await find('acct', 'TÂN HIỆP'), sorted(oil, iron));
    assert.deepEqual(await find('acct', 'Tân Hiệp'), sorted(oil, iron), 'typed with accents still works');
    assert.deepEqual(await find('acct', 'mua dau'), [oil], 'content');
    assert.deepEqual(await find('acct', 'phe lieu'), [iron], 'content or partner');
    assert.deepEqual(await find('acct', 'tri ton'), [toll], 'place');
    assert.deepEqual(await find('acct', '68c-12345'), [toll], 'a number inside the content');
    assert.deepEqual(await find('acct', 'khong co khoan nay'), []);
  });

  await test('An amount typed as digits or with dots finds the records of exactly that amount', async () => {
    assert.deepEqual(await find('acct', '350000'), [oil]);
    assert.deepEqual(await find('acct', '350.000'), [oil]);
    assert.deepEqual(await find('acct', '19.200.000'), [iron]);
    assert.deepEqual(await find('acct', '350'), [], 'part of an amount is not an amount');
  });

  await test('A slip or transaction number of a money line finds its record', async () => {
    assert.deepEqual(await find('acct', `PC-TEST-${tag}`), [oil]);
    assert.deepEqual(await find('acct', `pc-toll-${tag}`.toLowerCase()), [toll], 'any case');
    assert.deepEqual(await find('acct', `PC-NONE-${tag}`), []);
  });

  await test('The job screens keep their own kinds, and an empty search still lists everything of the month', async () => {
    assert.deepEqual(await find('acct', 'tan hiep', 'cash'), sorted(oil, iron));
    assert.deepEqual(await find('acct', 'tan hiep', 'debts'), [], 'neither is a debt');
    assert.deepEqual(await find('acct', ''), sorted(oil, iron, toll));
  });

  await test('Wildcards typed by the user are plain characters, never "match everything"', async () => {
    for (const q of ['%', '_', '%%', 'tan_hiep', "' OR 1=1 --"]) assert.deepEqual(await find('acct', q), [], JSON.stringify(q));
  });

  await test('Another organisation never sees or finds these records; the owner of this one does', async () => {
    assert.deepEqual(await find('acctB', 'tan hiep'), [other]);
    assert.deepEqual(await find('acctB', `PC-TEST-${tag}`), [other], 'the same slip number in two organisations stays apart');
    assert.deepEqual(await find('acctB', '19200000'), []);
    assert.deepEqual(await find('sa', 'tan hiep'), sorted(oil, iron));
  });

  await test('Access is unchanged: no token 401, IT and EMPLOYEE 403', async () => {
    const path = `/entries?month=${month}&module=overview&filter=ALL&page=0&search=tan%20hiep`;
    assert.equal((await api(null, 'GET', path)).status, 401);
    for (const who of ['it', 'emp']) assert.equal((await api(who, 'GET', path)).status, 403, who);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (record search HTTP, real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

void main();
