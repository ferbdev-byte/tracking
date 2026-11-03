import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { canViewPayroll, canPreparePayroll, canManagePayroll } from '../src/lib/auth';
import { NAV_ITEMS, filterNavItems } from '../src/config/navItems';

// Financial-audit F01: IT is technical support. The UI must mirror the backend and never offer
// accounting or payroll entry points to IT (the backend remains the enforcement point).
console.log('=== FINANCIAL ROLE GATING (WEB-ADMIN) ===\n');

for (const role of ['IT', 'EMPLOYEE', 'ADMIN', 'MANAGER', '', undefined, null]) {
  assert.strictEqual(canViewPayroll(role as any), false, `canViewPayroll(${role})`);
  assert.strictEqual(canPreparePayroll(role as any), false, `canPreparePayroll(${role})`);
}
for (const role of ['ACCOUNTANT', 'SUPER_ADMIN']) {
  assert.strictEqual(canViewPayroll(role), true);
  assert.strictEqual(canPreparePayroll(role), true);
}
assert.strictEqual(canManagePayroll('SUPER_ADMIN'), true);
assert.strictEqual(canManagePayroll('ACCOUNTANT'), false);
assert.strictEqual(canManagePayroll('IT'), false);
console.log('✓ 1. canViewPayroll / canPreparePayroll / canManagePayroll exclude IT');

const root = path.resolve(__dirname, '../src');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf-8');

// Shared NAV_ITEMS (src/config/navItems.ts) feeds the rail, the mobile tab bar and the command palette; the legacy
// sidebar keeps its own copy. Check the source line and the behaviour of the shared filter.
for (const file of ['config/navItems.ts', 'components/Sidebar.tsx']) {
  const accountingLine = read(file).split('\n').find((line) => line.includes("'/accounting'"));
  assert.ok(accountingLine, `${file} must still list /accounting for accountants`);
  assert.ok(!/'IT'/.test(accountingLine!), `${file}: accounting entry must not include IT`);
  assert.ok(/'ACCOUNTANT'/.test(accountingLine!) && /'SUPER_ADMIN'/.test(accountingLine!), `${file}: accountants keep access`);
}
const palette = read('components/navigation/LucianCommandPalette.tsx');
assert.ok(palette.includes("from '@/config/navItems'") && !palette.includes('navConfigs'), 'command palette must read the shared NAV_ITEMS instead of its own copy');
for (const file of ['components/calm/CalmRail.tsx', 'components/calm/CalmBottomTabBar.tsx']) {
  assert.ok(read(file).includes('filterNavItems(NAV_ITEMS'), `${file} must use the shared NAV_ITEMS filter`);
}
for (const role of ['IT', 'ADMIN', 'MANAGER', 'EMPLOYEE', '']) {
  for (const developer of [false, true]) {
    assert.ok(!filterNavItems(NAV_ITEMS, role, developer).some((item) => item.href === '/accounting'), `${role || 'anonymous'} (developer=${developer}) must not see /accounting`);
  }
}
for (const role of ['ACCOUNTANT', 'SUPER_ADMIN']) {
  assert.ok(filterNavItems(NAV_ITEMS, role, false).some((item) => item.href === '/accounting'), `${role} keeps /accounting`);
}
console.log('✓ 2. Navigation entries for /accounting exclude IT in the shared NAV_ITEMS (rail, tab bar, command palette) and legacy sidebar');

const workspace = read('components/accounting/AccountingWorkspace.tsx');
assert.ok(/\["ACCOUNTANT", "SUPER_ADMIN"\]\.includes\(user\.role\)/.test(workspace), 'AccountingWorkspace route guard');
assert.ok(!/\["ACCOUNTANT", "SUPER_ADMIN", "IT"\]/.test(workspace));
console.log('✓ 3. AccountingWorkspace route guard excludes IT');

// Found by the real-UI check: accountants must be able to sign in, and IT must not be offered the payroll tab.
const login = read('app/login/page.tsx');
assert.ok(login.includes("['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'].includes(data.user?.role)"), 'login page admits ACCOUNTANT');
const workpay = read('components/payroll/WorkPayWorkspace.tsx');
assert.ok(workpay.includes("const role = hydrated ? getUserInfo()?.role : undefined;") && workpay.includes("tabs.filter(item => item.id === 'payroll' ? canViewPayroll(role) : !accountant)"), 'payroll tab only for roles that can view payroll; ACCOUNTANT has no timesheet-review tab');
console.log('✓ 4. Login admits ACCOUNTANT (not EMPLOYEE); payroll tab hidden for roles without payroll access');

console.log('\n=== ALL FINANCIAL ROLE GATING CHECKS PASSED ===');
