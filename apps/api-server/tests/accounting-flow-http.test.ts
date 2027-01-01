/**
 * Dòng tiền (B242) — real Express app, real login and roles, real PostgreSQL (schema from the migrations).
 *
 * Proves: today / this week / this month and the 30 days add up exactly, line by line (money between the company's own
 * accounts is listed but not counted, the holder's own money is never listed, a cancelled cash movement and its correction are
 * not counted); bank balances reach the SUPER_ADMIN only; the keeper sees the account they keep, another accountant only cash,
 * IT nothing (403), another organisation nothing (404 on a write); the hand-picked label: set, same press again, change, clear,
 * one row for presses at once, history and audit log (no amount); the owner's warnings: large money out, first-time recipient.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/accounting-flow-http.test.ts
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

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const flowLib = require('../src/services/accounting/flow');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `DT-${randomUUID().slice(0, 12)}`;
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
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const T = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const d = (n: number) => flowLib.addDays(T, -n) as string;
const WEEK = d((new Date(`${T}T00:00:00Z`).getUTCDay() + 6) % 7);
const MONTH = `${T.slice(0, 8)}01`;
const FIRST = d(29);
type Fx = { id: string; date: string; dir: 'IN' | 'OUT'; amount: number; counted: boolean; tag: string | null; bank: boolean; kept: boolean };

async function main() {
  await test('Tổng (thuần): hôm nay, tuần từ thứ Hai, tháng, 30 ngày, tiền ra theo nhãn', async () => {
    const L = (date: string, direction: string, amount: number, counted = true, tag: string | null = null) => ({ id: randomUUID(), date, direction, amount: String(amount), counted, tag });
    const s = flowLib.summarize([
      L('2026-12-25', 'IN', 1000), L('2026-12-25', 'OUT', 300, true, 'SALARY'), L('2026-12-25', 'OUT', 999, false),
      L('2026-12-21', 'OUT', 200), L('2026-12-20', 'IN', 50), L('2026-12-01', 'OUT', 70, true, 'OTHER'),
      L('2026-11-30', 'OUT', 11), L('2026-11-26', 'IN', 5), L('2026-11-25', 'OUT', 1000000), L('2026-12-26', 'OUT', 7),
    ], '2026-12-25');
    assert.deepEqual(s.periods, {
      today: { from: '2026-12-25', to: '2026-12-25', in: '1000', out: '300' },
      week: { from: '2026-12-21', to: '2026-12-25', in: '1000', out: '500' },
      month: { from: '2026-12-01', to: '2026-12-25', in: '1050', out: '570' },
    });
    assert.equal(s.days.length, 30);
    assert.deepEqual(s.days[0], { date: '2026-11-26', in: '5', out: '0' });
    assert.deepEqual(s.days[29], { date: '2026-12-25', in: '1000', out: '300' });
    const on = Object.fromEntries(s.days.map((x: any) => [x.date, x]));
    assert.equal(on['2026-11-30'].out, '11');
    assert.equal(on['2026-12-01'].out, '70');
    assert.equal(on['2026-12-20'].in, '50');
    assert.equal(on['2026-12-21'].out, '200');
    assert.equal(s.days.reduce((n: number, x: any) => n + Number(x.in), 0), 1055);
    assert.equal(s.days.reduce((n: number, x: any) => n + Number(x.out), 0), 581);
    // F2a (B258): with the count, the days that still have such a line, newest first (Phân loại opens one of them, not always today)
    assert.deepEqual(s.tags, { month: { SALARY: '300', OPERATIONS: '0', PAYMENT: '0', OTHER: '70', UNTAGGED: '200' }, untagged: 2, untaggedDays: ['2026-12-21', '2026-11-30'] });
    const w = flowLib.summarize([L('2026-11-30', 'OUT', 10)], '2026-12-02');
    assert.deepEqual([w.periods.week.from, w.periods.week.out, w.periods.month.out], ['2026-11-30', '10', '0'], 'a week that starts in the month before');
  });
  await test('Người nhận lần đầu (thuần): so cụm chữ không có số, bỏ chữ của chính tài khoản', async () => {
    assert.equal(flowLib.recipientKey('CK LUONG T12 NV DEMO A', ['ACB kế toán']), 'ck luong nv demo a');
    assert.equal(flowLib.recipientKey('Chuyển tiền cho Đông', ['Đông']), 'chuyen tien cho');
    assert.equal(flowLib.recipientKey('FT2612345 0901234567', []), null);
    assert.equal(flowLib.recipientKey('Ăn', []), null);
    assert.deepEqual(flowLib.firstTimeOut([{ id: '1', key: 'mua giay' }, { id: '2', key: 'mua giay' }, { id: '3', key: 'tra phi' }, { id: '4', key: null }], new Set(['2', '3', '4'])), ['3']);
  });

  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `flow-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `flowb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string, fullName: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id, 'Chủ thử'),
    acct: await mk('acct', 'ACCOUNTANT', org.id, 'Kế toán giữ tài khoản'),
    acct2: await mk('acctx', 'ACCOUNTANT', org.id, 'Kế toán khác'),
    it: await mk('it', 'IT', org.id, 'Kỹ thuật'),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id, 'Chủ B'),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(`${root()}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }

  // Accounts as the owner declares them: the accountant's own ACB (company spending, kept by acct), a company account, the funder's.
  const account = async (name: string, last4: string, holderType: string, bookTreatment: string) => {
    const a = await acc('sa', 'POST', '/accounts', { name, bankName: name.split(' ')[0], accountLast4: last4, holderType, holderNote: holderType === 'PERSONAL' ? 'Trần Thị Thử' : '', bookTreatment, confirmDistinct: true });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    return a.json.data;
  };
  const K = await account('ACB kế toán', '4321', 'PERSONAL', 'COMPANY');
  const C = await account('Vietcombank công ty', '1111', 'COMPANY', 'COMPANY');
  const F = await account('ACB người cấp tiền', '8765', 'PERSONAL', 'FUNDING_SOURCE');
  const kept = await acc('sa', 'POST', `/accounts/${K.id}/keeper`, { userId: users.acct.id, version: K.version });
  assert.equal(kept.status, 200, JSON.stringify(kept.json));

  const fx: Fx[] = [];
  const bankLine = async (a: any, n: number, dir: 'IN' | 'OUT', amount: number, text: string, cls = 'UNCLASSIFIED', at: string | null = null, balance: number | null = null) => {
    const id = randomUUID();
    await db.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","classification","occurredAt","balanceAfter")
      VALUES (${id},${org.id},${a.name},${`DT-${id.slice(0, 13)}`},${d(n)}::date,${dir},${BigInt(amount)},${text},${users.sa.id},${a.id},${cls},${at ? `${d(n)}T${at}:00+07:00` : null}::timestamptz,${balance === null ? null : BigInt(balance)}::bigint)`;
    if (a.id !== F.id && cls !== 'PERSONAL') fx.push({ id, date: d(n), dir, amount, counted: cls !== 'INTERNAL_TRANSFER', tag: null, bank: true, kept: a.id === K.id });
    return id;
  };
  const kIn = await bankLine(K, 0, 'IN', 10_000_000, 'NOP QUY TU NGUOI CAP TIEN', 'FUNDING', '08:05', 12_345_678);
  const kSalary = await bankLine(K, 0, 'OUT', 2_500_000, 'CK LUONG T12 NV DEMO A', 'UNCLASSIFIED', '09:10', 9_845_678);
  const kBig = await bankLine(K, 0, 'OUT', 7_000_000, 'THANH TOAN VAN TAI DEMO MOT', 'EXPENSE', '10:20', 2_845_678);
  const kInternal = await bankLine(K, 0, 'OUT', 1_000_000, 'RUT TIEN MAT NHAP QUY', 'INTERNAL_TRANSFER', '11:00', 1_845_678);
  const kPersonal = await bankLine(K, 0, 'OUT', 300_000, 'CHUYEN TIEN RIENG', 'PERSONAL', '12:00', 1_545_678);
  const kOld1 = await bankLine(K, 1, 'OUT', 400_000, 'MUA VAN PHONG PHAM DEMO');
  const kRepeat = await bankLine(K, 2, 'OUT', 650_000, 'PHI DICH VU DEMO HAI');
  await bankLine(K, 3, 'IN', 5_000_000, 'KHACH DEMO TRA TIEN', 'REVENUE');
  const kOld3 = await bankLine(K, 10, 'OUT', 800_000, 'MUA VAN PHONG PHAM DEMO');
  const kOld4 = await bankLine(K, 40, 'OUT', 600_000, 'PHI DICH VU DEMO HAI');
  const cOut = await bankLine(C, 0, 'OUT', 1_300_000, 'CK NHA CUNG CAP DEMO BA', 'UNCLASSIFIED', '13:00', 30_123_456);
  await bankLine(C, 5, 'IN', 3_000_000, 'THU TIEN DEMO', 'REVENUE');
  const fOut = await bankLine(F, 0, 'OUT', 10_000_000, 'NOP QUY CHO KE TOAN', 'FUNDING', '08:00', 90_000_000);

  // Cash: recorded through the app as the accountant does (record, post, pay in cash).
  const partyId = (await acc('acct', 'POST', '/parties', { name: 'Cửa hàng demo' })).json.data.id;
  const cashRecord = async (kind: string, title: string, amount: number, n: number) => {
    const id = randomUUID();
    const created = await acc('acct', 'POST', '/entries', { id, kind, title, partyId, category: '', workplace: '', amount: String(amount), date: d(n), dueDate: '', note: '', missingDocumentReason: kind === 'EXPENSE' ? 'Chưa có chứng từ khi ghi; bổ sung sau.' : '' });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal((await acc('acct', 'POST', `/entries/${id}/transition`, { action: 'POST', version: 1, note: '' })).status, 200);
    const paid = await acc('acct', 'POST', `/entries/${id}/payments`, { id: randomUUID(), version: 2, amount: String(amount), date: d(n), method: 'CASH', reference: `PC-${id.slice(0, 8)}`, note: '', bankBalanceAfter: '' });
    assert.equal(paid.status, 200, JSON.stringify(paid.json));
    const mv = ((await db.$queryRaw`SELECT "id" FROM "AccountingMovement" WHERE "entryId"=${id} AND "organizationId"=${org.id}`) as any[])[0].id as string;
    return { entryId: id, movementId: mv };
  };
  const cashOut = await cashRecord('EXPENSE', 'Mua nước uống demo', 150_000, 0);
  fx.push({ id: cashOut.movementId, date: d(0), dir: 'OUT', amount: 150_000, counted: true, tag: null, bank: false, kept: false });
  const cashIn = await cashRecord('INCOME', 'Thu bán giấy vụn demo', 200_000, 1);
  fx.push({ id: cashIn.movementId, date: d(1), dir: 'IN', amount: 200_000, counted: true, tag: null, bank: false, kept: false });
  // a cash payment recorded by mistake and cancelled: neither it nor its correction is money that moved
  const wrong = await cashRecord('EXPENSE', 'Ghi nhầm demo', 90_000, 0);
  await db.$executeRaw`INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","originalMovementId","requestHash")
    VALUES (${randomUUID()},${wrong.entryId},${org.id},${users.sa.id},'REVERSAL','IN',${BigInt(90_000)},'CASH',${`DC-${tag}`},${d(0)}::date,'Đảo khoản ghi nhầm (kiểm thử)',${wrong.movementId},${`h-${randomUUID()}`})`;
  // cash taken to the bank: money between the company's own accounts (listed, not counted)
  const deposit = await acc('sa', 'POST', '/cash/deposits', { id: randomUUID(), amount: '100000', date: d(0), accountId: K.id });
  assert.equal(deposit.status, 201, JSON.stringify(deposit.json));
  const depositCash = ((await db.$queryRaw`SELECT m."id" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org.id} AND m."method"='CASH' AND e."kind"='TRANSFER_OUT'`) as any[])[0].id as string;
  fx.push({ id: depositCash, date: d(0), dir: 'OUT', amount: 100_000, counted: false, tag: null, bank: false, kept: false });
  assert.equal((await acc('sa', 'POST', '/cash/opening', { amount: '1000000', date: d(30) })).status, 200, 'the counted cash at the start');

  const seen = (who: string) => fx.filter((x) => !x.bank || who === 'sa' || (who === 'acct' && x.kept));
  const total = (xs: Fx[], from: string, dir: 'IN' | 'OUT') => String(xs.filter((x) => x.counted && x.dir === dir && x.date >= from && x.date <= T).reduce((n, x) => n + x.amount, 0));
  const checkTotals = (who: string, json: any) => {
    const xs = seen(who);
    assert.deepEqual(json.periods, {
      today: { from: T, to: T, in: total(xs, T, 'IN'), out: total(xs, T, 'OUT') },
      week: { from: WEEK, to: T, in: total(xs, WEEK, 'IN'), out: total(xs, WEEK, 'OUT') },
      month: { from: MONTH, to: T, in: total(xs, MONTH, 'IN'), out: total(xs, MONTH, 'OUT') },
    }, who);
    assert.equal(json.days.length, 30);
    assert.equal(json.days[0].date, FIRST);
    assert.equal(json.days[29].date, T);
    for (const day of json.days) {
      const on = xs.filter((x) => x.date === day.date);
      assert.deepEqual([day.in, day.out], [total(on, day.date, 'IN'), total(on, day.date, 'OUT')], `${who} ${day.date}`);
    }
  };

  await test('Chủ: tổng hôm nay / tuần / tháng / 30 ngày khớp từng dòng; chuyển nội bộ không tính; khoản riêng không hiện', async () => {
    const r = await acc('sa', 'GET', '/flow');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.today, T);
    assert.equal(r.json.day, T);
    checkTotals('sa', r.json);
    assert.deepEqual(r.json.periods.today, { from: T, to: T, in: '10000000', out: '10950000' }, '2 500 000 + 7 000 000 + 1 300 000 + 150 000');
    const ids = r.json.lines.map((l: any) => l.id);
    assert.deepEqual([...ids].sort(), [kIn, kSalary, kBig, kInternal, cOut, cashOut.movementId, depositCash].sort(), 'the lines of today: no personal line, no cancelled pair, nothing of the funder account');
    const by = (id: string) => r.json.lines.find((l: any) => l.id === id);
    assert.deepEqual([by(kInternal).counted, by(kInternal).note, by(kInternal).canTag], [false, 'INTERNAL', false]);
    assert.deepEqual([by(depositCash).counted, by(depositCash).note, by(depositCash).account], [false, 'INTERNAL', 'Tiền mặt']);
    assert.deepEqual([by(kIn).counted, by(kIn).note, by(kIn).canTag], [true, 'FUNDING', false]);
    assert.deepEqual([by(kSalary).account, by(kSalary).time, by(kSalary).text, by(kSalary).canTag], ['ACB kế toán …4321', '09:10', 'CK LUONG T12 NV DEMO A', true]);
    assert.equal(by(cashOut.movementId).text, 'Mua nước uống demo · Cửa hàng demo');
    assert.deepEqual(ids.slice(0, 3), [cOut, kInternal, kBig], 'newest first');
    assert.equal(r.json.accounts, 2, 'the two company-book bank accounts');
  });

  await test('Số dư: chủ thấy số dư ngân hàng từng tài khoản (theo chuỗi số dư) và tiền mặt; kế toán không thấy số dư ngân hàng', async () => {
    const r = await acc('sa', 'GET', '/flow');
    assert.equal(r.json.balance.bankVisible, true);
    const bank = Object.fromEntries(r.json.balance.bank.map((b: any) => [b.accountId, b]));
    assert.deepEqual([bank[K.id].amount, bank[K.id].date, bank[K.id].time, bank[K.id].personalHolder], ['1545678', T, '12:00', true], 'after the last line of the day (the holder\'s own line included: it is on the account)');
    assert.deepEqual([bank[C.id].amount, bank[C.id].personalHolder], ['30123456', false]);
    assert.equal(bank[F.id], undefined, 'the funder account is not company money');
    assert.deepEqual(r.json.balance.cash, { amount: '950000', since: d(30), problem: null }, '1 000 000 counted − 150 000 + 200 000 − 100 000 taken to the bank');
    for (const who of ['acct', 'acct2']) {
      const a = await acc(who, 'GET', '/flow');
      assert.equal(a.status, 200);
      assert.deepEqual([a.json.balance.bankVisible, a.json.balance.bank], [false, []], who);
      assert.equal(a.json.balance.cash.amount, '950000', `${who}: the cash box, as on Thu chi`);
      assert.equal(a.json.alerts, null, `${who}: the warnings are the owner's`);
      const raw = JSON.stringify(a.json);
      assert.ok(!raw.includes('1545678') && !raw.includes('30123456') && !raw.includes('balanceAfter'), `${who}: no bank balance anywhere`);
    }
  });

  await test('Quyền xem: người giữ tài khoản chỉ thấy tài khoản mình giữ + tiền mặt; kế toán khác chỉ tiền mặt; IT 403; tổ chức khác không thấy gì', async () => {
    const a = await acc('acct', 'GET', '/flow');
    checkTotals('acct', a.json);
    assert.deepEqual([...a.json.lines.map((l: any) => l.id)].sort(), [kIn, kSalary, kBig, kInternal, cashOut.movementId, depositCash].sort());
    assert.equal(a.json.accounts, 1);
    const b = await acc('acct2', 'GET', '/flow');
    checkTotals('acct2', b.json);
    assert.deepEqual([...b.json.lines.map((l: any) => l.id)].sort(), [cashOut.movementId, depositCash].sort());
    assert.equal(b.json.accounts, 0);
    assert.equal((await acc('it', 'GET', '/flow')).status, 403);
    assert.equal((await acc('it', 'POST', '/flow/tag', { id: randomUUID(), source: 'BANK', lineId: kSalary, tag: 'SALARY' })).status, 403);
    const other = await acc('saB', 'GET', '/flow');
    assert.equal(other.status, 200);
    assert.deepEqual([other.json.lines, other.json.accounts, other.json.periods.month.out, other.json.balance.cash], [[], 0, '0', null]);
  });

  const history = (lineId: string) => db.$queryRaw`SELECT "id","actorId","detail" FROM "AccountingBankHistory" WHERE "transactionId"=${lineId} AND "action"='FLOW_TAG' ORDER BY "createdAt"` as Promise<any[]>;
  const audits = (lineId: string) => db.auditLog.findMany({ where: { organizationId: org.id, action: 'ACCOUNTING_FLOW_TAG', resourceId: lineId }, orderBy: { timestamp: 'asc' } });
  const tagOf = async (who: string, lineId: string, day = T) => (await acc(who, 'GET', `/flow?day=${day}`)).json.lines.find((l: any) => l.id === lineId);

  await test('Nhãn tay: gắn, bấm lại, đổi, bỏ; mỗi lần đổi có lịch sử và nhật ký (không có số tiền)', async () => {
    const first = { id: randomUUID(), source: 'BANK', lineId: kSalary, tag: 'SALARY' };
    const r1 = await acc('acct', 'POST', '/flow/tag', first);
    assert.deepEqual([r1.status, r1.json], [200, { lineId: kSalary, tag: 'SALARY', replay: false }]);
    const again = await acc('acct', 'POST', '/flow/tag', first);
    assert.deepEqual([again.status, again.json.replay], [200, true], 'the same press again (retry): nothing new');
    const same = await acc('acct', 'POST', '/flow/tag', { ...first, id: randomUUID() });
    assert.deepEqual([same.status, same.json.replay], [200, true], 'the same label from a second press: nothing new');
    assert.equal((await history(kSalary)).length, 1);
    const line = await tagOf('sa', kSalary);
    assert.deepEqual([line.tag, line.taggedBy], ['SALARY', 'Kế toán giữ tài khoản']);
    const changed = await acc('sa', 'POST', '/flow/tag', { id: randomUUID(), source: 'BANK', lineId: kSalary, tag: 'OPERATIONS' });
    assert.deepEqual(changed.json, { lineId: kSalary, tag: 'OPERATIONS', replay: false });
    assert.equal((await tagOf('acct', kSalary)).tag, 'OPERATIONS');
    const cleared = await acc('acct', 'POST', '/flow/tag', { id: randomUUID(), source: 'BANK', lineId: kSalary, tag: null });
    assert.deepEqual(cleared.json, { lineId: kSalary, tag: null, replay: false });
    assert.equal((await tagOf('acct', kSalary)).tag, null);
    assert.equal((await acc('acct', 'POST', '/flow/tag', { id: randomUUID(), source: 'BANK', lineId: kSalary, tag: 'SALARY' })).json.replay, false);
    const h = await history(kSalary);
    assert.deepEqual(h.map((x) => [x.detail.tag, x.detail.before]), [['SALARY', null], ['OPERATIONS', 'SALARY'], [null, 'OPERATIONS'], ['SALARY', null]]);
    assert.deepEqual(h.map((x) => x.actorId), [users.acct.id, users.sa.id, users.acct.id, users.acct.id]);
    const log = await audits(kSalary);
    assert.equal(log.length, 4);
    assert.deepEqual(JSON.parse(log[1].metadata as string), { role: 'SUPER_ADMIN', result: 'SUCCESS', tag: 'OPERATIONS', before: 'SALARY' });
    assert.ok(!log.some((x: any) => /2500000|LUONG/.test(String(x.metadata))), 'no amount and no transfer text in the audit log');
  });

  await test('Nhãn tay bị từ chối: kế toán không giữ tài khoản 403, tổ chức khác 404, tiền vào / chuyển nội bộ 409, khoản riêng 404, nhãn sai 400', async () => {
    const t = (who: string, body: any) => acc(who, 'POST', '/flow/tag', { id: randomUUID(), source: 'BANK', tag: 'OTHER', ...body });
    const notKeeper = await t('acct2', { lineId: kBig });
    assert.deepEqual([notKeeper.status, notKeeper.json.code], [403, 'KEEPER_ONLY']);
    assert.equal((await t('acct', { lineId: cOut })).status, 403, 'an account the accountant does not keep');
    assert.equal((await t('saB', { lineId: kBig })).status, 404);
    assert.equal((await t('saB', { source: 'CASH', lineId: cashOut.movementId })).status, 404);
    assert.deepEqual([(await t('acct', { lineId: kIn })).json.code, (await t('acct', { lineId: kInternal })).json.code], ['TAG_OUT_ONLY', 'TAG_INTERNAL']);
    assert.equal((await t('sa', { lineId: kPersonal })).status, 404, 'the holder\'s own money is not in the flow');
    assert.equal((await t('sa', { lineId: fOut })).status, 404, 'the funder account is not in the flow');
    const bad = await t('acct', { lineId: kBig, tag: 'FOOD' });
    assert.deepEqual([bad.status, bad.json.code], [400, 'TAG_INVALID']);
    assert.equal((await t('acct', { lineId: kBig, source: 'CARD' })).json.code, 'TAG_SOURCE');
    assert.equal((await t('acct', { lineId: 'khong-phai-ma' })).status, 400);
    assert.equal((await acc('acct', 'POST', '/flow/tag', { source: 'BANK', lineId: kBig, tag: 'OTHER' })).status, 400, 'the press needs its own id');
    assert.equal((await history(kBig)).length, 0, 'nothing was written');
  });

  await test('Nhãn tay: nhiều lần bấm cùng lúc chỉ ghi một dòng; cùng mã yêu cầu với nhãn khác không ghi dòng thứ hai', async () => {
    const all = await Promise.all(Array.from({ length: 5 }, () => acc('acct', 'POST', '/flow/tag', { id: randomUUID(), source: 'BANK', lineId: kBig, tag: 'PAYMENT' })));
    assert.deepEqual(all.map((r) => r.status), [200, 200, 200, 200, 200]);
    assert.equal(all.filter((r) => !r.json.replay).length, 1);
    assert.equal((await history(kBig)).length, 1);
    const id = randomUUID();
    const two = await Promise.all(['SALARY', 'OTHER'].map((tagName) => acc('sa', 'POST', '/flow/tag', { id, source: 'BANK', lineId: kOld1, tag: tagName })));
    assert.deepEqual(two.map((r) => r.status), [200, 200]);
    const h = await history(kOld1);
    assert.equal(h.length, 1, 'one id, one row');
    assert.equal((await tagOf('sa', kOld1, d(1))).tag, h[0].detail.tag);
  });

  await test('Nhãn tay cho tiền mặt: mọi kế toán gắn được khoản chi tiền mặt; tiền vào, nộp quỹ, khoản đã đảo bị từ chối', async () => {
    const r = await acc('acct2', 'POST', '/flow/tag', { id: randomUUID(), source: 'CASH', lineId: cashOut.movementId, tag: 'OPERATIONS' });
    assert.deepEqual(r.json, { lineId: cashOut.movementId, tag: 'OPERATIONS', replay: false });
    const rows = await db.$queryRaw`SELECT "actorId","detail" FROM "AccountingHistory" WHERE "entryId"=${cashOut.entryId} AND "action"='FLOW_TAG'` as any[];
    assert.deepEqual(rows.map((x) => [x.actorId, x.detail.movementId, x.detail.tag]), [[users.acct2.id, cashOut.movementId, 'OPERATIONS']]);
    assert.equal((await tagOf('sa', cashOut.movementId)).tag, 'OPERATIONS');
    const t = (lineId: string) => acc('acct', 'POST', '/flow/tag', { id: randomUUID(), source: 'CASH', lineId, tag: 'OTHER' });
    assert.equal((await t(cashIn.movementId)).json.code, 'TAG_OUT_ONLY');
    assert.equal((await t(depositCash)).json.code, 'TAG_INTERNAL');
    assert.equal((await t(wrong.movementId)).status, 404, 'a cancelled movement is not in the flow');
    assert.equal((await audits(cashOut.movementId)).length, 1);
  });

  await test('Tiền ra theo nhãn trong tháng và số khoản chưa gắn nhãn (30 ngày) khớp từng dòng', async () => {
    const tags: Record<string, string> = { [kSalary]: 'SALARY', [kBig]: 'PAYMENT', [cashOut.movementId]: 'OPERATIONS' };
    const h = await history(kOld1);
    tags[kOld1] = h[0].detail.tag;
    const r = await acc('sa', 'GET', '/flow');
    const outs = seen('sa').filter((x) => x.counted && x.dir === 'OUT');
    const month = (name: string | null) => String(outs.filter((x) => x.date >= MONTH && x.date <= T && (tags[x.id] ?? null) === name).reduce((n, x) => n + x.amount, 0));
    assert.deepEqual(r.json.tags.month, { SALARY: month('SALARY'), OPERATIONS: month('OPERATIONS'), PAYMENT: month('PAYMENT'), OTHER: month('OTHER'), UNTAGGED: month(null) });
    assert.equal(r.json.tags.untagged, outs.filter((x) => x.date >= FIRST && !tags[x.id]).length);
    const days = [...new Set(outs.filter((x) => x.date >= FIRST && x.date <= T && !tags[x.id]).map((x) => x.date))].sort().reverse();
    assert.ok(days.length > 0, 'the fixture has untagged lines');
    assert.deepEqual(r.json.tags.untaggedDays, days, 'F2a: the days of those lines, newest first');
    assert.deepEqual([r.json.tags.month.PAYMENT, r.json.tags.month.OPERATIONS], ['7000000', '150000']);
  });

  await test('Cảnh báo cho chủ: khoản chi lớn chưa duyệt và người nhận lần đầu; chỉ báo, không ghi gì', async () => {
    const before = await db.accountingEntry.count({ where: { organizationId: org.id } });
    const r = await acc('sa', 'GET', '/flow');
    assert.equal(r.json.alerts.limit, '5000000');
    assert.deepEqual([r.json.alerts.big.total, r.json.alerts.big.items.map((b: any) => [b.id, b.amount, b.date])], [1, [[kBig, '7000000', T]]], 'the funder\'s funding line is not spending');
    assert.deepEqual([...r.json.alerts.fresh.items.map((f: any) => f.id)].sort(), [kSalary, kBig, cOut, kOld3].sort(), 'first time in the 30 days; the same text seen before is not new (kOld1 after kOld3, kRepeat after kOld4)');
    assert.equal(r.json.alerts.fresh.total, 4);
    const by = (id: string) => r.json.lines.find((l: any) => l.id === id);
    assert.deepEqual(by(kBig).alerts, ['BIG', 'NEW']);
    assert.deepEqual([by(kSalary).alerts, by(kInternal).alerts, by(cashOut.movementId).alerts], [['NEW'], [], []]);
    const ok = await acc('sa', 'POST', `/bank/${kBig}/spend-ok`, { note: 'Đã đồng ý ngoài app (kiểm thử)' });
    assert.equal(ok.status, 200);
    const after = await acc('sa', 'GET', '/flow');
    assert.equal(after.json.alerts.big.total, 0);
    assert.deepEqual(after.json.lines.find((l: any) => l.id === kBig).alerts, ['NEW']);
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id } }), before, 'a warning records nothing');
    assert.ok(!(await acc('sa', 'GET', `/flow?day=${d(2)}`)).json.lines.find((l: any) => l.id === kRepeat).alerts.includes('NEW'));
  });

  await test('Chọn ngày: ngày cũ trong 30 ngày, ngày xa hơn 30 ngày, ngày sai hay ngày mai bị từ chối', async () => {
    const one = await acc('sa', 'GET', `/flow?day=${d(1)}`);
    assert.equal(one.json.day, d(1));
    assert.deepEqual([...one.json.lines.map((l: any) => l.id)].sort(), [kOld1, cashIn.movementId].sort());
    checkTotals('sa', one.json);
    const far = await acc('sa', 'GET', `/flow?day=${d(40)}`);
    assert.deepEqual([far.status, far.json.lines.map((l: any) => l.id)], [200, [kOld4]]);
    assert.equal(far.json.lines[0].canTag, true);
    assert.equal((await acc('acct', 'GET', `/flow?day=${d(40)}`)).json.lines.length, 1, 'the keeper sees an old line of the account they keep');
    assert.equal((await acc('acct2', 'GET', `/flow?day=${d(40)}`)).json.lines.length, 0);
    assert.equal((await acc('sa', 'GET', '/flow?day=2026-13-01')).status, 400);
    const future = await acc('sa', 'GET', `/flow?day=${flowLib.addDays(T, 1)}`);
    assert.deepEqual([future.status, future.json.code], [400, 'FLOW_DAY_FUTURE']);
  });

  await test('B257 tuần này / tháng này: một danh sách mọi dòng trong khoảng, ngày mới nhất trước, đúng phạm vi từng người; khoảng sai bị từ chối', async () => {
    for (const who of ['sa', 'acct', 'acct2']) {
      for (const [range, from] of [['week', WEEK], ['month', MONTH]] as const) {
        const r = await acc(who, 'GET', `/flow?range=${range}`);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        assert.deepEqual([r.json.range, r.json.day], [range, T]);
        const want = seen(who).filter((x) => x.date >= from && x.date <= T).map((x) => x.id);
        assert.deepEqual([...r.json.lines.map((l: any) => l.id)].sort(), [...want].sort(), `${who} ${range}`);
        const dates = r.json.lines.map((l: any) => l.date);
        assert.deepEqual(dates, [...dates].sort().reverse(), `${who} ${range}: newest day first`);
        checkTotals(who, r.json);
      }
    }
    const month = await acc('sa', 'GET', '/flow?range=month');
    const by = (id: string) => month.json.lines.find((l: any) => l.id === id);
    assert.deepEqual([by(kSalary).tag, by(kInternal).counted], ['SALARY', false], 'the label and the not-counted note stay in a range');
    // kOld3 is 10 days back, so "tháng này" holds it only from the 11th (this check failed on 01/01/2027); the loop above
    // already checks which lines each range holds on any date
    if (d(10) >= MONTH) assert.deepEqual(by(kOld3).alerts, ['NEW'], 'an older day keeps its warning');
    assert.equal((await acc('sa', 'GET', '/flow')).json.range, null, 'no range: the lines of one day, as before');
    assert.equal((await acc('sa', 'GET', `/flow?range=week&day=${d(1)}`)).json.day, T, 'a range always ends today');
    assert.equal((await acc('it', 'GET', '/flow?range=month')).status, 403, 'IT: a range shows nothing either');
    const other = await acc('saB', 'GET', '/flow?range=month');
    assert.deepEqual([other.status, other.json.lines, other.json.accounts], [200, [], 0], 'another organisation: none of these lines');
    const bad = await acc('sa', 'GET', '/flow?range=year');
    assert.deepEqual([bad.status, bad.json.code], [400, 'FLOW_RANGE']);
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
