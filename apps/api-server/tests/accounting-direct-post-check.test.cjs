// M2 direct posting on a schema built from the real migration files (PGlite via accounting-fixture.cjs).
// A db-push database has none of the raw CHECK constraints, so this must run on the migration-built schema.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, actors } = fx;
  // A payroll entry needs its own slip (separate CHECK), so give each payroll insert one.
  let slips = 0;
  const insert = async (fields) => {
    let slip = null;
    if (fields.kind === 'PAYROLL') {
      slip = 'slip-' + (++slips);
      await db.query(`INSERT INTO "PayrollPeriod" VALUES ($1,'Kỳ mẫu',2026,10) ON CONFLICT DO NOTHING`, ['period-direct']);
      await db.query(`INSERT INTO "PayrollSlip" VALUES ($1,'org-a','maker','period-direct',1000,'PUBLISHED')`, [slip]);
    }
    return db.query(
      `INSERT INTO "AccountingEntry" ("id","organizationId","createdBy","kind","title","party","category","amount","date","status","approvedBy","approvedAt","postedDirectly","payrollSlipId","version")
       VALUES ($1,'org-a',$2,$3,'t','p','c',1000,'2026-11-03','APPROVED',$4,NOW(),$5,$6,2)`,
      [randomUUID(), fields.createdBy, fields.kind, fields.approvedBy, fields.postedDirectly, slip]);
  };

  const checks = (await db.query(`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid='"AccountingEntry"'::regclass AND contype='c'`)).rows;
  assert.ok(checks.some(c => c.conname === 'AccountingEntry_self_approve_chk'), 'relaxed constraint exists');
  assert.ok(!checks.some(c => c.conname !== 'AccountingEntry_self_approve_chk' && /"approvedBy" <> "createdBy"/.test(c.def)), 'old strict self-approve CHECK is gone');
  console.log('PASS: constraint replaced');

  // What bankPosting.ts inserts: an ordinary entry, maker = approver, postedDirectly.
  await insert({ createdBy: 'maker', approvedBy: 'maker', kind: 'EXPENSE', postedDirectly: true });
  console.log('PASS: direct bank posting (maker = approver, postedDirectly) is accepted');

  // Self-approval without postedDirectly stays forbidden.
  await assert.rejects(insert({ createdBy: 'maker', approvedBy: 'maker', kind: 'EXPENSE', postedDirectly: false }), /self_approve_chk/);
  // Payroll can never be posted directly (and so never self-approved).
  await assert.rejects(insert({ createdBy: 'maker', approvedBy: 'maker', kind: 'PAYROLL', postedDirectly: true }), /check constraint/);
  await assert.rejects(insert({ createdBy: 'maker', approvedBy: 'maker', kind: 'PAYROLL', postedDirectly: false }), /self_approve_chk/);
  // A separate approver is still fine.
  await insert({ createdBy: 'maker', approvedBy: 'checker', kind: 'EXPENSE', postedDirectly: false });
  console.log('PASS: self-approval without direct posting and any payroll self-approval are still rejected');

  // The real service path: maker creates an ordinary entry, then POSTs it directly.
  const id = await fx.entry('EXPENSE', 'Chi phí ghi nhận trực tiếp (mẫu)', '500000');
  await fx.transition(id, 'POST', actors.maker, 'ghi nhận trực tiếp');
  const row = await fx.get(id);
  assert.equal(row.status, 'APPROVED');
  assert.equal(row.approvedBy, 'maker');
  assert.equal(row.postedDirectly, true);
  console.log('PASS: workflow POST by the maker succeeds and marks postedDirectly');

  // The normal two-person flow is unchanged.
  const id2 = await fx.entry('EXPENSE', 'Chi phí duyệt hai người (mẫu)', '400000', true);
  const row2 = await fx.get(id2);
  assert.equal(row2.status, 'APPROVED');
  assert.equal(row2.approvedBy, 'checker');
  assert.equal(row2.postedDirectly, false);
  console.log('PASS: submit + approve by a different person is unchanged');

  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
