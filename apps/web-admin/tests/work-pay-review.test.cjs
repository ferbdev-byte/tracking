const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/workPayReview.ts'), 'utf8');
const moduleUnderTest = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: moduleUnderTest, exports: moduleUnderTest.exports, Date });
const { monthRange, reviewReasons } = moduleUnderTest.exports;
for (const [month, days] of [['2026-10', 31], ['2026-09', 30], ['2024-02', 29], ['2026-02', 28], ['2000-02', 29], ['2100-02', 28]]) {
  const range = monthRange(month);
  assert.equal(range.days, days);
  assert.equal(range.start, month + '-01');
  assert.equal(range.end, month + '-' + days);
}
for (const invalid of ['', '2026-13', '2026-00', '26-10', '1999-12', '2101-01', '2026-1', '2026-10-01']) assert.equal(monthRange(invalid), null);
assert.equal(reviewReasons({ isLate: false, isForgotEndShift: false, workHours: 0, checkinTime: null, checkoutTime: null }).length, 0, 'Missing GPS or work hours cannot independently create an absence finding');
assert.equal(reviewReasons({ isLate: true, isForgotEndShift: true }).length, 2);
assert.equal(reviewReasons({ isLate: false, isForgotEndShift: true })[0], 'Cần xác nhận kết thúc ca');
console.log('PASS: month validation, leap years, review flags, no GPS-based absence inference');

const authSource = fs.readFileSync(path.join(__dirname, '../src/lib/auth.ts'), 'utf8');
const authModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(authSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: authModule, exports: authModule.exports });
for (const role of ['USER', 'ADMIN', 'MANAGER', undefined]) assert.equal(authModule.exports.canViewPayroll(role), false);
for (const role of ['SUPER_ADMIN', 'IT', 'ACCOUNTANT']) assert.equal(authModule.exports.canViewPayroll(role), true);
assert.equal(authModule.exports.canManagePayroll('ACCOUNTANT'), false);
console.log('PASS: existing salary role boundary preserved');
