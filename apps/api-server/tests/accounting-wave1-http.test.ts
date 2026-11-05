/**
 * Đợt 1 (T2–T8): company money on the accountant's PERSONAL bank account, independent balance check, privacy, warnings.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL. Nothing here touches production.
 *
 * Standard scenario (owner's numbers): opening at the START of day D = 21,2tr (company 20, personal 1,2);
 * funding +50, purchase −3, operating −6, advance −4, refund +1, personal in +2, personal out −0,35
 *   → S4 = 58tr, S6 = 2,85tr, S5 = 60,85tr (bank-reported), S7 = 0.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test npx tsx tests/accounting-wave1-http.test.ts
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
const PASSWORD = `W1-${randomUUID().slice(0, 12)}`;
const tokens: Record<string, string> = {};
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null, text = '';
  try { text = await r.text(); json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));
const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);
const tr = (n: number) => String(Math.round(n * 1_000_000));

// Text that only the accountant may ever read (private transfer content).
const SECRET_IN = 'CHUYEN-TIEN-RIENG-ME-GUI-ZQX';
const SECRET_OUT = 'THANH-TOAN-RIENG-SPA-ZQY';
const SECRET_UN = 'CHUA-PHAN-LOAI-BI-MAT-ZQW';

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const mkUser = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    const u = await db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
    const res = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(res.status, 200, `login ${key}`);
    tokens[key] = (await res.json()).token;
  };
  /** One organisation per scenario: `${k}sa` (owner) and `${k}ac` (accountant). */
  const mkOrg = async (k: string) => {
    const org = await db.organization.create({ data: { name: `w1-${k}-${tag}` } });
    await mkUser(`${k}sa`, 'SUPER_ADMIN', org.id); await mkUser(`${k}ac`, 'ACCOUNTANT', org.id);
    return org.id as string;
  };
  const api = (who: string, m: string, p: string, b?: unknown) => call(who, m, `/accounting${p}`, b);
  const metrics = async (who: string) => { const r = await call(who, 'GET', '/bank-integration/metrics'); assert.equal(r.status, 200, r.text); return r.json; };
  let n = 0;
  const line = async (who: string, org: string, accountId: string, d: string, direction: 'IN' | 'OUT', amount: string, balanceAfter?: string, description?: string) => {
    const reference = `W1-${tag}-${++n}`;
    const r = await api(who, 'POST', '/bank/import', { accountId, rows: [{ date: d, reference, direction, amount, description: description ?? `Nội dung ${reference}`, ...(balanceAfter ? { balanceAfter } : {}) }] });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org} AND "reference"=${reference}`) as any)[0].id as string;
  };
  const classify = async (who: string, id: string, c: string, extra: Record<string, unknown> = {}) => api(who, 'POST', '/bank/classify', { ids: [id], classification: c, ...(c === 'PERSONAL' ? { confirmPersonal: true } : {}), ...extra });
  const ok = async (p: Promise<any>) => { const r = await p; assert.ok(r.status >= 200 && r.status < 300, `${r.status} ${r.text}`); return r; };
  const personalAccount = async (sa: string, last4: string, opening: string | null, company: string | null, D: string | null) => {
    const r = await api(sa, 'POST', '/accounts', { name: `ACB kế toán ${last4}`, bankName: 'ACB', accountLast4: last4, confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'COMPANY',
      ...(opening !== null ? { openingBalance: opening, openingDate: D } : {}), ...(company !== null ? { companyOpeningBalance: company } : {}) });
    assert.equal(r.status, 201, r.text);
    return r.json.data;
  };
  const count = async (sql: string, org: string) => Number(((await db.$queryRawUnsafe(sql, org)) as any)[0].n);

  const D = day(-12);

  // ───────────────────────── A. standard scenario (org a) ─────────────────────────
  const A = await mkOrg('a');
  await mkUser('it', 'IT', A); await mkUser('emp', 'EMPLOYEE', A);
  const accA = await personalAccount('asa', '1111', tr(21.2), tr(20), D);
  const ids: Record<string, string> = {};

  await test('Account: holder stays PERSONAL, treatment COMPANY, opening and its company part saved; the accountant cannot set or change the split', async () => {
    assert.equal(accA.holderType, 'PERSONAL'); assert.equal(accA.bookTreatment, 'COMPANY');
    assert.equal(accA.openingBalance, tr(21.2)); assert.equal(accA.companyOpeningBalance, tr(20)); assert.equal(accA.openingDate, D);
    const r = await api('aac', 'PUT', `/accounts/${accA.id}`, { ...accA, companyOpeningBalance: tr(21) });
    assert.equal(r.status, 403); assert.equal(r.json.code, 'OPENING_OWNER_ONLY');
    const r2 = await api('aac', 'PUT', `/accounts/${accA.id}`, { ...accA, openingBalance: tr(30) });
    assert.equal(r2.status, 403, 'once split, the opening itself is the owner\'s');
    const back = (await api('asa', 'GET', '/accounts')).json.data.find((x: any) => x.id === accA.id);
    assert.equal(back.companyOpeningBalance, tr(20)); assert.equal(back.version, accA.version, 'nothing changed');
    // version skew: an older page (no company field) saving the account must keep the company part, never wipe it
    const { companyOpeningBalance: _drop, ...oldPage } = back;
    const saved = await api('asa', 'PUT', `/accounts/${accA.id}`, { ...oldPage, holderNote: 'Sửa từ trang cũ' });
    assert.equal(saved.status, 200, saved.text); assert.equal(saved.json.data.companyOpeningBalance, tr(20), 'kept');
    accA.version = saved.json.data.version;
  });

  await test('Invalid splits are refused by the API and by the database', async () => {
    const hi = await api('asa', 'POST', '/accounts', { name: 'X hi', bankName: 'ACB', accountLast4: '9001', confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'COMPANY', openingBalance: tr(1), openingDate: D, companyOpeningBalance: tr(2) });
    assert.equal(hi.status, 400); assert.equal(hi.json.code, 'COMPANY_OPENING_TOO_HIGH');
    const no = await api('asa', 'POST', '/accounts', { name: 'X no', bankName: 'ACB', accountLast4: '9002', confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'COMPANY', companyOpeningBalance: tr(2) });
    assert.equal(no.status, 400); assert.equal(no.json.code, 'OPENING_REQUIRED');
    await assert.rejects(db.$executeRaw`UPDATE "AccountingAccount" SET "companyOpeningBalance"=${BigInt(tr(99))} WHERE "id"=${accA.id}`, /company_opening_chk/);
  });

  await test('Standard scenario: S4 = 58tr, S6 = 2,85tr, S5 = 60,85tr bank-reported, S7 = 0 → balance "MATCH"; a line before D is not added again', async () => {
    ids.pre = await line('aac', A, accA.id, day(-13), 'IN', '100000', tr(21.2));          // before D: already inside the opening balance
    ids.fund = await line('aac', A, accA.id, D, 'IN', tr(50), tr(71.2));                  // the first line OF day D counts
    ids.buy = await line('aac', A, accA.id, day(-11), 'OUT', tr(3), tr(68.2));
    ids.ops = await line('aac', A, accA.id, day(-11), 'OUT', tr(6), tr(62.2));
    ids.adv = await line('aac', A, accA.id, day(-10), 'OUT', tr(4), tr(58.2));
    ids.ret = await line('aac', A, accA.id, day(-9), 'IN', tr(1), tr(59.2));
    ids.pin = await line('aac', A, accA.id, day(-9), 'IN', tr(2), tr(61.2), SECRET_IN);
    ids.pout = await line('aac', A, accA.id, day(-8), 'OUT', tr(0.35), tr(60.85), SECRET_OUT);
    await ok(classify('aac', ids.fund, 'FUNDING')); await ok(classify('aac', ids.buy, 'PURCHASE')); await ok(classify('aac', ids.ops, 'EXPENSE'));
    await ok(classify('aac', ids.adv, 'ADVANCE')); await ok(classify('aac', ids.ret, 'ADVANCE_RETURN'));
    await ok(classify('aac', ids.pin, 'PERSONAL')); await ok(classify('aac', ids.pout, 'PERSONAL'));
    const m = await metrics('asa');
    assert.equal(m.s4.amount, tr(58)); assert.equal(m.s6.amount, tr(2.85)); assert.equal(m.s5.amount, tr(60.85)); assert.equal(m.s7.amount, '0');
    assert.equal(m.s5.source, 'STATEMENT');
    assert.equal(m.balanceCheck.verification, 'STATEMENT_FILE', 'A: matched on the uploaded file, never called bank-verified');
    assert.equal(m.s4.asOf, day(-8)); assert.equal(m.s6.asOf, day(-8)); assert.equal(m.s7.asOf, day(-8)); assert.equal(m.s5.at, day(-8)); assert.equal(m.s5.atTime, null, 'a date-only statement has no time');
    assert.equal(m.balanceCheck.state, 'MATCH'); assert.equal(m.balanceCheck.difference, '0');
    assert.equal(m.s1.amount, tr(50), 'funding counted once, not revenue');
    assert.deepEqual(m.anomalies, [], 'opening agrees with the statement before D and with the first line of D');
    assert.equal(m.personal.lines, 2); assert.equal(m.personal.in, tr(2)); assert.equal(m.personal.out, tr(0.35));
    assert.equal(m.transactionCheck.toMatch, 4, 'purchase, expense, advance, refund still need their records');
    assert.equal(m.status, 'OPEN', 'balance matches but the records are not all matched: never "Đã đối soát"');
  });

  await test('Statement totals: whole-account movement is kept apart from company business; personal lines never enter the company totals', async () => {
    for (const who of ['asa', 'aac']) {
      const r = await api(who, 'GET', `/bank?month=${day(0).slice(0, 7)}&from=${day(-30)}&to=${day(0)}&accountId=${accA.id}`);
      assert.equal(r.status, 200, r.text);
      const s = r.json.summary;
      assert.equal(s.incoming, tr(53.1), 'whole account: funding 50 + refund 1 + personal 2 + the line before D 0,1');
      assert.equal(s.outgoing, tr(13.35));
      assert.equal(s.companyIn, tr(51), 'company: funding + refund only');
      assert.equal(s.companyOut, tr(13), 'company: purchase + expense + advance');
      assert.equal(s.personalIn, tr(2)); assert.equal(s.personalOut, tr(0.35));
      assert.equal(s.unclassifiedIn, tr(0.1)); assert.equal(s.unclassifiedOut, '0');
    }
  });

  await test('Two reconciliations are separate: personal lines need no record; the refund is matched ONLY to the recorded refund — no revenue, no second receipt', async () => {
    const sup = (await ok(api('aac', 'POST', '/parties', { name: `NCC ${tag}`, kind: 'SUPPLIER' }))).json; const supId = sup.data?.id ?? sup.id;
    const emp = (await ok(api('aac', 'POST', '/parties', { name: `Nhân viên ${tag}`, kind: 'EMPLOYEE' }))).json; const empId = emp.data?.id ?? emp.id;
    await ok(api('aac', 'POST', `/bank/${ids.buy}/create-entry`, { id: randomUUID(), partyId: supId }));
    await ok(api('aac', 'POST', `/bank/${ids.ops}/create-entry`, { id: randomUUID(), partyId: supId, category: 'Vận hành' }));
    const adv = (await ok(api('aac', 'POST', `/bank/${ids.adv}/create-entry`, { id: randomUUID(), partyId: empId }))).json;
    ids.advEntry = adv.entryId;
    // the refund line cannot become a new record
    const post = await api('aac', 'POST', `/bank/${ids.ret}/create-entry`, { id: randomUUID(), partyId: empId });
    assert.equal(post.status, 409); assert.equal(post.json.code, 'NOT_POSTABLE');
    // a personal line cannot be matched to anything; its candidates are empty
    const pc = (await ok(api('aac', 'GET', `/bank/${ids.pin}/candidates`))).json; assert.equal(pc.personal, true); assert.deepEqual(pc.candidates, []);
    // record the refund on the advance (Quyết toán → Đã nhận hoàn tiền), then match
    let ver = ((await db.$queryRaw`SELECT "version" FROM "AccountingEntry" WHERE "id"=${ids.advEntry}`) as any)[0].version;
    await ok(api('aac', 'POST', `/entries/${ids.advEntry}/settlements`, { id: randomUUID(), version: ver, kind: 'CASH_RETURN', amount: tr(1), date: day(-9), method: 'BANK', reference: `HU-${tag}`, accountId: accA.id, note: 'Nhân viên trả lại' }));
    const cand = (await ok(api('aac', 'GET', `/bank/${ids.ret}/candidates`))).json.candidates;
    assert.equal(cand.length, 1); assert.equal(cand[0].movementKind, 'ADVANCE_RETURN');
    await ok(api('aac', 'POST', `/bank/${ids.ret}/match`, { movementId: cand[0].id, confirm: true, note: 'Khớp hoàn ứng' }));
    const m = await metrics('asa');
    assert.equal(m.s4.amount, tr(58), 'unchanged: S4 comes from bank lines only');
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=$1 AND "kind"='INCOME'`, A), 0, 'no revenue record was created');
    assert.equal(m.transactionCheck.toMatch, 0); assert.equal(m.transactionCheck.unclassified, 0);
    assert.equal(m.status, 'RECONCILED');
  });

  await test('Refund recorded twice: the second one stays "recorded but not on a statement", is not counted, and the bank line cannot be matched twice', async () => {
    const ver = ((await db.$queryRaw`SELECT "version" FROM "AccountingEntry" WHERE "id"=${ids.advEntry}`) as any)[0].version;
    await ok(api('aac', 'POST', `/entries/${ids.advEntry}/settlements`, { id: randomUUID(), version: ver, kind: 'CASH_RETURN', amount: tr(1), date: day(-9), method: 'BANK', reference: `HU2-${tag}`, accountId: accA.id, note: 'Ghi nhầm lần hai' }));
    const second = ((await db.$queryRaw`SELECT "id" FROM "AccountingMovement" WHERE "organizationId"=${A} AND "reference"=${`HU2-${tag}`}`) as any)[0].id;
    const again = await api('aac', 'POST', `/bank/${ids.ret}/match`, { movementId: second, confirm: true, note: 'thử lần hai' });
    assert.ok([400, 409].includes(again.status), again.text); assert.match(again.json.error, /đã được đối soát/);
    // and a refund movement is never matched to an ordinary revenue / personal line
    const stray = await line('aac', A, accA.id, day(-7), 'IN', tr(1), tr(61.85)); await ok(classify('aac', stray, 'REVENUE'));
    const wrong = await api('aac', 'POST', `/bank/${stray}/match`, { movementId: second, confirm: true, note: 'sai' });
    assert.equal(wrong.status, 409); assert.equal(wrong.json.code, 'ADVANCE_RETURN_ONLY');
    const m = await metrics('asa');
    assert.equal(m.s10.count, 1); assert.equal(m.transactionCheck.recordedNotOnStatement, 1);
    assert.equal(m.s4.amount, tr(59), '58 + the new revenue line only; the duplicate refund adds nothing');
    assert.notEqual(m.status, 'RECONCILED');
  });

  await test('Importing the same statement again adds nothing and changes no figure', async () => {
    const before = await metrics('asa');
    const lines = await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=$1`, A);
    const rows = ((await db.$queryRaw`SELECT "reference","date"::text AS d,"direction","amount"::text AS a,"description","balanceAfter"::text AS b FROM "AccountingBankTransaction" WHERE "organizationId"=${A} ORDER BY "reference"`) as any[])
      .map((r) => ({ date: r.d, reference: r.reference, direction: r.direction, amount: r.a, description: r.description, ...(r.b ? { balanceAfter: r.b } : {}) }));
    for (let i = 0; i < 2; i++) { const r = await api('aac', 'POST', '/bank/import', { accountId: accA.id, rows }); assert.equal(r.status, 201, r.text); }
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankTransaction" WHERE "organizationId"=$1`, A), lines);
    const after = await metrics('asa');
    for (const k of ['s1', 's4', 's5', 's6', 's7']) assert.deepEqual(after[k].amount, before[k].amount, k);
  });

  await test('Privacy (server side): the owner never reads private or unclassified content — list, search, export, worklist, tasks, metrics, funding; amounts, dates and counts stay visible', async () => {
    ids.un = await line('aac', A, accA.id, day(-6), 'OUT', '777000', String(61850000 - 777000), SECRET_UN);
    const range = `month=${day(0).slice(0, 7)}&from=${day(-30)}&to=${day(0)}`;
    const reads = {
      list: await api('asa', 'GET', `/bank?${range}`),
      exportAll: await api('asa', 'GET', `/bank?${range}&export=1`),
      searchText: await api('asa', 'GET', `/bank?${range}&search=${encodeURIComponent('BI-MAT')}`),
      searchText2: await api('asa', 'GET', `/bank?${range}&search=${encodeURIComponent('SPA')}`),
      worklist: await api('asa', 'GET', '/bank/worklist'),
      tasks: await api('asa', 'GET', '/tasks'),
      metrics: await call('asa', 'GET', '/bank-integration/metrics'),
      funding: await call('asa', 'GET', '/bank-integration/funding/suggestions?includeWeak=1'),
    };
    for (const [k, r] of Object.entries(reads)) {
      assert.equal(r.status, 200, `${k}: ${r.text.slice(0, 200)}`);
      for (const s of [SECRET_IN, SECRET_OUT, SECRET_UN, 'BI-MAT', 'RIENG-SPA']) assert.ok(!r.text.includes(s), `${k} leaked ${s}`);
    }
    assert.equal(reads.searchText.json.total, 0, 'searching private text finds nothing'); assert.equal(reads.searchText2.json.total, 0);
    const byAmount = await api('asa', 'GET', `/bank?${range}&search=777000`);
    assert.ok(byAmount.json.rows.some((r: any) => r.id === ids.un && r.masked === true && String(r.amount) === '777000'), 'amount search still works, content masked');
    const mine = reads.list.json.rows.find((r: any) => r.id === ids.pin);
    assert.equal(mine.masked, true); assert.equal(mine.reference, ''); assert.equal(String(mine.amount), tr(2)); assert.ok(mine.date);
    assert.equal(reads.metrics.json.personal.lines, 2, 'the owner sees count and totals of personal lines');
    // the accountant reads everything
    const acct = await api('aac', 'GET', `/bank?${range}`);
    for (const s of [SECRET_IN, SECRET_OUT, SECRET_UN]) assert.ok(acct.text.includes(s), `accountant sees ${s}`);
    assert.equal((await api('aac', 'GET', `/bank?${range}&search=BI-MAT`)).json.total, 1);
  });

  await test('Privacy: the owner cannot unmask a line by re-labelling it; the accountant can, and every change is logged', async () => {
    const r = await classify('asa', ids.un, 'EXPENSE');
    assert.equal(r.status, 403); assert.equal(r.json.code, 'PRIVATE_LINE_ACCOUNTANT_ONLY');
    const r2 = await classify('asa', ids.pin, 'REVENUE');
    assert.equal(r2.status, 403, 'nor a personal line');
    const still = ((await db.$queryRaw`SELECT "classification" FROM "AccountingBankTransaction" WHERE "id"=${ids.un}`) as any)[0];
    assert.equal(still.classification, 'UNCLASSIFIED');
    const logged = () => count(`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "organizationId"=$1 AND "action"='CLASSIFY'`, A);
    const before = await logged();
    await ok(classify('aac', ids.un, 'EXPENSE'));
    assert.equal(await logged(), before + 1, 'the change by the accountant is logged; the refused attempts wrote nothing');
  });

  await test('A matched line cannot be re-labelled; correcting it means unmatching first, and both steps are logged', async () => {
    const r = await classify('aac', ids.ret, 'REVENUE');
    assert.equal(r.status, 409); assert.match(r.json.error, /đã đối soát/);
    const lbl = ((await db.$queryRaw`SELECT "classification","movementId" FROM "AccountingBankTransaction" WHERE "id"=${ids.ret}`) as any)[0];
    assert.equal(lbl.classification, 'ADVANCE_RETURN'); assert.ok(lbl.movementId);
    await ok(api('aac', 'POST', `/bank/${ids.ret}/unmatch`, { confirm: true, reason: 'Ghép nhầm, sửa lại' }));
    await ok(classify('aac', ids.ret, 'ADVANCE_RETURN', { note: 'Giữ nguyên loại hoàn ứng' }));
    const acts = ((await db.$queryRaw`SELECT "action" FROM "AccountingBankHistory" WHERE "transactionId"=${ids.ret} ORDER BY "createdAt"`) as any[]).map((x) => x.action);
    assert.ok(acts.includes('MATCH') && acts.includes('UNMATCH'), JSON.stringify(acts));
  });

  await test('Roles: IT and EMPLOYEE get 403 on money figures, bank lines and classification; no login gets 401', async () => {
    assert.equal((await call(null, 'GET', '/bank-integration/metrics')).status, 401);
    for (const who of ['it', 'emp']) {
      assert.equal((await call(who, 'GET', '/bank-integration/metrics')).status, 403, who);
      assert.equal((await api(who, 'GET', `/bank?month=${day(0).slice(0, 7)}`)).status, 403, who);
      assert.equal((await classify(who, ids.pout, 'EXPENSE')).status, 403, who);
      assert.equal((await api(who, 'PUT', `/accounts/${accA.id}`, { ...accA })).status, 403, who);
    }
  });

  // ───────────────────────── B. no balance column, everything classified ─────────────────────────
  await test('No balance column (and every line classified): S4/S6 computed, but S5/S7 are NOT shown and the state is "Chưa xác minh số dư ngân hàng" — never "Khớp"', async () => {
    const B = await mkOrg('b');
    const acc = await personalAccount('bsa', '2222', tr(21.2), tr(20), D);
    const f = await line('bac', B, acc.id, D, 'IN', tr(50)); await ok(classify('bac', f, 'FUNDING'));
    const o = await line('bac', B, acc.id, day(-11), 'OUT', tr(3)); await ok(classify('bac', o, 'PURCHASE'));
    const p = await line('bac', B, acc.id, day(-10), 'OUT', tr(0.35)); await ok(classify('bac', p, 'PERSONAL'));
    const m = await metrics('bsa');
    assert.equal(m.s4.amount, tr(67)); assert.equal(m.s6.amount, tr(0.85));
    assert.equal(m.s5.amount, null); assert.equal(m.s7.amount, null);
    assert.equal(m.balanceCheck.state, 'UNVERIFIED'); assert.equal(m.balanceCheck.verification, 'NONE'); assert.match(m.balanceCheck.reason, /Chưa xác minh số dư ngân hàng/);
    assert.equal(m.transactionCheck.unclassified, 0);
    assert.equal(m.status, 'UNVERIFIED');
    assert.ok(!JSON.stringify(m.accounts[0].history).includes(tr(67.85)), 'no computed number is presented as the bank balance');
    assert.equal(m.accounts[0].history[0].bankBalance, null);
  });

  // ───────────────────────── C. a missing transaction ─────────────────────────
  await test('A missing transaction: the balance chain breaks, S7 ≠ 0, state MISMATCH, warning BALANCE_GAP', async () => {
    const C = await mkOrg('c');
    const acc = await personalAccount('csa', '3333', tr(21.2), tr(20), D);
    const f = await line('cac', C, acc.id, D, 'IN', tr(50), tr(71.2)); await ok(classify('cac', f, 'FUNDING'));
    // the −3 purchase is missing from the file; the next line still shows the bank's balance after it
    const o = await line('cac', C, acc.id, day(-10), 'OUT', tr(6), tr(62.2)); await ok(classify('cac', o, 'EXPENSE'));
    const m = await metrics('csa');
    assert.equal(m.s5.amount, tr(62.2)); assert.equal(m.s4.amount, tr(64)); assert.equal(m.s7.amount, tr(-3));
    assert.equal(m.balanceCheck.state, 'MISMATCH'); assert.equal(m.status, 'MISMATCH'); assert.equal(m.balanceCheck.gaps, 1);
    assert.ok(m.anomalies.some((a: any) => a.code === 'BALANCE_GAP'));
  });

  // ───────────────────────── D. no valid opening; end-of-day balance typed as start-of-day ─────────────────────────
  await test('No valid opening balance: nothing is computed and nothing "matches"', async () => {
    const Dg = await mkOrg('d');
    const acc = await personalAccount('dsa', '4444', null, null, null);
    const f = await line('dac', Dg, acc.id, D, 'IN', tr(50), tr(71.2)); await ok(classify('dac', f, 'FUNDING'));
    const m = await metrics('dsa');
    assert.equal(m.s4.amount, null); assert.ok(m.s4.blockers.some((b: any) => b.code === 'NO_OPENING'));
    assert.equal(m.s7.amount, null); assert.equal(m.balanceCheck.state, 'INSUFFICIENT'); assert.equal(m.status, 'INSUFFICIENT');
    // opening present but not split → still not computed (the bank balance is never taken as company money)
    const acc2 = await personalAccount('dsa', '4445', tr(21.2), null, D);
    const m2 = await metrics('dsa');
    const a2 = m2.accounts.find((x: any) => x.account.id === acc2.id);
    assert.ok(a2.blockers.some((b: any) => b.code === 'OPENING_NOT_SPLIT'));
  });

  await test('End-of-day balance typed as the opening: flagged OPENING_MISMATCH against the first line of D and the last balance before D', async () => {
    const E = await mkOrg('e');
    const acc = await personalAccount('esa', '5555', tr(71.2), tr(70), D); // wrong: 71,2 is the balance AFTER the first line of D
    await line('eac', E, acc.id, day(-13), 'IN', '100000', tr(21.2));
    const f = await line('eac', E, acc.id, D, 'IN', tr(50), tr(71.2)); await ok(classify('eac', f, 'FUNDING'));
    const m = await metrics('esa');
    const codes = m.anomalies.map((a: any) => a.code);
    assert.equal(codes.filter((c: string) => c === 'OPENING_MISMATCH').length, 2, JSON.stringify(m.anomalies));
    assert.notEqual(m.balanceCheck.state, 'MATCH');
    assert.equal(m.status === 'MISMATCH' || m.status === 'ANOMALY', true, m.status);
  });

  // ───────────────────────── F. personal money negative; company spending labelled PERSONAL ─────────────────────────
  await test('Personal money goes negative: warning with the shortfall and the start date, listed to verify — no debt, no record, no verdict', async () => {
    const F = await mkOrg('f');
    const acc = await personalAccount('fsa', '6666', tr(21.2), tr(20), D);
    ids.fAcc = acc.id; ids.F = F;
    const before = await count(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=$1`, F);
    const parties = await count(`SELECT COUNT(*)::int AS n FROM "AccountingParty" WHERE "organizationId"=$1`, F);
    const p = await line('fac', F, acc.id, day(-9), 'OUT', tr(2), tr(19.2)); await ok(classify('fac', p, 'PERSONAL'));
    const m = await metrics('fsa');
    const neg = m.anomalies.find((a: any) => a.code === 'PERSONAL_NEGATIVE');
    assert.ok(neg, JSON.stringify(m.anomalies)); assert.equal(neg.amount, tr(0.8)); assert.equal(neg.since, day(-9));
    assert.match(neg.message, /Cần xác minh/); assert.doesNotMatch(neg.message, /nợ phải trả|sai phạm|gian lận/i);
    assert.equal(m.s6.amount, tr(-0.8)); assert.equal(m.s4.amount, tr(20));
    assert.equal(m.status, 'ANOMALY');
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingEntry" WHERE "organizationId"=$1`, F), before, 'no record created');
    assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingParty" WHERE "organizationId"=$1`, F), parties, 'no debtor created');
    // correction is allowed (with a log): the accountant fixes the label, the warning goes away
    await ok(classify('fac', p, 'EXPENSE', { note: 'Thực ra là chi công ty' }));
    const m2 = await metrics('fsa'); assert.ok(!m2.anomalies.some((a: any) => a.code === 'PERSONAL_NEGATIVE'));
  });

  await test('Company spending labelled PERSONAL: refused without a reason when a recorded company payment matches; with a reason it is allowed but flagged', async () => {
    const F = ids.F;
    const entryId = randomUUID();
    await ok(api('fac', 'POST', '/entries', { id: entryId, kind: 'EXPENSE', title: 'Mua dầu', noParty: false, party: 'Cây xăng', category: 'Vận hành', amount: tr(1.5), date: day(-5), missingDocumentReason: 'Chờ hóa đơn' }));
    let e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    await ok(api('fac', 'POST', `/entries/${entryId}/transition`, { version: e.version, action: 'POST' }));
    e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    if (e.status !== 'APPROVED') { await ok(api('fsa', 'POST', `/entries/${entryId}/transition`, { version: e.version, action: 'APPROVE' })); e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0]; }
    await ok(api('fac', 'POST', `/entries/${entryId}/payments`, { id: randomUUID(), version: e.version, amount: tr(1.5), date: day(-5), method: 'BANK', reference: `DAU-${tag}`, accountId: ids.fAcc, note: '' }));
    const l = await line('fac', F, ids.fAcc, day(-4), 'OUT', tr(1.5), tr(17.7));
    const r = await classify('fac', l, 'PERSONAL');
    assert.equal(r.status, 400); assert.equal(r.json.code, 'PERSONAL_NEEDS_REASON');
    const noTick = await api('fac', 'POST', '/bank/classify', { ids: [l], classification: 'PERSONAL', note: 'x' });
    assert.equal(noTick.status, 400); assert.equal(noTick.json.code, 'CONFIRM_PERSONAL');
    await ok(classify('fac', l, 'PERSONAL', { note: 'Đổ xăng xe riêng, trùng số tiền' }));
    const m = await metrics('fsa');
    const s = m.anomalies.find((a: any) => a.code === 'PERSONAL_LOOKS_COMPANY');
    assert.ok(s, JSON.stringify(m.anomalies)); assert.equal(s.count, 1); assert.equal(s.amount, tr(1.5));
    const match = await api('fac', 'POST', `/bank/${l}/match`, { movementId: ((await db.$queryRaw`SELECT "id" FROM "AccountingMovement" WHERE "reference"=${`DAU-${tag}`}`) as any)[0].id, confirm: true, note: 'x' });
    assert.equal(match.status, 409); assert.equal(match.json.code, 'PERSONAL_NOT_MATCHABLE');
  });

  // ───────────────────────── G. acceptance review: every other path that could unmask a held line ─────────────────────────
  const G = await mkOrg('g');
  await mkUser('git', 'IT', G);
  const accG = await personalAccount('gsa', '7777', tr(10), tr(8), D);
  const SECRET_G = 'NOI-DUNG-RIENG-GIU-KIN-ZQG';
  const NOTE_G = 'GHI-CHU-RIENG-ZQN';
  const gHeld = await line('gac', G, accG.id, day(-5), 'IN', '4440000', undefined, SECRET_G);
  const gPersonal = await line('gac', G, accG.id, day(-5), 'OUT', '2220000', undefined, SECRET_G);
  await ok(classify('gac', gPersonal, 'PERSONAL', { note: NOTE_G }));

  await test('Bypass: the owner cannot preview or import into the personal account (a duplicate/conflict answer would confirm guessed content)', async () => {
    const row = { date: day(-5), reference: 'GUESS-1', direction: 'IN', amount: '4440000', description: SECRET_G };
    for (const p of ['/bank/import/preview', '/bank/import']) {
      const r = await api('gsa', 'POST', p, { accountId: accG.id, rows: [row] });
      assert.equal(r.status, 403, `${p} ${r.text}`); assert.equal(r.json.code, 'PRIVATE_ACCOUNT_ACCOUNTANT_ONLY');
    }
    const ok2 = await api('gac', 'POST', '/bank/import/preview', { accountId: accG.id, rows: [row] });
    assert.equal(ok2.status, 200, 'the accountant still previews');
  });

  await test('Bypass: the owner cannot read suggestions for, match or unmatch a held line', async () => {
    for (const id of [gHeld, gPersonal]) {
      const c = await api('gsa', 'GET', `/bank/${id}/candidates`);
      assert.equal(c.status, 403, c.text); assert.equal(c.json.code, 'PRIVATE_LINE_ACCOUNTANT_ONLY');
    }
    // a company payment the accountant matches to an unclassified held line
    const entryId = randomUUID();
    await ok(api('gac', 'POST', '/entries', { id: entryId, kind: 'EXPENSE', title: 'Mua vật tư G', noParty: false, party: 'NCC G', category: 'Vận hành', amount: '3330000', date: day(-4), missingDocumentReason: 'Chờ hóa đơn' }));
    let e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    await ok(api('gac', 'POST', `/entries/${entryId}/transition`, { version: e.version, action: 'POST' }));
    e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0];
    if (e.status !== 'APPROVED') { await ok(api('gsa', 'POST', `/entries/${entryId}/transition`, { version: e.version, action: 'APPROVE' })); e = ((await db.$queryRaw`SELECT * FROM "AccountingEntry" WHERE "id"=${entryId}`) as any)[0]; }
    await ok(api('gac', 'POST', `/entries/${entryId}/payments`, { id: randomUUID(), version: e.version, amount: '3330000', date: day(-4), method: 'BANK', reference: `VT-${tag}`, accountId: accG.id, note: '' }));
    const mv = ((await db.$queryRaw`SELECT "id" FROM "AccountingMovement" WHERE "reference"=${`VT-${tag}`}`) as any)[0].id;
    const held2 = await line('gac', G, accG.id, day(-4), 'OUT', '3330000', undefined, SECRET_G);
    const bySa = await api('gsa', 'POST', `/bank/${held2}/match`, { movementId: mv, confirm: true, note: 'thử' });
    assert.equal(bySa.status, 403); assert.equal(bySa.json.code, 'PRIVATE_LINE_ACCOUNTANT_ONLY');
    await ok(api('gac', 'POST', `/bank/${held2}/match`, { movementId: mv, confirm: true, note: 'Khớp chi vật tư' }));
    const un = await api('gsa', 'POST', `/bank/${held2}/unmatch`, { confirm: true, reason: 'thử gỡ' });
    assert.equal(un.status, 403); assert.equal(un.json.code, 'PRIVATE_LINE_ACCOUNTANT_ONLY');
    const still = ((await db.$queryRaw`SELECT "movementId" FROM "AccountingBankTransaction" WHERE "id"=${held2}`) as any)[0];
    assert.equal(still.movementId, mv, 'nothing changed');
  });

  await test('Bypass: the owner cannot re-label a held line as funding without proof it is their own transfer; with the same bank reference it works', async () => {
    const funder = (await ok(api('gsa', 'POST', '/accounts', { name: 'ACB chủ cấp G', bankName: 'ACB', accountLast4: '1212', confirmDistinct: true, holderType: 'PERSONAL', bookTreatment: 'FUNDING_SOURCE' }))).json.data;
    const imp = async (accountId: string, reference: string, direction: string, desc: string) => {
      await ok(api('gac', 'POST', '/bank/import', { accountId, rows: [{ date: day(-3), reference, direction, amount: '5550000', description: desc }] }));
      return ((await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "accountId"=${accountId} AND "reference"=${reference}`) as any)[0].id as string;
    };
    const out = await imp(funder.id, `FT-${tag}`, 'OUT', 'CHU CAP TIEN');
    const inSame = await imp(accG.id, `FT-${tag}`, 'IN', 'CHU CAP TIEN');
    const inOther = await imp(accG.id, `KHAC-${tag}`, 'IN', SECRET_G);
    const single = await call('gsa', 'POST', '/bank-integration/funding/confirm', { inTxId: inOther, confirm: true, note: 'thử' });
    assert.equal(single.status, 403, single.text); assert.equal(single.json.code, 'PRIVATE_LINE_ACCOUNTANT_ONLY');
    const weak = await call('gsa', 'POST', '/bank-integration/funding/confirm', { outTxId: out, inTxId: inOther, confirm: true, acknowledgeWeak: true, note: 'thử' });
    assert.equal(weak.status, 403, weak.text);
    assert.equal(((await db.$queryRaw`SELECT "classification" FROM "AccountingBankTransaction" WHERE "id"=${inOther}`) as any)[0].classification, 'UNCLASSIFIED');
    const strong = await call('gsa', 'POST', '/bank-integration/funding/confirm', { outTxId: out, inTxId: inSame, confirm: true, note: 'Tiền tôi chuyển' });
    assert.equal(strong.status, 201, strong.text);
    assert.equal(((await db.$queryRaw`SELECT "classification" FROM "AccountingBankTransaction" WHERE "id"=${inSame}`) as any)[0].classification, 'FUNDING');
  });

  await test('Bypass: the personal account cannot be re-declared as company-held while it has held lines', async () => {
    const cur = (await api('gsa', 'GET', '/accounts')).json.data.find((x: any) => x.id === accG.id);
    for (const who of ['gsa', 'gac']) {
      const r = await api(who, 'PUT', `/accounts/${accG.id}`, { ...cur, holderType: 'COMPANY' });
      assert.equal(r.status, 409, `${who} ${r.text}`); assert.equal(r.json.code, 'HOLDER_LOCKED');
    }
  });

  await test('Logs, history, notifications and export never carry the private text or the private note (owner, IT)', async () => {
    const range = `month=${day(0).slice(0, 7)}&from=${day(-30)}&to=${day(0)}`;
    const reads = [
      await call('gsa', 'GET', '/audit-logs?limit=200'),
      await call('git', 'GET', '/audit-logs?limit=200'),
      await call('gsa', 'GET', '/notifications/my'),
      await api('gsa', 'GET', `/bank?${range}&export=1`),
      await api('gsa', 'GET', `/bank?${range}&classification=PERSONAL`),
      await api('gsa', 'GET', '/tasks'),
      await api('gsa', 'GET', '/bank/worklist'),
      await call('gsa', 'GET', '/bank-integration/funding/suggestions?includeWeak=1'),
      await call('gsa', 'GET', '/bank-integration/funding/transfers'),
      await call('gsa', 'GET', '/bank-integration/cofounder/summary'),
      await call('gsa', 'GET', '/bank-integration/flow/summary'),
      await call('gsa', 'GET', '/bank-integration/metrics'),
      await api('gsa', 'GET', `/bank/imports?accountId=${accG.id}`),
    ];
    for (const r of reads) {
      assert.ok(r.status < 500, r.text.slice(0, 200));
      assert.ok(!r.text.includes(SECRET_G), `leaked content: ${r.text.slice(0, 160)}`);
      assert.ok(!r.text.includes(NOTE_G), `leaked note: ${r.text.slice(0, 160)}`);
    }
    // IT and employees stay outside the accounting data
    for (const p of ['/accounting/bank/worklist', '/accounting/tasks', '/bank-integration/funding/suggestions']) assert.equal((await call('git', 'GET', p)).status, 403, p);
    // the accountant still sees the private note
    assert.ok((await api('gac', 'GET', `/bank?${range}&classification=PERSONAL`)).text.includes(NOTE_G));
  });

  await test('Organisations never see each other', async () => {
    const m = await metrics('bsa');
    assert.ok(!JSON.stringify(m).includes(tr(60.85)) && !JSON.stringify(m).includes('1111'));
  });
}

main()
  .catch((e) => { console.error(e); results.push(['main', false]); })
  .finally(async () => {
    server.close(); await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (Đợt 1: company money, independent balance check, privacy, warnings; real PostgreSQL)`);
    process.exit(failed ? 1 : 0);
  });
