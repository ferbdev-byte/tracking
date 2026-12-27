/**
 * B255: the faster reads answer exactly as before. Real Express app, login, RBAC, AuthSession and PostgreSQL.
 * - /admin/employees: role, department and team names read by id; the newest GPS point of each person (groupBy + one read).
 * - /auth/me: the names read alongside the account; /admin/dashboard: the names in the recent lists.
 * - Server-Timing on signed-in answers only; CORS preflight kept 2 h; logout refused on the very next request (session cache).
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:55433/p0test_b255 npx tsx tests/b255-fast-reads-http.test.ts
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
process.env.AUTH_SESSIONS_ENABLED = 'true';
const WEB_ORIGIN = 'http://localhost:3255';
process.env.CORS_ORIGIN = WEB_ORIGIN;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { forgetAuthSessions, sessionTokenHash } = require('../src/services/AuthSessions');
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
async function call(method: string, path: string, token?: string) {
  const res = await fetch(base() + path, { method, headers: token ? { authorization: `Bearer ${token}` } : {} });
  return { status: res.status, timing: res.headers.get('server-timing'), json: await res.json().catch(() => null) };
}
async function login(username: string) {
  const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) });
  assert.equal(r.status, 200, `login ${username}`);
  return { token: (await r.json()).token as string, timing: r.headers.get('server-timing') };
}
async function roleWith(name: string, actions: string[], organizationId: string | null = null) {
  const role = (await db.role.findFirst({ where: { name, organizationId } })) ?? (await db.role.create({ data: { name, organizationId } }));
  for (const action of actions) {
    const p = await db.permission.upsert({ where: { action }, update: {}, create: { action } });
    await db.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } }, update: {}, create: { roleId: role.id, permissionId: p.id } });
  }
  return role;
}

// GPS positions show only in working hours (07:30-11:30, 13:00-17:30 Vietnam time). Away from the edges the newest point must
// show; outside the hours it must be hidden; within a few minutes of an edge either is accepted, but a shown point is the newest.
const vnSec = ((Date.now() + 7 * 3600000) % 86400000) / 1000;
const h = (hours: number) => hours * 3600;
const inHours = (vnSec >= h(7.75) && vnSec <= h(11.4)) || (vnSec >= h(13.25) && vnSec <= h(17.4));
const offHours = vnSec < h(7.5) || (vnSec >= h(11.5) && vnSec < h(13)) || vnSec >= h(17.5);

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `Cong ty thu ${tag}` } });
  const other = await db.organization.create({ data: { name: `Cong ty khac ${tag}` } });
  const adminRole = await roleWith('SUPER_ADMIN', ['reports.view', 'users.view']);
  const userRole = await roleWith('USER', ['tracking.view']);
  const keeperRole = await roleWith(`Thu kho ${tag}`, ['tracking.view'], org.id); // a role the owner named, in this company
  const deptA = await db.department.create({ data: { name: `Ban A ${tag}`, organizationId: org.id } });
  const deptB = await db.department.create({ data: { name: `Ban B ${tag}`, organizationId: org.id } });
  const team = await db.team.create({ data: { name: `To xe ${tag}`, organizationId: org.id, departmentId: deptA.id } });
  const mk = (key: string, role: string, roleId: string, organizationId: string, extra: Record<string, unknown> = {}) => db.user.create({ data: {
    username: `${key}_${tag}`, password: hash, organizationId, role, roleId, fullName: `Nguoi ${key} ${tag}`, employeeCode: `${key}${tag}`.toUpperCase(), ...extra,
  } });
  const boss = await mk('boss', 'SUPER_ADMIN', adminRole.id, org.id);
  const a = await mk('a', 'USER', keeperRole.id, org.id, { departmentId: deptA.id, teamId: team.id, allowTrackingWithoutShift: true });
  // a team id kept without a department: the composite relation finds no team, so no team name (the only mismatch the FK allows)
  const b = await mk('b', 'USER', userRole.id, org.id, { teamId: team.id, department: `Kho cu ${tag}`, allowTrackingWithoutShift: true });
  const c = await mk('c', 'USER', userRole.id, org.id, { departmentId: deptB.id });
  const stranger = await mk('s', 'SUPER_ADMIN', adminRole.id, other.id, { allowTrackingWithoutShift: true });
  const ago = (ms: number) => new Date(Date.now() - ms);
  const point = (userId: string, organizationId: string, latitude: number, at: Date) => db.location.create({ data: { userId, organizationId, latitude, longitude: 2.5, accuracy: 5, deviceTime: at } });
  await point(a.id, org.id, 1.1, ago(300000));
  await point(a.id, org.id, 1.3, ago(60000)); // A's newest
  await point(a.id, org.id, 1.2, ago(180000));
  await point(stranger.id, other.id, 9.9, ago(30000)); // newer, but in another company
  await db.attendance.create({ data: { userId: c.id, organizationId: org.id, startTime: ago(600000), startLatitude: 2.2, startLongitude: 2.5 } });
  await point(c.id, org.id, 2.2, ago(120000));
  await db.checkin.create({ data: { userId: c.id, organizationId: org.id, deviceTime: ago(90000), latitude: 2.2, longitude: 2.5 } });

  const bossLogin = await login(boss.username);
  const tokens = { boss: bossLogin.token, a: (await login(a.username)).token, b: (await login(b.username)).token, stranger: (await login(stranger.username)).token };
  console.log(`(Vietnam time ${Math.floor(vnSec / 3600)}:${String(Math.floor(vnSec / 60) % 60).padStart(2, '0')}: ${inHours ? 'positions must show' : offHours ? 'positions must be hidden' : 'near an edge of the hours'})`);

  await test('nhân viên: role, department and team names as before, also a team kept without a department and an old text department', async () => {
    const r = await call('GET', '/admin/employees', tokens.boss);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const of = (id: string) => r.json.find((e: any) => e.id === id);
    assert.deepEqual([of(a.id).roleName, of(a.id).department, of(a.id).team], [`Thu kho ${tag}`, `Ban A ${tag}`, `To xe ${tag}`]);
    assert.deepEqual([of(b.id).roleName, of(b.id).department, of(b.id).team], ['USER', `Kho cu ${tag}`, null]);
    assert.deepEqual([of(c.id).roleName, of(c.id).department, of(c.id).team], ['USER', `Ban B ${tag}`, null]);
    assert.equal(of(boss.id).department, 'Chưa phân ban');
    assert.ok(!r.json.some((e: any) => e.id === stranger.id), 'nobody from another company');
  });

  await test('nhân viên: each person shows their own newest point, never a point of someone else or of another company', async () => {
    const r = await call('GET', '/admin/employees', tokens.boss);
    const of = (id: string) => r.json.find((e: any) => e.id === id);
    assert.equal(of(b.id).lastKnownLocation, null, 'B sent no point');
    const shown = [of(a.id).lastKnownLocation, of(c.id).lastKnownLocation];
    if (inHours) assert.deepEqual(shown.map(p => p?.latitude), [1.3, 2.2]);
    if (offHours) assert.deepEqual(shown, [null, null]);
    shown.forEach((p, i) => { if (p) assert.equal(p.latitude, [1.3, 2.2][i]); });
    const mine = await call('GET', '/admin/employees', tokens.stranger);
    assert.equal(mine.status, 200);
    assert.deepEqual(mine.json.map((e: any) => e.id), [stranger.id]);
    if (inHours) assert.equal(mine.json[0].lastKnownLocation.latitude, 9.9);
  });

  await test('/auth/me: company, department, team and role code read alongside the account, as before', async () => {
    const me = await call('GET', '/auth/me', tokens.a);
    assert.equal(me.status, 200, JSON.stringify(me.json));
    const u = me.json.user;
    assert.deepEqual([u.organizationName, u.departmentName, u.teamName, u.role], [`Cong ty thu ${tag}`, `Ban A ${tag}`, `To xe ${tag}`, 'EMPLOYEE']);
    const other = (await call('GET', '/auth/me', tokens.b)).json.user;
    assert.deepEqual([other.departmentName, other.teamName, other.role], [`Kho cu ${tag}`, null, 'EMPLOYEE']);
    assert.equal((await call('GET', '/auth/me', tokens.boss)).json.user.role, 'SUPER_ADMIN');
  });

  await test('tổng quan: the names in the recent lists come with the list, for the right person', async () => {
    const r = await call('GET', '/admin/dashboard', tokens.boss);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const ofC = (r.json.recentActivities || []).filter((x: any) => x && x.userId === c.id);
    assert.ok(ofC.every((x: any) => x.userName === `Nguoi c ${tag}`), JSON.stringify(ofC));
    if (inHours) assert.deepEqual(ofC.map((x: any) => x.type).sort(), ['CHECK_IN', 'START_SHIFT']);
    assert.ok(!JSON.stringify(r.json).includes(`Nguoi s ${tag}`), 'nobody from another company');
  });

  await test('Server-Timing: total ms and database calls on a signed-in answer; nothing on login or a refused token', async () => {
    const me = await call('GET', '/auth/me', tokens.a);
    const m = /^total;dur=(\d+\.\d), db;dur=(\d+\.\d);desc="queries=(\d+)"$/.exec(me.timing || '');
    assert.ok(m, `header: ${me.timing}`);
    assert.ok(Number(m![3]) >= 1 && Number(m![2]) <= Number(m![1]), me.timing!);
    assert.equal(bossLogin.timing, null);
    const refused = await call('GET', '/auth/me', 'not-a-token');
    assert.equal(refused.status, 401);
    assert.equal(refused.timing, null);
  });

  await test('CORS: the browser may keep a preflight answer for 2 hours', async () => {
    const r = await fetch(base() + '/auth/me', { method: 'OPTIONS', headers: { origin: WEB_ORIGIN, 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
    assert.ok(r.status === 204 || r.status === 200, String(r.status));
    assert.equal(r.headers.get('access-control-allow-origin'), WEB_ORIGIN);
    assert.equal(r.headers.get('access-control-max-age'), '7200');
  });

  await test('phiên: after logout the same token is refused on its next request; another device of the same person keeps working', async () => {
    const phone = (await login(a.username)).token;
    assert.equal((await call('GET', '/auth/me', tokens.a)).status, 200);
    assert.equal((await call('GET', '/auth/me', phone)).status, 200); // both sessions now sit in the 30 s cache
    assert.equal((await call('POST', '/auth/logout', tokens.a)).status, 200);
    const after = await call('GET', '/auth/me', tokens.a);
    assert.equal(after.status, 401);
    assert.equal(after.json.code, 'SESSION_REVOKED');
    assert.equal((await call('GET', '/auth/me', phone)).status, 200);
    // revoking one session of the list (the other way out) holds at once too
    const list = await call('GET', '/auth/me/sessions', phone);
    const mine = list.json.data.find((s: any) => s.isCurrent);
    assert.equal((await call('DELETE', `/auth/me/sessions/${mine.id}`, phone)).status, 200);
    assert.equal((await call('GET', '/auth/me', phone)).status, 401);
  });

  await test('phiên: lastSeenAt is written at most once per 5 minutes per session, and again after that', async () => {
    const where = { tokenHash: sessionTokenHash(tokens.b) };
    const old = new Date(Date.now() - 6 * 60000);
    await db.authSession.update({ where, data: { lastSeenAt: old } });
    forgetAuthSessions(); // as after 30 s: the next request reads the row again
    assert.equal((await call('GET', '/auth/me', tokens.b)).status, 200);
    const seen = (await db.authSession.findUnique({ where })).lastSeenAt;
    assert.ok(seen.getTime() > Date.now() - 60000, 'written: it was 6 minutes old');
    for (let i = 0; i < 3; i++) assert.equal((await call('GET', '/auth/me', tokens.b)).status, 200);
    forgetAuthSessions();
    assert.equal((await call('GET', '/auth/me', tokens.b)).status, 200);
    assert.equal((await db.authSession.findUnique({ where })).lastSeenAt.getTime(), seen.getTime(), 'not written again within 5 minutes');
  });

  await test('quyền: an employee still gets 403 on the boards', async () => {
    assert.equal((await call('GET', '/admin/employees', tokens.b)).status, 403);
    assert.equal((await call('GET', '/admin/dashboard', tokens.b)).status, 403);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed (B255 fast reads; real PostgreSQL)`);
  process.exit(failed.length ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
