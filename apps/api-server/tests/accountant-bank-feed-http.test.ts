/**
 * Biến động tài khoản kế toán tự về (07/11/2026) — real Express app, real login/roles, real PostgreSQL, real poller; the SePay
 * provider is a FAKE (documented API v2 shapes through providers.bankHttp), as in bank-polling-http.test.ts.
 *
 * Proves: rules label polled lines on arrival (nothing recorded); the KEEPER of the accountant's own account (and only they, and
 * the SUPER_ADMIN) sees its lines in full and settles one with ONE press (label + optional rule + record, one transaction);
 * a second press, a retry and two presses at once give one record; the funder's account, personal money, statements, matching
 * and setup stay SUPER_ADMIN-only; another organisation gets 404; "Thôi giao" ends the access and deletes nothing.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/accountant-bank-feed-http.test.ts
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
const { runAccountingReminders } = require('../src/services/accounting/reminders');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `BF-${randomUUID().slice(0, 12)}`;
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
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

// ---------------------------------------------------------------- FAKE SePay (live host only)
const LIVE = 'https://userapi.sepay.vn';
const world = { token: 'live-token-' + randomUUID().slice(0, 8), accounts: [] as any[], txns: [] as any[] };
const fakeFetch = (async (u: string, init: any) => {
  const url = new URL(String(u));
  assert.equal(url.origin, LIVE);
  assert.equal(init?.method, 'GET');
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
  const org = await db.organization.create({ data: { name: `bfeed-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `bfeedb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string, fullName: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id, 'Chủ doanh nghiệp'),
    acct: await mk('acct', 'ACCOUNTANT', org.id, 'Trần Thị Ngọc'),
    acct2: await mk('acctx', 'ACCOUNTANT', org.id, 'Kế toán khác'),
    it: await mk('it', 'IT', org.id, 'Kỹ thuật'),
    saB: await mk('sab', 'SUPER_ADMIN', orgB.id, 'Chủ B'),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const entries = () => db.accountingEntry.count({ where: { organizationId: org.id } });

  // The two ACB accounts as the owner described them: the accountant's own (company spending) and the funder's.
  const mkAccount = async (name: string, last4: string, bookTreatment: string, holderNote: string) => {
    const a = await acc('sa', 'POST', '/accounts', { name, bankName: 'ACB', accountLast4: last4, holderType: 'PERSONAL', holderNote, bookTreatment, confirmDistinct: true });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    return a.json.data;
  };
  const keToan = await mkAccount('ACB kế toán', '4321', 'COMPANY', 'Trần Thị Ngọc');
  const duy = await mkAccount('ACB Lê Thanh Duy', '8765', 'FUNDING_SOURCE', 'Lê Thanh Duy');
  const connect = async (account: any) => {
    const pa = { id: randomUUID(), number: `77110000${account.accountLast4}` };
    world.accounts.push(pa);
    const c = await bi('sa', 'POST', '/connections', { accountId: account.id, provider: 'SEPAY', environment: 'LIVE', providerAccountLast4: account.accountLast4, shareScope: 'ALL' });
    assert.equal(c.status, 201, JSON.stringify(c.json));
    const v = (await db.$queryRaw`SELECT "version" FROM "BankConnection" WHERE "id"=${c.json.id}` as any[])[0].version;
    const r = await bi('sa', 'POST', `/connections/${c.json.id}/activate`, { version: v, ownerConfirmed: true, ownerGrantEvidence: 'Chủ tài khoản tự liên kết trên SePay (kiểm thử)', apiToken: world.token });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { id: c.json.id as string, pa };
  };
  const cKeToan = await connect(keToan);
  const cDuy = await connect(duy);
  let seq = 0;
  const txn = (c: { pa: any }, type: 'in' | 'out', amount: number, content: string) => {
    const t = { id: randomUUID(), transaction_date: vn(new Date(Date.now() - (60 - ++seq) * 60000)), account_number: c.pa.number, va: null, transfer_type: type, amount_in: type === 'in' ? amount : 0, amount_out: type === 'out' ? amount : 0, accumulated: 0, transaction_content: content, reference_number: `FT${tag}${seq}`, code: null, bank_brand_name: 'ACB', bank_account_id: c.pa.id, va_id: null, webhook_success: false };
    world.txns.push(t);
    return t;
  };
  const poll = async (c: { id: string }) => assert.equal((await poller.pollConnection(db, c.id, { fetchImpl: fakeFetch, sleep: async () => undefined, force: true })).status, 'OK');
  const line = async (ref: string) => (await db.$queryRaw`SELECT "id","classification","classifiedByRuleId","movementId" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "reference"=${ref}` as any[])[0];
  const party = async (name: string) => (await acc('sa', 'POST', '/parties', { name })).json.data.id as string;
  const benA = await party('Bên A');
  const loDot = await party('Lò đốt Tân Phú');
  const taiXe = await party('Tài xế Bình');

  await test('Giao tài khoản: chỉ SUPER_ADMIN; chỉ cho kế toán đang làm; chỉ tài khoản ngân hàng tính vào sổ công ty; khác tổ chức 404', async () => {
    const v = keToan.version;
    assert.equal((await acc('acct', 'POST', `/accounts/${keToan.id}/keeper`, { userId: users.acct.id, version: v })).status, 403);
    assert.equal((await acc('sa', 'POST', `/accounts/${keToan.id}/keeper`, { userId: users.it.id, version: v })).json.code, 'KEEPER_ROLE');
    assert.equal((await acc('sa', 'POST', `/accounts/${duy.id}/keeper`, { userId: users.acct.id, version: duy.version })).json.code, 'KEEPER_ACCOUNT', 'the funder account is never handed to the accountant');
    assert.equal((await acc('saB', 'POST', `/accounts/${keToan.id}/keeper`, { userId: users.acct.id, version: v })).status, 404);
    assert.equal((await acc('sa', 'POST', `/accounts/${keToan.id}/keeper`, { userId: 'khong-co-nguoi-nay', version: v })).status, 404, 'an unknown user id is refused (ids are not always UUIDs)');
    const ok = await acc('sa', 'POST', `/accounts/${keToan.id}/keeper`, { userId: users.acct.id, version: v });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.data.keeperName, 'Trần Thị Ngọc');
    const audit = await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_KEEPER_SET', resourceId: keToan.id } });
    assert.equal(audit, 1);
    // the account cannot leave the company books while it is handed out (also a CHECK in the database)
    const cur = (await acc('sa', 'GET', '/accounts?all=1')).json.data.find((a: any) => a.id === keToan.id);
    const moved = await acc('sa', 'PUT', `/accounts/${keToan.id}`, { ...cur, bookTreatment: 'OUTSIDE_BOOKS', version: cur.version });
    assert.equal(moved.json.code, 'KEEPER_SET');
    await assert.rejects(() => db.$executeRaw`UPDATE "AccountingAccount" SET "bookTreatment"='OUTSIDE_BOOKS' WHERE "id"=${keToan.id}`, /keeper_chk/);
  });

  await test('Quy tắc: người giữ lưu được quy tắc cho tài khoản mình giữ (có nhóm chi và đối tác); kế toán khác thì 403', async () => {
    const r = await acc('acct', 'POST', '/bank/rules', { id: randomUUID(), accountId: keToan.id, direction: 'OUT', pattern: 'phi xu ly lo dot', classification: 'EXPENSE', category: 'Phí xử lý', partyId: loDot });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    assert.equal(r.json.rule.category, 'Phí xử lý'); assert.equal(r.json.rule.partyName, 'Lò đốt Tân Phú');
    assert.equal((await acc('acct2', 'POST', '/bank/rules', { id: randomUUID(), accountId: keToan.id, direction: 'OUT', pattern: 'phi sms', classification: 'EXPENSE' })).status, 403);
    assert.equal((await acc('acct', 'POST', '/bank/rules', { id: randomUUID(), accountId: duy.id, direction: 'OUT', pattern: 'chuyen tien', classification: 'INTERNAL_TRANSFER' })).status, 403, 'not the funder account');
    const owner = await acc('sa', 'POST', '/bank/rules', { id: randomUUID(), accountId: keToan.id, direction: 'IN', pattern: 'le thanh duy', classification: 'FUNDING' });
    assert.equal(owner.status, 201, JSON.stringify(owner.json));
  });

  const before = await entries();
  const fund = txn(cKeToan, 'in', 100_000_000, 'LE THANH DUY chuyen tien tuan 45');
  const lo = txn(cKeToan, 'out', 3_500_000, 'THANH TOAN PHI XU LY LO DOT T11');
  const benAOut = txn(cKeToan, 'out', 20_000_000, 'CK MUA HANG BEN A');
  const adv = txn(cKeToan, 'out', 2_000_000, 'UNG TIEN CHUYEN XE 61C');
  const duyOut = txn(cDuy, 'out', 100_000_000, 'Chuyen tien cho ke toan');
  const duyMine = txn(cDuy, 'out', 1_200_000, 'Tien hoc cua con');

  await test('Biến động tự về: quy tắc tự nhận ngay khi poll (tiền nạp, phí lò đốt); dòng lạ chờ người; không tự ghi hồ sơ nào', async () => {
    await poll(cKeToan); await poll(cDuy);
    assert.equal((await line(fund.reference_number)).classification, 'FUNDING');
    const l = await line(lo.reference_number);
    assert.equal(l.classification, 'EXPENSE'); assert.ok(l.classifiedByRuleId);
    assert.equal((await line(benAOut.reference_number)).classification, 'UNCLASSIFIED');
    assert.equal(await entries(), before, 'nothing is recorded without a person');
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_BANK_RULE_APPLY' } }) >= 2, true);
  });

  let feedLines: any[] = [];
  await test('Danh sách của người giữ: chỉ tài khoản mình giữ, đọc được nội dung, trạng thái và gợi ý đúng; tài khoản Lê Thanh Duy không có', async () => {
    const f = await acc('acct', 'GET', '/bank/feed');
    assert.equal(f.status, 200, JSON.stringify(f.json));
    assert.deepEqual(f.json.accounts.map((a: any) => a.id), [keToan.id]);
    assert.equal(f.json.accounts[0].connectionStatus, 'ACTIVE');
    feedLines = f.json.lines;
    const by = (ref: string) => feedLines.find((x: any) => x.reference === ref);
    assert.equal(feedLines.length, 4);
    assert.ok(!feedLines.some((x: any) => [duyOut.reference_number, duyMine.reference_number].includes(x.reference)));
    assert.equal(by(benAOut.reference_number).description, 'CK MUA HANG BEN A', 'the keeper reads their own account');
    assert.equal(by(benAOut.reference_number).state, 'WAITING');
    assert.equal(by(benAOut.reference_number).suggestion.party.id, benA);
    assert.equal(by(benAOut.reference_number).suggestion.pattern, 'ben a');
    assert.equal(by(lo.reference_number).state, 'MACHINE');
    assert.equal(by(lo.reference_number).suggestion.category, 'Phí xử lý');
    assert.equal(by(lo.reference_number).suggestion.party.id, loDot);
    assert.equal(by(fund.reference_number).state, 'DONE');
    assert.deepEqual(f.json.counts, { waiting: 2, machine: 1, done: 1, missingPaper: 0 });
  });

  await test('Người khác không xem được: kế toán khác thấy rỗng và 403 khi chỉ định tài khoản; IT 403; tổ chức khác không thấy', async () => {
    const other = await acc('acct2', 'GET', '/bank/feed');
    assert.equal(other.status, 200); assert.equal(other.json.accounts.length, 0); assert.equal(other.json.lines.length, 0);
    assert.equal((await acc('acct2', 'GET', `/bank/feed?accountId=${keToan.id}`)).status, 403);
    assert.equal((await acc('it', 'GET', '/bank/feed')).status, 403);
    assert.equal((await acc('saB', 'GET', '/bank/feed')).json.lines.length, 0);
  });

  const benALine = (await line(benAOut.reference_number)).id;
  const entryId = randomUUID();
  const ruleId = randomUUID();
  await test('Một chạm: xác nhận "Mua hàng · Bên A" + "lần sau tự nhận" → một hồ sơ đã ghi tiền, thiếu chứng từ, có lịch sử; quy tắc nhớ nhóm và đối tác', async () => {
    const r = await acc('acct', 'POST', `/bank/${benALine}/confirm`, { id: entryId, classification: 'PURCHASE', partyId: benA, remember: { id: ruleId, pattern: 'ben a' } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.entryId, entryId); assert.equal(r.json.ruleId, ruleId);
    const e = await db.accountingEntry.findUnique({ where: { id: entryId } });
    assert.equal(e.kind, 'EXPENSE'); assert.equal(e.category, 'Mua hàng'); assert.equal(e.party, 'Bên A'); assert.equal(e.status, 'APPROVED'); assert.equal(String(e.amount), '20000000');
    assert.equal(e.createdBy, users.acct.id); assert.ok(e.missingDocumentReason, 'an invoice is optional: the record says it is missing');
    assert.equal((await line(benAOut.reference_number)).movementId !== null, true);
    assert.ok((await db.accountingHistory.count({ where: { entryId } })) >= 3);
    const rule = (await db.$queryRaw`SELECT "pattern","classification","category","partyId" FROM "AccountingBankRule" WHERE "id"=${ruleId}` as any[])[0];
    assert.deepEqual(rule, { pattern: 'ben a', classification: 'PURCHASE', category: 'Mua hàng', partyId: benA });
  });

  await test('Bấm hai lần / gửi lại: cùng mã → trả lại đúng hồ sơ; mã khác → 409; vẫn một hồ sơ', async () => {
    const n = await entries();
    const again = await acc('acct', 'POST', `/bank/${benALine}/confirm`, { id: entryId, classification: 'PURCHASE', partyId: benA, remember: { id: ruleId, pattern: 'ben a' } });
    assert.equal(again.status, 200, JSON.stringify(again.json)); assert.equal(again.json.replay, true); assert.equal(again.json.entryId, entryId);
    const other = await acc('acct', 'POST', `/bank/${benALine}/confirm`, { id: randomUUID(), classification: 'PURCHASE', partyId: benA });
    assert.equal(other.status, 409); assert.equal(other.json.code, 'ALREADY_RECONCILED');
    assert.equal(await entries(), n);
  });

  await test('"Xác nhận tất cả": dòng máy đã nhận dùng nhóm và đối tác của quy tắc', async () => {
    const id = randomUUID();
    const r = await acc('acct', 'POST', `/bank/${(await line(lo.reference_number)).id}/confirm`, { id });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const e = await db.accountingEntry.findUnique({ where: { id } });
    assert.equal(e.category, 'Phí xử lý'); assert.equal(e.party, 'Lò đốt Tân Phú'); assert.equal(e.kind, 'EXPENSE');
  });

  await test('Hai người bấm cùng lúc (hai máy, hai mã): chỉ một hồ sơ, máy kia nhận 409', async () => {
    const lid = (await line(adv.reference_number)).id;
    const n = await entries();
    const [a, b] = await Promise.all([
      acc('acct', 'POST', `/bank/${lid}/confirm`, { id: randomUUID(), classification: 'ADVANCE', partyId: taiXe }),
      acc('sa', 'POST', `/bank/${lid}/confirm`, { id: randomUUID(), classification: 'ADVANCE', partyId: taiXe }),
    ]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409], `${a.status} ${JSON.stringify(a.json)} / ${b.status} ${JSON.stringify(b.json)}`);
    assert.equal(await entries(), n + 1);
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id, createdFromBankTxId: lid } }), 1);
  });

  await test('Lần sau tự nhận: khoản "Bên A" mới về được quy tắc vừa lưu nhận ngay, kèm nhóm và đối tác', async () => {
    const t = txn(cKeToan, 'out', 15_000_000, 'CK MUA HANG BEN A DOT 2');
    await poll(cKeToan);
    const l = await line(t.reference_number);
    assert.equal(l.classification, 'PURCHASE'); assert.equal(l.classifiedByRuleId, ruleId);
    const f = await acc('acct', 'GET', '/bank/feed');
    const row = f.json.lines.find((x: any) => x.reference === t.reference_number);
    assert.equal(row.state, 'MACHINE'); assert.equal(row.suggestion.party.id, benA); assert.equal(row.suggestion.category, 'Mua hàng');
  });

  await test('Người giữ KHÔNG được: tài khoản Lê Thanh Duy, khoản riêng, danh sách việc ngân hàng, số dư, giao tài khoản', async () => {
    const duyLine = (await line(duyOut.reference_number)).id;
    assert.equal((await acc('acct', 'POST', `/bank/${duyLine}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER' })).status, 403);
    assert.equal((await acc('acct', 'POST', '/bank/classify', { ids: [duyLine], classification: 'INTERNAL_TRANSFER' })).status, 403);
    const t = txn(cKeToan, 'out', 500_000, 'MUA DO CA NHAN');
    await poll(cKeToan);
    const own = (await line(t.reference_number)).id;
    assert.equal((await acc('acct', 'POST', `/bank/${own}/confirm`, { id: randomUUID(), classification: 'PERSONAL' })).json.code, 'PERSONAL_OWNER_ONLY');
    assert.equal((await acc('acct', 'POST', '/bank/classify', { ids: [own], classification: 'PERSONAL', confirmPersonal: true })).json.code, 'PERSONAL_OWNER_ONLY');
    // B116 123776b0: the keeper may now import and match on the account they keep (KEEPER_ROUTES): an empty import passes the gate and is refused as bad input;
    // matching this unclassified line on a PERSONAL-holder account is still refused, by the privacy lock (04a00dcd), not the owner-only gate.
    const imp = await acc('acct', 'POST', '/bank/import', {}); assert.equal(imp.status, 400, JSON.stringify(imp.json)); assert.equal(imp.json.code, 'ACCOUNT_REQUIRED');
    const mat = await acc('acct', 'POST', `/bank/${own}/match`, {}); assert.equal(mat.status, 403, JSON.stringify(mat.json)); assert.equal(mat.json.code, 'PRIVATE_LINE_OWNER_ONLY');
    for (const [m, p] of [['GET', '/bank/worklist'], ['GET', '/bank/sure-matches'], ['GET', '/cashbook']] as const)
      assert.equal((await acc('acct', m, p, m === 'POST' ? {} : undefined)).status, 403, `${m} ${p}`);
    assert.equal((await acc('acct', 'POST', `/accounts/${keToan.id}/keeper`, { userId: null, version: 1 })).status, 403);
  });

  await test('Khác tổ chức: SUPER_ADMIN tổ chức B xác nhận dòng của tổ chức A → 404', async () => {
    const t = txn(cKeToan, 'out', 700_000, 'PHI SMS BANKING');
    await poll(cKeToan);
    assert.equal((await acc('saB', 'POST', `/bank/${(await line(t.reference_number)).id}/confirm`, { id: randomUUID(), classification: 'EXPENSE' })).status, 404);
  });

  const pushes: any[] = [];
  const push = async (userId: string, title: string, body: string, data: Record<string, unknown>) => { pushes.push({ userId, title, body, data }); };
  const feedReminders = async (userId: string) => (await db.$queryRaw`SELECT "id","title","body","resourceId" FROM "Notification" WHERE "userId"=${userId} AND "type"='ACCOUNTING_REMINDER' AND "resourceId"='BANK_FEED'` as any[]);
  await test('Nhắc biến động: chỉ người giữ, một lần mỗi ngày, chỉ có số lượng; mở thẳng Biến động ACB trên app', async () => {
    const waiting = (await acc('acct', 'GET', '/bank/feed')).json.counts;
    const expected = waiting.waiting + waiting.machine;
    assert.ok(expected > 0);
    await runAccountingReminders(db, { day: '2031-02-03', push });
    const mine = await feedReminders(users.acct.id);
    assert.equal(mine.length, 1);
    assert.equal(mine[0].body, `Có ${expected} biến động ACB chờ bạn xác nhận. Mở Biến động ACB để xác nhận.`);
    assert.ok(!/\d{4,}|\d\.\d{3}|đ\b|VND|BEN A|LO DOT|LE THANH DUY/i.test(`${mine[0].title} ${mine[0].body}`), 'no amount, no line detail');
    const sent = pushes.filter((p) => p.userId === users.acct.id && p.data.kind === 'BANK_FEED');
    assert.equal(sent.length, 1); assert.deepEqual(sent[0].data, { type: 'ACCOUNTING_REMINDER', kind: 'BANK_FEED' });
    for (const who of ['acct2', 'sa', 'it', 'saB']) assert.equal((await feedReminders(users[who].id)).length, 0, `${who} keeps no account: no feed reminder`);
    await runAccountingReminders(db, { day: '2031-02-03', push });
    assert.equal((await feedReminders(users.acct.id)).length, 1, 'a second pass the same day reminds nobody again');
    assert.equal(pushes.filter((p) => p.data.kind === 'BANK_FEED').length, 1);
  });

  await test('Kế toán nghỉ — "Thôi giao": phải ghi lý do; người cũ mất quyền ngay; không mất hồ sơ hay dòng ngân hàng nào', async () => {
    const n = await entries();
    const lineCount = await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id}` as any[];
    const cur = (await acc('sa', 'GET', '/accounts?all=1')).json.data.find((a: any) => a.id === keToan.id);
    assert.equal((await acc('sa', 'POST', `/accounts/${keToan.id}/keeper`, { userId: null, version: cur.version })).json.code, 'REASON_REQUIRED');
    const off = await acc('sa', 'POST', `/accounts/${keToan.id}/keeper`, { userId: null, version: cur.version, reason: 'Kế toán nghỉ việc, đã chuyển trả tiền công ty' });
    assert.equal(off.status, 200, JSON.stringify(off.json)); assert.equal(off.json.data.keeperUserId, null);
    const f = await acc('acct', 'GET', '/bank/feed');
    assert.equal(f.json.accounts.length, 0); assert.equal(f.json.lines.length, 0);
    const waiting = (await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "accountId"=${keToan.id} AND "classification"='UNCLASSIFIED' AND "movementId" IS NULL LIMIT 1` as any[])[0];
    assert.equal((await acc('acct', 'POST', `/bank/${waiting.id}/confirm`, { id: randomUUID(), classification: 'EXPENSE' })).status, 403);
    assert.equal(await entries(), n);
    assert.deepEqual(await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id}`, lineCount);
    const clear = await db.auditLog.findFirst({ where: { organizationId: org.id, action: 'ACCOUNTING_ACCOUNT_KEEPER_CLEAR', resourceId: keToan.id } });
    assert.match(JSON.stringify(clear?.metadata), /nghỉ việc/);
    await runAccountingReminders(db, { day: '2031-02-04', push });
    assert.equal((await feedReminders(users.acct.id)).length, 1, 'no longer the keeper: no new feed reminder');
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
