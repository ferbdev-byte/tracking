// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no production DB connection is used.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const { randomUUID } = require('node:crypto');
const { PGlite } = require(process.env.ACCOUNTING_TEST_PGLITE || '@electric-sql/pglite');
const root = path.resolve(__dirname, '..'), modules = new Map();
function load(file) {
  const target = path.resolve(file); if (modules.has(target)) return modules.get(target);
  const mod = { exports: {} }; modules.set(target, mod.exports);
  const code = ts.transpileModule(fs.readFileSync(target, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(code, { module: mod, exports: mod.exports, Date, Buffer, BigInt, Error, Number, JSON, require: name => name.startsWith('.') ? load(path.resolve(path.dirname(target), name + '.ts')) : require(name) });
  return mod.exports;
}
const service = load(path.join(root, 'src/services/accounting/workflow.ts'));
const rules = load(path.join(root, 'src/services/accounting/rules.ts'));
const db = new PGlite();
const actor = { id: 'maker', organizationId: 'org-a', role: 'ACCOUNTANT' }, approver = { id: 'checker', organizationId: 'org-a', role: 'SUPER_ADMIN' }, outsider = { id: 'outsider', organizationId: 'org-b', role: 'IT' };
function adapter(client) {
  const sql = (input, values) => Array.isArray(input) ? { text: input.reduce((s, part, i) => s + (i ? '$' + i : '') + part, ''), values } : { text: input.text, values: input.values };
  const query = async (input, ...values) => { const q = sql(input, values); return client.query(q.text, q.values.map(v => typeof v === 'bigint' ? String(v) : v)); };
  return { $queryRaw: async (...args) => (await query(...args)).rows, $executeRaw: async (...args) => (await query(...args)).affectedRows };
}
const run = (fn, who, ...args) => db.transaction(client => fn(adapter(client), who, ...args));
const get = id => db.query('SELECT * FROM "AccountingEntry" WHERE id=$1', [id]).then(r => r.rows[0]);
const request = (extra = {}) => ({ id: randomUUID(), kind: 'INCOME', title: 'Fixture receipt', party: 'Fixture company', category: 'Fixture', amount: '1000', date: '2026-10-30', note: '', missingDocumentReason: '', ...extra });
async function transition(id, action, who, note = '') { const e = await get(id); return run(service.transition, who, id, { version: e.version, action, note }); }
async function approved(kind = 'INCOME') { const input = request({ kind, dueDate: ['RECEIVABLE', 'PAYABLE'].includes(kind) ? '2026-11-10' : '', missingDocumentReason: 'Fixture pending document' }); await run(service.create, actor, input); await transition(input.id, 'SUBMIT', actor); await transition(input.id, 'APPROVE', approver); return input.id; }
async function payment(id, value, reference = randomUUID()) { const e = await get(id); const input = { id: randomUUID(), version: e.version, amount: value, date: '2026-10-30', method: 'BANK', reference, note: 'Fixture payment' }; await run(service.pay, actor, id, input); return input; }
(async () => {
  await db.exec('CREATE TABLE "Organization" (id TEXT PRIMARY KEY); CREATE TABLE "User" (id TEXT PRIMARY KEY,"organizationId" TEXT,"fullName" TEXT,username TEXT); CREATE TABLE "PayrollPeriod"(id TEXT PRIMARY KEY,name TEXT,year INT,month INT); CREATE TABLE "PayrollSlip"(id TEXT PRIMARY KEY,"organizationId" TEXT,"userId" TEXT,"periodId" TEXT,"netSalary" BIGINT,"salaryStatus" TEXT);');
  await db.exec(`INSERT INTO "Organization" VALUES ('org-a'),('org-b'); INSERT INTO "User" VALUES ('maker','org-a','Fixture maker','maker'),('checker','org-a','Fixture checker','checker'),('outsider','org-b','Fixture outsider','outsider');`);
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261030090000_internal_accounting/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261102120000_accounting_parties/migration.sql'), 'utf8'));
  // goods lines on records (09/11/2026): create/edit read and write AccountingEntryItem
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261122090000_accounting_goods_cash/migration.sql'), 'utf8'));
  for (const v of ['0', '-1', '1.2', '01', '1000000000000', 1000]) assert.throws(() => rules.amount(v));
  const draft = request({ status: 'APPROVED' }); await run(service.create, actor, draft); assert.equal((await get(draft.id)).status, 'DRAFT');
  await assert.rejects(run(service.entry, outsider, draft.id), /Không tìm/);
  await transition(draft.id, 'SUBMIT', actor);
  await assert.rejects(transition(draft.id, 'APPROVE', actor), /không được tự duyệt/);
  await assert.rejects(run(service.edit, actor, draft.id, { ...draft, version: (await get(draft.id)).version }), /Chỉ người lập/);
  await assert.rejects(transition(draft.id, 'REJECT', approver), /lý do/);
  await transition(draft.id, 'REJECT', approver, 'Fixture return');
  await run(service.edit, actor, draft.id, { ...draft, version: (await get(draft.id)).version });
  await transition(draft.id, 'SUBMIT', actor); await transition(draft.id, 'APPROVE', approver);
  await assert.rejects(payment(draft.id, '1001'), /vượt số/);
  const paid = await payment(draft.id, '600', 'BANK-FIXTURE-1');
  await run(service.pay, actor, draft.id, paid); // Network retry returns success without duplicating money/history.
  assert.equal((await db.query('SELECT COUNT(*)::int n FROM "AccountingMovement" WHERE "entryId"=$1', [draft.id])).rows[0].n, 1);
  await assert.rejects(run(service.pay, actor, draft.id, { ...paid, amount: '601' }), /nội dung khác/);
  await assert.rejects(payment(draft.id, '401'), /vượt số/);
  await payment(draft.id, '400');
  let t = await run(service.totals, actor, draft.id); assert.equal(String(t.paid), '1000');
  const another = await approved(); await assert.rejects(payment(another, '100', 'BANK-FIXTURE-1')); assert.equal(String((await run(service.totals, actor, another)).paid), '0');
  const concurrent = await approved(); const v = (await get(concurrent)).version;
  const pair = await Promise.allSettled([1, 2].map(i => run(service.pay, actor, concurrent, { id: randomUUID(), version: v, amount: '600', date: '2026-10-30', method: 'CASH', reference: 'CONCURRENT-' + i, note: '' })));
  assert.equal(pair.filter(r => r.status === 'fulfilled').length, 1); assert.equal(String((await run(service.totals, actor, concurrent)).paid), '600');
  const advance = await approved('ADVANCE'); await payment(advance, '1000');
  let e = await get(advance); const allocation = { id: randomUUID(), version: e.version, kind: 'EXPENSE', amount: '600', date: '2026-10-30', note: 'Fixture expenses', missingDocumentReason: 'Fixture awaiting invoice' };
  await run(service.settle, actor, advance, allocation); await run(service.settle, actor, advance, allocation);
  assert.equal((await db.query('SELECT COUNT(*)::int n FROM "AccountingMovement" WHERE "entryId"=$1', [advance])).rows[0].n, 1, 'Expense settlement must not create another cash outflow');
  e = await get(advance); await assert.rejects(run(service.settle, actor, advance, { id: randomUUID(), version: e.version, kind: 'CASH_RETURN', amount: '401', date: '2026-10-30', note: 'Fixture return', method: 'CASH', reference: 'RETURN-OVER' }), /vượt số/);
  await run(service.settle, actor, advance, { id: randomUUID(), version: e.version, kind: 'CASH_RETURN', amount: '400', date: '2026-10-30', note: 'Fixture return', method: 'CASH', reference: 'RETURN-OK' });
  t = await run(service.totals, actor, advance); assert.equal(String(t.paid - t.expensed - t.returned), '0');
  await run(service.reconcile, actor, advance, { version: (await get(advance)).version, balance: '0', note: 'Fixture reconciliation' });
  const adjusted = randomUUID(); await run(service.adjustment, actor, advance, { id: adjusted, version: (await get(advance)).version, targetType: 'SETTLEMENT', targetId: allocation.id, reason: 'Fixture wrong expense' });
  await assert.rejects(run(service.decideAdjustment, actor, advance, { id: adjusted, version: (await get(advance)).version, decision: 'APPROVE', date: '2026-10-30', note: 'Fixture correction' }), /không được tự duyệt/);
  await run(service.decideAdjustment, approver, advance, { id: adjusted, version: (await get(advance)).version, decision: 'APPROVE', date: '2026-10-30', note: 'Fixture correction' });
  t = await run(service.totals, actor, advance); assert.equal(String(t.paid - t.expensed - t.returned), '600');
  const movementId = (await db.query('SELECT id FROM "AccountingMovement" WHERE "entryId"=$1 AND kind=\'PAYMENT\'', [draft.id])).rows[0].id;
  const correctionId = randomUUID(); await run(service.adjustment, actor, draft.id, { id: correctionId, version: (await get(draft.id)).version, targetType: 'MOVEMENT', targetId: movementId, reason: 'Fixture correction' });
  await run(service.decideAdjustment, approver, draft.id, { id: correctionId, version: (await get(draft.id)).version, decision: 'APPROVE', date: '2026-10-30', note: 'Fixture approval' });
  assert.equal(String((await run(service.totals, actor, draft.id)).paid), '400');
  const slip = randomUUID(); await db.query('INSERT INTO "PayrollPeriod" VALUES ($1,$2,2026,10)', ['period', 'Fixture payroll']); await db.query('INSERT INTO "PayrollSlip" VALUES ($1,$2,$3,$4,5000,$5)', [slip, 'org-a', 'maker', 'period', 'PUBLISHED']);
  const salary = request({ kind: 'PAYROLL', payrollSlipId: slip, amount: '1' }); await run(service.create, actor, salary); assert.equal(String((await get(salary.id)).amount), '5000');
  await assert.rejects(run(service.create, actor, { ...salary, id: randomUUID() }), /đã được dùng/);
  await transition(salary.id, 'SUBMIT', actor); await transition(salary.id, 'APPROVE', approver);
  await db.query('UPDATE "PayrollSlip" SET "netSalary"=6000 WHERE id=$1', [slip]); await assert.rejects(payment(salary.id, '5000'), /đổi số tiền/);
  await transition(salary.id, 'REFRESH_PAYROLL', actor, 'Fixture changed payroll'); assert.equal((await get(salary.id)).status,'DRAFT'); assert.equal(String((await get(salary.id)).amount),'6000');
  assert.throws(()=>rules.actualDate('2099-12-31'));
  const history = await db.query('SELECT COUNT(*)::int n FROM "AccountingHistory"'); assert.ok(history.rows[0].n >= 25);
  const rls = await db.query('SELECT count(*)::int n FROM pg_class WHERE relname LIKE \'Accounting%\' AND relkind=\'r\' AND relrowsecurity'); assert.equal(rls.rows[0].n, 7, 'every accounting table, including AccountingParty (Phase 2), has row level security');
  console.log('PASS: real embedded PostgreSQL migration, state guards, no self approval, tenant isolation, partial payments, exact retries, duplicate references, stale parallel writes, advance settlement, correction audit and immutable payroll-source checks');
  await db.close();
})().catch(async error => { console.error(error); await db.close(); process.exitCode = 1; });
