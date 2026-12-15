// B116 GĐ1 (chụp hóa đơn trên app): a receipt photo in the inbox finds the ACB lines it could pay for (money out, same amount,
// near the date, no paper yet, only lines the person may see), is paired with one ("Đúng, lưu") or stays in "Chờ ghép", and
// becomes the record's document when the line is (or later becomes) a record. The "Vừa chi" push goes to the account's keeper.
// Schema built from the real migration files (PGlite via accounting-fixture.cjs). Synthetic data only.
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const { randomUUID, randomBytes } = require('node:crypto');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, prisma, actors, load } = fx;
  const root = path.resolve(__dirname, '..');
  const match = load(path.join(root, 'src/services/accounting/receiptMatch.ts'));
  const files = load(path.join(root, 'src/services/accounting/files.ts'));
  const posting = load(path.join(root, 'src/services/accounting/bankPosting.ts'));
  const notify = load(path.join(root, 'src/services/accounting/notify.ts'));
  const run = (fn, who, ...args) => prisma.$transaction((tx) => fn(tx, who, ...args));
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const maker = actors.maker, owner = actors.checker;
  const notKeeper = { id: 'user', organizationId: 'org-a', role: 'ACCOUNTANT' };
  // AuditLog is a Prisma-schema table, not in the accounting migrations: a stand-in with the columns these writes use
  await db.exec(`CREATE TABLE IF NOT EXISTS "AuditLog" ("id" TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,"action" TEXT,"resourceType" TEXT,"resourceId" TEXT,"metadata" JSONB,"timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);

  // the company account (fixture) is kept by the accountant "maker"
  const account = (await db.query(`UPDATE "AccountingAccount" SET "keeperUserId"='maker' WHERE "organizationId"='org-a' RETURNING "id"`)).rows[0].id;
  const line = async (o) => {
    const id = randomUUID();
    await db.query(`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","classification","verification","isSandbox","source")
      VALUES ($1,'org-a','ID:acb',$2,$3,$4,$5,'CK mua vat tu (mau)','checker',$6,$7,$8,$9,$10)`,
      [id, 'REF-' + id.slice(0, 8), o.date, o.direction || 'OUT', o.amount, account, o.classification || 'UNCLASSIFIED', o.verification || 'MANUAL', o.verification === 'UNVERIFIED', o.verification ? 'PROVIDER' : 'MANUAL']);
    return id;
  };
  const photo = async (who = maker) => files.store(prisma, who, { buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(64)]), originalname: 'hoa-don.jpg' }, 'MOBILE', { kind: 'INVOICE' });

  const d = shift(today, -3);
  const near = await line({ date: shift(d, -1), amount: '8500000' });
  const nearer = await line({ date: d, amount: '8500000' });
  await line({ date: d, amount: '8500000', direction: 'IN' });
  await line({ date: shift(d, -10), amount: '8500000' });
  await line({ date: d, amount: '8400000' });
  await line({ date: d, amount: '8500000', classification: 'INTERNAL_TRANSFER' });

  // 1. the lines a receipt of 8.500.000 dated d could pay for: money out, same amount, ±3 days, closest first
  const seen = await match.candidates(prisma, maker, { amount: '8500000', date: d });
  assert.deepEqual(seen.map((r) => r.id), [nearer, near], 'same amount, money out, within 3 days, closest date first');
  assert.equal(seen[0].accountName, 'ACB công ty (mẫu)');
  assert.deepEqual((await match.candidates(prisma, owner, { amount: '8500000', date: d })).map((r) => r.id), [nearer, near], 'the SUPER_ADMIN sees every company account');
  assert.equal((await match.candidates(prisma, notKeeper, { amount: '8500000', date: d })).length, 0, 'an accountant who keeps no account sees no line');
  assert.equal((await match.candidates(prisma, actors.outsider, { amount: '8500000', date: d })).length, 0, 'another organisation sees nothing');
  assert.equal((await match.candidates(prisma, maker, { amount: '8500000' })).length, 3, 'no date read: every line of the last 31 days');
  await assert.rejects(match.candidates(prisma, maker, { amount: '8.500.000' }), /Số tiền không hợp lệ/);
  console.log('PASS: ACB lines for a receipt: money out, same amount, near the date, only what the person may see');

  // 2. reading an inbox photo: audited, then the same search with what was read
  const p1 = await photo();
  const read = await match.scanFile(prisma, maker, p1.id, async (content, mime) => {
    assert.equal(mime, 'image/jpeg'); assert.ok(content.length > 4);
    return { kind: 'INVOICE', direction: null, amount: '8500000', date: d, reference: null, note: null, bankBalanceAfter: null, seller: 'Cửa hàng (mẫu)' };
  });
  assert.equal(read.reading.seller, 'Cửa hàng (mẫu)');
  assert.deepEqual(read.matches.map((r) => r.id), [nearer, near]);
  assert.equal((await db.query(`SELECT 1 FROM "AuditLog" WHERE "action"='ACCOUNTING_FILE_SCAN' AND "resourceId"=$1 AND "actorUserId"='maker'`, [p1.id])).rows.length, 1, 'every reading is in the audit log');
  const nothing = await match.scanFile(prisma, maker, p1.id, async () => ({ kind: 'OTHER', direction: null, amount: null, date: null, reference: null, note: null, bankBalanceAfter: null, seller: null }));
  assert.equal(nothing.matches.length, 0, 'nothing read: no search, the photo stays in Chờ ghép');
  await assert.rejects(match.scanFile(prisma, actors.outsider, p1.id, async () => assert.fail('never read')), /Không tìm thấy tệp/);
  console.log('PASS: reading an inbox photo is audited and searches with the amount and date read');

  // 3. "Đúng, lưu": pair with a line that has no record yet; the line leaves the list; same press again changes nothing
  const paired = await run(match.pair, maker, p1.id, { lineId: nearer });
  assert.deepEqual([paired.already, paired.entryId, paired.documentId], [false, null, null]);
  assert.deepEqual((await match.candidates(prisma, maker, { amount: '8500000', date: d })).map((r) => r.id), [near], 'a line with a paired photo is no longer offered');
  assert.equal((await run(match.pair, maker, p1.id, { lineId: nearer })).already, true, 'the same press again changes nothing');
  await assert.rejects(run(match.pair, maker, p1.id, { lineId: near }), /đã ghép với một dòng ACB khác/);
  const p2 = await photo();
  await assert.rejects(run(match.pair, notKeeper, p2.id, { lineId: near }), (e) => e.status === 403);
  const incoming = (await db.query(`SELECT "id" FROM "AccountingBankTransaction" WHERE "direction"='IN' LIMIT 1`)).rows[0].id;
  await assert.rejects(run(match.pair, maker, p2.id, { lineId: incoming }), /khoản tiền ra/);
  assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "transactionId"=$1 AND "action"='RECEIPT_PAIR'`, [nearer])).rows[0].n, 1, 'one history row for one pairing');
  const waiting = await files.list(prisma, maker, 'waiting');
  assert.equal(waiting.find((f) => f.id === p1.id).bankTransactionId, nearer, 'the inbox says which line the photo is paired with');
  assert.equal(waiting.find((f) => f.id === p2.id).bankTransactionId, null, 'an unpaired photo is "Chờ ghép"');
  console.log('PASS: pairing a photo with a line: once, by the keeper or the SUPER_ADMIN, money out only');

  // 4. the line becomes a record: the paired photo becomes its document
  await db.query(`UPDATE "AccountingBankTransaction" SET "classification"='EXPENSE' WHERE "id"=$1`, [nearer]);
  const entryId = randomUUID();
  await run(posting.createEntryFromLine, maker, nearer, { id: entryId, noParty: true });
  const docs = (await db.query(`SELECT "fileId" FROM "AccountingDocument" WHERE "entryId"=$1`, [entryId])).rows;
  assert.deepEqual(docs.map((r) => r.fileId), [p1.id], 'the paired photo is the new record\'s document');
  assert.equal((await files.list(prisma, maker, 'waiting')).some((f) => f.id === p1.id), false, 'it left the inbox');
  // a line that already has its record: the photo is attached at once
  await db.query(`UPDATE "AccountingBankTransaction" SET "classification"='EXPENSE' WHERE "id"=$1`, [near]);
  const entry2 = randomUUID();
  await run(posting.createEntryFromLine, maker, near, { id: entry2, noParty: true });
  const now = await run(match.pair, maker, p2.id, { lineId: near });
  assert.equal(now.entryId, entry2);
  assert.ok(now.documentId, 'attached to the existing record in the same press');
  console.log('PASS: a paired photo becomes the record\'s document, whether the record comes before or after the photo');

  // 5. the routes: behind the accounting gate; reading needs the reading key; a bad amount is refused
  const server = http.createServer(fx.app).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = (p) => `http://127.0.0.1:${server.address().port}/api/v1/accounting${p}`;
  const call = (p, who, init = {}) => fetch(url(p), { ...init, headers: { 'Content-Type': 'application/json', 'X-Fixture-Actor': who, ...(init.headers || {}) } });
  delete process.env.GEMINI_API_KEY;
  assert.equal((await call(`/files/${p2.id}/scan`, 'maker', { method: 'POST' })).status, 503, 'no reading key: 503, type it in');
  assert.equal((await call('/receipt-matches?amount=abc', 'maker')).status, 400);
  assert.equal((await call('/receipt-matches?amount=8500000', 'manager')).status, 403, 'a manager is not accounting');
  const p3 = await photo();
  const r = await call(`/files/${p3.id}/pair`, 'maker', { method: 'POST', body: JSON.stringify({ lineId: near }) });
  assert.equal(r.status, 200, 'a second page of the same receipt joins the same line and record');
  assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM "AccountingDocument" WHERE "entryId"=$1`, [entry2])).rows[0].n, 2);
  server.close();
  console.log('PASS: routes are wired behind the accounting gate');

  // 6. "Vừa chi X đ": a proven money-out line of today or yesterday goes to the account's keeper, nothing else does
  const fresh = await line({ date: today, amount: '2300000', verification: 'VERIFIED' });
  const old = await line({ date: shift(today, -5), amount: '2300000', verification: 'VERIFIED' });
  const unproven = await line({ date: today, amount: '2300000', verification: 'UNVERIFIED' });
  const typed = await line({ date: today, amount: '2300000' });
  const moved = await line({ date: today, amount: '2300000', verification: 'VERIFIED', classification: 'INTERNAL_TRANSFER' });
  const sent = [];
  const n = await notify.afterSpend(prisma, [fresh, old, unproven, typed, moved, incoming], { push: async (...a) => { sent.push(a); }, emit: () => {} });
  assert.equal(n, 1);
  assert.deepEqual(sent.map((a) => [a[0], a[1], a[2], a[3].type, a[3].lineId, a[3].amount]), [['maker', 'Vừa chi 2.300.000đ', 'Bấm để chụp hóa đơn.', 'ACCOUNTING_BANK_OUT', fresh, '2300000']]);
  await db.query(`UPDATE "AccountingAccount" SET "keeperUserId"=NULL WHERE "id"=$1`, [account]);
  assert.equal(await notify.afterSpend(prisma, [fresh], { push: async () => assert.fail('no keeper: no push'), emit: () => {} }), 0);
  assert.equal(await notify.afterSpend({ $queryRaw: async () => { throw Error('db down'); } }, [fresh], { push: async () => assert.fail('no push'), emit: () => {} }), 0, 'never throws');
  console.log('PASS: "Vừa chi" goes to the keeper for proven money out of today or yesterday only');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
