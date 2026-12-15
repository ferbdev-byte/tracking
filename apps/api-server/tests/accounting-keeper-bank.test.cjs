// B116 GĐ1: the keeper of an ACB account imports its file and matches / unmatches its lines, through the real routes on a
// schema built from the migrations (PGlite via accounting-fixture.cjs). Any other account stays the SUPER_ADMIN's, an
// accountant who keeps nothing is answered as before (OWNER_ONLY), and every match / unmatch lands in the audit log.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched. Synthetic data only.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

(async () => {
  const f = await require('./accounting-fixture.cjs')(false);
  const { db } = f;
  // stand-in with the real columns (schema.prisma model AuditLog): its migration is older than the accounting ones the fixture replays
  await db.exec('CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"actorUserId" TEXT NOT NULL,action TEXT NOT NULL,"resourceType" TEXT NOT NULL,"resourceId" TEXT,metadata TEXT,"ipAddress" TEXT,"timestamp" TIMESTAMP NOT NULL DEFAULT NOW())');
  const server = f.app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/accounting`;
  const call = async (who, path, body) => {
    const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-fixture-actor': who, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  try {
    const kept = (await db.query(`SELECT id FROM "AccountingAccount" WHERE "organizationId"='org-a'`)).rows[0].id;
    // an approved bank payment of 1.250.000 to match later (made while the company has its one bank account)
    const entryId = await f.entry('EXPENSE', 'Mua vật tư (mẫu)', '1250000', true);
    await f.payment(entryId, '1250000', 'MAU-KEEPER-1');
    const movementId = (await db.query(`SELECT id FROM "AccountingMovement" WHERE "entryId"=$1 AND kind='PAYMENT'`, [entryId])).rows[0].id;
    const other = randomUUID();
    await db.query(`INSERT INTO "AccountingAccount" ("id","organizationId","name","normalizedName","type","holderType","bookTreatment","createdBy") VALUES ($1,'org-a','ACB khác (mẫu)','acb khac (mau)','BANK','COMPANY','COMPANY','checker')`, [other]);
    const rows = [{ date: '2026-10-30', direction: 'OUT', amount: '1250000', description: 'CK vat tu mau', reference: 'FT-MAU-1' }];

    // before anyone is named keeper: the accountant is answered exactly as before
    let r = await call('maker', '/bank/import/preview', { accountId: kept, rows });
    assert.equal(r.status, 403); assert.equal(r.body.code, 'OWNER_ONLY');

    await db.query(`UPDATE "AccountingAccount" SET "keeperUserId"='maker' WHERE id=$1`, [kept]);
    r = await call('maker', '/bank/import/preview', { accountId: kept, rows });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.summary.new, 1);
    r = await call('maker', '/bank/import', { accountId: kept, rows, fileName: 'acb-mau.xlsx' });
    assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.imported, 1);
    r = await call('maker', '/bank/import', { accountId: other, rows });
    assert.equal(r.status, 403, 'the keeper never imports another account'); assert.equal(r.body.code, 'KEEPER_ONLY');
    r = await call('maker', `/bank/imports?accountId=${kept}`);
    assert.equal(r.status, 200); assert.equal(r.body.data.length, 1);
    assert.equal((await call('maker', `/bank/imports?accountId=${other}`)).status, 403);
    assert.equal((await call('maker', '/bank/imports')).status, 403, 'no account named: not the whole import log');

    const line = (await db.query(`SELECT id FROM "AccountingBankTransaction" WHERE "accountId"=$1`, [kept])).rows[0].id;
    r = await call('maker', `/bank/${line}/candidates`);
    assert.equal(r.status, 200); assert.ok(r.body.candidates.some((c) => c.id === movementId), 'the payment is suggested');
    r = await call('maker', `/bank/${line}/match`, { movementId, confirm: true, note: 'Đúng người nhận, đúng ngày (mẫu)' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    r = await call('maker', `/bank/${line}/unmatch`, { confirm: true, reason: 'Ghép thử để kiểm (mẫu)' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const log = (await db.query(`SELECT action,"actorUserId","resourceId",metadata FROM "AuditLog" WHERE "organizationId"='org-a' AND action LIKE 'ACCOUNTING_BANK_%' ORDER BY "timestamp",action`)).rows;
    const match = log.find((l) => l.action === 'ACCOUNTING_BANK_MATCH'), unmatch = log.find((l) => l.action === 'ACCOUNTING_BANK_UNMATCH');
    assert.ok(log.some((l) => l.action === 'ACCOUNTING_BANK_IMPORT' && l.actorUserId === 'maker'), 'import logged');
    assert.ok(match && match.actorUserId === 'maker' && match.resourceId === line, 'match logged with who');
    assert.ok(unmatch && unmatch.actorUserId === 'maker', 'unmatch logged with who');
    assert.ok(!String(JSON.stringify(match.metadata)).includes('vat tu'), 'no statement content in the log');

    // a line of an account the accountant does not keep
    const foreign = randomUUID();
    await db.query(`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId") VALUES ($1,'org-a','ACB','FT-MAU-2','2026-10-30','OUT',1250000,'dong mau',$2,$3)`, [foreign, 'checker', other]);
    for (const [path, body] of [[`/bank/${foreign}/match`, { movementId, confirm: true, note: 'x' }], [`/bank/${foreign}/candidates`], [`/bank/${foreign}/unmatch`, { confirm: true, reason: 'x' }]]) {
      r = await call('maker', path, body);
      assert.equal(r.status, 403, path); assert.equal(r.body.code, 'KEEPER_ONLY', path);
    }
    // roles outside accounting, and the SUPER_ADMIN still does everything
    assert.equal((await call('user', '/bank/import/preview', { accountId: kept, rows })).status, 403);
    assert.equal((await call('admin', `/bank/${line}/match`, { movementId, confirm: true, note: 'x' })).status, 403);
    r = await call('checker', '/bank/import', { accountId: other, rows: [{ ...rows[0], reference: 'FT-MAU-3' }] });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    r = await call('checker', `/bank/${foreign}/candidates`);
    assert.equal(r.status, 200, 'the SUPER_ADMIN works every account');
    // "Thôi giao": the access goes at once
    await db.query(`UPDATE "AccountingAccount" SET "keeperUserId"=NULL WHERE id=$1`, [kept]);
    assert.equal((await call('maker', '/bank/import/preview', { accountId: kept, rows })).status, 403);
    console.log('PASS: keeper imports and matches the ACB account they keep, never another; owner keeps full access; match and unmatch are in the audit log');
  } finally {
    server.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
