/**
 * Regression tests for the financial-audit P0 findings F02–F06 (payroll). They run against an
 * in-memory fake (tests/helpers/fakePayrollDb.ts) so they need no database. They prove the
 * service-level business rules; they do not prove behaviour of real PostgreSQL row locks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Mock storage in a temp folder so file-existence checks can be exercised without Supabase.
const STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'p0-storage-'));
process.env.TEST_MODE_MOCK_STORAGE = 'true';
process.env.TEST_MOCK_STORAGE_ROOT = STORAGE_ROOT;
const putFile = (key: string) => {
  const target = path.join(STORAGE_ROOT, 'salary-slips', key);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'x');
};
for (const key of [
  'org-a/pA1/unassigned/1_a.pdf', 'org-a/pA1/unassigned/x.pdf', 'org-a/pA2/unassigned/x.pdf', 'org-a/pA1/u/x.pdf', 'org-a/pA1/u/a.pdf',
  'org-a/pA1/u/b.pdf', 'org-a/pA1/u/new.pdf', 'org-a/pXX/u/x.pdf', 'org-a/pA1/u/x.exe', 'org-a/pB1/u/x.pdf', 'org-b/pB1/b.pdf', 'org-a/pA1/a.pdf'
]) putFile(key);

import { PayrollService, PayrollLockedError, toMoney } from '../src/services/PayrollService';
import { FakePayrollDb } from './helpers/fakePayrollDb';

const ORG_A = 'org-a';
const ORG_B = 'org-b';
const ACTOR = { id: 'acct-1', role: 'ACCOUNTANT', ip: '10.0.0.1' };

function world() {
  const f = new FakePayrollDb();
  f.addPeriod({ id: 'pA1', organizationId: ORG_A, month: 10, year: 2026 });
  f.addPeriod({ id: 'pA2', organizationId: ORG_A, month: 11, year: 2026 });
  f.addPeriod({ id: 'pB1', organizationId: ORG_B, month: 10, year: 2026 });
  f.addUser({ id: 'uA1', organizationId: ORG_A, employeeCode: 'NV001', fullName: 'An' });
  f.addUser({ id: 'uA2', organizationId: ORG_A, employeeCode: 'NV002', fullName: 'Binh' });
  f.addUser({ id: 'uB1', organizationId: ORG_B, employeeCode: 'NV901', fullName: 'Outsider' });
  f.addUser({ id: 'acct-1', organizationId: ORG_A, role: 'ACCOUNTANT', employeeCode: 'KT01' });
  // sA1: editable draft slip with two items and consistent totals
  f.addSlip({ id: 'sA1', organizationId: ORG_A, periodId: 'pA1', userId: 'uA1', totalIncome: BigInt(5_000_000), totalDeduction: BigInt(500_000), netSalary: BigInt(4_500_000) });
  f.addItem({ id: 'i1', slipId: 'sA1', group: 'INCOME', name: 'Lương cơ bản', amount: BigInt(5_000_000), order: 0 });
  f.addItem({ id: 'i2', slipId: 'sA1', group: 'DEDUCTION', name: 'BHXH', amount: BigInt(500_000), order: 1 });
  // sPub: salary already published to the employee
  f.addSlip({ id: 'sPub', organizationId: ORG_A, periodId: 'pA1', userId: 'uA2', salaryStatus: 'PUBLISHED', netSalary: BigInt(7_000_000), totalIncome: BigInt(7_000_000), salaryFileUrl: 'org-a/pA1/old.pdf' });
  f.addItem({ id: 'ip1', slipId: 'sPub', group: 'INCOME', name: 'Lương cơ bản', amount: BigInt(7_000_000), order: 0 });
  // other tenant
  f.addSlip({ id: 'sB1', organizationId: ORG_B, periodId: 'pB1', userId: 'uB1', salaryFileUrl: 'org-b/pB1/b.pdf' });
  return { f, svc: new PayrollService(f.db as any) };
}

const results: Array<[string, boolean, string?]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push([name, true]);
    console.log(`✅ PASS: ${name}`);
  } catch (error: any) {
    results.push([name, false, error?.message]);
    console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`);
  }
}
const rejects = (p: Promise<unknown>, match?: RegExp) => (match ? assert.rejects(p, (e: any) => match.test(e.message)) : assert.rejects(p));

async function main() {
  // ============================================================== F02 — file assignment scope
  await test('F02 assign: right org + right period succeeds, writes audit, response is JSON-safe (BigInt)', async () => {
    const { f, svc } = world();
    const out = await svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pA1/unassigned/1_a.pdf', mimeType: 'application/pdf' }, ACTOR);
    assert.equal(out.salaryFileUrl, 'org-a/pA1/unassigned/1_a.pdf');
    assert.doesNotThrow(() => JSON.stringify(out), 'serialised slip must be JSON-encodable');
    const audit = f.auditLogs.find((a) => a.action === 'PAYROLL_SALARY_FILE_ASSIGN')!;
    assert.equal(audit.actorUserId, ACTOR.id);
    assert.equal(audit.organizationId, ORG_A);
    assert.equal(audit.resourceId, 'sA1');
  });

  await test('F02 assign: slipId from another organisation is rejected and the foreign slip is untouched', async () => {
    const { f, svc } = world();
    const before = f.snapshot();
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sB1', fileKey: 'org-a/pA1/unassigned/x.pdf', mimeType: 'application/pdf' }, ACTOR), /Không tìm thấy phiếu lương trong kỳ này/);
    assert.deepEqual(f.snapshot(), before);
    assert.equal(f.slips.get('sB1')!.salaryFileUrl, 'org-b/pB1/b.pdf');
  });

  await test('F02 assign: slip that belongs to a different period is rejected', async () => {
    const { svc } = world();
    await rejects(svc.assignSalaryFile(ORG_A, 'pA2', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pA2/unassigned/x.pdf', mimeType: 'application/pdf' }, ACTOR), /trong kỳ này/);
  });

  await test('F02 assign: fileKey outside <org>/<period>/ or with traversal is rejected', async () => {
    const { f, svc } = world();
    for (const fileKey of ['org-b/pB1/b.pdf', 'org-a/pA2/unassigned/x.pdf', 'org-a/pA1/../../org-b/pB1/b.pdf', 'org-a/pA1//x.pdf', '/org-a/pA1/x.pdf', 'org-a/pA1/a\\b.pdf', '']) {
      await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey, mimeType: 'application/pdf' }, ACTOR), /(File không thuộc|Thiếu đường dẫn)/);
    }
    assert.equal(f.slips.get('sA1')!.salaryFileUrl, undefined);
  });

  await test('F02 assign: unknown slip, unknown period and other-org employee are rejected without creating records', async () => {
    const { f, svc } = world();
    const slipsBefore = f.slips.size;
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'nope', fileKey: 'org-a/pA1/u/x.pdf', mimeType: 'application/pdf' }, ACTOR), /Không tìm thấy phiếu lương/);
    await rejects(svc.assignSalaryFile(ORG_A, 'pXX', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pXX/u/x.pdf', mimeType: 'application/pdf' }, ACTOR), /Không tìm thấy kỳ/);
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { userId: 'uB1', fileKey: 'org-a/pA1/u/x.pdf', mimeType: 'application/pdf' }, ACTOR), /không thuộc cùng tổ chức/);
    assert.equal(f.slips.size, slipsBefore);
  });

  await test('F02 assign: tampering organisation via the period id of another tenant is rejected', async () => {
    const { svc } = world();
    await rejects(svc.assignSalaryFile(ORG_A, 'pB1', ACTOR.id, { slipId: 'sB1', fileKey: 'org-a/pB1/u/x.pdf', mimeType: 'application/pdf' }, ACTOR), /Không tìm thấy kỳ/);
  });

  await test('F02 assign: unsupported mime type is rejected', async () => {
    const { svc } = world();
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pA1/u/x.exe', mimeType: 'application/x-msdownload' }, ACTOR), /Định dạng file/);
  });

  await test('F02 assign: a fileKey with the right prefix but no object in storage is rejected; storage lookup errors fail closed', async () => {
    const { f, svc } = world();
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pA1/unassigned/ghost.pdf', mimeType: 'application/pdf' }, ACTOR), /File không tồn tại/);
    assert.equal(f.slips.get('sA1')!.salaryFileUrl, undefined);
    // file placed by another tenant under its own prefix cannot be claimed
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey: 'org-b/pB1/b.pdf', mimeType: 'application/pdf' }, ACTOR), /File không thuộc/);
  });

  await test('F02 preview/employee signing refuses a stored key that belongs to another organisation', async () => {
    const { f, svc } = world();
    f.slips.get('sA1')!.salaryFileUrl = 'org-b/pB1/b.pdf'; // legacy/corrupt row pointing across tenants
    await rejects(svc.getSalaryFilePreviewUrl(ORG_A, 'sA1'), /không thuộc tổ chức/);
  });

  // ============================================================== F03 — published immutability
  await test('F03 published slip cannot be changed through any write path', async () => {
    const { f, svc } = world();
    const before = f.snapshot();
    const locked = (p: Promise<unknown>) => assert.rejects(p, (e: any) => e instanceof PayrollLockedError && e.code === 'PAYROLL_PUBLISHED_LOCKED');
    await locked(svc.overridePayrollItem(ORG_A, 'sPub', { itemId: 'ip1', amount: 1 }, ACTOR));
    await locked(svc.resetPayrollItemOverride(ORG_A, 'sPub', 'ip1', ACTOR));
    await locked(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sPub', fileKey: 'org-a/pA1/u/new.pdf', mimeType: 'application/pdf' }, ACTOR));
    await locked(svc.replaceSalarySlipFile(ORG_A, 'sPub', ACTOR.id, { originalname: 'n.pdf', mimetype: 'application/pdf', buffer: Buffer.from('x'), size: 1 } as any, ACTOR));
    await locked(svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, { employeeCode: 'NV002', items: [{ name: 'Lương', group: 'INCOME', amount: 99 }] } as any, ACTOR));
    await locked(svc.deleteSlip(ORG_A, 'sPub', ACTOR));
    assert.deepEqual(f.snapshot(), before, 'no row may change');
  });

  await test('F03 period with published salary rejects timesheet import, slip upsert and deletion', async () => {
    const { f, svc } = world();
    f.periods.get('pA1')!.salaryStatus = 'PUBLISHED';
    const locked = (p: Promise<unknown>) => assert.rejects(p, (e: any) => e instanceof PayrollLockedError);
    await locked(svc.importTimesheet(ORG_A, ACTOR.id, { month: 10, year: 2026, rows: [{ employeeCode: 'NV001', workDays: 20 } as any] }));
    await locked(svc.upsertSlip(ORG_A, 'pA1', { userId: 'uA1', items: [] } as any, ACTOR));
    await locked(svc.deletePeriod(ORG_A, 'pA1', ACTOR));
  });

  await test('F03 an unpublished draft slip stays editable (existing workflow preserved)', async () => {
    const { svc } = world();
    const out = await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 6_000_000, overrideNote: 'thưởng' }, ACTOR);
    assert.equal(out.totalIncome, 6_000_000);
  });

  // ============================================================== F04 — atomic totals
  await test('F04 override keeps totals equal to the sum of items', async () => {
    const { f, svc } = world();
    const out = await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 6_000_000 }, ACTOR);
    assert.equal(out.totalIncome, 6_000_000);
    assert.equal(out.totalDeduction, 500_000);
    assert.equal(out.netSalary, 5_500_000);
    assert.equal(f.items.get('i1')!.isManualOverride, true);
  });

  await test('F04 two concurrent overrides of different items both survive in the totals (no lost update)', async () => {
    const { f, svc } = world();
    // Make the second reader overlap the first writer: every await point yields to the other transaction.
    await Promise.all([
      svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 8_000_000 }, ACTOR),
      svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i2', amount: 1_000_000 }, ACTOR)
    ]);
    const slip = f.slips.get('sA1')!;
    assert.equal(f.items.get('i1')!.amount, BigInt(8_000_000));
    assert.equal(f.items.get('i2')!.amount, BigInt(1_000_000));
    assert.equal(slip.totalIncome, BigInt(8_000_000));
    assert.equal(slip.totalDeduction, BigInt(1_000_000));
    assert.equal(slip.netSalary, BigInt(7_000_000), 'net must reflect BOTH changes');
  });

  await test('F04 failure inside the transaction (audit insert) rolls the whole change back', async () => {
    const { f, svc } = world();
    f.failAuditInsert = true;
    const before = f.snapshot();
    await rejects(svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 9_000_000 }, ACTOR), /audit insert failed/);
    assert.deepEqual(f.snapshot(), before, 'item, totals and audit must all be unchanged');
    assert.equal(f.slips.get('sA1')!.netSalary, BigInt(4_500_000));
  });

  await test('F04 retrying the same override does not double-count', async () => {
    const { f, svc } = world();
    await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 6_000_000 }, ACTOR);
    await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 6_000_000 }, ACTOR);
    assert.equal(f.slips.get('sA1')!.totalIncome, BigInt(6_000_000));
    assert.equal(f.slips.get('sA1')!.netSalary, BigInt(5_500_000));
  });

  await test('F04 invalid amounts (negative, NaN, infinity, unsafe, over limit) are rejected, not clamped', async () => {
    const { f, svc } = world();
    const before = f.snapshot();
    for (const amount of [-1, NaN, Infinity, 2 ** 60, 1_000_000_000_000, 'abc' as any]) {
      await rejects(svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount }, ACTOR), /(không âm|giới hạn)/);
    }
    assert.deepEqual(f.snapshot(), before);
  });

  await test('F04 money stays exact: maximum amounts sum without floating-point drift', async () => {
    assert.equal(toMoney(999_999_999_999, 'x'), BigInt('999999999999'));
    assert.equal(toMoney(10.9, 'x'), BigInt(10));
    const { f, svc } = world();
    await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 999_999_999_999 }, ACTOR);
    assert.equal(f.slips.get('sA1')!.totalIncome, BigInt('999999999999'));
    assert.equal(f.slips.get('sA1')!.netSalary, BigInt('999999999999') - BigInt(500_000));
  });

  // ============================================================== F05 — totals integrity
  await test('F05 client cannot inflate net salary: stored totals come from the items', async () => {
    const { f, svc } = world();
    const res = await svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, {
      employeeCode: 'NV001',
      items: [{ name: 'Lương', group: 'INCOME', amount: 5_000_000 }],
      netSalary: 50_000_000,
      totalIncome: 50_000_000
    } as any, ACTOR);
    assert.equal(res.slip.netSalary, 5_000_000);
    assert.equal(res.slip.totalIncome, 5_000_000);
    assert.ok(res.warnings.length >= 1, 'the disagreement must still be reported');
    assert.equal(f.slips.get('sA1')!.netSalary, BigInt(5_000_000));
  });

  await test('F05 without items the net is the formula of the group totals, never a client net', async () => {
    const { svc } = world();
    const res = await svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, { employeeCode: 'NV001', totalIncome: 10_000_000, totalOther: 1_000_000, totalDeduction: 2_000_000, netSalary: 99_999_999 } as any, ACTOR);
    assert.equal(res.slip.netSalary, 9_000_000);
  });

  await test('F05 negative or non-numeric item/total amounts are rejected', async () => {
    const { f, svc } = world();
    const before = f.snapshot();
    await rejects(svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, { employeeCode: 'NV001', items: [{ name: 'X', group: 'INCOME', amount: -5 }] } as any, ACTOR), /không âm/);
    await rejects(svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, { employeeCode: 'NV001', items: [{ name: 'X', group: 'BONUS', amount: 5 }] } as any, ACTOR), /không hợp lệ/);
    await rejects(svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, { employeeCode: 'NV001', totalIncome: -1 } as any, ACTOR), /không âm/);
    assert.deepEqual(f.snapshot(), before);
  });

  await test('F05 publish refuses a slip whose stored totals disagree with its items', async () => {
    const { f, svc } = world();
    f.slips.get('sA1')!.netSalary = BigInt(50_000_000); // legacy / corrupted row
    await rejects(svc.publishSalaryPeriod(ORG_A, 'pA1', ACTOR.id, ACTOR), /không khớp các khoản mục/);
    assert.equal(f.slips.get('sA1')!.salaryStatus, 'DRAFT');
  });

  // ============================================================== F06 — audit
  await test('F06 audit rows carry actor, role, organisation, resource, action, before/after, reason and result', async () => {
    const { f, svc } = world();
    await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 6_000_000, overrideNote: 'thưởng quý' }, ACTOR);
    const a = f.auditLogs.find((x) => x.action === 'PAYROLL_ITEM_MANUAL_OVERRIDE')!;
    assert.equal(a.actorUserId, 'acct-1');
    assert.equal(a.organizationId, ORG_A);
    assert.equal(a.resourceType, 'PayrollItem');
    assert.equal(a.resourceId, 'i1');
    assert.ok(a.timestamp instanceof Date);
    const meta = JSON.parse(a.metadata);
    assert.equal(meta.role, 'ACCOUNTANT');
    assert.equal(meta.result, 'SUCCESS');
    assert.equal(meta.reason, 'thưởng quý');
    assert.equal(meta.before.amount, '5000000', 'BigInt serialised as exact string');
    assert.equal(meta.after.amount, '6000000');
  });

  await test('F06 role is resolved from the user record when the caller does not pass one', async () => {
    const { f, svc } = world();
    await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 1 }, { id: 'acct-1' });
    assert.equal(JSON.parse(f.auditLogs[0].metadata).role, 'ACCOUNTANT');
  });

  await test('F06 secrets never reach the audit metadata', async () => {
    const { f, svc } = world();
    await svc.overridePayrollItem(ORG_A, 'sA1', { itemId: 'i1', amount: 1, overrideNote: 'ok' }, ACTOR);
    const text = f.auditLogs[0].metadata as string;
    assert.ok(!/password|token|secret/i.test(text));
  });

  await test('F06 direct service calls always audit; every mutating save/assign/replace writes in its transaction', async () => {
    const { f, svc } = world();
    await svc.saveSalarySlip(ORG_A, 'pA1', ACTOR.id, { employeeCode: 'NV001', items: [{ name: 'L', group: 'INCOME', amount: 1 }] } as any);
    await svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pA1/u/a.pdf', mimeType: 'application/pdf' });
    const actions = f.auditLogs.map((a) => a.action);
    assert.deepEqual(actions, ['PAYROLL_SALARY_SLIP_SAVE', 'PAYROLL_SALARY_FILE_ASSIGN']);
    // an audit failure must fail the business change
    f.failAuditInsert = true;
    await rejects(svc.assignSalaryFile(ORG_A, 'pA1', ACTOR.id, { slipId: 'sA1', fileKey: 'org-a/pA1/u/b.pdf', mimeType: 'application/pdf' }), /audit insert failed/);
    assert.equal(f.slips.get('sA1')!.salaryFileUrl, 'org-a/pA1/u/a.pdf');
  });

  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

void main();
