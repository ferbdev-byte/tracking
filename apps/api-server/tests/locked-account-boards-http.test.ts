/**
 * B257: a locked account (User.isActive = false, refused at login) is not on the team boards. /admin/employees feeds the
 * Tổng quan tiles and map and five screens of the app; /admin/dashboard gives the staff count and "chưa vào ca". The timesheet
 * export picker asks /admin/employees?all=1, which keeps former staff. Real Express app, login, RBAC and PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:55433/p0test_b257 npx tsx tests/locked-account-boards-http.test.ts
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
const login = (username: string) => fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) });
async function roleWith(name: string, actions: string[]) {
  const role = (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
  for (const action of actions) {
    const p = await db.permission.upsert({ where: { action }, update: {}, create: { action } });
    await db.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } }, update: {}, create: { roleId: role.id, permissionId: p.id } });
  }
  return role;
}
const ids = (rows: any[]) => rows.map((e: any) => e.id).sort();

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `locked-${tag}` } });
  const other = await db.organization.create({ data: { name: `locked-other-${tag}` } });
  const adminRole = await roleWith('SUPER_ADMIN', ['reports.view', 'users.view']);
  const userRole = await roleWith('USER', ['tracking.view']);
  const mk = (key: string, role: string, roleId: string, organizationId: string, extra: Record<string, unknown> = {}) => db.user.create({ data: {
    username: `${key}_${tag}`, password: hash, organizationId, role, roleId, fullName: key, employeeCode: `${key}${tag}`.toUpperCase(), ...extra,
  } });
  const boss = await mk('boss', 'SUPER_ADMIN', adminRole.id, org.id);
  const normal = await mk('normal', 'USER', userRole.id, org.id);
  const locked = await mk('locked', 'USER', userRole.id, org.id, { isActive: false });
  const stranger = await mk('stranger', 'SUPER_ADMIN', adminRole.id, other.id);
  // Locked in the middle of a shift: the shift is still open today (started an hour ago, or at 00:00 Vietnam time).
  const vnNow = Date.now() + 7 * 3600000;
  const dayStart = vnNow - (vnNow % 86400000) - 7 * 3600000;
  await db.attendance.create({ data: { userId: locked.id, organizationId: org.id, startTime: new Date(Math.max(Date.now() - 3600000, dayStart)), startLatitude: 10.77, startLongitude: 106.7 } });
  for (const [key, u] of Object.entries({ boss, normal, stranger })) {
    const r = await login((u as any).username);
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }

  await test('khóa tài khoản: a locked account is refused at login', async () => {
    assert.equal((await login(locked.username)).status, 403);
  });

  await test('Tổng quan và tab Đội của app: /admin/employees leaves out the locked account', async () => {
    const r = await get('boss', '/admin/employees');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(ids(r.json), [boss.id, normal.id].sort());
  });

  await test('Xuất bảng công: /admin/employees?all=1 still lists the locked account (former staff)', async () => {
    const r = await get('boss', '/admin/employees?all=1');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(ids(r.json), [boss.id, normal.id, locked.id].sort());
  });

  await test('Tổng quan: /admin/dashboard counts the two people in use; the locked one is neither staff nor checked in', async () => {
    const r = await get('boss', '/admin/dashboard');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.totalEmployees, 2, 'boss and normal');
    assert.equal(r.json.checkedIn, 0, 'the open shift of the locked account is not counted');
    assert.equal(r.json.notCheckedIn, 2);
  });

  await test('quyền: ?all=1 gives a normal employee 403 and another organisation none of these people', async () => {
    assert.equal((await get('normal', '/admin/employees?all=1')).status, 403);
    const r = await get('stranger', '/admin/employees?all=1');
    assert.equal(r.status, 200);
    assert.deepEqual(ids(r.json), [stranger.id]);
    assert.equal((await get('stranger', '/admin/dashboard')).json.totalEmployees, 1);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
