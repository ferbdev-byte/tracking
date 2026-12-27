/**
 * B259 (B258 found it, C5): Xin nghỉ pressed several times at once. One person's sends for the same day arriving at the same moment
 * must leave exactly one leave; the other sends answer 409 (the app reads 409 as "đã có đơn nghỉ rồi"). One send at a time stays
 * as before (201, then 409 for an overlapping day), and two people sending at the same moment each get their own leave.
 * Real Express app, real login and permissions, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/leave-concurrent-http.test.ts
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
process.env.RATE_LIMIT_LOGIN = process.env.RATE_LIMIT_LOGIN || '100000';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `NG-${randomUUID().slice(0, 12)}`;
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
async function roleWith(name: string, actions: string[]) {
  const role = (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
  for (const action of actions) {
    const p = await db.permission.upsert({ where: { action }, update: {}, create: { action } });
    await db.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } }, update: {}, create: { roleId: role.id, permissionId: p.id } });
  }
  return role;
}
const send = async (token: string, startDate: string, endDate = startDate) => {
  const r = await fetch(root() + '/leaves', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ type: 'SICK', startDate, endDate, reason: 'Ốm (mẫu)' }) });
  return { status: r.status, json: (await r.json().catch(() => null)) as any };
};
// fixed days far ahead: nothing else in the database falls on them
const day = (n: number) => new Date(Date.UTC(2031, 0, 5) + n * 86400000).toISOString().slice(0, 10);

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const role = await roleWith('USER', ['leave.create', 'leave.view']);
  const org = (await db.organization.create({ data: { name: `nghi-${tag}` } })).id as string;
  const mk = (key: string) => db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role: 'USER', roleId: role.id, fullName: `Nhân viên ${key.toUpperCase()}` } });
  const users = { a: await mk('a'), b: await mk('b') };
  const t = { a: await login(users.a.username), b: await login(users.b.username) };
  const leavesOn = (userId: string, d: string) => db.leaveRequest.findMany({ where: { userId, startDate: new Date(d) } });

  // person a sends the same day n times at the same moment: one leave; one answer 201 with that leave, the others 409 with a reason
  const burst = async (n: number, d: string) => {
    const answers = await Promise.all(Array.from({ length: n }, () => send(t.a, d)));
    const codes = answers.map((r) => r.status).sort();
    assert.deepEqual(codes, [201, ...Array(n - 1).fill(409)], `${d}: ${JSON.stringify(answers.map((r) => r.status))}`);
    const rows = await leavesOn(users.a.id, d);
    assert.equal(rows.length, 1, `${d}: ${rows.length} leaves for one day`);
    assert.equal(answers.find((r) => r.status === 201)!.json.data.id, rows[0].id);
    for (const r of answers.filter((x) => x.status === 409)) assert.ok(typeof r.json?.error === 'string' && r.json.error.length > 0, JSON.stringify(r.json));
  };

  await test('3 sends at the same moment, 5 rounds: each day has one leave, the other two sends answer 409', async () => {
    for (let i = 0; i < 5; i++) await burst(3, day(i));
  });

  await test('10 sends at the same moment, 3 rounds: each day has one leave, the other nine sends answer 409', async () => {
    for (let i = 0; i < 3; i++) await burst(10, day(10 + i));
  });

  await test('one send at a time stays as before: 201, the same day again 409, a range over it 409, the next day 201', async () => {
    assert.equal((await send(t.a, day(20))).status, 201);
    assert.equal((await send(t.a, day(20))).status, 409);
    assert.equal((await send(t.a, day(19), day(21))).status, 409);
    assert.equal((await send(t.a, day(21))).status, 201);
    const kept = await db.leaveRequest.findMany({ where: { userId: users.a.id, startDate: { gte: new Date(day(19)), lte: new Date(day(21)) } }, orderBy: { startDate: 'asc' } });
    assert.deepEqual(kept.map((l: any) => [l.startDate.toISOString().slice(0, 10), l.status]), [[day(20), 'APPROVED'], [day(21), 'APPROVED']]);
  });

  await test('two people send the same day at the same moment, three times each: each has one leave of their own', async () => {
    const answers = await Promise.all([t.a, t.b, t.a, t.b, t.a, t.b].map((token) => send(token, day(30))));
    assert.equal(answers.filter((r) => r.status === 201).length, 2, JSON.stringify(answers.map((r) => r.status)));
    assert.equal((await leavesOn(users.a.id, day(30))).length, 1);
    assert.equal((await leavesOn(users.b.id, day(30))).length, 1);
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (xin nghỉ gửi cùng lúc; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
