const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const { randomUUID } = require('node:crypto');
const { PGlite } = require(process.env.ACCOUNTING_TEST_PGLITE || '@electric-sql/pglite');
module.exports = async function accountingFixture(seed = false) {
  const root = path.resolve(__dirname, '..'), db = new PGlite(), modules = new Map(), probe = { queries: 0, rejectHistory: false };
  const actors = { maker: { id: 'maker', organizationId: 'org-a', role: 'ACCOUNTANT' }, checker: { id: 'checker', organizationId: 'org-a', role: 'SUPER_ADMIN' }, it: { id: 'it', organizationId: 'org-a', role: 'IT' }, outsider: { id: 'outsider', organizationId: 'org-b', role: 'ACCOUNTANT' }, admin: { id: 'admin', organizationId: 'org-a', role: 'ADMIN' }, manager: { id: 'manager', organizationId: 'org-a', role: 'MANAGER' }, user: { id: 'user', organizationId: 'org-a', role: 'USER' }, outsiderOwner: { id: 'outsiderOwner', organizationId: 'org-b', role: 'SUPER_ADMIN' } };
  function adapter(client) {
    const query = async (input, ...values) => {
      // Real Prisma inlines a nested Prisma.sql fragment (e.g. `${own}` inside a template) into the SQL text; do the same, so only real values are bound.
      const q = { text: '', values: [] };
      const expand = (strings, vals) => strings.forEach((s, i) => { q.text += s; if (i >= vals.length) return; const v = vals[i]; if (v && Array.isArray(v.strings) && Array.isArray(v.values)) expand(v.strings, v.values); else { q.values.push(v); q.text += '$' + q.values.length; } });
      if (Array.isArray(input)) expand(input, values); else expand(input.strings, input.values);
      probe.queries++;
      if (probe.rejectHistory && q.text.includes('INSERT INTO "AccountingHistory"')) throw Error('Fixture audit failure');
      try { return await client.query(q.text, q.values.map(v => typeof v === 'bigint' ? String(v) : v)); } catch(error) { probe.lastError = error.message; throw error; }
    };
    return { $queryRaw: async (...args) => (await query(...args)).rows, $executeRaw: async (...args) => (await query(...args)).affectedRows };
  }
  const prisma = { ...adapter(db), $transaction: fn => db.transaction(client => fn(adapter(client))) };
  function load(file) {
    const target = path.resolve(file);
    if (target === path.join(root, 'src/db.ts')) return { prisma };
    if (modules.has(target)) return modules.get(target);
    const mod = { exports: {} }; modules.set(target, mod.exports);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(target, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText, { module: mod, exports: mod.exports, Date, Buffer, BigInt, Error, Number, JSON, process, console, setTimeout, clearTimeout, require: name => name.startsWith('.') ? load(path.resolve(path.dirname(target), name + '.ts')) : require(name) });
    return mod.exports;
  }
  await db.exec('CREATE TABLE "Organization" (id TEXT PRIMARY KEY); CREATE TABLE "User" (id TEXT PRIMARY KEY,"organizationId" TEXT,"fullName" TEXT,username TEXT,"employeeCode" TEXT,"isActive" BOOLEAN NOT NULL DEFAULT TRUE); CREATE TABLE "PayrollPeriod"(id TEXT PRIMARY KEY,name TEXT,year INT,month INT); CREATE TABLE "PayrollSlip"(id TEXT PRIMARY KEY,"organizationId" TEXT,"userId" TEXT,"periodId" TEXT,"netSalary" BIGINT,"salaryStatus" TEXT);');
  await db.exec(`INSERT INTO "Organization" VALUES ('org-a'),('org-b');`);
  for (const a of Object.values(actors)) await db.query('INSERT INTO "User" VALUES ($1,$2,$3,$4,$5)', [a.id, a.organizationId, a.id === 'maker' ? 'Kế toán (mẫu)' : a.id === 'checker' ? 'Người duyệt (mẫu)' : a.id + ' (mẫu)', a.id, 'NV-DEMO']);
  // Replay EVERY migration from the first accounting one, in folder order, exactly like `migrate deploy` does in production.
  // A hand-picked list rots: later migrations add columns and tables the services already use (bankBalanceAfter, SalaryAdvance...).
  // Notification is a stand-in only so 20261113 can add its two columns. The three skipped migrations touch tables this fixture
  // does not model (Checkin/Attendance, payroll items, Task) and no accounting write path reads them.
  await db.exec('CREATE TABLE "Notification" (id TEXT PRIMARY KEY);');
  // AuditLog predates the replayed migrations; bank match/unmatch write to it inside their transaction (B116 GĐ1).
  await db.exec('CREATE TABLE "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT,"ipAddress" TEXT,"timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW());');
  const SKIPPED_NON_ACCOUNTING = new Set(['20261101090000_backfill_missing_columns', '20261102090000_payroll_adjustments', '20261110090000_task_assignment', '20261216110000_attendance_shift_plan', '20270102120000_task_point_task_index']);
  const migrationsDir = path.join(root, 'prisma/migrations');
  for (const name of fs.readdirSync(migrationsDir).filter((d) => /^\d/.test(d) && d >= '20261030090000' && !SKIPPED_NON_ACCOUNTING.has(d)).sort())
    await db.exec(fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8'));
  // A bank payment that names no account needs exactly ONE active company bank account (bankAccountFor, else NO_COMPANY_ACCOUNT).
  await db.query(`INSERT INTO "AccountingAccount" ("id","organizationId","name","normalizedName","type","holderType","bookTreatment","createdBy") VALUES ($1,'org-a','ACB công ty (mẫu)','acb cong ty (mau)','BANK','COMPANY','COMPANY','checker')`, [randomUUID()]);
  const bank = load(path.join(root, 'src/services/accounting/bank.ts'));
  const service = load(path.join(root, 'src/services/accounting/workflow.ts'));
  const run = (fn, who, ...args) => prisma.$transaction(tx => fn(tx, who, ...args));
  const get = async id => (await db.query('SELECT * FROM "AccountingEntry" WHERE id=$1', [id])).rows[0];
  const transition = async (id, action, who, note = '') => run(service.transition, who, id, { version: (await get(id)).version, action, note });
  const entry = async (kind, title, amount, approved = false, extra = {}) => {
    const id = randomUUID();
    await run(service.create, actors.maker, { id, kind, title, party: 'Đơn vị minh họa', amount, date: '2026-10-30', dueDate: ['PAYABLE', 'RECEIVABLE'].includes(kind) ? '2026-10-25' : '', category: kind === 'ADVANCE' ? 'Ứng công tác' : 'Chi phí hoạt động', workplace: 'Kho / công trình mẫu', missingDocumentReason: 'Chứng từ minh họa đang bổ sung', note: 'Dữ liệu minh họa; không phải giao dịch thật.', ...extra });
    if (approved) { await transition(id, 'SUBMIT', actors.maker); await transition(id, 'APPROVE', actors.checker); }
    return id;
  };
  const payment = async (id, amount, reference) => run(service.pay, actors.maker, id, { id: randomUUID(), version: (await get(id)).version, amount, date: '2026-10-30', method: 'BANK', reference, note: 'Thanh toán minh họa' });
  const ids = {};
  if (seed) {
    ids.expense = await entry('EXPENSE', 'Chi vận chuyển · chờ kiểm tra', '1800000');
    ids.advance = await entry('ADVANCE', 'Tạm ứng công tác · đang quyết toán', '3000000', true); await payment(ids.advance, '2000000', 'MAU-UNG-001');
    await run(service.settle, actors.maker, ids.advance, { id: randomUUID(), version: (await get(ids.advance)).version, kind: 'EXPENSE', amount: '700000', date: '2026-10-30', note: 'Xăng xe và vận chuyển (mẫu)', missingDocumentReason: 'Hóa đơn mẫu sẽ bổ sung' });
    ids.debt = await entry('PAYABLE', 'Tiền vật tư · thanh toán nhiều lần', '10000000', true); await payment(ids.debt, '4000000', 'MAU-NCC-001');
    ids.receivable = await entry('RECEIVABLE', 'Khoản phải thu · chờ duyệt', '6000000', false, { dueDate: '2026-11-05' }); await transition(ids.receivable, 'SUBMIT', actors.maker);
    ids.income = await entry('INCOME', 'Thu tiền khách · đã nhận đủ', '2000000', true); await payment(ids.income, '2000000', 'MAU-THU-001');
    ids.slip = randomUUID(); await db.query('INSERT INTO "PayrollPeriod" VALUES ($1,$2,2026,10)', ['period', 'Lương tháng 10/2026 (mẫu)']); await db.query('INSERT INTO "PayrollSlip" VALUES ($1,$2,$3,$4,5000000,$5)', [ids.slip, 'org-a', 'maker', 'period', 'PUBLISHED']);
  }
  const express = require('express'), app = express();
  app.use((req, res, next) => { res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:8781'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Fixture-Actor'); res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS'); if (req.method === 'OPTIONS') return res.sendStatus(204); next(); });
  app.use(express.json({ limit: '50kb' }));
  app.use((req, _res, next) => { req.authUser = actors[req.headers['x-fixture-actor']] || actors.user; next(); });
  app.use('/api/v1/accounting', load(path.join(root, 'src/routes/accounting.ts')).default);
  return { app, db, prisma, actors, service, run, get, entry, transition, payment, ids, probe, bank, load };
};
