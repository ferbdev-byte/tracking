/**
 * P0 F01 + F06 (visibility): IT is technical support and must not hold financial authority;
 * SUPER_ADMIN must be able to audit payroll; IT must not see payroll audit data.
 * No database is used: Prisma is replaced by a recording fake before the controller loads.
 */
import assert from 'node:assert/strict';
import { ACCOUNTING_ROLES } from '../src/services/accounting/rules';
import { canManageAccountRole } from '../src/utils/accountAuthority';
import { PAYROLL_AUDIT_ACTIONS } from '../src/utils/payrollAudit';

// --- fake prisma injected into the module cache before controllers import it ---
const recorded: { where?: any }[] = [];
let auditRows: any[] = [];
const fakePrisma = {
  user: {
    findMany: async () => [{ id: 'it-1' }],
    findUnique: async () => null
  },
  auditLog: {
    findMany: async (args: any) => {
      recorded.push({ where: args.where });
      return auditRows;
    }
  }
};
const dbPath = require.resolve('../src/db');
(require as any).cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { prisma: fakePrisma } };

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getAuditLogs } = require('../src/controllers/audit');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const payrollRoutes = require('../src/routes/payroll');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const accountingRoutes = require('../src/routes/accounting');

function res() {
  const r: any = { code: 200, body: undefined };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  r.setHeader = () => r;
  return r;
}

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    console.log(`✅ PASS: ${name}`);
  } catch (error: any) {
    failures.push(name);
    console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`);
  }
}

function passesGuard(guard: Function, role: string | undefined) {
  let nexted = false;
  const r = res();
  guard({ authUser: role === undefined ? undefined : { id: 'u', organizationId: 'org-a', role } }, r, () => { nexted = true; });
  return { nexted, code: r.code };
}

async function auditQuery(role: string, query: Record<string, string> = {}) {
  recorded.length = 0;
  const r = res();
  await getAuditLogs({ authUser: { id: 'viewer', organizationId: 'org-a', role }, query, user: { iat: 1 } }, r);
  return { r, where: recorded[0]?.where };
}

async function main() {
  // ============================================================== F01 — role matrix
  await test('F01 ACCOUNTING_ROLES grants accountant + super admin only', () => {
    assert.deepEqual([...ACCOUNTING_ROLES].sort(), ['ACCOUNTANT', 'SUPER_ADMIN']);
  });

  await test('F01 payroll guard: IT, employee, admin, manager and anonymous are all denied (403/401)', () => {
    for (const role of ['IT', 'EMPLOYEE', 'USER', 'ADMIN', 'MANAGER', '', 'it', 'Accountant']) {
      const out = passesGuard(payrollRoutes.requirePayrollOrAccountant, role);
      assert.equal(out.nexted, false, `${role || '(empty)'} must not pass`);
      assert.equal(out.code, 403);
    }
    assert.equal(passesGuard(payrollRoutes.requirePayrollOrAccountant, undefined).code, 401);
  });

  await test('F01 payroll guard still admits ACCOUNTANT and SUPER_ADMIN (existing workflow preserved)', () => {
    for (const role of ['ACCOUNTANT', 'SUPER_ADMIN']) assert.equal(passesGuard(payrollRoutes.requirePayrollOrAccountant, role).nexted, true);
  });

  await test('F01 accounting router: IT denied, accountant/super admin admitted, guard runs before every route', () => {
    const stack = accountingRoutes.default.stack as any[];
    const first = stack[0].handle;
    assert.equal(passesGuard(first, 'IT').nexted, false);
    assert.equal(passesGuard(first, 'IT').code, 403);
    assert.equal(passesGuard(first, 'ACCOUNTANT').nexted, true);
    assert.equal(passesGuard(first, 'SUPER_ADMIN').nexted, true);
    assert.equal(first.name, 'requireAccounting', 'role guard must be the first middleware of the router');
  });

  await test('F01 admin payroll router mounts the guard first, so IT cannot reach any payroll write route', () => {
    const stack = payrollRoutes.adminPayrollRouter.stack as any[];
    assert.equal(stack[0].handle, payrollRoutes.requirePayrollOrAccountant);
    const routes = stack.filter((l) => l.route).map((l) => l.route);
    for (const needle of ['/periods/:id/assign-salary-file', '/periods/:id/prepare-salary', '/periods/:id/salary-slips', '/slips/:slipId/items/:itemId/override', '/periods/:id/publish-salary', '/slips/:slipId/salary-file']) {
      assert.ok(routes.some((r) => r.path === needle), `route ${needle} must exist behind the guard`);
    }
  });

  await test('Publishing salary slips to employees is the final approval: SUPER_ADMIN only, never ACCOUNTANT or IT (owner 2026-11-05)', () => {
    const stack = payrollRoutes.adminPayrollRouter.stack as any[];
    const r = stack.map((l) => l.route).filter(Boolean).find((x: any) => x.path === '/periods/:id/publish-salary' && x.methods.post);
    assert.ok(r, 'publish-salary route exists');
    assert.ok(r.stack.some((s: any) => s.handle === payrollRoutes.requirePayrollAdmin), 'publish-salary requires SUPER_ADMIN');
    for (const role of ['ACCOUNTANT', 'IT', 'ADMIN']) assert.equal(passesGuard(payrollRoutes.requirePayrollAdmin, role).nexted, false, role);
  });

  await test('Adjustment routes: approve/reject are SUPER_ADMIN-only; request/list/cancel stay behind the accountant guard', () => {
    const stack = payrollRoutes.adminPayrollRouter.stack as any[];
    const route = (method: string, p: string) => stack.map((l) => l.route).filter(Boolean).find((r: any) => r.path === p && r.methods[method]);
    const handlers = (r: any) => r.stack.map((s: any) => s.handle);
    for (const p of ['/adjustments/:id/approve', '/adjustments/:id/reject']) {
      assert.ok(handlers(route('post', p)).includes(payrollRoutes.requirePayrollAdmin), `${p} must require SUPER_ADMIN`);
    }
    for (const [m, p] of [['post', '/slips/:slipId/adjustments'], ['get', '/slips/:slipId/adjustments'], ['get', '/adjustments'], ['post', '/adjustments/:id/cancel']]) {
      assert.ok(route(m, p), `${m} ${p} must exist`);
      assert.ok(!handlers(route(m, p)).includes(payrollRoutes.requirePayrollAdmin), `${m} ${p} must not require SUPER_ADMIN`);
    }
    assert.equal(stack[0].handle, payrollRoutes.requirePayrollOrAccountant, 'IT/EMPLOYEE are stopped before any adjustment route');
  });

  await test('F01 SUPER_ADMIN-only period operations stay SUPER_ADMIN-only', () => {
    for (const role of ['ACCOUNTANT', 'IT', 'ADMIN']) assert.equal(passesGuard(payrollRoutes.requirePayrollAdmin, role).nexted, false);
    assert.equal(passesGuard(payrollRoutes.requirePayrollAdmin, 'SUPER_ADMIN').nexted, true);
  });

  await test('F01 IT cannot reset/lock/delete accounts that hold approval or financial authority', () => {
    for (const target of ['SUPER_ADMIN', 'ACCOUNTANT', 'IT']) assert.equal(canManageAccountRole('IT', target), false, `IT -> ${target}`);
    for (const target of ['EMPLOYEE', 'USER', 'ADMIN', 'MANAGER']) assert.equal(canManageAccountRole('IT', target), true, `IT -> ${target}`);
  });

  await test('F01 SUPER_ADMIN governs every role including IT; other roles cannot touch IT or SUPER_ADMIN', () => {
    for (const target of ['SUPER_ADMIN', 'ACCOUNTANT', 'IT', 'EMPLOYEE', 'ADMIN', 'MANAGER']) assert.equal(canManageAccountRole('SUPER_ADMIN', target), true, `SUPER_ADMIN -> ${target}`);
    for (const actor of ['ADMIN', 'ACCOUNTANT', 'MANAGER']) {
      assert.equal(canManageAccountRole(actor, 'IT'), false);
      assert.equal(canManageAccountRole(actor, 'SUPER_ADMIN'), false);
    }
  });

  // ============================================================== F06 — audit visibility
  await test('F06 SUPER_ADMIN audit scope includes every payroll action', async () => {
    const { where } = await auditQuery('SUPER_ADMIN');
    for (const action of PAYROLL_AUDIT_ACTIONS) assert.ok(where.action.in.includes(action), action);
    assert.equal(where.organizationId, 'org-a', 'organisation boundary kept');
  });

  await test('F06 SUPER_ADMIN still sees payroll actions performed by IT accounts (no actor blind spot)', async () => {
    const { where } = await auditQuery('SUPER_ADMIN');
    assert.ok(where.OR.some((c: any) => c.action && c.action.in.includes('PAYROLL_ITEM_MANUAL_OVERRIDE')));
    assert.ok(where.OR.some((c: any) => c.actorUserId && c.actorUserId.notIn.includes('it-1')), 'non-payroll IT noise stays hidden');
  });

  await test('F06 SUPER_ADMIN filtering by a payroll action and an IT actor is allowed; other IT actions stay hidden', async () => {
    const ok = await auditQuery('SUPER_ADMIN', { actorId: 'it-1', action: 'PAYROLL_SALARY_SLIP_SAVE' });
    assert.equal(ok.where.actorUserId, 'it-1');
    const hidden = await auditQuery('SUPER_ADMIN', { actorId: 'it-1', action: 'USER_LOCK' });
    assert.deepEqual(hidden.r.body.data, []);
    assert.equal(recorded.length, 0, 'no query may run for a hidden scope');
  });

  await test('F06 IT never receives payroll audit records, by default or by asking for them', async () => {
    const all = await auditQuery('IT');
    assert.deepEqual(all.where.action.notIn, PAYROLL_AUDIT_ACTIONS);
    // found by the HTTP end-to-end run: unlisted PAYROLL_*/SALARY_*/ACCOUNTING_* actions (e.g. employee self-view rows) are excluded by prefix
    assert.deepEqual(all.where.NOT.map((c: any) => c.action.startsWith), ['PAYROLL_', 'SALARY_', 'ACCOUNTING_']);
    const unlisted = await auditQuery('IT', { action: 'PAYROLL_MY_SALARY_SLIPS_VIEW' });
    assert.deepEqual(unlisted.r.body.data, []);
    const asked = await auditQuery('IT', { action: 'PAYROLL_ITEM_MANUAL_OVERRIDE' });
    assert.deepEqual(asked.r.body.data, []);
    assert.equal(recorded.length, 0);
  });

  await test('F06 SUPER_ADMIN gets before/after metadata for payroll rows only; ADMIN and others stay locked out', async () => {
    auditRows = [
      { id: '1', action: 'PAYROLL_ITEM_MANUAL_OVERRIDE', resourceType: 'PayrollItem', resourceId: 'i1', timestamp: new Date(), ipAddress: '1.1.1.1', metadata: JSON.stringify({ before: { amount: '1' }, after: { amount: '2' } }), actor: { id: 'a', username: 'u', fullName: 'F', role: 'ACCOUNTANT', avatarUrl: null } },
      { id: '2', action: 'USER_LOCK', resourceType: 'User', resourceId: 'x', timestamp: new Date(), ipAddress: '1.1.1.1', metadata: JSON.stringify({ username: 'x' }), actor: { id: 'a', username: 'u', fullName: 'F', role: 'ACCOUNTANT', avatarUrl: null } }
    ];
    const sa = await auditQuery('SUPER_ADMIN');
    const payrollRow = sa.r.body.data.find((d: any) => d.action === 'PAYROLL_ITEM_MANUAL_OVERRIDE');
    const userRow = sa.r.body.data.find((d: any) => d.action === 'USER_LOCK');
    assert.deepEqual(payrollRow.metadata.after, { amount: '2' });
    assert.equal(userRow.metadata, null);
    assert.equal(payrollRow.ipAddress, null, 'IP stays IT/diagnostic-only');
    const admin = await auditQuery('ADMIN');
    assert.ok(!admin.where.action.in.includes('PAYROLL_ITEM_MANUAL_OVERRIDE'), 'ADMIN never sees payroll audit');
    auditRows = [];
  });

  await test('F06 roles without audit access are refused', async () => {
    for (const role of ['EMPLOYEE', 'ACCOUNTANT', 'MANAGER']) {
      const { r } = await auditQuery(role);
      assert.equal(r.code, 403, role);
    }
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
}

void main();
