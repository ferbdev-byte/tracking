const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.join(__dirname, '..');
function load(file) {
  const mod = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports, Date, Set });
  return mod.exports;
}
const { calendarDays, approvedPeople, leavesOnDay } = load('src/lib/leaveCalendar.ts');
for (const [month, days] of [['2026-10', 31], ['2026-09', 30], ['2024-02', 29], ['2026-02', 28]]) {
  const values = calendarDays(month).filter(Boolean);
  assert.equal(values.length, days);
  assert.equal(values[0], month + '-01');
  assert.equal(values.at(-1), `${month}-${days}`);
}
assert.equal(calendarDays('2026-13').length, 0);
assert.equal(calendarDays('bad').length, 0);
assert.equal(calendarDays('2026-10').indexOf('2026-10-01'), 3, 'Monday-first grid');
const leaves = [
  { id: '1', user: { id: 'a', fullName: 'A' }, startDate: '2026-09-30', endDate: '2026-10-02', status: 'APPROVED' },
  { id: '2', user: { id: 'a', fullName: 'A' }, startDate: '2026-10-01', endDate: '2026-10-01', status: 'APPROVED' },
  { id: '3', user: { id: 'b', fullName: 'B' }, startDate: '2026-10-01', endDate: '2026-10-01', status: 'PENDING' },
  { id: '4', user: { id: 'c', fullName: 'C' }, startDate: '2026-10-01', endDate: '2026-10-01', status: 'CANCELLED' },
];
assert.equal(approvedPeople(leaves, '2026-10-01'), 1, 'Deduplicate employees, exclude unapproved/cancelled leave');
assert.equal(leavesOnDay(leaves, '2026-10-02').length, 1, 'Inclusive end date across months');
assert.equal(leavesOnDay(leaves, '2026-10-03').length, 0);
assert.equal(approvedPeople([{...leaves[0], user: null}], '2026-10-01'), 0, 'Deleted user cannot crash the calendar or create a phantom person');
const { WORKSPACE_HELP } = load('src/content/workspaceHelp.ts');
assert.equal(new Set(WORKSPACE_HELP.map(x => x.id)).size, WORKSPACE_HELP.length);
for (const url of ['/', '/timesheets', '/leaves', '/reports', '/organization', '/accounts', '/gallery']) assert.ok(WORKSPACE_HELP.some(x => x.href === url), `Guide for ${url}`);
assert.ok(!WORKSPACE_HELP.some(x => x.href === '/reconciliation' || x.href === '/payroll'), 'Use unified menu routes');
for (const guide of WORKSPACE_HELP) {
  assert.ok(guide.sections.length);
  for (const section of guide.sections) assert.ok(section.steps.length >= 3);
}
console.log('PASS: calendar boundaries/leap years, unique approved people, guide routes and action steps');
