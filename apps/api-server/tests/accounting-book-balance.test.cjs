// Book balance (bookBalances) on a schema built from the real migration files (PGlite via accounting-fixture.cjs).
// A bank line labelled ADVANCE_RETURN or PERSONAL that is not matched to a record moved the account's bank balance
// but not the book. The book balance must then say "not complete" instead of showing a number that looks complete.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, prisma, load } = fx;
  // The labels PERSONAL and ADVANCE_RETURN are allowed by this migration (the fixture stops before it).
  await db.exec(fs.readFileSync(path.join(__dirname, '../prisma/migrations/20261112090000_accounting_company_opening/migration.sql'), 'utf8'));
  const { bookBalances } = load(path.join(__dirname, '../src/services/bank/cofounder.ts'));

  const org = 'org-a', maker = 'maker', checker = 'checker';
  let n = 0;
  const account = async () => {
    const id = randomUUID(); n++;
    await db.query(
      `INSERT INTO "AccountingAccount" ("id","organizationId","name","normalizedName","type","holderType","bookTreatment","openingBalance","openingDate","createdBy")
       VALUES ($1,$2,$3,$3,'BANK','COMPANY','COMPANY',5000000,'2026-10-01',$4)`, [id, org, 'acb-' + n, maker]);
    return id;
  };
  const line = async (accountId, direction, amount, classification) => {
    const id = randomUUID();
    await db.query(
      `INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","classification")
       VALUES ($1,$2,'ACB',$3,'2026-10-20',$4,$5,'dòng mẫu',$6,$7,$8)`, [id, org, 'REF-' + id.slice(0, 8), direction, amount, maker, accountId, classification]);
    return id;
  };
  const find = async (id) => (await bookBalances(prisma, org)).find((b) => b.accountId === id);

  let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); console.log('PASS: ' + name); } catch (error) { failed++; console.log('FAIL: ' + name + '\n  ' + String(error.message).split('\n').join('\n  ')); }
  };

  await check('control: opening balance only, no lines -> complete and equal to the opening balance', async () => {
    const b = await find(await account());
    assert.equal(b.complete, true, JSON.stringify(b.blockers)); assert.equal(b.bookBalance, '5000000');
  });

  await check('control: a REVENUE line labelled but not booked blocks the number (existing behaviour)', async () => {
    const a = await account(); await line(a, 'IN', 300000, 'REVENUE');
    const b = await find(a);
    assert.equal(b.complete, false); assert.equal(b.bookBalance, null);
    assert.equal(b.blockers.find((x) => x.code === 'LINES_NOT_BOOKED').count, 1);
  });

  await check('ADVANCE_RETURN line not yet matched to a refund record must block the number', async () => {
    const a = await account(); await line(a, 'IN', 400000, 'ADVANCE_RETURN');
    const b = await find(a);
    assert.equal(b.complete, false, 'an unmatched advance return moved the bank balance by 400000 but the book shows complete: ' + JSON.stringify(b));
    assert.equal(b.bookBalance, null);
    assert.equal(b.blockers.find((x) => x.code === 'LINES_NOT_BOOKED')?.count, 1);
  });

  await check('PERSONAL line moved the bank balance: the book must say so, without a count or an amount', async () => {
    const a = await account(); await line(a, 'OUT', 250000, 'PERSONAL');
    const b = await find(a);
    assert.equal(b.complete, false, 'a personal line moved the bank balance by -250000 but the book shows complete: ' + JSON.stringify(b));
    assert.equal(b.bookBalance, null);
    const blocker = b.blockers.find((x) => x.code === 'PERSONAL_LINES');
    assert.ok(blocker, 'a PERSONAL_LINES blocker is expected: ' + JSON.stringify(b.blockers));
    assert.ok(!('count' in blocker) && !JSON.stringify(b).includes('250000'), 'the blocker must not reveal how many or how much');
  });

  await check('ADVANCE_RETURN line that IS matched to a recorded payment no longer blocks and is counted once', async () => {
    const a = await account(); const lineId = await line(a, 'IN', 400000, 'ADVANCE_RETURN');
    const entry = randomUUID(), movement = randomUUID();
    await db.query(
      `INSERT INTO "AccountingEntry" ("id","organizationId","createdBy","kind","title","party","category","amount","date","status","approvedBy","approvedAt","version")
       VALUES ($1,$2,$3,'INCOME','Hoàn ứng (mẫu)','p','c',400000,'2026-10-20','APPROVED',$4,NOW(),2)`, [entry, org, maker, checker]);
    await db.query(
      `INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","requestHash","accountId")
       VALUES ($1,$2,$3,$4,'PAYMENT','IN',400000,'BANK',$5,'2026-10-20','',$6,$7)`, [movement, entry, org, maker, 'MV-' + movement.slice(0, 8), randomUUID(), a]);
    await db.query(`UPDATE "AccountingBankTransaction" SET "movementId"=$1 WHERE "id"=$2`, [movement, lineId]);
    const b = await find(a);
    assert.equal(b.complete, true, JSON.stringify(b.blockers)); assert.equal(b.bookBalance, String(5000000 + 400000));
  });

  if (failed) { console.log(failed + ' check(s) failed'); process.exit(1); }
  console.log('all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
