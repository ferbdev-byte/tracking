/**
 * Cờ ACCOUNTING_SCRAP (B242) — real Express app, real login and roles, real PostgreSQL (schema from the migrations).
 *
 * The same data is read and written with the flag on (ACCOUNTING_SCRAP=1: everything as before) and off (the default):
 * goods by weight, the old debts (phải thu / phải trả), saved rules, the "Mua hàng" label, the name guessed from a transfer,
 * debt rows of an Excel import, the debt reminder. Off: the accountant gets 404 "Phần này đã ngừng" and nothing is written;
 * the SUPER_ADMIN may still look the old data up (GET) but every write is 403; another organisation still gets 404; the
 * money flow, everyday income and spending, and payroll keep working. Back on: everything works again.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/accounting-scrap-flag-http.test.ts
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
process.env.BANK_POLLING_ENABLED = 'false';
const ON = () => { process.env.ACCOUNTING_SCRAP = '1'; };
const OFF = () => { delete process.env.ACCOUNTING_SCRAP; };

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bankRules = require('../src/services/accounting/bankRules');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const reminders = require('../src/services/accounting/reminders');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `SF-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function acc(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(`${root()}/accounting${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
/** Refused because the part has stopped: the code, and the status for that person. */
const stopped = (r: { status: number; json: any }, status: 404 | 403, what: string) => {
  assert.equal(r.status, status, `${what}: ${JSON.stringify(r.json)}`);
  assert.equal(r.json?.code, 'SCRAP_OFF', what);
};
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const T = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const M = T.slice(0, 7);
const plus = (n: number) => new Date(Date.parse(`${T}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const count = async (sql: string, ...args: unknown[]) => Number(((await db.$queryRawUnsafe(sql, ...args)) as any[])[0].n);

async function main() {
  ON();
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `scrap-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `scrapb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string, fullName: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id, 'Chủ thử'),
    acct: await mk('acct', 'ACCOUNTANT', org.id, 'Kế toán giữ tài khoản'),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id, 'Chủ B'),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(`${root()}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const made = await acc('sa', 'POST', '/accounts', { name: 'ACB công ty demo', bankName: 'ACB', accountLast4: '2468', holderType: 'COMPANY', holderNote: '', bookTreatment: 'COMPANY', confirmDistinct: true });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  const K = made.json.data;
  assert.equal((await acc('sa', 'POST', `/accounts/${K.id}/keeper`, { userId: users.acct.id, version: K.version })).status, 200);
  const partyId = (await acc('acct', 'POST', '/parties', { name: 'Cửa hàng demo' })).json.data.id;
  const line = async (text: string, cls = 'UNCLASSIFIED') => {
    const id = randomUUID();
    await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","classification")
      VALUES (${id},${org.id},${K.name},${`SF-${id.slice(0, 13)}`},${T}::date,'OUT',${BigInt(1_200_000)},${text},${users.sa.id},${K.id},${cls})`;
    return id;
  };
  const record = (who: string, kind: string, extra: Record<string, unknown> = {}) => {
    const id = randomUUID();
    return acc(who, 'POST', '/entries', { id, kind, title: `${kind} demo`, partyId, category: '', workplace: '', amount: '1500000', date: T, dueDate: '', note: '', missingDocumentReason: ['EXPENSE', 'PAYABLE'].includes(kind) ? 'Chưa có chứng từ khi ghi; bổ sung sau.' : '', ...extra })
      .then((r) => ({ ...r, id }));
  };
  const GOODS = [{ name: 'Sắt vụn demo', unit: 'kg', quantity: '100', unitPrice: '15000' }];
  const entries = () => count(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=$1`, org.id);

  // ── Flag on: everything as before, and the old data the rest of the test looks at ──
  let debt = '', goodsEntry = '', ruleId = '';
  await test('Cờ bật: công nợ, hàng hóa, quy tắc, nhãn Mua hàng, đoán người theo tên chạy như cũ', async () => {
    assert.equal((await acc('acct', 'GET', '/context')).json.scrap, true);
    const d = await record('acct', 'PAYABLE', { title: 'Nợ tiền vật tư demo', amount: '3000000', dueDate: plus(3) });
    assert.equal(d.status, 201, JSON.stringify(d.json));
    debt = d.id;
    assert.equal((await acc('acct', 'POST', `/entries/${debt}/transition`, { action: 'POST', version: 1, note: '' })).status, 200);
    const g = await record('acct', 'EXPENSE', { goods: GOODS });
    assert.equal(g.status, 201, JSON.stringify(g.json));
    goodsEntry = g.id;
    assert.equal((await acc('acct', 'GET', '/goods/recent')).status, 200);
    const rule = await acc('sa', 'POST', '/bank/rules', { id: randomUUID(), accountId: K.id, direction: 'OUT', classification: 'EXPENSE', pattern: 'phi sms demo', partyId });
    assert.equal(rule.status, 201, JSON.stringify(rule.json));
    ruleId = rule.json.rule?.id ?? rule.json.data?.id ?? rule.json.id;
    assert.ok(ruleId, JSON.stringify(rule.json));
    assert.equal((await acc('acct', 'POST', '/bank/classify', { ids: [await line('MUA HANG DEMO')], classification: 'PURCHASE' })).status, 200);
    const named = await line('CK CUA HANG DEMO TIEN HANG');
    const s = (await acc('acct', 'GET', '/bank/feed')).json.lines.find((l: any) => l.id === named)?.suggestion;
    assert.equal(s?.party?.id, partyId);
    assert.ok(s?.pattern);
    const tasks = (await acc('acct', 'GET', '/tasks')).json.groups.map((x: any) => x.id);
    assert.ok(tasks.includes('DEBT_DUE'), tasks.join(','));
    assert.equal((await reminders.reminderCounts(db, org.id)).DEBT_DUE, 1);
  });

  // ── Flag off (the default) ──
  OFF();
  await test('Cờ tắt: /context báo scrap=false; Dòng tiền, thu chi thường và lương vẫn chạy', async () => {
    assert.equal((await acc('acct', 'GET', '/context')).json.scrap, false);
    assert.equal((await acc('acct', 'GET', '/flow')).status, 200);
    assert.equal((await acc('acct', 'GET', `/entries?month=${M}&module=payroll`)).status, 200);
    const e = await record('acct', 'EXPENSE');
    assert.equal(e.status, 201, JSON.stringify(e.json));
    assert.equal((await acc('acct', 'POST', `/entries/${e.id}/transition`, { action: 'POST', version: 1, note: '' })).status, 200);
  });

  await test('Cờ tắt: kế toán gọi phần ẩn được 404 "Phần này đã ngừng", không ghi gì', async () => {
    const before = await entries();
    stopped(await acc('acct', 'GET', '/goods/recent'), 404, 'goods');
    stopped(await acc('acct', 'GET', '/goods/prices?name=sat'), 404, 'goods prices');
    stopped(await acc('acct', 'GET', '/bank/rules'), 404, 'rules list');
    stopped(await acc('acct', 'POST', '/bank/rules', { id: randomUUID(), accountId: K.id, direction: 'OUT', classification: 'EXPENSE', pattern: 'cuoc demo' }), 404, 'rule');
    stopped(await record('acct', 'PAYABLE', { dueDate: plus(5) }), 404, 'new debt');
    stopped(await record('acct', 'RECEIVABLE', { dueDate: plus(5) }), 404, 'new receivable');
    stopped(await record('acct', 'EXPENSE', { goods: GOODS }), 404, 'goods lines');
    assert.equal(await entries(), before, 'nothing written');
    stopped(await acc('acct', 'GET', `/entries/${debt}`), 404, 'old debt');
    stopped(await acc('acct', 'GET', `/entries/${debt}/history`), 404, 'old debt history');
    stopped(await acc('acct', 'POST', `/entries/${debt}/payments`, { id: randomUUID(), version: 2, amount: '100000', date: T, method: 'CASH', reference: 'PC-X', note: '', bankBalanceAfter: '' }), 404, 'pay old debt');
    stopped(await acc('acct', 'GET', `/entries?month=${M}&module=debts`), 404, 'debts list');
    const all = (await acc('acct', 'GET', `/entries?month=${M}&module=overview`)).json.data;
    assert.ok(all.length >= 2 && !all.some((x: any) => ['PAYABLE', 'RECEIVABLE'].includes(x.kind)), 'no debt in the list');
    assert.equal((await acc('acct', 'GET', `/summary?month=${M}`)).json.open.payable, '0');
    assert.ok(!(await acc('acct', 'GET', '/tasks')).json.groups.some((x: any) => x.id === 'DEBT_DUE'));
  });

  await test('Cờ tắt: bỏ nhãn Mua hàng, không lưu quy tắc, không đoán người theo tên (kế toán giữ tài khoản)', async () => {
    const l = await line('PHI DICH VU DEMO');
    stopped(await acc('acct', 'POST', '/bank/classify', { ids: [l], classification: 'PURCHASE' }), 404, 'purchase label');
    const rules = await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankRule" WHERE "organizationId"=$1`, org.id);
    const r = await acc('acct', 'POST', `/bank/${l}/confirm`, { id: randomUUID(), classification: 'EXPENSE', noParty: true, remember: { id: randomUUID(), pattern: 'phi dich vu demo' } });
    stopped(r, 404, 'confirm + remember');
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankRule" WHERE "organizationId"=$1`, org.id), rules, 'no rule');
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "id"=$1 AND "classification"='UNCLASSIFIED' AND "movementId" IS NULL`, l), 1, 'the line is untouched (one transaction)');
    const ok = await acc('acct', 'POST', `/bank/${l}/confirm`, { id: randomUUID(), classification: 'EXPENSE', noParty: true });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const named = await line('CK CUA HANG DEMO TIEN HANG LAN HAI');
    const s = (await acc('acct', 'GET', '/bank/feed')).json.lines.find((x: any) => x.id === named)?.suggestion;
    assert.equal(s?.party, null);
    assert.equal(s?.pattern, null);
  });

  await test('Cờ tắt: chủ chỉ xem lại sổ cũ (GET được), mọi lần ghi bị 403', async () => {
    assert.equal((await acc('sa', 'GET', '/goods/recent')).status, 200);
    assert.equal((await acc('sa', 'GET', '/bank/rules')).status, 200);
    stopped(await acc('sa', 'POST', '/bank/rules', { id: randomUUID(), accountId: K.id, direction: 'OUT', classification: 'EXPENSE', pattern: 'cuoc demo' }), 403, 'owner rule');
    stopped(await acc('sa', 'POST', `/bank/rules/${ruleId}/disable`, {}), 403, 'owner disable rule');
    const old = await acc('sa', 'GET', `/entries/${debt}`);
    assert.equal(old.status, 200, JSON.stringify(old.json));
    assert.equal((await acc('sa', 'GET', `/entries/${debt}/history`)).status, 200);
    stopped(await acc('sa', 'POST', `/entries/${debt}/payments`, { id: randomUUID(), version: 2, amount: '100000', date: T, method: 'CASH', reference: 'PC-Y', note: '', bankBalanceAfter: '' }), 403, 'owner pay old debt');
    const list = (await acc('sa', 'GET', `/entries?month=${M}&module=debts`)).json.data;
    assert.deepEqual(list.map((x: any) => x.id), [debt]);
    assert.equal((await acc('sa', 'GET', `/summary?month=${M}`)).json.open.payable, '3000000');
    stopped(await record('sa', 'PAYABLE', { dueDate: plus(5) }), 403, 'owner new debt');
    stopped(await acc('sa', 'POST', '/bank/classify', { ids: [await line('MUA DEMO')], classification: 'PURCHASE' }), 403, 'owner purchase label');
    assert.ok(!(await acc('sa', 'GET', '/tasks')).json.groups.some((x: any) => x.id === 'DEBT_DUE'));
    // another organisation still learns nothing
    assert.equal((await acc('saB', 'GET', `/entries/${debt}`)).status, 404);
  });

  await test('Cờ tắt: dòng "Mua hàng" cũ phải đổi sang Chi rồi mới ghi sổ được', async () => {
    const l = await line('MUA HANG DEMO CU', 'PURCHASE');
    stopped(await acc('acct', 'POST', `/bank/${l}/create-entry`, { id: randomUUID(), noParty: true }), 404, 'keeper books old purchase');
    stopped(await acc('sa', 'POST', `/bank/${l}/create-entry`, { id: randomUUID(), noParty: true }), 403, 'owner books old purchase');
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "id"=$1 AND "movementId" IS NULL`, l), 1);
    assert.equal((await acc('sa', 'POST', '/bank/classify', { ids: [l], classification: 'EXPENSE' })).status, 200);
    const done = await acc('sa', 'POST', `/bank/${l}/create-entry`, { id: randomUUID(), noParty: true });
    assert.equal(done.status, 201, JSON.stringify(done.json));
  });

  await test('Cờ tắt: hàng hóa cũ giữ nguyên; sửa hồ sơ không gửi hàng hóa thì được', async () => {
    const goods = () => count(`SELECT COUNT(*)::int AS n FROM "AccountingEntryItem" WHERE "entryId"=$1`, goodsEntry);
    const n = await goods();
    assert.equal(n, 1);
    const body = { kind: 'EXPENSE', title: 'Mua sắt vụn demo (sửa)', partyId, category: '', workplace: '', amount: '1500000', date: T, dueDate: '', note: '', missingDocumentReason: 'Chưa có chứng từ khi ghi; bổ sung sau.', version: 1 };
    stopped(await acc('acct', 'PUT', `/entries/${goodsEntry}`, { ...body, goods: GOODS }), 404, 'edit goods');
    stopped(await acc('acct', 'PUT', `/entries/${goodsEntry}`, { ...body, goods: [] }), 404, 'remove goods');
    assert.equal(await goods(), n);
    const edited = await acc('acct', 'PUT', `/entries/${goodsEntry}`, body);
    assert.equal(edited.status, 200, JSON.stringify(edited.json));
    assert.equal(await goods(), n, 'the old goods lines are still there');
  });

  await test('Cờ tắt: nhập Excel bỏ dòng công nợ, dòng thu chi vẫn nhập', async () => {
    const row = (line: number, o: Record<string, unknown>) => ({ line, kind: 'EXPENSE', date: T, title: `Mua văn phòng phẩm ${line}`, party: 'Nhà sách demo', amount: '150000', category: 'Văn phòng', dueDate: '', paid: false, method: '', reference: '', note: '', ...o });
    const r = await acc('acct', 'POST', '/imports/preview', { fileHash: 'a'.repeat(64), rows: [row(2, {}), row(3, { kind: 'PAYABLE', title: 'Nợ demo', party: 'Cửa hàng demo', amount: '400000', dueDate: plus(9) })] });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const byLine = new Map(r.json.items.map((i: any) => [i.line, i]));
    assert.notEqual((byLine.get(2) as any).status, 'INVALID');
    assert.equal((byLine.get(3) as any).status, 'INVALID');
    assert.match((byLine.get(3) as any).message, /công nợ đã ngừng/);
  });

  await test('Cờ tắt: quy tắc đã lưu không tự áp vào dòng mới; nhắc công nợ không gửi', async () => {
    const actor = { id: users.sa.id, organizationId: org.id, role: 'SUPER_ADMIN' };
    const l = await line('PHI SMS DEMO THANG 12');
    assert.equal(await db.$transaction((tx: any) => bankRules.classifyNewLines(tx, actor, K.id, [l])), 0);
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "id"=$1 AND "classification"='UNCLASSIFIED'`, l), 1);
    assert.equal((await reminders.reminderCounts(db, org.id)).DEBT_DUE, 0);
    ON();
    assert.equal(await db.$transaction((tx: any) => bankRules.classifyNewLines(tx, actor, K.id, [l])), 1, 'flag on: the same rule applies again');
    assert.equal((await acc('acct', 'GET', '/bank/feed')).json.lines.find((x: any) => x.id === l)?.state, 'MACHINE', 'flag on: Máy đã nhận as before');
    OFF();
    // the feed offers nothing the rule decided: the line waits for a press, with no label or group chosen for it
    const f = (await acc('acct', 'GET', '/bank/feed')).json;
    const fl = f.lines.find((x: any) => x.id === l);
    assert.deepEqual([fl?.state, fl?.suggestion?.classification, fl?.suggestion?.category, f.counts.machine], ['WAITING', null, null, 0]);
    // a line an old rule labelled: confirmed with the flag off, the record does not get the rule's person
    const entryId = randomUUID();
    const done = await acc('acct', 'POST', `/bank/${l}/confirm`, { id: entryId });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "id"=$1 AND "partyId" IS NULL`, entryId), 1);
  });

  // ── Back on: the old part works again, nothing was lost ──
  ON();
  await test('Bật lại cờ: kế toán xem, ghi lại được như trước', async () => {
    assert.equal((await acc('acct', 'GET', `/entries/${debt}`)).status, 200);
    assert.equal((await acc('acct', 'GET', '/goods/recent')).status, 200);
    assert.equal((await acc('acct', 'GET', `/summary?month=${M}`)).json.open.payable, '3000000');
    const pay = await acc('acct', 'POST', `/entries/${debt}/payments`, { id: randomUUID(), version: 2, amount: '100000', date: T, method: 'CASH', reference: `PC-${tag}`, note: '', bankBalanceAfter: '' });
    assert.equal(pay.status, 200, JSON.stringify(pay.json));
    assert.ok((await acc('acct', 'GET', '/tasks')).json.groups.some((x: any) => x.id === 'DEBT_DUE'));
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
