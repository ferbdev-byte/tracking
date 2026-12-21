/**
 * B164 / A5 — a statement line "chuyển nội bộ" between two company bank accounts is recorded: ONE transfer, its two halves
 * (TRANSFER_OUT on the account the money left, TRANSFER_IN on the account it reached), the line matched to its own half.
 * Real Express app, real login/JWT/RBAC, real PostgreSQL built by `prisma migrate deploy`. Bank lines are typed statement
 * lines (MANUAL, real scope): no provider is involved.
 *
 * Every write: right person, wrong person 403, another company 404, a second press, two presses at once, and the two lines
 * of one transfer confirmed at the same moment by two keepers → the books hold one transfer.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/accounting-bank-transfer-http.test.ts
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
const PASSWORD = `CK-${randomUUID().slice(0, 12)}`;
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
const day = (o = 0) => new Date(Date.now() + 7 * 3600000 + o * 86400000).toISOString().slice(0, 10);
const roleRow = async (name: string) => (await db.role.findFirst({ where: { name, organizationId: null } })) ?? (await db.role.create({ data: { name, organizationId: null } }));

async function main() {
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = await db.organization.create({ data: { name: `ck-${tag}` } });
  const orgB = await db.organization.create({ data: { name: `ckb-${tag}` } });
  const mk = async (key: string, role: string, organizationId: string) => {
    const r = role === 'SUPER_ADMIN' ? null : await roleRow(role);
    return db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId, role, roleId: r?.id ?? null, fullName: `Tên ${key}`, employeeCode: `${key}${tag}`.toUpperCase() } });
  };
  const users: Record<string, any> = {
    sa: await mk('sa', 'SUPER_ADMIN', org.id), acct: await mk('acct', 'ACCOUNTANT', org.id), acct2: await mk('acctx', 'ACCOUNTANT', org.id),
    it: await mk('it', 'IT', org.id), emp: await mk('emp', 'EMPLOYEE', org.id), saB: await mk('sab', 'SUPER_ADMIN', orgB.id),
  };
  for (const [key, u] of Object.entries(users)) {
    const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u.username, password: PASSWORD }) });
    assert.equal(r.status, 200, `login ${key}`);
    tokens[key] = (await r.json()).token;
  }
  const mkAccount = async (who: string, name: string, last4: string, bookTreatment: string, keeper?: string) => {
    const r = await acc(who, 'POST', '/accounts', { name, bankName: 'ACB', accountLast4: last4, bookTreatment, confirmDistinct: true });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    if (keeper) assert.equal((await acc(who, 'POST', `/accounts/${r.json.data.id}/keeper`, { userId: users[keeper].id, version: r.json.data.version })).status, 200);
    return r.json.data.id as string;
  };
  // A is kept by acct, B by acct2; C is a third company account; the funder's account and another company's account are never an end of a transfer
  const A = await mkAccount('sa', 'ACB kế toán', '1111', 'COMPANY', 'acct');
  const B = await mkAccount('sa', 'ACB công ty', '2222', 'COMPANY', 'acct2');
  const C = await mkAccount('sa', 'ACB dự phòng', '3333', 'COMPANY');
  const funder = await mkAccount('sa', 'ACB người nạp', '4444', 'FUNDING_SOURCE');
  const otherOrg = await mkAccount('saB', 'ACB công ty khác', '5555', 'COMPANY');
  let n = 0;
  const importLine = async (accountId: string, direction: 'IN' | 'OUT', amount: string, date = day(-1)) => {
    const reference = `CK-${tag}-${++n}`;
    const r = await acc('sa', 'POST', '/bank/import', { accountId, rows: [{ date, reference, direction, amount, description: `Chuyen tien noi bo ${reference}` }] });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return (await db.$queryRaw`SELECT "id" FROM "AccountingBankTransaction" WHERE "organizationId"=${org.id} AND "accountId"=${accountId} AND "reference"=${reference}` as any[])[0].id as string;
  };
  const lineRow = async (id: string) => (await db.$queryRaw`SELECT "classification","movementId" FROM "AccountingBankTransaction" WHERE "id"=${id}` as any[])[0];
  const ledger = async () => ({
    entries: await db.accountingEntry.count({ where: { organizationId: org.id } }),
    movements: await db.accountingMovement.count({ where: { organizationId: org.id } }),
  });
  const pairOf = (transferId: string) => db.$queryRaw`SELECT e."kind",e."status",e."amount"::text AS amount,m."id" AS "movementId",m."method",m."direction",m."accountId"
    FROM "AccountingEntry" e JOIN "AccountingMovement" m ON m."entryId"=e."id" WHERE e."organizationId"=${org.id} AND e."transferGroupId"=${transferId} ORDER BY e."kind"` as Promise<any[]>;
  const transfer = (who: string, lineId: string, transferAccountId: string, id = randomUUID()) =>
    acc(who, 'POST', `/bank/${lineId}/confirm`, { id, classification: 'INTERNAL_TRANSFER', transferAccountId });

  let firstId = '';
  await test('Đúng người: người giữ tài khoản A bấm “Chuyển giữa tài khoản”, chọn B → một cặp chuyển nội bộ (ra khỏi A, vào B), dòng khớp nửa của nó, có lịch sử; không phải thu hay chi', async () => {
    const line = await importLine(A, 'OUT', '5000000');
    const before = await ledger();
    firstId = randomUUID();
    const r = await transfer('acct', line, B, firstId);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual([r.json.transferId, r.json.entryId, r.json.replay, r.json.classification], [firstId, null, false, 'INTERNAL_TRANSFER']);
    assert.deepEqual(await ledger(), { entries: before.entries + 2, movements: before.movements + 2 });
    const pair = await pairOf(firstId);
    assert.deepEqual(pair.map(({ movementId, ...rest }) => rest), [
      { kind: 'TRANSFER_IN', status: 'APPROVED', amount: '5000000', method: 'BANK', direction: 'IN', accountId: B },
      { kind: 'TRANSFER_OUT', status: 'APPROVED', amount: '5000000', method: 'BANK', direction: 'OUT', accountId: A },
    ]);
    const after = await lineRow(line);
    assert.equal(after.classification, 'INTERNAL_TRANSFER');
    assert.equal(after.movementId, pair[1].movementId, 'the line is matched to the half on its own account');
    assert.equal(await db.accountingEntry.count({ where: { organizationId: org.id, kind: { in: ['INCOME', 'EXPENSE'] } } }), 0);
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_BANK_TRANSFER', actorUserId: users.acct.id } }), 1);
    const acts = (await db.$queryRaw`SELECT h."action" FROM "AccountingHistory" h JOIN "AccountingEntry" e ON e."id"=h."entryId" WHERE e."transferGroupId"=${firstId} AND e."kind"='TRANSFER_OUT'` as any[]).map((x) => x.action).sort();
    assert.deepEqual(acts, ['BANK_MATCH', 'CREATE', 'PAYMENT', 'POST_DIRECT']);
    assert.equal(Number((await db.$queryRaw`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "transactionId"=${line} AND "action"='MATCH' AND "actorId"=${users.acct.id}` as any[])[0].n), 1);
    const cash = (await acc('acct', 'GET', '/cash')).json.data;
    assert.deepEqual([cash.balance, cash.lastDeposit, cash.deposits.length], ['0', null, 0], 'a bank-to-bank transfer is not a cash deposit');
  });

  await test('Sai người 403, công ty khác 404, tài khoản bên kia sai bị từ chối: không ghi gì, dòng vẫn chưa phân loại', async () => {
    const line = await importLine(A, 'OUT', '2200000');
    const before = await ledger();
    const wrong = await transfer('acct2', line, B);
    assert.equal(wrong.status, 403, 'acct2 keeps B, not A'); assert.equal(wrong.json.code, 'KEEPER_ONLY');
    for (const who of ['it', 'emp']) assert.equal((await transfer(who, line, B)).status, 403, who);
    assert.equal((await transfer('saB', line, otherOrg)).status, 404, 'another company never finds the line');
    assert.equal((await acc('saB', 'POST', `/bank/${line}/create-entry`, { id: randomUUID(), transferAccountId: otherOrg })).status, 404);
    assert.equal((await transfer('acct', line, otherOrg)).json.code, 'ACCOUNT_INVALID', 'an account of another company is never the other end');
    assert.equal((await transfer('acct', line, funder)).json.code, 'ACCOUNT_NOT_COMPANY');
    assert.equal((await transfer('acct', line, A)).json.code, 'TRANSFER_SAME_ACCOUNT');
    assert.equal((await transfer('acct', line, 'not-an-id')).status, 400);
    const cashFund = await acc('sa', 'POST', '/accounts', { name: 'Quỹ tiền mặt', type: 'CASH', holderType: 'COMPANY', bookTreatment: 'COMPANY' });
    assert.equal(cashFund.status, 201, JSON.stringify(cashFund.json));
    assert.equal((await transfer('acct', line, cashFund.json.data.id)).json.code, 'ACCOUNT_INVALID', 'a cash fund is not a bank account');
    await db.$executeRaw`UPDATE "AccountingAccount" SET "isActive"=FALSE WHERE "id"=${C}`;
    assert.equal((await transfer('acct', line, C)).json.code, 'ACCOUNT_INACTIVE');
    await db.$executeRaw`UPDATE "AccountingAccount" SET "isActive"=TRUE WHERE "id"=${C}`;
    assert.deepEqual(await ledger(), before);
    assert.deepEqual(await lineRow(line), { classification: 'UNCLASSIFIED', movementId: null }, 'a refused press leaves the line as it was');
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_BANK_TRANSFER' } }), 1);
  });

  await test('Bấm hai lần (cùng mã, mã mới, màn Ghi sổ): trả lại lần chuyển đã ghi, không ghi thêm', async () => {
    const line = (await db.$queryRaw`SELECT b."id" FROM "AccountingBankTransaction" b JOIN "AccountingMovement" m ON m."id"=b."movementId" JOIN "AccountingEntry" e ON e."id"=m."entryId" WHERE e."transferGroupId"=${firstId}` as any[])[0].id as string;
    const before = await ledger();
    for (const id of [firstId, randomUUID()]) {
      const again = await transfer('acct', line, B, id);
      assert.equal(again.status, 200, JSON.stringify(again.json));
      assert.deepEqual([again.json.transferId, again.json.replay], [firstId, true]);
    }
    const viaPost = await acc('acct', 'POST', `/bank/${line}/create-entry`, { id: randomUUID(), transferAccountId: B });
    assert.deepEqual([viaPost.status, viaPost.json.transferId, viaPost.json.replay, viaPost.json.entryId], [201, firstId, true, null]);
    assert.equal((await transfer('acct', line, C)).json.code, 'ALREADY_RECONCILED', 'a second press naming another account is not answered as done');
    // the same transfer id on another line is never a second transfer
    const other = await importLine(A, 'OUT', '1900000');
    assert.equal((await transfer('acct', other, B, firstId)).json.code, 'REQUEST_ID_USED');
    assert.deepEqual(await ledger(), before);
  });

  await test('Gửi đồng thời cùng một dòng (hai máy, hai mã): một lần chuyển', async () => {
    const line = await importLine(A, 'OUT', '3300000');
    const before = await ledger();
    const both = await Promise.all([transfer('acct', line, B), transfer('sa', line, B)]);
    assert.deepEqual(both.map((x) => x.status), [200, 200], JSON.stringify(both.map((x) => x.json)));
    assert.deepEqual(both.map((x) => x.json.replay).sort(), [false, true]);
    assert.equal(both[0].json.transferId, both[1].json.transferId);
    assert.deepEqual(await ledger(), { entries: before.entries + 2, movements: before.movements + 2 });
    assert.equal(await db.auditLog.count({ where: { organizationId: org.id, action: 'ACCOUNTING_BANK_TRANSFER' } }), 2);
  });

  await test('Dòng tiền vào ở tài khoản B về sau: ghi “doanh thu” hay “nộp tiền mặt” bị chặn, chọn sai tài khoản bị chặn; chọn đúng A thì khớp nửa đã ghi, không thêm hồ sơ', async () => {
    const line = await importLine(B, 'IN', '5000000');
    const before = await ledger();
    const asRevenue = await acc('acct2', 'POST', `/bank/${line}/confirm`, { id: randomUUID(), classification: 'REVENUE', noParty: true });
    assert.equal(asRevenue.status, 409); assert.equal(asRevenue.json.code, 'DEPOSIT_LIKELY');
    assert.match(asRevenue.json.error, /chuyển từ tài khoản khác của công ty/);
    assert.equal((await acc('acct2', 'POST', `/bank/${line}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', cashDeposit: true })).json.code, 'BANK_TRANSFER_LIKELY');
    assert.equal((await transfer('acct2', line, C)).json.code, 'OTHER_TRANSFER_LIKELY');
    assert.equal((await transfer('acct', line, A)).status, 403, 'acct keeps A, not B');
    assert.deepEqual(await ledger(), before);
    const ok = await transfer('acct2', line, A);
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.deepEqual([ok.json.transferId, ok.json.replay], [firstId, false]);
    assert.deepEqual(await ledger(), before, 'matched to the half already recorded: nothing new');
    assert.equal((await lineRow(line)).movementId, (await pairOf(firstId))[0].movementId);
    assert.equal((await transfer('acct2', line, A)).json.replay, true);
  });

  await test('Hai dòng của cùng một lần chuyển (ra ở A, vào ở B), hai người giữ bấm cùng lúc: một lần chuyển, cả hai dòng khớp', async () => {
    const out = await importLine(A, 'OUT', '7000000'), inn = await importLine(B, 'IN', '7000000');
    const before = await ledger();
    // The test holds the lock on this amount first, so both presses are surely waiting on it at the same moment (a press that
    // did not take the lock would finish while it is held); once released, one records and the other finds that record.
    let finished = 0, pending!: Promise<Array<{ status: number; json: any }>>;
    await db.$transaction(async (tx: any) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${'bank-transfer-amount:' + org.id + ':7000000'}))) l`;
      pending = Promise.all([transfer('acct', out, B), transfer('acct2', inn, A)].map((p) => p.then((r) => { finished++; return r; })));
      await new Promise((r) => setTimeout(r, 1500));
      assert.equal(finished, 0, 'both presses wait for the lock on the amount');
    }, { timeout: 15000 });
    const both = await pending;
    assert.deepEqual(both.map((x) => x.status), [200, 200], JSON.stringify(both.map((x) => x.json)));
    assert.equal(both[0].json.transferId, both[1].json.transferId, 'the second press found the first one’s record');
    assert.deepEqual(await ledger(), { entries: before.entries + 2, movements: before.movements + 2 });
    const pair = await pairOf(both[0].json.transferId);
    assert.deepEqual([(await lineRow(inn)).movementId, (await lineRow(out)).movementId], pair.map((p) => p.movementId));
  });

  await test('Cùng một lần chuyển không thành hai cặp: dòng đầu chọn sai tài khoản, hai dòng lệch 5 ngày, đã ghi tay lần chuyển → 409 hỏi lại; muốn ghi thật phải có lý do', async () => {
    const dup = (who: string, lineId: string, other: string, extra: any = {}) => acc(who, 'POST', `/bank/${lineId}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER', transferAccountId: other, ...extra });
    // 1. the line on A is recorded first with the wrong other account (C); the line on B then names A
    const outWrong = await importLine(A, 'OUT', '4400000'), innRight = await importLine(B, 'IN', '4400000');
    assert.equal((await transfer('acct', outWrong, C)).status, 200);
    // 2. the two lines of one transfer are dated 5 days apart (the half on B is still waiting for its line)
    const outEarly = await importLine(A, 'OUT', '6600000', day(-6)), innLate = await importLine(B, 'IN', '6600000', day(-1));
    assert.equal((await transfer('acct', outEarly, B)).status, 200);
    // 3. the transfer out of A was typed by hand (no pair), then the line on B names A
    const hand = randomUUID();
    assert.equal((await acc('acct', 'POST', '/entries', { id: hand, kind: 'TRANSFER_OUT', title: 'Chuyển sang ACB công ty', noParty: true, amount: '8800000', date: day(-1), missingDocumentReason: 'Sao kê bổ sung sau' })).status, 201);
    assert.equal((await acc('acct', 'POST', `/entries/${hand}/transition`, { action: 'POST', version: 1 })).status, 200);
    assert.equal((await acc('acct', 'POST', `/entries/${hand}/payments`, { id: randomUUID(), amount: '8800000', date: day(-1), method: 'BANK', reference: `TAY-${tag}`, version: 2, accountId: A })).status, 200);
    const innHand = await importLine(B, 'IN', '8800000');
    const before = await ledger();
    for (const line of [innRight, innLate, innHand]) {
      const asked = await dup('acct2', line, A);
      assert.equal(asked.status, 409, JSON.stringify(asked.json)); assert.equal(asked.json.code, 'POSSIBLE_DUPLICATE');
      assert.match(asked.json.error, /Đã có lần chuyển [\d.]+ đ ngày \d\d\/\d\d\/\d{4}/);
      assert.equal((await dup('acct2', line, A, { confirmDuplicate: true })).status, 400, 'a reason is required');
    }
    assert.deepEqual(await ledger(), before, 'nothing is recorded while the person is asked');
    assert.deepEqual(await lineRow(innLate), { classification: 'UNCLASSIFIED', movementId: null });
    // it really is another transfer: recorded once the person says why, and the reason stays on the record
    const sure = await dup('acct2', innRight, A, { confirmDuplicate: true, duplicateReason: 'Hai lần chuyển khác nhau trong tuần, có hai dòng sao kê' });
    assert.equal(sure.status, 200, JSON.stringify(sure.json));
    assert.deepEqual(await ledger(), { entries: before.entries + 2, movements: before.movements + 2 });
    const note = (await db.$queryRaw`SELECT m."note" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" WHERE e."transferGroupId"=${sure.json.transferId} AND e."kind"='TRANSFER_IN'` as any[])[0].note;
    assert.match(note, /có hai dòng sao kê/);
  });

  await test('Hai lần chuyển thật cùng số tiền giữa A và B trong tuần (mỗi lần đủ hai dòng): lần sau ghi bình thường, không bị hỏi', async () => {
    const out1 = await importLine(A, 'OUT', '9900000'), inn1 = await importLine(B, 'IN', '9900000');
    assert.equal((await transfer('acct', out1, B)).status, 200);
    assert.equal((await transfer('acct2', inn1, A)).status, 200);
    const before = await ledger();
    const out2 = await importLine(A, 'OUT', '9900000'), inn2 = await importLine(B, 'IN', '9900000');
    const second = await transfer('acct', out2, B);
    assert.equal(second.status, 200, JSON.stringify(second.json)); assert.equal(second.json.replay, false);
    const matched = await transfer('acct2', inn2, A);
    assert.deepEqual([matched.status, matched.json.transferId], [200, second.json.transferId]);
    assert.deepEqual(await ledger(), { entries: before.entries + 2, movements: before.movements + 2 });
  });

  await test('Không chọn tài khoản bên kia: như trước, chỉ gắn loại, không ghi sổ; màn Ghi sổ trả NOT_POSTABLE', async () => {
    const line = await importLine(A, 'OUT', '1100000');
    const before = await ledger();
    const r = await acc('acct', 'POST', `/bank/${line}/confirm`, { id: randomUUID(), classification: 'INTERNAL_TRANSFER' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual([r.json.entryId, r.json.transferId], [null, undefined]);
    assert.equal((await acc('acct', 'POST', `/bank/${line}/create-entry`, { id: randomUUID() })).json.code, 'NOT_POSTABLE');
    assert.deepEqual(await ledger(), before);
    assert.deepEqual(await lineRow(line), { classification: 'INTERNAL_TRANSFER', movementId: null });
    // a line labelled earlier is recorded once the other account is named
    const later = await transfer('acct', line, C);
    assert.equal(later.status, 200, JSON.stringify(later.json));
    assert.deepEqual(await ledger(), { entries: before.entries + 2, movements: before.movements + 2 });
  });

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  server.close();
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => { console.error(err); server.close(); await db.$disconnect(); process.exit(1); });
