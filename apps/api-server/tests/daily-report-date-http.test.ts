/**
 * GET /reports?date=YYYY-MM-DD returns only that day's daily reports, inside the caller's organisation and scope.
 * The web "Đã qua 17:30 nhưng chưa nộp báo cáo ngày" alert and the notification feed ask for today's reports; before
 * the fix the date was ignored, so yesterday's report counted as today's. GET /reports without a date is unchanged.
 * Real Express app, real login/roles, real PostgreSQL.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/daily-report-date-http.test.ts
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
const PASSWORD = `DR-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.message || error}`); }
}
async function api(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
// Vietnam calendar day, offset by whole days (same rule as createDailyReport).
const day = (o = 0) => new Date(Date.now() + 7 * 3600 * 1000 + o * 86400000).toISOString().slice(0, 10);
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const idsOf = (res: { json: any }) => (res.json?.data || []).map((r: any) => r.id).sort();

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const orgA = await db.organization.create({ data: { name: `dr-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `drb-${tag}` } });
  const employeeRole = await roleRow('EMPLOYEE');
  for (const action of ['report.view', 'report.create']) {
    const p = (await db.permission.findUnique({ where: { action } })) ?? (await db.permission.create({ data: { action } }));
    await db.rolePermission.upsert({ where: { roleId_permissionId: { roleId: employeeRole.id, permissionId: p.id } }, update: {}, create: { roleId: employeeRole.id, permissionId: p.id } });
  }
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    saA: await mk('saa', 'SUPER_ADMIN', orgA.id),
    empA1: await mk('empa1', 'EMPLOYEE', orgA.id),
    empA2: await mk('empa2', 'EMPLOYEE', orgA.id),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
    empB: await mk('empb', 'EMPLOYEE', orgB.id),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const report = (who: string, d: string) => db.dailyReport.create({ data: { userId: users[who].id, organizationId: users[who].organizationId, date: asDate(d), content: `Báo cáo ${who} ${d}` } });
  const a1Today = await report('empA1', day(0));
  const a1Yesterday = await report('empA1', day(-1));
  const a2Yesterday = await report('empA2', day(-1));
  const bToday = await report('empB', day(0));

  await test('Quản trị tổ chức A, ngày hôm nay: chỉ báo cáo hôm nay của tổ chức A', async () => {
    const r = await api('saA', 'GET', `/reports?date=${day(0)}`);
    assert.equal(r.status, 200);
    assert.deepEqual(idsOf(r), [a1Today.id], 'không lẫn báo cáo hôm qua, không lẫn tổ chức B');
  });
  await test('Quản trị tổ chức A, ngày hôm qua: đúng hai báo cáo hôm qua', async () => {
    const r = await api('saA', 'GET', `/reports?date=${day(-1)}`);
    assert.equal(r.status, 200);
    assert.deepEqual(idsOf(r), [a1Yesterday.id, a2Yesterday.id].sort());
  });
  await test('Người chưa nộp hôm nay không xuất hiện trong danh sách hôm nay (cảnh báo "chưa nộp" đúng)', async () => {
    const r = await api('saA', 'GET', `/reports?date=${day(0)}`);
    assert.ok(!(r.json.data || []).some((x: any) => x.userId === users.empA2.id));
  });
  await test('Không truyền ngày: giữ như cũ (mọi ngày, chỉ tổ chức A)', async () => {
    const r = await api('saA', 'GET', '/reports');
    assert.equal(r.status, 200);
    assert.deepEqual(idsOf(r), [a1Today.id, a1Yesterday.id, a2Yesterday.id].sort());
  });
  await test('Khác tổ chức: quản trị tổ chức B chỉ thấy báo cáo của tổ chức B', async () => {
    assert.deepEqual(idsOf(await api('saB', 'GET', `/reports?date=${day(0)}`)), [bToday.id]);
    assert.deepEqual(idsOf(await api('saB', 'GET', `/reports?date=${day(-1)}`)), []);
  });
  await test('Nhân viên chỉ thấy báo cáo của mình trong ngày được hỏi', async () => {
    assert.deepEqual(idsOf(await api('empA1', 'GET', `/reports?date=${day(0)}`)), [a1Today.id]);
    assert.deepEqual(idsOf(await api('empA2', 'GET', `/reports?date=${day(0)}`)), []);
    assert.deepEqual(idsOf(await api('empA2', 'GET', `/reports?date=${day(-1)}`)), [a2Yesterday.id]);
  });
  await test('Báo cáo vừa nộp từ điện thoại hiện ngay trong danh sách hôm nay', async () => {
    const c = await api('empA2', 'POST', '/reports', { content: 'Thu gom 120 kg vỏ chai tại Chợ Mới' });
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const r = await api('saA', 'GET', `/reports?date=${day(0)}`);
    assert.deepEqual(idsOf(r), [a1Today.id, c.json.data.id].sort());
  });
  await test('Ngày sai định dạng hoặc không có thật: 400', async () => {
    for (const bad of ['abc', '2026-13-01', '2026-02-30', '06/11/2026', '']) {
      const r = await api('saA', 'GET', `/reports?date=${encodeURIComponent(bad)}`);
      assert.equal(r.status, 400, `date=${bad} → ${r.status}`);
    }
  });

  await db.dailyReport.deleteMany({ where: { organizationId: { in: [orgA.id, orgB.id] } } });
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
