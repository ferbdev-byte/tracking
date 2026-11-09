/**
 * Hàng hóa theo cân và tiền mặt (owner 09/11/2026) — real Express app, real login/roles, real PostgreSQL built by
 * `prisma migrate deploy` (so every CHECK of the migration is there), real poller with a FAKE SePay.
 *
 * The owner's own examples, end to end:
 *  - "hôm nay bán 1 tấn sắt, giá 15k": a sale says what it was (1.000 kg × 15.000 đ = 15.000.000 đ); the amount must be the
 *    sum of its lines; tomorrow's 16k is a new sale with its own price, today's stays 15k; the last price is offered next time.
 *  - "chi 20tr mua hàng: hàng gì?": a purchase carries its goods too, and the last buying price.
 *  - "trả tiền mặt thì sao? kiểu gì cũng phải nộp lại tài khoản": cash received shows as cash on hand; "Nộp tiền mặt" records ONE
 *    internal transfer (cash out, bank in), never income; when ACB shows the money, the line matches that deposit and can NOT be
 *    recorded as revenue a second time; a deposit not recorded yet is recorded from the line itself.
 *  - every write: right person, wrong person 403, another company 404/400, a second press, two presses at once → one record.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/goods-cash-http.test.ts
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
process.env.BANK_SECRETS_KEY = randomBytes(32).toString('base64');
process.env.BANK_LIVE_ENABLED = 'true';
delete process.env.BANK_WEBHOOKS_ENABLED;
process.env.BANK_POLLING_ENABLED = 'false';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const providers = require('../src/services/bank/providers');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const poller = require('../src/services/bank/poller');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { surePairs } = require('../src/services/accounting/bankSureMatch');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `GC-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}
const acc = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
const bi = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/bank-integration${p}`, b);
const vn = (d: Date) => new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const day = (offset = 0) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

// ---------------------------------------------------------------- FAKE SePay (live host only)
const LIVE = 'https://userapi.sepay.vn';
const world = { token: 'live-token-' + randomUUID().slice(0, 8), accounts: [] as any[], txns: [] as any[] };
const fakeFetch = (async (u: string, init: any) => {
  const url = new URL(String(u));
  assert.equal(url.origin, LIVE);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (init.headers.Authorization !== `Bearer ${world.token}`) return json(401, { status: 'error' });
  if (url.pathname === '/v2/bank-accounts')
    return json(200, { status: 'success', data: world.accounts.map((a) => ({ id: a.id, account_holder_name: 'TEN CHU TK', account_number: a.number, accumulated: 0, last_transaction: null, label: 'x', active: '1', bank_short_name: 'ACB', bank_full_name: 'Ngan hang TMCP A Chau', bank_code: '307' })), meta: { pagination: { total: world.accounts.length, per_page: 100, current_page: 1, last_page: 1, has_more: false } } });
  const acct = url.searchParams.get('bank_account_id');
  const all = world.txns.filter((t) => t.bank_account_id === acct);
  return json(200, { status: 'success', data: all, meta: { pagination: { total: all.length, per_page: 100, current_page: 1, last_page: 1, has_more: false } } });
}) as any;
providers.bankHttp.fetch = fakeFetch;

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `goods-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `goodsb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string, fullName: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id, 'Chủ doanh nghiệp'),
    acct: await mk('acct', 'ACCOUNTANT', org.id, 'Trần Thị Ngọc'),
    acct2: await mk('acctx', 'ACCOUNTANT', org.id, 'Kế toán khác'),
    it: await mk('it', 'IT', org.id, 'Kỹ thuật'),
    emp: await mk('emp', 'EMPLOYEE', org.id, 'Nhân viên kho'),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id, 'Chủ B'),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const entries = async () => db.accountingEntry.count({ where: { organizationId: org.id } });
  const mkAccount = async (name: string, last4: string, bookTreatment: string) => {
    const a = await acc('sa', 'POST', '/accounts', { name, bankName: 'ACB', accountLast4: last4, holderType: 'PERSONAL', holderNote: name, bookTreatment, confirmDistinct: true });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    return a.json.data;
  };
  const keToan = await mkAccount('ACB kế toán', '4321', 'COMPANY');
  const duy = await mkAccount('ACB Lê Thanh Duy', '8765', 'FUNDING_SOURCE');
  assert.equal((await acc('sa', 'POST', `/accounts/${keToan.id}/keeper`, { userId: users.acct.id, version: keToan.version })).status, 200);
  const pa = { id: randomUUID(), number: '771100004321' };
  world.accounts.push(pa);
  const c = await bi('sa', 'POST', '/connections', { accountId: keToan.id, provider: 'SEPAY', environment: 'LIVE', providerAccountLast4: '4321', shareScope: 'ALL' });
  assert.equal(c.status, 201, JSON.stringify(c.json));
  const cv = (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${c.json.id}` as any[])[0].version;
  assert.equal((await bi('sa', 'POST', `/connections/${c.json.id}/activate`, { version: cv, ownerConfirmed: true, ownerGrantEvidence: 'Chủ tài khoản tự liên kết trên SePay (kiểm thử)', apiToken: world.token })).status, 200);
  let seq = 0;
  const bankLine = (type: 'in' | 'out', amount: number, content: string) => {
    const t = { id: randomUUID(), transaction_date: vn(new Date(Date.now() - (60 - ++seq) * 60000)), account_number: pa.number, va: null, transfer_type: type, amount_in: type === 'in' ? amount : 0, amount_out: type === 'out' ? amount : 0, accumulated: 0, transaction_content: content, reference_number: `FT${tag}${seq}`, code: null, bank_brand_name: 'ACB', bank_account_id: pa.id, va_id: null, webhook_success: false };
    world.txns.push(t);
    return t;
  };
  const incoming = (amount: number, content: string) => bankLine('in', amount, content);
  const poll = async () => assert.equal((await poller.pollConnection(db, c.json.id, { fetchImpl: fakeFetch, sleep: async () => undefined, force: true })).status, 'OK');
  const line = async (ref: string) => (await db.$queryRaw`SELECT "id","classification","movementId" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${ref}` as any[])[0];
  const vua = (await acc('sa', 'POST', '/parties', { name: 'Vựa Hòa Phát' })).json.data.id as string;
  const nhaCC = (await acc('sa', 'POST', '/parties', { name: 'Chú Tư ve chai' })).json.data.id as string;
  const sat = (quantity: string, unitPrice: string) => [{ name: 'Sắt phế liệu', unit: 'kg', quantity, unitPrice }];
  /** create → ghi nhận → ghi tiền (the same three steps the screens run), with client-made ids */
  const record = async (who: string, body: any, method?: 'CASH' | 'BANK', extra: any = {}) => {
    const id = randomUUID();
    const r = await acc(who, 'POST', '/entries', { id, ...body });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal((await acc(who, 'POST', `/entries/${id}/transition`, { action: 'POST', version: 1 })).status, 200);
    if (method) {
      const p = await acc(who, 'POST', `/entries/${id}/payments`, { id: randomUUID(), amount: body.amount, date: body.date, method, reference: `PT-${randomUUID().slice(0, 8)}`, version: 2, ...extra });
      assert.equal(p.status, 200, JSON.stringify(p.json));
    }
    return id;
  };
  const cash = async (who = 'acct') => (await acc(who, 'GET', '/cash')).json.data;

  let saleToday = '';
  await test('Bán 1 tấn sắt giá 15k: hồ sơ ghi 1.000 kg × 15.000 đ = 15.000.000 đ, chi tiết trả về dòng hàng; tổng phải khớp các dòng', async () => {
    const bad = await acc('acct', 'POST', '/entries', { id: randomUUID(), kind: 'INCOME', title: 'Bán sắt', partyId: vua, amount: '14000000', date: day(-1), goods: sat('1000', '15000') });
    assert.equal(bad.status, 400); assert.equal(bad.json.code, 'GOODS_TOTAL_MISMATCH');
    assert.equal((await acc('acct', 'POST', '/entries', { id: randomUUID(), kind: 'INCOME', title: 'Bán sắt', partyId: vua, amount: '15000000', date: day(-1), goods: [{ name: 'Sắt', unit: 'tấn', quantity: '1', unitPrice: '15000' }] })).json.code, 'GOODS_UNIT', 'weight is in kg so a price per kg is never read per tonne');
    assert.equal((await acc('acct', 'POST', '/entries', { id: randomUUID(), kind: 'INCOME', title: 'Bán sắt', partyId: vua, amount: '1', date: day(-1), goods: sat('0', '15000') })).json.code, 'GOODS_QUANTITY');
    assert.equal((await acc('acct', 'POST', '/entries', { id: randomUUID(), kind: 'ADVANCE', title: 'Ứng', partyId: vua, amount: '15000000', date: day(-1), goods: sat('1000', '15000') })).json.code, 'GOODS_KIND');
    assert.equal(await entries(), 0, 'nothing written by a refused request');
    saleToday = await record('acct', { kind: 'INCOME', title: 'Bán 1 tấn sắt cho vựa', partyId: vua, amount: '15000000', date: day(-1), goods: sat('1000', '15000') }, 'CASH');
    const d = await acc('acct', 'GET', `/entries/${saleToday}`);
    assert.equal(d.status, 200);
    assert.deepEqual(d.json.goods, [{ name: 'Sắt phế liệu', unit: 'kg', quantity: '1000.000', unitPrice: '15000', amount: '15000000' }]);
    assert.match(JSON.stringify(d.json.history), /Sắt phế liệu/, 'the goods are in the record history');
  });

  await test('Số lẻ: 1.234,567 kg × 14.500 đ = 17.901.221,5 → làm tròn 17.901.222 đ, server và ràng buộc database cùng một cách tính', async () => {
    const id = randomUUID();
    const r = await acc('acct', 'POST', '/entries', { id, kind: 'INCOME', title: 'Bán sắt lẻ', partyId: vua, amount: '17901222', date: day(-1), goods: sat('1234.567', '14500') });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const items = await db.$queryRaw`SELECT "amount"::text AS amount,"quantity"::text AS quantity FROM "AccountingEntryItem" WHERE "entryId"=${id}` as any[];
    assert.deepEqual(items, [{ amount: '17901222', quantity: '1234.567' }]);
    await assert.rejects(() => db.$executeRaw`INSERT INTO "AccountingEntryItem" ("id","organizationId","entryId","position","name","unit","quantity","unitPrice","amount") VALUES (${randomUUID()},${org.id},${id},${5},${'Sắt'},${'kg'},${'10'}::numeric,${BigInt(15000)},${BigInt(1)})`, /AccountingEntryItem_amount_rounded_check/, 'the database refuses a line whose money does not follow from its weight');
    await assert.rejects(() => db.$executeRaw`INSERT INTO "AccountingEntryItem" ("id","organizationId","entryId","position","name","unit","quantity","unitPrice","amount") VALUES (${randomUUID()},${orgB.id},${id},${6},${'Sắt'},${'kg'},${'1'}::numeric,${BigInt(1)},${BigInt(1)})`, /AccountingEntryItem_entry_fkey/, 'a line can never point at another company’s record');
    assert.equal((await acc('acct', 'PUT', `/entries/${id}`, { kind: 'INCOME', title: 'Bán sắt lẻ', partyId: vua, amount: '17901223', date: day(-1), version: 1 })).json.code, 'GOODS_TOTAL_MISMATCH', 'changing only the amount of a record with goods is refused');
    const edited = await acc('acct', 'PUT', `/entries/${id}`, { kind: 'INCOME', title: 'Bán sắt lẻ', partyId: vua, amount: '17280000', date: day(-1), version: 1, goods: sat('1152', '15000') });
    assert.equal(edited.status, 200, JSON.stringify(edited.json));
    assert.deepEqual(await db.$queryRaw`SELECT "quantity"::text AS q,"amount"::text AS a FROM "AccountingEntryItem" WHERE "entryId"=${id}`, [{ q: '1152.000', a: '17280000' }], 'edit replaces the lines');
    assert.equal((await acc('acct', 'POST', `/entries/${id}/transition`, { action: 'CANCEL', version: 2, note: 'Ghi thử' })).status, 200);
  });

  await test('Mai giá 16k: bán mới giữ giá của ngày mới, hồ sơ hôm qua vẫn 15k; giá gần nhất và lịch sử giá theo tên hàng (không phân biệt hoa thường)', async () => {
    await record('acct', { kind: 'INCOME', title: 'Bán 500 kg sắt', partyId: vua, amount: '8000000', date: day(0), goods: sat('500', '16000') }, 'BANK', { accountId: keToan.id });
    const recent = await acc('acct', 'GET', '/goods/recent');
    assert.equal(recent.status, 200);
    const s = recent.json.data.find((g: any) => g.name === 'Sắt phế liệu');
    assert.deepEqual(s.sell, { price: '16000', date: day(0) });
    const prices = await acc('acct', 'GET', `/goods/prices?name=${encodeURIComponent('SẮT PHẾ LIỆU')}`);
    assert.deepEqual(prices.json.data.map((p: any) => [p.date, p.unitPrice, p.side]), [[day(0), '16000', 'SELL'], [day(-1), '15000', 'SELL']], 'the cancelled test record is not a price');
    assert.deepEqual((await acc('acct', 'GET', `/entries/${saleToday}`)).json.goods[0].unitPrice, '15000', 'yesterday stays 15k');
    assert.equal((await acc('saB', 'GET', '/goods/recent')).json.data.length, 0, 'another company sees none of these prices');
    assert.equal((await acc('it', 'GET', '/goods/recent')).status, 403);
    assert.equal((await acc('emp', 'GET', '/goods/recent')).status, 403);
  });

  await test('Chi 20 triệu mua hàng: khoản chi ghi rõ mua gì (2.000 kg × 10.000 đ), giá mua gần nhất tách khỏi giá bán; bấm hai lần chỉ một hồ sơ', async () => {
    const id = randomUUID();
    const body = { id, kind: 'EXPENSE', title: 'Mua sắt vụn', partyId: nhaCC, amount: '20000000', date: day(0), category: 'Kinh doanh / mua hàng', missingDocumentReason: 'Bảng kê mua của người bán lẻ, bổ sung sau', goods: [{ name: 'Sắt phế liệu', unit: 'kg', quantity: '2000', unitPrice: '10000' }] };
    const [a, b] = await Promise.all([acc('acct', 'POST', '/entries', body), acc('acct', 'POST', '/entries', body)]);
    assert.deepEqual([a.status, b.status].sort(), [201, 201], 'the same request twice is accepted once');
    assert.equal(await db.accountingEntry.count({ where: { id } }), 1);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingEntryItem" WHERE "entryId"=${id}` as any[])[0].n), 1);
    const s = (await acc('acct', 'GET', '/goods/recent')).json.data.find((g: any) => g.name === 'Sắt phế liệu');
    assert.deepEqual(s.buy, { price: '10000', date: day(0) });
    assert.equal(s.sell.price, '16000');
    assert.equal((await acc('saB', 'GET', `/entries/${id}`)).status, 404, 'another company: not found');
  });

  await test('Tiền mặt theo sổ: thu tiền mặt 15 triệu → 15.000.000 đ; IT 403, nhân viên 403, công ty khác 0', async () => {
    const c0 = await cash();
    assert.equal(c0.balance, '15000000');
    assert.equal((await acc('it', 'GET', '/cash')).status, 403);
    assert.equal((await acc('emp', 'GET', '/cash')).status, 403);
    assert.equal((await cash('saB')).balance, '0');
  });

  let depositId = '';
  await test('Nộp 10 triệu tiền mặt vào ACB kế toán: một cặp chuyển nội bộ (tiền mặt ra, ngân hàng vào), không phải doanh thu; tiền mặt còn 5 triệu', async () => {
    depositId = randomUUID();
    const before = await entries();
    const r = await acc('acct', 'POST', '/cash/deposits', { id: depositId, amount: '10000000', date: day(0), accountId: keToan.id });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.data.balance, '5000000');
    assert.equal(await entries(), before + 2);
    const pair = await db.$queryRaw`SELECT e."kind",e."status",e."amount"::text AS amount,m."method",m."direction",m."accountId" FROM "AccountingEntry" e JOIN "AccountingMovement" m ON m."entryId"=e."id" WHERE e."transferGroupId"=${depositId} ORDER BY e."kind"` as any[];
    assert.deepEqual(pair, [
      { kind: 'TRANSFER_IN', status: 'APPROVED', amount: '10000000', method: 'BANK', direction: 'IN', accountId: keToan.id },
      { kind: 'TRANSFER_OUT', status: 'APPROVED', amount: '10000000', method: 'CASH', direction: 'OUT', accountId: null },
    ]);
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id, kind: 'INCOME', transferGroupId: { not: null } } }), 0);
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_CASH_DEPOSIT' } }), 1);
    const list = (await acc('acct', 'GET', '/cash')).json.data.deposits;
    assert.equal(list[0].id, depositId); assert.equal(list[0].seenOnBank, false);
  });

  await test('Nộp tiền: bấm lại, hai máy cùng lúc → một lần nộp; cùng mã khác số → 409; tài khoản người cấp tiền, ngày tương lai, IT, công ty khác bị từ chối', async () => {
    const n = await entries();
    const again = await acc('acct', 'POST', '/cash/deposits', { id: depositId, amount: '10000000', date: day(0), accountId: keToan.id });
    assert.equal(again.status, 200); assert.equal(again.json.data.replay, true);
    assert.equal((await acc('acct', 'POST', '/cash/deposits', { id: depositId, amount: '9000000', date: day(0), accountId: keToan.id })).json.code, 'REQUEST_ID_USED');
    const twin = randomUUID();
    const both = await Promise.all([1, 2].map(() => acc('acct', 'POST', '/cash/deposits', { id: twin, amount: '1000000', date: day(0), accountId: keToan.id })));
    assert.deepEqual(both.map((x) => x.status).sort(), [200, 201]);
    assert.equal(await entries(), n + 2, 'two presses at once: one deposit');
    assert.equal((await cash()).balance, '4000000');
    assert.equal((await acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '1000000', date: day(0), accountId: duy.id })).json.code, 'ACCOUNT_NOT_COMPANY', 'the funder account is not where company cash goes');
    assert.equal((await acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '1000000', date: day(2), accountId: keToan.id })).status, 400);
    assert.equal((await acc('it', 'POST', '/cash/deposits', { id: randomUUID(), amount: '1000000', date: day(0), accountId: keToan.id })).status, 403);
    assert.equal((await acc('emp', 'POST', '/cash/deposits', { id: randomUUID(), amount: '1000000', date: day(0), accountId: keToan.id })).status, 403);
    assert.equal((await acc('saB', 'POST', '/cash/deposits', { id: randomUUID(), amount: '1000000', date: day(0), accountId: keToan.id })).json.code, 'ACCOUNT_INVALID', 'another company cannot use this account');
    assert.equal(await entries(), n + 2);
  });

  await test('ACB báo 10 triệu vào: khớp chắc chắn với lần nộp; ghi “doanh thu” bị chặn (409); một bấm “Nộp tiền mặt” khớp, không thêm hồ sơ, tiền mặt không đổi', async () => {
    const t = incoming(10_000_000, 'NOP TIEN MAT VAO TK');
    await poll();
    const l = await line(t.reference_number);
    assert.equal(l.movementId, null);
    const pairs = await surePairs(db, org.id);
    assert.ok(pairs.some((p: any) => p.lineId === l.id), 'the automatic sure match pairs the line with the deposit');
    const n = await entries();
    const asRevenue = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'REVENUE', noParty: true });
    assert.equal(asRevenue.status, 409); assert.equal(asRevenue.json.code, 'DEPOSIT_LIKELY');
    assert.equal(await entries(), n, 'no second income');
    assert.equal((await acc('acct2', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashDeposit: true })).status, 403, 'only the keeper');
    const ok = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashDeposit: true });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.depositId, depositId);
    assert.equal(await entries(), n);
    assert.equal((await line(t.reference_number)).classification, 'INTERNAL_TRANSFER');
    assert.ok((await line(t.reference_number)).movementId);
    assert.equal((await cash()).balance, '4000000');
    const again = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashDeposit: true });
    assert.equal(again.json.replay, true);
    assert.equal((await acc('acct', 'GET', '/cash')).json.data.deposits.find((d: any) => d.id === depositId).seenOnBank, true);
  });

  await test('Quên ghi lần nộp: ACB báo 3 triệu vào, một bấm “Nộp tiền mặt” ghi lần nộp từ chính dòng đó và khớp; bấm lại không thêm', async () => {
    const t = incoming(3_000_000, 'NOP TIEN');
    await poll();
    const l = await line(t.reference_number);
    const n = await entries();
    const id = randomUUID();
    const ok = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id, classification: 'INTERNAL_TRANSFER', cashDeposit: true });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.depositId, id);
    assert.equal(await entries(), n + 2);
    assert.equal((await cash()).balance, '1000000');
    const after = await line(t.reference_number);
    assert.equal(after.classification, 'INTERNAL_TRANSFER'); assert.ok(after.movementId);
    const again = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashDeposit: true });
    assert.equal(again.status, 200); assert.equal(again.json.replay, true);
    assert.equal(await entries(), n + 2);
    assert.equal((await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'REVENUE', cashDeposit: true })).json.code, 'CASH_DEPOSIT_LABEL');
  });

  await test('Rút 2 triệu từ ACB về tiền mặt: một cặp chuyển nội bộ (ngân hàng ra, tiền mặt vào), tiền mặt tăng; ACB báo tiền ra thì ghi “chi phí” bị chặn, “Rút tiền mặt” khớp', async () => {
    const id = randomUUID();
    const n = await entries();
    const r = await acc('acct', 'POST', '/cash/withdrawals', { id, amount: '2000000', date: day(0), accountId: keToan.id });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.data.balance, '3000000');
    assert.equal(r.json.data.kind, 'WITHDRAWAL');
    const pair = await db.$queryRaw`SELECT e."kind",m."method",m."direction",m."accountId" FROM "AccountingEntry" e JOIN "AccountingMovement" m ON m."entryId"=e."id" WHERE e."transferGroupId"=${id} ORDER BY e."kind"` as any[];
    assert.deepEqual(pair, [
      { kind: 'TRANSFER_IN', method: 'CASH', direction: 'IN', accountId: null },
      { kind: 'TRANSFER_OUT', method: 'BANK', direction: 'OUT', accountId: keToan.id },
    ]);
    assert.equal((await acc('acct', 'POST', '/cash/withdrawals', { id, amount: '2000000', date: day(0), accountId: keToan.id })).json.data.replay, true);
    assert.equal((await acc('acct', 'POST', '/cash/deposits', { id, amount: '2000000', date: day(0), accountId: keToan.id })).json.code, 'REQUEST_ID_USED', 'a withdrawal id is never reused as a deposit');
    assert.equal((await acc('it', 'POST', '/cash/withdrawals', { id: randomUUID(), amount: '1000', date: day(0), accountId: keToan.id })).status, 403);
    assert.equal(await entries(), n + 2);
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_CASH_WITHDRAWAL' } }), 1);
    const t = bankLine('out', 2_000_000, 'RUT TIEN MAT');
    await poll();
    const l = await line(t.reference_number);
    const asExpense = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'EXPENSE', noParty: true });
    assert.equal(asExpense.status, 409); assert.equal(asExpense.json.code, 'WITHDRAWAL_LIKELY');
    assert.equal((await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashDeposit: true })).json.code, 'CASH_DEPOSIT_LABEL', 'money out is never a deposit');
    const ok = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashWithdrawal: true });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.depositId, id);
    assert.equal(await entries(), n + 2, 'matched, nothing new recorded');
    assert.equal((await cash()).balance, '3000000');
    const list = (await acc('acct', 'GET', '/cash')).json.data.deposits;
    assert.deepEqual(list.filter((d: any) => d.id === id).map((d: any) => [d.kind, d.seenOnBank]), [['WITHDRAWAL', true]]);
  });

  await test('Khoản tiền vào bình thường (khách chuyển khoản) vẫn ghi doanh thu được: chặn chỉ khi trùng một lần nộp chưa khớp', async () => {
    const t = incoming(7_000_000, 'VUA HOA PHAT CK TIEN SAT');
    await poll();
    const l = await line(t.reference_number);
    const r = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'REVENUE', noParty: true });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.ok(r.json.entryId);
  });

  await test('Ghi hai lần cùng một lần nộp bằng hai mã (bấm trên dòng ACB rồi ghi tay, hai người cùng lúc) bị chặn; muốn ghi thật phải ghi lý do', async () => {
    const n = await entries();
    // the 3.000.000 deposit was recorded from the bank line above; now someone records it again by hand
    const again = await acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '3000000', date: day(0), accountId: keToan.id });
    assert.equal(again.status, 409); assert.equal(again.json.code, 'POSSIBLE_DUPLICATE');
    assert.match(again.json.error, /Đã có lần nộp 3.000.000 đ/);
    assert.equal((await acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '3000000', date: day(0), accountId: keToan.id, confirmDuplicate: true })).status, 400, 'a reason is required');
    assert.equal(await entries(), n);
    const sure = await acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '3000000', date: day(0), accountId: keToan.id, confirmDuplicate: true, duplicateReason: 'Nộp hai lần trong ngày, có hai giấy nộp tiền' });
    assert.equal(sure.status, 201, JSON.stringify(sure.json));
    assert.equal(await entries(), n + 2);
    const note = (await db.$queryRaw`SELECT m."note" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" WHERE e."transferGroupId"=${sure.json.data.id} AND e."kind"='TRANSFER_IN'` as any[])[0].note;
    assert.match(note, /có hai giấy nộp tiền/, 'the reason stays on the record');
    // two people at the same moment, two different ids, same amount: one deposit, the other is asked
    const both = await Promise.all([1, 2].map(() => acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '4400000', date: day(0), accountId: keToan.id })));
    assert.deepEqual(both.map((x) => x.status).sort(), [201, 409]);
    assert.equal(both.find((x) => x.status === 409)!.json.code, 'POSSIBLE_DUPLICATE');
    assert.equal(await entries(), n + 4);
  });

  await test('Khách chuyển đúng số tiền của một lần nộp chưa khớp: người giữ tài khoản ghi được doanh thu khi ghi lý do; lý do nằm trong lịch sử hồ sơ', async () => {
    const before = await cash();
    assert.equal((await acc('acct', 'POST', '/cash/deposits', { id: randomUUID(), amount: '6000000', date: day(0), accountId: keToan.id })).status, 201);
    const t = incoming(6_000_000, 'VUA HOA PHAT CK 6TR');
    await poll();
    const l = await line(t.reference_number);
    assert.equal((await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'REVENUE', noParty: true })).json.code, 'DEPOSIT_LIKELY');
    assert.equal((await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'REVENUE', noParty: true, notCashTransfer: true })).status, 400, 'a reason is required');
    const ok = await acc('acct', 'POST', `/bank/${l.id}/confirm`, { id: randomUUID(), classification: 'REVENUE', noParty: true, notCashTransfer: true, notCashTransferReason: 'Nội dung ghi Vựa Hòa Phát chuyển tiền sắt' });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    const h = await db.$queryRaw`SELECT "detail" FROM "AccountingHistory" WHERE "entryId"=${ok.json.entryId} AND "action"='NOT_CASH_TRANSFER'` as any[];
    assert.equal(h.length, 1); assert.match(JSON.stringify(h[0].detail), /Vựa Hòa Phát/);
    assert.equal(BigInt((await cash()).balance), BigInt(before.balance) - BigInt(6_000_000), 'the deposit still counts, the customer money is income');
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
