/**
 * Làm lại Kế toán, đợt 5 — nhắc việc kế toán. Real Express app, real login/JWT/roles, real PostgreSQL; the reminder pass is
 * the same function the hourly job runs, with a fake push.
 * Proves: only the organisation's active ACCOUNTANT users are reminded (SUPER_ADMIN, IT, EMPLOYEE and inactive accountants
 * are not); each kind at most once a day per person, also when the pass runs again or five passes run at once; another
 * organisation's items never count and its people never see ours (404 on someone else's notification); the counts equal the
 * matching groups of /accounting/tasks; the text carries no amount, partner or line detail; nothing about money is written.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/accounting-reminders-http.test.ts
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
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { runAccountingReminders, reminderCounts } = require('../src/services/accounting/reminders');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `RM-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const api = (who: string | null, method: string, path: string, body?: unknown) => call(who, method, '/accounting' + path, body);
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600 * 1000 + o * 86400000).toISOString().slice(0, 10);
const sha = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `rm-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `rmb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string, isActive = true) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase(), isActive } });
  };
  const users: Record<string, any> = {
    acct: await mk('acct', 'ACCOUNTANT', org.id), acct2: await mk('acct2', 'ACCOUNTANT', org.id), sa: await mk('sa', 'SUPER_ADMIN', org.id),
    it: await mk('it', 'IT', org.id), emp: await mk('emp', 'EMPLOYEE', org.id), acctB: await mk('acctb', 'ACCOUNTANT', orgB.id),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
  };
  const off = await mk('acctoff', 'ACCOUNTANT', org.id, false);
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }

  /** A record through the normal steps (create → record). */
  const record = async (who: string, body: Record<string, unknown>) => {
    const id = randomUUID();
    const c = await api(who, 'POST', '/entries', { id, party: '', noParty: true, category: '', workplace: '', dueDate: '', note: '', missingDocumentReason: '', ...body });
    assert.ok([200, 201].includes(c.status), `create: ${c.status} ${JSON.stringify(c.json)}`);
    const v = (await api(who, 'GET', `/entries/${id}`)).json.entry.version;
    const p = await api(who, 'POST', `/entries/${id}/transition`, { action: 'POST', version: v, note: '' });
    assert.equal(p.status, 200, `post: ${JSON.stringify(p.json)}`);
    return id;
  };
  // org A: two debts due (one in 3 days, one overdue), one due later; two statement lines waiting; one expense without a document for 8 days
  // B116 e7708d4b: accountant entries above 5.000.000 need owner approval; keep under the limit here.
  await record('acct', { kind: 'PAYABLE', title: 'Vật tư', party: 'Công ty Vật tư Minh Phát', noParty: false, amount: '4500000', date: day(-1), dueDate: day(3), missingDocumentReason: 'Hóa đơn gửi sau' });
  await record('acct', { kind: 'RECEIVABLE', title: 'Tiền hàng', party: 'Khách hàng Hòa Bình', noParty: false, amount: '3000000', date: day(-10), dueDate: day(-2) });
  await record('acct', { kind: 'RECEIVABLE', title: 'Tiền hàng đợt 2', party: 'Khách hàng Hòa Bình', noParty: false, amount: '1000000', date: day(-1), dueDate: day(30) });
  const late = await record('acct', { kind: 'EXPENSE', title: 'Sửa máy cắt', amount: '1250000', date: day(-9), missingDocumentReason: 'Chưa có chứng từ khi ghi; bổ sung sau.' });
  await db.$executeRaw`UPDATE "AccountingEntry" SET "createdAt"=NOW()-INTERVAL '8 days' WHERE "id"=${late}`;
  await record('acct', { kind: 'EXPENSE', title: 'Mua dầu', amount: '350000', date: day(0), missingDocumentReason: 'Chưa có chứng từ khi ghi; bổ sung sau.' }); // fresh: not yet
  const acc = await api('sa', 'POST', '/accounts', { name: 'ACB doanh nghiệp', bankName: 'ACB', accountLast4: '5678', bookTreatment: 'COMPANY' });
  assert.equal(acc.status, 201, JSON.stringify(acc.json));
  // statements are imported by the SUPER_ADMIN (owner decision 06/11/2026): they never become an accountant reminder
  const imp = await api('sa', 'POST', '/bank/import', { accountId: acc.json.data.id, fileHash: sha(), rows: [
    { date: day(-2), reference: 'R1', direction: 'OUT', amount: '11000', description: 'PHI SMS BANKING' },
    { date: day(-1), reference: 'R2', direction: 'IN', amount: '2000000', description: 'KHACH HANG HOA BINH CK' },
  ] });
  assert.ok([200, 201].includes(imp.status), JSON.stringify(imp.json));
  // org B: one statement line
  const accB = await api('saB', 'POST', '/accounts', { name: 'ACB B', bankName: 'ACB', accountLast4: '9999' });
  assert.equal(accB.status, 201, JSON.stringify(accB.json));
  assert.ok([200, 201].includes((await api('saB', 'POST', '/bank/import', { accountId: accB.json.data.id, fileHash: sha(), rows: [{ date: day(-1), reference: 'B1', direction: 'OUT', amount: '77000', description: 'PHI B' }] })).status));

  const mine = async (userId: string) => (await db.$queryRaw`SELECT "id","type","title","body","resourceType","resourceId","organizationId" FROM "Notification" WHERE "userId"=${userId} AND "type"='ACCOUNTING_REMINDER' ORDER BY "resourceId","timestamp"`) as any[];
  const pushes: any[] = [];
  const push = async (userId: string, title: string, body: string, data: Record<string, unknown>) => { pushes.push({ userId, title, body, data }); };
  const moneyRows = async () => ((await db.$queryRaw`SELECT (SELECT COUNT(*) FROM "AccountingMovement" WHERE "organizationId"=${org.id})::int AS m, (SELECT COUNT(*) FROM "AccountingEntry" WHERE "organizationId"=${org.id})::int AS e`) as any[])[0];
  const before = await moneyRows();

  await test('Counts equal the matching groups of the accountant\'s /accounting/tasks (debts due, documents missing > 7 days); statement lines are never counted', async () => {
    const counts = await reminderCounts(db, org.id);
    assert.deepEqual(counts, { DEBT_DUE: 2, MISSING_DOCUMENT: 1, PAPER_EXPIRING: 0 });
    const t = await api('acct', 'GET', '/tasks');
    assert.equal(t.status, 200);
    const total = (id: string) => t.json.groups.find((g: any) => g.id === id)?.total ?? 0;
    assert.equal(counts.DEBT_DUE, total('DEBT_DUE'));
    assert.equal(counts.MISSING_DOCUMENT, total('MISSING_DOCUMENT'));
    assert.equal(total('BANK_UNCLASSIFIED') + total('BANK_TO_BOOK'), 0, 'statement lines are the SUPER_ADMIN\'s work, not the accountant\'s');
    const owner = await api('sa', 'GET', '/tasks');
    assert.equal(owner.json.groups.find((g: any) => g.id === 'BANK_UNCLASSIFIED')?.total, 2, 'the SUPER_ADMIN sees them on Hôm nay instead');
    assert.deepEqual(await reminderCounts(db, orgB.id), { DEBT_DUE: 0, MISSING_DOCUMENT: 0, PAPER_EXPIRING: 0 });
  });

  await test('Right people only: each active accountant gets one reminder per kind; SUPER_ADMIN, IT, EMPLOYEE and an inactive accountant get none', async () => {
    const r = await runAccountingReminders(db, { day: '2031-01-05', push });
    for (const who of ['acct', 'acct2']) {
      const n = await mine(users[who].id);
      assert.deepEqual(n.map((x) => x.resourceId), ['DEBT_DUE', 'MISSING_DOCUMENT'], who);
      assert.ok(n.every((x) => x.organizationId === org.id && x.resourceType === 'AccountingReminder'));
    }
    for (const who of ['sa', 'it', 'emp']) assert.equal((await mine(users[who].id)).length, 0, who);
    assert.equal((await mine(off.id)).length, 0, 'inactive accountant');
    const ours = r.created.filter((c: any) => c.organizationId === org.id);
    assert.equal(ours.length, 4);
    assert.equal(pushes.filter((p) => [users.acct.id, users.acct2.id].includes(p.userId)).length, 4, 'one push per reminder created');
    assert.ok(!pushes.some((p) => /sao kê/i.test(`${p.title} ${p.body}`)), 'no statement reminder at all');
    assert.ok(pushes.every((p) => p.data.type === 'ACCOUNTING_REMINDER'));
  });

  await test('The text carries counts only: no amount, no partner, no line or record detail', async () => {
    const texts = (await mine(users.acct.id)).map((x) => `${x.title} ${x.body}`).concat(pushes.map((p) => `${p.title} ${p.body} ${JSON.stringify(p.data)}`));
    for (const t of texts) {
      assert.ok(!/\d{4,}|\d\.\d{3}|\d\s*(đ|k\b|tr\b)|VND/i.test(t), `no amount: ${t}`);
      assert.ok(!/Minh Phát|Hòa Bình|HOA BINH|SMS|Sửa máy|Vật tư|Mua dầu/i.test(t), `no detail: ${t}`);
    }
    const debt = (await mine(users.acct.id)).find((x) => x.resourceId === 'DEBT_DUE');
    assert.equal(debt.body, 'Có 2 khoản công nợ đến hạn trong 7 ngày tới hoặc đã quá hạn. Mở Kế toán để xem.');
  });

  await test('Another organisation: its accountant is not reminded of its statement line (not the accountant\'s work) and never reads ours (404)', async () => {
    const b = await mine(users.acctB.id);
    assert.deepEqual(b, [], 'org B has a statement line but no debt or missing document: nothing to remind');
    const ours = (await mine(users.acct.id))[0];
    assert.equal((await call('acctB', 'PUT', `/notifications/${ours.id}/read`)).status, 404);
    assert.ok(!(await call('acctB', 'GET', '/notifications/my')).json.data.some((x: any) => x.id === ours.id));
    assert.ok((await call('acct', 'GET', '/notifications/my')).json.data.some((x: any) => x.id === ours.id), 'the accountant sees it in the bell');
    assert.equal((await call('sa', 'GET', '/notifications/my')).json.data.filter((x: any) => x.type === 'ACCOUNTING_REMINDER').length, 0);
    for (const who of ['it', 'emp']) assert.equal((await api(who, 'GET', '/tasks')).status, 403, `${who} cannot open what the reminder points to`);
  });

  await test('A second pass the same day reminds nobody again (database key per person, kind and day)', async () => {
    const pushed = pushes.length;
    const r = await runAccountingReminders(db, { day: '2031-01-05', push });
    assert.equal(r.created.length, 0);
    assert.equal(pushes.length, pushed);
    assert.equal((await mine(users.acct.id)).length, 2);
  });

  await test('Five passes at once on a new day: still one reminder per person and kind, one push each', async () => {
    const pushed = pushes.length;
    const all = await Promise.all(Array.from({ length: 5 }, () => runAccountingReminders(db, { day: '2031-01-06', push })));
    const created = all.flatMap((r) => r.created).filter((c: any) => [org.id, orgB.id].includes(c.organizationId));
    assert.equal(created.length, 4, 'acct 2 + acct2 2 + acctB 0');
    assert.equal(pushes.length - pushed, all.flatMap((r) => r.created).length);
    for (const who of ['acct', 'acct2']) {
      const n = await mine(users[who].id);
      assert.equal(n.length, 4, `${who}: 2 kinds × 2 days`);
    }
  });

  await test('Reminding writes nothing about money', async () => {
    assert.deepEqual(await moneyRows(), before);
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
