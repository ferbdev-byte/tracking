/**
 * B259 (B258 found it, D1 and D2), the owner's rules of 27/12 16:05: the employee sends a salary advance request from the phone
 * with the amount they type (whole VND above 0) and an optional note. No limit, no preset amounts. One request waits per person;
 * to change the amount they cancel it first. The accountant or the owner presses Duyệt (the usual advance, waiting for the
 * transfer, then "Đã chuyển khoản" as before) or Từ chối with a reason the employee sees. The system never moves money.
 * End to end on the real Express app and real PostgreSQL: right person, wrong person (403), another company (404), pressing
 * twice, sends and presses at the same moment.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/salary-advance-request-http.test.ts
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
const PASSWORD = `XU-${randomUUID().slice(0, 12)}`;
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
async function call(token: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text, headers: r.headers };
}
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
// what the phone calls (apps/mobile/src/api/salaryAdvance.ts)
const send = (token: string, id: string, amount: string, note?: string, extra: Record<string, unknown> = {}) =>
  call(token, 'POST', '/salary-advances/mine/requests', { id, amount, ...(note === undefined ? {} : { note }), ...extra });
const mine = (token: string) => call(token, 'GET', '/salary-advances/mine/requests');
const cancel = (token: string, id: string) => call(token, 'POST', `/salary-advances/mine/requests/${id}/cancel`);
// what the accountant presses (web Kế toán › Ứng lương, and Cần làm)
const approve = (token: string, id: string) => call(token, 'POST', `/accounting/salary-advances/requests/${id}/approve`);
const refuse = (token: string, id: string, reason?: unknown) => call(token, 'POST', `/accounting/salary-advances/requests/${id}/refuse`, reason === undefined ? {} : { reason });
const requestsOf = (org: string) => db.$queryRawUnsafe(`SELECT "id","userId","amount"::text AS amount,COALESCE("note",'') AS note,"status","decidedBy","advanceId","refuseReason" FROM "SalaryAdvanceRequest" WHERE "organizationId"=$1 ORDER BY "createdAt","id"`, org) as Promise<any[]>;
const advancesOf = (org: string) => db.$queryRawUnsafe(`SELECT "id","userId","amount"::text AS amount,"status" FROM "SalaryAdvance" WHERE "organizationId"=$1 ORDER BY "createdAt","id"`, org) as Promise<any[]>;
const group = async (token: string) => {
  const r = await call(token, 'GET', '/accounting/tasks');
  assert.equal(r.status, 200, r.text);
  return (r.json.groups as any[]).find((g) => g.id === 'SALARY_ADVANCE_REQUEST') ?? { total: 0, items: [] };
};

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const empRole = await systemRole('EMPLOYEE');
  const accRole = await systemRole('ACCOUNTANT');
  const itRole = await systemRole('IT');
  const orgA = (await db.organization.create({ data: { name: `xu-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `xu-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Nhân viên ${key.toUpperCase()}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  const u = {
    kt: await mk('kt', orgA, 'ACCOUNTANT', accRole.id), kt2: await mk('kt2', orgA, 'ACCOUNTANT', accRole.id), sa: await mk('sa', orgA, 'SUPER_ADMIN', null),
    it: await mk('it', orgA, 'IT', itRole.id), e1: await mk('e1', orgA, 'USER', empRole.id), e2: await mk('e2', orgA, 'USER', empRole.id),
    e3: await mk('e3', orgA, 'USER', empRole.id),
    x: await mk('x', orgB, 'USER', empRole.id), ktB: await mk('ktb', orgB, 'ACCOUNTANT', accRole.id), saB: await mk('sab', orgB, 'SUPER_ADMIN', null),
  };
  const t = Object.fromEntries(await Promise.all(Object.entries(u).map(async ([k, v]) => [k, await login(v.username)]))) as Record<keyof typeof u, string>;

  const r1 = randomUUID();
  await test('send: the amount the employee typed and a note; 201; no money is recorded; bad amounts and notes are 400', async () => {
    const r = await send(t.e1, r1, '1500000', 'Sửa xe');
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.id, r.json.amount, r.json.status], [r1, '1500000', 'WAITING']);
    for (const [amount, note] of [['0', ''], ['-5', ''], ['1500.5', ''], ['1.500.000', ''], ['nhiều', ''], ['', ''], ['500000', 'x'.repeat(501)]]) {
      const bad = await send(t.e2, randomUUID(), amount, note);
      assert.equal(bad.status, 400, `${amount} / ${note.length} → ${bad.status} ${bad.text}`);
    }
    assert.equal((await send(t.e2, 'abc', '500000')).status, 400, 'a made-up id');
    const rows = await requestsOf(orgA);
    assert.deepEqual(rows.map((x) => [x.userId, x.amount, x.note, x.status]), [[u.e1.id, '1500000', 'Sửa xe', 'WAITING']]);
    assert.equal((await advancesOf(orgA)).length, 0, 'a request is not an advance');
    assert.equal(await db.accountingEntry.count({ where: { organizationId: orgA } }), 0, 'a request records no money');
  });

  await test('D2: the same id sent again answers the first request; another request while one waits is 409 with the waiting one', async () => {
    const again = await send(t.e1, r1, '9000000', 'khác');
    assert.equal(again.status, 200, again.text);
    assert.deepEqual([again.json.id, again.json.amount, again.json.status], [r1, '1500000', 'WAITING'], 'the first amount is kept');
    const second = await send(t.e1, randomUUID(), '500000');
    assert.equal(second.status, 409, second.text);
    assert.equal(second.json.code, 'REQUEST_WAITING');
    assert.deepEqual([second.json.waiting.id, second.json.waiting.amount], [r1, '1500000']);
    assert.match(second.json.error, /hủy/i, 'says how to change the amount');
    assert.equal((await requestsOf(orgA)).length, 1);
  });

  await test('a double tap and sends at the same moment: 10 with one id and 10 with new ids each keep one waiting request', async () => {
    const one = randomUUID();
    const same = await Promise.all(Array.from({ length: 10 }, () => send(t.e2, one, '700000')));
    assert.deepEqual(same.map((r) => r.status).sort(), [200, 200, 200, 200, 200, 200, 200, 200, 200, 201], JSON.stringify(same.map((r) => r.json)));
    const many = await Promise.all(Array.from({ length: 10 }, () => send(t.e3, randomUUID(), '1000000')));
    assert.deepEqual(many.map((r) => r.status).sort(), [201, 409, 409, 409, 409, 409, 409, 409, 409, 409], JSON.stringify(many.map((r) => r.json)));
    const rows = await requestsOf(orgA);
    assert.equal(rows.filter((x) => x.userId === u.e2.id).length, 1);
    assert.equal(rows.filter((x) => x.userId === u.e3.id).length, 1);
  });

  await test('an employee sends only for themselves: a userId or company in the body is ignored; an id someone else used is 409', async () => {
    const r = await send(t.x, r1, '500000', undefined);
    assert.equal(r.status, 409, r.text);
    assert.equal(r.json.code, 'REQUEST_ID_TAKEN');
    assert.ok(!r.text.includes(u.e1.id) && !r.text.includes('1500000'), 'nothing about the other request leaks');
    const own = await send(t.x, randomUUID(), '200000', undefined, { userId: u.e1.id, organizationId: orgA });
    assert.equal(own.status, 201, own.text);
    assert.deepEqual((await requestsOf(orgB)).map((x) => x.userId), [u.x.id]);
    assert.equal((await requestsOf(orgA)).filter((x) => x.userId === u.e1.id).length, 1);
  });

  await test('the employee sees only their own requests, private and not cached; cancels their own waiting one; others get 404', async () => {
    const r = await mine(t.e1);
    assert.equal(r.status, 200, r.text);
    assert.match(String(r.headers.get('cache-control')), /no-store/);
    assert.deepEqual(r.json.data.map((x: any) => [x.id, x.amount, x.note, x.status]), [[r1, '1500000', 'Sửa xe', 'WAITING']]);
    assert.ok(!(await mine(t.e2)).json.data.some((x: any) => x.id === r1));
    assert.equal((await cancel(t.e2, r1)).status, 404, 'another employee');
    assert.equal((await cancel(t.x, r1)).status, 404, 'another company');
    assert.equal((await cancel(t.e1, 'abc')).status, 400);
    const c = await cancel(t.e1, r1);
    assert.equal(c.status, 200, c.text);
    assert.deepEqual([c.json.status, c.json.already], ['CANCELLED', false]);
    const again = await cancel(t.e1, r1);
    assert.deepEqual([again.status, again.json.already], [200, true]);
    assert.equal((await mine(t.e1)).json.data[0].status, 'CANCELLED');
    assert.equal(await db.auditLog.count({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_REQUEST_CANCELLED' } }), 1);
    assert.equal((await approve(t.kt, r1)).status, 409, 'a cancelled request cannot be approved');
  });

  const r2 = randomUUID();
  await test('Cần làm: the accountant and the owner see the waiting requests with Duyệt; staff and IT cannot read them; another company sees none', async () => {
    assert.equal((await send(t.e1, r2, '2000000', 'Đóng học cho con')).status, 201, 'after cancelling, a new amount can be sent');
    for (const who of [t.kt, t.sa]) {
      const g = await group(who);
      const one = g.items.find((i: any) => i.id === r2);
      assert.deepEqual([one.party, one.amount, one.action.label, one.action.target.type, one.action.target.id], ['Nhân viên E1', '2000000', 'Duyệt', 'SALARY_ADVANCE_REQUEST', r2]);
    }
    const list = await call(t.kt, 'GET', '/accounting/salary-advances/requests');
    assert.equal(list.status, 200, list.text);
    const row = list.json.data.find((x: any) => x.id === r2);
    assert.deepEqual([row.employeeName, row.amount, row.note], ['Nhân viên E1', '2000000', 'Đóng học cho con']);
    assert.ok(!list.json.data.some((x: any) => x.id === r1), 'a cancelled request is not waiting');
    const other = await group(t.ktB);
    assert.ok(!other.items.some((i: any) => i.id === r2), 'another company sees none of them');
    assert.equal(other.total, (await requestsOf(orgB)).filter((x) => x.status === 'WAITING').length, 'only its own');
    for (const who of [t.e1, t.it]) assert.equal((await call(who, 'GET', '/accounting/salary-advances/requests')).status, 403);
  });

  await test('roles and companies: staff and IT cannot approve or refuse (403); another company gets 404; nothing changes', async () => {
    for (const who of [t.e1, t.it]) {
      assert.equal((await approve(who, r2)).status, 403);
      assert.equal((await refuse(who, r2, 'không')).status, 403);
    }
    for (const who of [t.ktB, t.saB]) {
      assert.equal((await approve(who, r2)).status, 404);
      assert.equal((await refuse(who, r2, 'không')).status, 404);
    }
    assert.equal((await approve(t.kt, 'abc')).status, 400);
    assert.equal((await requestsOf(orgA)).find((x) => x.id === r2).status, 'WAITING');
    assert.equal((await advancesOf(orgA)).length + (await advancesOf(orgB)).length, 0);
  });

  await test('Duyệt by two accountants at the same moment: one advance waiting for the transfer, the employee told once; again answers the first', async () => {
    const both = await Promise.all([approve(t.kt, r2), approve(t.kt2, r2)]);
    assert.deepEqual(both.map((r) => r.status), [200, 200], JSON.stringify(both.map((r) => r.json)));
    assert.deepEqual(both.map((r) => r.json.already).sort(), [false, true]);
    const adv = (await advancesOf(orgA)).filter((a) => a.userId === u.e1.id);
    assert.deepEqual(adv.map((a) => [a.amount, a.status]), [['2000000', 'WAITING_TRANSFER']]);
    assert.ok(both.every((r) => r.json.advanceId === adv[0].id));
    const row = (await requestsOf(orgA)).find((x) => x.id === r2);
    assert.deepEqual([row.status, row.advanceId], ['APPROVED', adv[0].id]);
    assert.ok([u.kt.id, u.kt2.id].includes(row.decidedBy));
    const told = await db.notification.findMany({ where: { userId: u.e1.id, type: 'SALARY_ADVANCE' } });
    assert.equal(told.length, 1);
    assert.equal(told[0].body, 'Kế toán đã ghi nhận ứng lương 2.000.000 đ của bạn. Đang chờ chuyển khoản.');
    const again = await approve(t.sa, r2);
    assert.deepEqual([again.status, again.json.already, again.json.advanceId], [200, true, adv[0].id]);
    assert.equal((await advancesOf(orgA)).length, 1);
    // the usual F5 list: the accountant marks "Đã chuyển khoản" there after the real transfer outside the app
    const list = await call(t.kt, 'GET', '/accounting/salary-advances');
    assert.ok(list.json.data.some((a: any) => a.id === adv[0].id && a.state === 'WAITING_TRANSFER'), list.text);
    const seen = (await mine(t.e1)).json.data.find((x: any) => x.id === r2);
    assert.deepEqual([seen.status, seen.advanceState], ['APPROVED', 'WAITING_TRANSFER']);
    assert.equal((await cancel(t.e1, r2)).status, 409, 'an approved request cannot be cancelled');
    assert.equal((await refuse(t.kt, r2, 'muộn')).status, 409, 'nor refused');
    assert.ok(!(await group(t.kt)).items.some((i: any) => i.id === r2), 'it leaves Cần làm');
    assert.equal(await db.auditLog.count({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_REQUEST_APPROVED' } }), 1);
  });

  await test('Từ chối needs a reason (400); the employee sees it and is told once; pressing again changes nothing; then no Duyệt', async () => {
    const r3 = (await requestsOf(orgA)).find((x) => x.userId === u.e2.id && x.status === 'WAITING');
    for (const reason of [undefined, '', '   ', 'x'.repeat(501)]) assert.equal((await refuse(t.kt, r3.id, reason)).status, 400, String(reason));
    const r = await refuse(t.kt, r3.id, '  Tháng này đã ứng đủ  ');
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.already, false);
    const again = await refuse(t.kt2, r3.id, 'khác');
    assert.deepEqual([again.status, again.json.already], [200, true]);
    const row = (await requestsOf(orgA)).find((x) => x.id === r3.id);
    assert.deepEqual([row.status, row.refuseReason, row.decidedBy, row.advanceId], ['REFUSED', 'Tháng này đã ứng đủ', u.kt.id, null]);
    const told = await db.notification.findMany({ where: { userId: u.e2.id, resourceId: r3.id } });
    assert.equal(told.length, 1);
    assert.equal(told[0].body, 'Kế toán không duyệt đề nghị ứng 700.000 đ của bạn. Lý do: Tháng này đã ứng đủ');
    const seen = (await mine(t.e2)).json.data.find((x: any) => x.id === r3.id);
    assert.deepEqual([seen.status, seen.refuseReason], ['REFUSED', 'Tháng này đã ứng đủ']);
    assert.equal((await approve(t.kt, r3.id)).status, 409);
    assert.equal((await advancesOf(orgA)).filter((a) => a.userId === u.e2.id).length, 0);
    assert.equal(await db.auditLog.count({ where: { organizationId: orgA, action: 'SALARY_ADVANCE_REQUEST_REFUSED' } }), 1);
    assert.equal((await send(t.e2, randomUUID(), '300000')).status, 201, 'after a refusal the employee may send again');
  });

  await test('the database keeps one waiting request per person even without the lock (unique index)', async () => {
    const r3 = (await requestsOf(orgA)).find((x) => x.userId === u.e3.id && x.status === 'WAITING');
    await assert.rejects(db.$executeRawUnsafe(`INSERT INTO "SalaryAdvanceRequest" ("id","organizationId","userId","amount") VALUES ($1,$2,$3,1000)`, randomUUID(), orgA, u.e3.id), /23505|already exists/);
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "SalaryAdvanceRequest" SET "status"='REFUSED',"decidedAt"=NOW(),"decidedBy"=$2 WHERE "id"=$1`, r3.id, u.kt.id), /check/i, 'a refusal without a reason');
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (đề nghị ứng lương trên app; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
