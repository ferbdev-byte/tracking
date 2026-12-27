/**
 * Giao việc, Bảng công của tôi and leave-decision notices (owner request 04/11/2026), end to end:
 * real Express app, real login/JWT/session/RBAC, real PostgreSQL, storage mocked to local disk.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@127.0.0.1:55437/p0test npx tsx tests/task-assignment-http.test.ts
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
process.env.TEST_MODE_MOCK_STORAGE = 'true';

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
async function http(who: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, json };
}
async function upload(who: string, path: string, photos: number, note?: string) {
  const form = new FormData();
  for (let i = 0; i < photos; i++) form.append('photos', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0xe0, i])], { type: 'image/jpeg' }), `p${i}.jpg`);
  if (note) form.append('note', note);
  const res = await fetch(base() + path, { method: 'POST', headers: { authorization: `Bearer ${tokens[who]}` }, body: form });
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

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `task-${tag}` } });
  const deptA = await db.department.create({ data: { name: `Kinh doanh ${tag}`, organizationId: org.id } });
  const deptB = await db.department.create({ data: { name: `Kho ${tag}`, organizationId: org.id } });
  const mgrRole = await roleWith('MANAGER', ['tracking.view', 'tracking.history', 'leave.approve', 'leave.view']);
  const userRole = await roleWith('USER', ['tracking.view', 'leave.create', 'leave.view']);
  const adminRole = await roleWith('ADMIN', ['tracking.view', 'leave.approve', 'leave.view']);
  const mk = async (key: string, role: string, roleId: string, departmentId: string | null) => db.user.create({ data: {
    username: `${key}_${tag}`, password: hash, organizationId: org.id, role, roleId, departmentId, fullName: key, employeeCode: `${key}${tag}`.toUpperCase(),
  } });
  const mgr = await mk('Tuấn', 'MANAGER', mgrRole.id, null);
  const emp = await mk('Chi', 'USER', userRole.id, deptA.id);
  const outsider = await mk('Kho', 'USER', userRole.id, deptB.id);
  const admin = await mk('Admin', 'ADMIN', adminRole.id, null);
  await db.managerAssignment.create({ data: { userId: mgr.id, organizationId: org.id, departmentId: deptA.id } });
  for (const [key, u] of Object.entries({ mgr, emp, outsider, admin })) {
    const r = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: (u as any).username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const notes = (userId: string, type: string) => db.notification.findMany({ where: { userId, type }, orderBy: { timestamp: 'desc' } });
  const settle = () => new Promise(r => setTimeout(r, 300)); // notifications are fire-and-forget

  let photoTaskId = '', plainTaskId = '';

  await test('giao việc: manager assigns to someone in their department (201) and the assignee is notified', async () => {
    const due = '2026-11-05T11:30:00+07:00';
    const r = await http('mgr', 'POST', '/tasks', { name: 'Chụp kệ hàng Co.op', description: 'Chụp đủ 3 kệ', assigneeIds: [emp.id], dueAt: due, requirePhoto: true });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.data.length, 1);
    const t = r.json.data[0];
    photoTaskId = t.id;
    assert.equal(t.assignedTo, emp.id);
    assert.equal(t.createdById, mgr.id);
    assert.equal(t.requirePhoto, true);
    assert.equal(new Date(t.dueAt).toISOString(), new Date(due).toISOString());
    assert.equal(t.completionPhotos, undefined, 'photo keys never leave the server');
    await settle();
    const n = await notes(emp.id, 'TASK_ASSIGNED');
    assert.equal(n.length, 1);
    assert.match(n[0].title, /Việc mới: Chụp kệ hàng Co\.op/);
    assert.match(n[0].body, /Tuấn giao · hạn 11:30 05\/11/);
    const plain = await http('mgr', 'POST', '/tasks', { name: 'Gặp khách mới', assigneeIds: [emp.id] });
    assert.equal(plain.status, 201);
    plainTaskId = plain.json.data[0].id;
  });

  await test('giao việc: outside the manager\'s scope is 403 and creates nothing; staff cannot assign to others', async () => {
    const before = await db.task.count({ where: { organizationId: org.id } });
    assert.equal((await http('mgr', 'POST', '/tasks', { name: 'X', assigneeIds: [emp.id, outsider.id] })).status, 403);
    assert.equal((await http('emp', 'POST', '/tasks', { name: 'X', assigneeIds: [mgr.id] })).status, 403);
    assert.equal(await db.task.count({ where: { organizationId: org.id } }), before, 'all-or-nothing');
    assert.equal((await http('mgr', 'POST', '/tasks', { name: '  ', assigneeIds: [emp.id] })).status, 400);
    assert.equal((await http('mgr', 'POST', '/tasks', { name: 'X', assigneeIds: [] })).status, 400);
    const self = await http('emp', 'POST', '/tasks', { name: 'Việc tự ghi', assigneeIds: [emp.id] });
    assert.equal(self.status, 201, 'staff may note a task for themselves');
    await settle();
    assert.equal((await notes(emp.id, 'TASK_ASSIGNED')).length, 2, 'no notice for a self-assigned task');
  });

  await test('Đã giao and Của tôi: names on both sides', async () => {
    const mine = await http('mgr', 'GET', '/tasks/assigned');
    assert.equal(mine.status, 200);
    assert.deepEqual(mine.json.data.map((t: any) => t.assigneeName).sort(), ['Chi', 'Chi']);
    const theirs = await http('emp', 'GET', `/tasks/${emp.id}`);
    assert.equal(theirs.status, 200);
    const t = theirs.json.find((x: any) => x.id === photoTaskId);
    assert.equal(t.createdByName, 'Tuấn');
    assert.equal(t.photoCount, 0);
    assert.equal((await http('outsider', 'GET', '/tasks/assigned')).json.data.length, 0);
  });

  await test('báo xong: a photo task refuses a plain status change (409) and an empty upload (400)', async () => {
    const r = await http('emp', 'PUT', `/tasks/${photoTaskId}/status`, { status: 'COMPLETED' });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, 'PHOTO_REQUIRED');
    assert.equal((await upload('emp', `/tasks/${photoTaskId}/complete`, 0)).status, 400);
    assert.equal((await upload('mgr', `/tasks/${photoTaskId}/complete`, 1)).status, 403, 'only the assignee reports done');
    assert.equal((await db.task.findUnique({ where: { id: photoTaskId } })).status, 'PENDING');
  });

  await test('báo xong with photos and a note: stored, assigner notified, photos visible to the assigner only', async () => {
    const r = await upload('emp', `/tasks/${photoTaskId}/complete`, 2, 'Đủ 3 kệ, hết 2 mặt hàng');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.data.status, 'COMPLETED');
    assert.equal(r.json.data.photoCount, 2);
    assert.ok(r.json.data.completedAt);
    const row = await db.task.findUnique({ where: { id: photoTaskId } });
    assert.equal(row.completionNote, 'Đủ 3 kệ, hết 2 mặt hàng');
    assert.equal(row.completionPhotos.length, 2);
    assert.ok(row.completionPhotos.every((k: string) => k.startsWith(`${org.id}/tasks/${photoTaskId}/`)));
    await settle();
    const n = await notes(mgr.id, 'TASK_DONE');
    assert.equal(n.length, 1);
    assert.match(n[0].title, /Chi đã xong: Chụp kệ hàng Co\.op/);
    assert.equal(n[0].body, 'Đủ 3 kệ, hết 2 mặt hàng');
    const photos = await http('mgr', 'GET', `/tasks/${photoTaskId}/photos`);
    assert.equal(photos.status, 200);
    assert.equal(photos.json.data.length, 2);
    assert.equal((await http('outsider', 'GET', `/tasks/${photoTaskId}/photos`)).status, 403);
    const again = await upload('emp', `/tasks/${photoTaskId}/complete`, 1);
    assert.equal(again.status, 200, 'a retry after a lost response is not an error');
    assert.equal(again.json.data.photoCount, 2, 'and does not add photos');
  });

  await test('báo xong without photos on a plain task: status route sets completedAt and notifies once', async () => {
    const r = await http('emp', 'PUT', `/tasks/${plainTaskId}/status`, { status: 'COMPLETED' });
    assert.equal(r.status, 200);
    assert.ok(r.json.completedAt);
    await http('emp', 'PUT', `/tasks/${plainTaskId}/status`, { status: 'COMPLETED' });
    await settle();
    assert.equal((await notes(mgr.id, 'TASK_DONE')).length, 2, 'one notice per task, not per call');
  });

  await test('bảng công của tôi: own days only, managers included, other users\' rows never leak', async () => {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
    const start = new Date(`${day}T07:40:00+07:00`), end = new Date(`${day}T17:30:00+07:00`);
    for (const u of [emp, mgr, outsider]) await db.attendance.create({ data: { userId: u.id, organizationId: org.id, startTime: start, endTime: end, startLatitude: 10, startLongitude: 105 } });
    const r = await http('emp', 'GET', `/me/timesheet?startDate=${day}&endDate=${day}&userId=${outsider.id}`);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.ok(r.json.details.length >= 1);
    assert.ok(r.json.details.every((d: any) => d.userId === emp.id), 'userId in the query is ignored');
    assert.equal(r.json.summary.length, 1);
    assert.equal(r.json.summary[0].userId, emp.id);
    const m = await http('mgr', 'GET', `/me/timesheet?startDate=${day}&endDate=${day}`);
    assert.equal(m.status, 200);
    assert.equal(m.json.summary[0].userId, mgr.id, 'MANAGER sees their own công (admin report filters MANAGER out)');
    assert.equal((await http('emp', 'GET', '/me/timesheet')).status, 400);
    assert.equal((await http('emp', 'GET', `/admin/timesheet-range?startDate=${day}&endDate=${day}`)).status, 403, 'the admin report stays closed');
  });

  await test('đơn nghỉ: the requester is notified when it is approved or rejected', async () => {
    const mkLeave = (d: string) => db.leaveRequest.create({ data: { userId: emp.id, organizationId: org.id, type: 'ANNUAL', startDate: new Date(`${d}T00:00:00Z`), endDate: new Date(`${d}T00:00:00Z`), reason: 'Việc nhà' } });
    const a = await mkLeave('2026-11-07'), b = await mkLeave('2026-11-09');
    assert.equal((await http('admin', 'PUT', `/leaves/${a.id}/status`, { status: 'APPROVED' })).status, 200);
    const bulk = await http('admin', 'POST', '/leaves/bulk-decision', { ids: [b.id], status: 'REJECTED', rejectReason: 'Trùng lịch kiểm kho' });
    assert.equal(bulk.status, 200, JSON.stringify(bulk.json));
    await settle();
    const n = (await notes(emp.id, 'LEAVE_DECISION')).map((x: any) => `${x.title} | ${x.body}`).sort();
    assert.deepEqual(n, ['Đơn nghỉ ngày 07/11 đã được duyệt | Bấm để xem đơn nghỉ', 'Đơn nghỉ ngày 09/11 bị từ chối | Lý do: Trùng lịch kiểm kho']);
  });

  await test('giao việc with điểm cần đến: points are stored in order; bad points are 400 and create nothing', async () => {
    const r = await http('mgr', 'POST', '/tasks', { name: 'Đi 2 đại lý', assigneeIds: [emp.id], points: [
      { name: 'Đại lý Minh Phát', latitude: 10.0125, longitude: 105.0809 }, { name: 'Co.op Rạch Giá', latitude: 10.02, longitude: 105.09 }] });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.deepEqual(r.json.data[0].points.map((p: any) => [p.order, p.name, p.status]), [[0, 'Đại lý Minh Phát', 'PENDING'], [1, 'Co.op Rạch Giá', 'PENDING']]);
    const mine = await http('emp', 'GET', `/tasks/${emp.id}`);
    assert.equal(mine.json.find((t: any) => t.id === r.json.data[0].id).points.length, 2);
    const before = await db.task.count({ where: { organizationId: org.id } });
    assert.equal((await http('mgr', 'POST', '/tasks', { name: 'X', assigneeIds: [emp.id], points: [{ name: 'Sai', latitude: 200, longitude: 0 }] })).status, 400);
    assert.equal((await http('mgr', 'POST', '/tasks', { name: 'X', assigneeIds: [emp.id], points: Array.from({ length: 11 }, (_, i) => ({ name: `P${i}`, latitude: 10, longitude: 105 })) })).status, 400);
    assert.equal(await db.task.count({ where: { organizationId: org.id } }), before);
  });

  await test('điểm làm việc: every signed-in user reads active places of their own organization only', async () => {
    const other = await db.organization.create({ data: { name: `other-${tag}` } });
    await db.geofence.create({ data: { organizationId: org.id, name: 'Văn phòng Rạch Giá', centerLat: 10.01, centerLng: 105.08, radius: 150 } });
    await db.geofence.create({ data: { organizationId: org.id, name: 'Kho Châu Thành', polygon: { type: 'Polygon', coordinates: [[[105.1, 10.0], [105.2, 10.0], [105.2, 10.1], [105.1, 10.0]]] } } });
    await db.geofence.create({ data: { organizationId: org.id, name: 'Đã tắt', centerLat: 1, centerLng: 1, radius: 10, isActive: false } });
    await db.geofence.create({ data: { organizationId: org.id, name: 'Thiếu hình', isActive: true } });
    await db.geofence.create({ data: { organizationId: other.id, name: 'Công ty khác', centerLat: 1, centerLng: 1, radius: 10 } });
    const r = await http('emp', 'GET', '/places');
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.data.map((p: any) => p.name), ['Kho Châu Thành', 'Văn phòng Rạch Giá']);
    const kho = r.json.data.find((p: any) => p.name === 'Kho Châu Thành');
    assert.deepEqual(kho.polygon[0], [105.1, 10.0]);
    assert.equal((await http(null, 'GET', '/places')).status, 401);
  });

  await test('NV1 (B258): kế toán không nhận việc: the admin (whole company) gets 400 with the reason, nothing is created, no notice', async () => {
    const acct = await mk('KeToan', 'ACCOUNTANT', (await roleWith('ACCOUNTANT', [])).id, null);
    const before = await db.task.count({ where: { organizationId: org.id } });
    const r = await http('admin', 'POST', '/tasks', { name: 'Đối chiếu sổ', assigneeIds: [emp.id, acct.id] });
    assert.equal(r.status, 400, JSON.stringify(r.json));
    assert.match(r.json.error, /Kế toán không nhận việc/);
    assert.equal(await db.task.count({ where: { organizationId: org.id } }), before, 'all-or-nothing');
    assert.equal((await http('mgr', 'POST', '/tasks', { name: 'X', assigneeIds: [acct.id] })).status, 403, "outside the manager's scope stays 403");
    await settle();
    assert.equal((await notes(acct.id, 'TASK_ASSIGNED')).length, 0);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
