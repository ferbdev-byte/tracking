/**
 * B179: someone exempt from attendance (User.attendanceMode = 'EXEMPT', set per user) is never treated as a person who
 * forgot to clock in — also when the label is hidden (hideAttendanceMode). Real Express app, login, RBAC and PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:55433/p0test_b179 npx tsx tests/exempt-owner-http.test.ts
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
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `P0-${randomUUID().slice(0, 12)}`;

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
const tokens: Record<string, string> = {};
async function get(who: string, path: string) {
  const res = await fetch(base() + path, { headers: { authorization: `Bearer ${tokens[who]}` } });
  return { status: res.status, json: await res.json().catch(() => null) };
}
async function roleWith(name: string, actions: string[]) {
  const role = (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
  for (const action of actions) {
    const p = await db.permission.upsert({ where: { action }, update: {}, create: { action } });
    await db.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } }, update: {}, create: { roleId: role.id, permissionId: p.id } });
  }
  return role;
}
/** YYYY-MM-DD in Vietnam time, `back` days ago. */
const vnDay = (back: number) => new Date(Date.now() + 7 * 3600000 - back * 86400000).toISOString().slice(0, 10);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const joined = new Date(Date.now() - 60 * 86400000); // worked here for two months
  const org = await db.organization.create({ data: { name: `exempt-${tag}` } });
  const other = await db.organization.create({ data: { name: `exempt-other-${tag}` } });
  const adminRole = await roleWith('SUPER_ADMIN', ['reports.view', 'users.view']);
  const userRole = await roleWith('USER', ['tracking.view']);
  const itRole = await roleWith('IT', ['tracking.view']);
  const mk = (key: string, role: string, roleId: string, organizationId: string, extra: Record<string, unknown> = {}) => db.user.create({ data: {
    username: `${key}_${tag}`, password: hash, organizationId, role, roleId, fullName: key, employeeCode: `${key}${tag}`.toUpperCase(), createdAt: joined, ...extra,
  } });
  const hidden = { attendanceMode: 'EXEMPT', attendanceExemptNote: 'ghi chú riêng', hideAttendanceMode: true };
  const boss = await mk('boss', 'SUPER_ADMIN', adminRole.id, org.id);
  const normal = await mk('normal', 'USER', userRole.id, org.id);
  const exempt = await mk('exempt', 'USER', userRole.id, org.id, hidden);
  const owner = await mk('owner', 'IT', itRole.id, org.id, hidden); // the company owner's account is an IT account
  const stranger = await mk('stranger', 'SUPER_ADMIN', adminRole.id, other.id);
  for (const [key, u] of Object.entries({ boss, normal, exempt, owner, stranger })) {
    const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const range = `startDate=${vnDay(7)}&endDate=${vnDay(1)}`; // the seven days before today: nobody clocked in

  await test('app: /auth/me tells an exempt person they are exempt, also with the label hidden; the note stays hidden', async () => {
    for (const who of ['owner', 'exempt']) {
      const r = await get(who, '/auth/me');
      assert.equal(r.status, 200);
      assert.equal(r.json.user.attendanceMode, 'EXEMPT', who);
      assert.equal(r.json.user.hideAttendanceMode, true);
      assert.equal(r.json.user.attendanceExemptNote, undefined, 'the note is not sent');
    }
    assert.equal((await get('normal', '/auth/me')).json.user.attendanceMode, 'NORMAL');
  });

  await test('bảng quản lý: /admin/employees keeps attendanceMode for the alert rules, without the note', async () => {
    const r = await get('boss', '/admin/employees');
    assert.equal(r.status, 200);
    const row = (id: string) => r.json.find((e: any) => e.id === id);
    assert.equal(row(exempt.id).attendanceMode, 'EXEMPT');
    assert.equal(row(exempt.id).attendanceExemptNote, undefined);
    assert.equal(row(normal.id).attendanceMode, 'NORMAL');
    if (row(owner.id)) assert.equal(row(owner.id).attendanceMode, 'EXEMPT');
  });

  await test('bảng quản lý: /admin/dashboard does not count an exempt person as "chưa vào ca"', async () => {
    const r = await get('boss', '/admin/dashboard');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.totalEmployees, 3, 'boss, normal, exempt (IT accounts are not on this board)');
    assert.equal(r.json.checkedIn, 0);
    assert.equal(r.json.notCheckedIn, 2, 'boss and normal only');
  });

  await test('bảng công: a week without clocking in is absence for a normal person and full days for an exempt one', async () => {
    const r = await get('boss', `/admin/timesheet-range?${range}`);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const sum = (id: string) => r.json.summary.find((s: any) => s.userId === id);
    assert.ok(sum(normal.id).unauthorizedLeaveDays >= 5, `normal: ${JSON.stringify(sum(normal.id))}`);
    assert.equal(sum(exempt.id).unauthorizedLeaveDays, 0);
    assert.equal(sum(exempt.id).lateCount, 0);
    assert.ok(sum(exempt.id).totalWorkDays >= 5, `exempt: ${JSON.stringify(sum(exempt.id))}`);
    assert.equal(sum(exempt.id).attendanceMode, undefined, 'the label stays hidden on the sheet');
    assert.ok(!JSON.stringify(r.json).includes('ghi chú riêng'));
  });

  await test('bảng công của tôi: the owner (IT, exempt) sees no absent day', async () => {
    const r = await get('owner', `/me/timesheet?${range}`);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.summary.length, 1);
    assert.equal(r.json.summary[0].unauthorizedLeaveDays, 0);
    assert.equal(r.json.summary[0].lateCount, 0);
    assert.ok(!JSON.stringify(r.json).includes('Vắng không phép'));
  });

  await test('quyền: a normal employee gets 403 on the boards; another organisation sees none of these people', async () => {
    assert.equal((await get('normal', '/admin/dashboard')).status, 403);
    assert.equal((await get('normal', '/admin/employees')).status, 403);
    const r = await get('stranger', '/admin/employees');
    assert.equal(r.status, 200);
    assert.ok(!r.json.some((e: any) => [exempt.id, owner.id, normal.id].includes(e.id)));
    assert.equal((await get('stranger', '/admin/dashboard')).json.totalEmployees, 1);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
