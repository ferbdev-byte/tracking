const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const { randomUUID } = require('node:crypto');
const { PGlite } = require(process.env.ACCOUNTING_TEST_PGLITE || '@electric-sql/pglite');
module.exports = async function accountingFixture(seed = false) {
  const root = path.resolve(__dirname, '..'), db = new PGlite(), modules = new Map(), probe = { queries: 0, rejectHistory: false };
  const actors = { maker: { id: 'maker', organizationId: 'org-a', role: 'ACCOUNTANT' }, checker: { id: 'checker', organizationId: 'org-a', role: 'SUPER_ADMIN' }, it: { id: 'it', organizationId: 'org-a', role: 'IT' }, outsider: { id: 'outsider', organizationId: 'org-b', role: 'ACCOUNTANT' }, admin: { id: 'admin', organizationId: 'org-a', role: 'ADMIN' }, manager: { id: 'manager', organizationId: 'org-a', role: 'MANAGER' }, user: { id: 'user', organizationId: 'org-a', role: 'USER' } };
  function adapter(client) {
    const query = async (input, ...values) => {
      const q = Array.isArray(input) ? { text: input.reduce((s, part, i) => s + (i ? '$' + i : '') + part, ''), values } : { text: input.text, values: input.values };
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
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(target, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText, { module: mod, exports: mod.exports, Date, Buffer, BigInt, Error, Number, JSON, require: name => name.startsWith('.') ? load(path.resolve(path.dirname(target), name + '.ts')) : require(name) });
    return mod.exports;
  }
  await db.exec('CREATE TABLE "Organization" (id TEXT PRIMARY KEY); CREATE TABLE "User" (id TEXT PRIMARY KEY,"organizationId" TEXT,"fullName" TEXT,username TEXT,"employeeCode" TEXT); CREATE TABLE "PayrollPeriod"(id TEXT PRIMARY KEY,name TEXT,year INT,month INT); CREATE TABLE "PayrollSlip"(id TEXT PRIMARY KEY,"organizationId" TEXT,"userId" TEXT,"periodId" TEXT,"netSalary" BIGINT,"salaryStatus" TEXT);');
  await db.exec(`INSERT INTO "Organization" VALUES ('org-a'),('org-b');`);
  for (const a of Object.values(actors)) await db.query('INSERT INTO "User" VALUES ($1,$2,$3,$4,$5)', [a.id, a.organizationId, a.id === 'maker' ? 'Kế toán (mẫu)' : a.id === 'checker' ? 'Người duyệt (mẫu)' : a.id + ' (mẫu)', a.id, 'NV-DEMO']);
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261030090000_internal_accounting/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261031090000_accounting_bank/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261102120000_accounting_parties/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261103090000_accounting_accounts/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261104090000_accounting_bank_m1/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261105090000_bank_provider_integration/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261107090000_accounting_m2_posting/migration.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261108090000_accounting_direct_post_check/migration.sql'), 'utf8'));
  // goods lines on records and the deposit link (09/11/2026): create/edit read and write AccountingEntryItem
  await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261122090000_accounting_goods_cash/migration.sql'), 'utf8'));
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
