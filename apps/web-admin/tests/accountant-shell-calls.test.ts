/**
 * The web shell must not call operational APIs for a role that does not use them (owner, 2026-11-05): an accountant
 * opens accounting without background 403s. The server still refuses those APIs; nothing is granted to make them pass.
 * SUPER_ADMIN, ADMIN, MANAGER and IT keep every call they had.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canSeeOperationalAlerts, OPERATIONS_ROLES } from '../src/components/calm/usePendingLeaveCount';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, '../src', p), 'utf8');

test('only the operational roles read leaves, daily reports, the dashboard and geofences', () => {
  assert.deepEqual([...OPERATIONS_ROLES].sort(), ['ADMIN', 'IT', 'MANAGER', 'SUPER_ADMIN']);
  for (const role of ['SUPER_ADMIN', 'ADMIN', 'IT']) assert.equal(canSeeOperationalAlerts(role), true, role);
  // B266 (31/12/2026): MANAGER opens Hồ sơ và hợp đồng only on the web, so the shell reads none of this for them
  for (const role of ['MANAGER', 'ACCOUNTANT', 'USER', 'EMPLOYEE', '', null, undefined]) assert.equal(canSeeOperationalAlerts(role as any), false, String(role));
});

test('the pending-leave badge does not call /leaves for other roles (first load and polling)', () => {
  const hook = src('components/calm/usePendingLeaveCount.ts');
  assert.equal((hook.match(/if \(!canSeeOperationalAlerts\(getUserInfo\(\)\?\.role\)\) return;/g) || []).length, 2);
});

test('the notification centre gates leaves, reports, dashboard and geofences; own notifications stay for everyone', () => {
  const nc = src('components/NotificationCenter.tsx');
  for (const api of ['/api/v1/reports?date=', '/api/v1/admin/dashboard', '/api/v1/admin/geofences'])
    assert.match(nc, new RegExp(`seesOperations \\? operationalFetch\\(\`\\$\\{API_URL\\}${api.replace(/[?/]/g, '\\$&')}`), api);
  assert.match(nc, /canManageLeaves \? operationalFetch\(`\$\{API_URL\}\/api\/v1\/leaves`/);
  assert.match(nc, /authFetch\(`\$\{API_URL\}\/api\/v1\/notifications\/my`/);
  // a skipped source is not counted as a loading failure
  assert.match(nc, /const sources = \[storedRes, \.\.\.\(seesOperations \? \[reportsRes, dashboardRes, geofencesRes\] : \[\]\)/);
});

test('after sign-in an accountant goes straight to accounting, so the dashboard never mounts and calls its APIs', () => {
  assert.ok(src('app/login/page.tsx').includes("router.push(data.user?.role === 'ACCOUNTANT' ? '/accounting' : '/')"));
  // and Quản lý straight to Hồ sơ và hợp đồng, the one section they have on the web
  assert.ok(src('app/login/page.tsx').includes('if (isContractsOnly(data.user?.role)) router.push(CONTRACTS_HOME);'));
});

console.log(`\n${passed} passed (accountant shell calls)`);
