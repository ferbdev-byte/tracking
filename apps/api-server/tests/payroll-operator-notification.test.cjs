const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const notices = [];
let failed = false, alreadyPublished = false;
class PayrollService {
  async importTimesheet() { if (failed) throw Error('synthetic validation failure'); return { periodId: 'period-test', matchedCount: 1, totalRows: 2, unmatchedCount: 1 }; }
  async publishPeriod() { return { publishedSlipCount: alreadyPublished ? 0 : 1, alreadyPublished }; }
  async publishSalaryPeriod() { return { publishedSlipCount: alreadyPublished ? 0 : 1, alreadyPublished }; }
  async revokePeriod() { return {}; }
}
const mod = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/controllers/payroll.ts'), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports, console: { error() {} }, require: key => key === '../services/PayrollService' ? { PayrollService } : key === '../utils/auditLogger' ? { logAuditEvent() {} } : key === '../db' ? { prisma: { notification: { create: async value => notices.push(value.data) } } } : require(key) });
async function call(handler) { const res = { code: 200, setHeader() {}, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } }; await mod.exports[handler]({ authUser: { id: 'actor', organizationId: 'org' }, params: { id: 'period-test' }, body: { month: 10, year: 2026, rows: [], reason: 'test-only' } }, res); return res; }
(async () => {
  assert.equal((await call('importTimesheet')).code, 200); assert.equal(notices.length, 1); assert.equal(notices[0].userId, 'actor'); assert.equal(notices[0].organizationId, 'org'); assert.equal(notices[0].type, 'WEB_PAYROLL_IMPORT:period-test'); assert.ok(notices[0].body.includes('1/2'));
  failed = true; assert.equal((await call('importTimesheet')).code, 400); assert.equal(notices.length, 1, 'Failed import cannot generate a success notification');
  await call('publishAdminPeriod'); await call('publishAdminSalaryPeriod'); await call('revokeAdminPeriod'); assert.equal(notices.length, 4);
  alreadyPublished = true; await call('publishAdminPeriod'); await call('publishAdminSalaryPeriod'); assert.equal(notices.length, 4, 'Idempotent publication cannot create repeated notices');
  console.log('PASS: operator-only results, actual import counts, no notice on failed operation, no repeated publication notices');
})().catch(error => { console.error(error); process.exitCode = 1; });
