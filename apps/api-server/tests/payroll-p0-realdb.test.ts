/**
 * Real-PostgreSQL concurrency tests for the payroll P0 fixes (F03, F04, F06).
 * Uses TWO independent PrismaClient instances, i.e. two separate connection pools, so the
 * database sees genuinely concurrent transactions and real FOR UPDATE row locks.
 *
 * SAFETY: refuses to run unless P0_REALDB_URL points at localhost/127.0.0.1 and the database
 * name contains "p0test". Never point it at Supabase, staging or production.
 *   docker run -d --name tracking_p0_test -e POSTGRES_PASSWORD=p0test_local -e POSTGRES_DB=p0test -p 55432:5432 postgres:15-alpine
 *   DATABASE_URL=... DIRECT_URL=... npx prisma db push --skip-generate   (same URL)
 *   P0_REALDB_URL=postgresql://postgres:p0test_local@localhost:55432/p0test npx tsx tests/payroll-p0-realdb.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// Mock storage in a temp folder: file-existence checks run for real, without Supabase.
const STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'p0-realdb-storage-'));
process.env.TEST_MODE_MOCK_STORAGE = 'true';
process.env.TEST_MOCK_STORAGE_ROOT = STORAGE_ROOT;
const putFile = (key: string) => {
  const target = path.join(STORAGE_ROOT, 'salary-slips', key);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'x');
};
import { PrismaClient } from '@prisma/client';
import { PayrollService, PayrollLockedError, PayrollPermissionError } from '../src/services/PayrollService';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  const safe = parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname);
  if (!safe) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();

const mk = () => new PrismaClient({ datasources: { db: { url } } });
const dbA = mk();
const dbB = mk();
const svcA = new PayrollService(dbA);
const svcB = new PayrollService(dbB);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push([name, true]);
    console.log(`✅ PASS: ${name}`);
  } catch (error: any) {
    results.push([name, false]);
    console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`);
  }
}

interface World { orgId: string; actorId: string; periodId: string; slipId: string; items: string[]; userId: string; }

/** Fresh organisation with one draft slip (6 items: 3 income, 1 other, 2 deduction). */
async function world(): Promise<World> {
  const tag = randomUUID().slice(0, 8);
  const org = await dbA.organization.create({ data: { name: `p0-${tag}` } });
  const actor = await dbA.user.create({ data: { username: `acct-${tag}`, password: 'x', organizationId: org.id, role: 'ACCOUNTANT', employeeCode: `KT${tag}` } });
  const emp = await dbA.user.create({ data: { username: `emp-${tag}`, password: 'x', organizationId: org.id, employeeCode: `NV${tag}`.toUpperCase(), fullName: 'Nhân viên' } });
  const period = await dbA.payrollPeriod.create({ data: { organizationId: org.id, name: 'Kỳ thử', month: 10, year: 2026, createdById: actor.id } });
  const spec: Array<[string, 'INCOME' | 'OTHER' | 'DEDUCTION', number]> = [
    ['Lương cơ bản', 'INCOME', 5_000_000], ['Phụ cấp', 'INCOME', 1_000_000], ['Thưởng', 'INCOME', 500_000],
    ['Khoản khác', 'OTHER', 200_000], ['BHXH', 'DEDUCTION', 400_000], ['Thuế', 'DEDUCTION', 100_000]
  ];
  const slip = await dbA.payrollSlip.create({
    data: {
      organizationId: org.id, periodId: period.id, userId: emp.id,
      totalIncome: BigInt(6_500_000), totalOther: BigInt(200_000), totalDeduction: BigInt(500_000), netSalary: BigInt(6_200_000)
    }
  });
  const items: string[] = [];
  for (const [i, [name, group, amount]] of spec.entries()) {
    items.push((await dbA.payrollItem.create({ data: { slipId: slip.id, group, name, amount: BigInt(amount), order: i } })).id);
  }
  return { orgId: org.id, actorId: actor.id, periodId: period.id, slipId: slip.id, items, userId: emp.id };
}

/** Invariant: stored totals equal the sum of stored items. */
async function assertConsistent(w: World) {
  const slip = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId }, include: { items: true } });
  let inc = BigInt(0), oth = BigInt(0), ded = BigInt(0);
  for (const it of slip.items) {
    if (it.group === 'INCOME') inc += it.amount; else if (it.group === 'OTHER') oth += it.amount; else ded += it.amount;
  }
  assert.equal(slip.totalIncome, inc, 'totalIncome must equal sum of INCOME items');
  assert.equal(slip.totalOther, oth, 'totalOther must equal sum of OTHER items');
  assert.equal(slip.totalDeduction, ded, 'totalDeduction must equal sum of DEDUCTION items');
  assert.equal(slip.netSalary, inc + oth - ded, 'netSalary must equal income + other - deduction');
  return slip;
}

async function main() {
  await test('F04 real DB: concurrent overrides from two connections never lose an update (25 rounds)', async () => {
    for (let round = 0; round < 25; round++) {
      const w = await world();
      const ops = w.items.map((id, i) => (i % 2 ? svcA : svcB).overridePayrollItem(w.orgId, w.slipId, { itemId: id, amount: 1_000_000 * (i + 1) + round }, { id: w.actorId, role: 'ACCOUNTANT' }));
      await Promise.all(ops);
      const slip = await assertConsistent(w);
      for (const [i, id] of w.items.entries()) {
        assert.equal(slip.items.find((x) => x.id === id)!.amount, BigInt(1_000_000 * (i + 1) + round), `item ${i} kept its own update`);
      }
      const audits = await dbA.auditLog.count({ where: { organizationId: w.orgId, action: 'PAYROLL_ITEM_MANUAL_OVERRIDE' } });
      assert.equal(audits, 6, 'one audit row per successful change');
    }
  });

  await test('F04 real DB: FOR UPDATE really blocks a second writer until the first transaction commits', async () => {
    const w = await world();
    let releaseHolder!: () => void;
    const held = new Promise<void>((r) => (releaseHolder = r));
    let lockTaken!: () => void;
    const taken = new Promise<void>((r) => (lockTaken = r));
    let holderCommittedAt = 0;
    const holder = dbA.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PayrollSlip" WHERE id = ${w.slipId} AND "organizationId" = ${w.orgId} FOR UPDATE`;
      lockTaken();
      await held;
      holderCommittedAt = Date.now();
    }, { timeout: 20_000 });
    await taken;
    let blockedFinishedAt = 0;
    const blocked = svcB.overridePayrollItem(w.orgId, w.slipId, { itemId: w.items[0], amount: 7_777_777 }, { id: w.actorId }).then(() => { blockedFinishedAt = Date.now(); });
    await sleep(800);
    assert.equal(blockedFinishedAt, 0, 'second writer must still be waiting on the row lock');
    assert.equal((await dbA.payrollItem.findUniqueOrThrow({ where: { id: w.items[0] } })).amount, BigInt(5_000_000), 'nothing written while locked');
    releaseHolder();
    await holder;
    await blocked;
    assert.ok(blockedFinishedAt >= holderCommittedAt, 'writer proceeded only after the lock holder finished');
    await assertConsistent(w);
  });

  await test('F04 real DB: failure after the item write rolls back item, totals and audit (real FK violation)', async () => {
    const w = await world();
    const before = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId } });
    // The actor does not exist: the audit INSERT violates AuditLog.actorUserId FK AFTER item and slip were updated.
    await assert.rejects(svcA.overridePayrollItem(w.orgId, w.slipId, { itemId: w.items[0], amount: 9_999_999 }, { id: randomUUID(), role: 'ACCOUNTANT' }));
    const item = await dbA.payrollItem.findUniqueOrThrow({ where: { id: w.items[0] } });
    assert.equal(item.amount, BigInt(5_000_000), 'item amount rolled back');
    assert.equal(item.isManualOverride, false, 'override flag rolled back');
    const after = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId } });
    assert.equal(after.netSalary, before.netSalary, 'totals rolled back');
    assert.equal(await dbA.auditLog.count({ where: { organizationId: w.orgId } }), 0, 'no audit row survives a rolled-back change');
  });

  await test('F04 real DB: repeating the same override concurrently does not double-count', async () => {
    const w = await world();
    await Promise.all([svcA, svcB, svcA, svcB, svcA].map((s) => s.overridePayrollItem(w.orgId, w.slipId, { itemId: w.items[0], amount: 6_000_000 }, { id: w.actorId })));
    const slip = await assertConsistent(w);
    assert.equal(slip.totalIncome, BigInt(7_500_000));
    assert.equal(slip.netSalary, BigInt(7_200_000));
  });

  await test('F04 real DB: concurrent saveSalarySlip on the same employee leaves one slip with items matching totals', async () => {
    for (let round = 0; round < 10; round++) {
      const w = await world();
      const emp = await dbA.user.findUniqueOrThrow({ where: { id: w.userId } });
      const mkItems = (n: number) => [{ name: `Lương ${n}`, group: 'INCOME', amount: n * 1_000_000 }, { name: `Trừ ${n}`, group: 'DEDUCTION', amount: n * 10_000 }];
      const settled = await Promise.allSettled([
        svcA.saveSalarySlip(w.orgId, w.periodId, w.actorId, { employeeCode: emp.employeeCode!, items: mkItems(3) } as any),
        svcB.saveSalarySlip(w.orgId, w.periodId, w.actorId, { employeeCode: emp.employeeCode!, items: mkItems(4) } as any)
      ]);
      assert.ok(settled.some((s) => s.status === 'fulfilled'), 'at least one save succeeds');
      assert.equal(await dbA.payrollSlip.count({ where: { periodId: w.periodId, userId: w.userId } }), 1, 'exactly one slip');
      const slip = await assertConsistent(w);
      assert.equal(slip.items.length, 2, 'items are one coherent set, not a merge or duplicate');
      const income = slip.items.find((i) => i.group === 'INCOME')!.amount;
      assert.ok(income === BigInt(3_000_000) || income === BigInt(4_000_000));
    }
  });

  await test('F04 real DB: creating the same employee slip concurrently never duplicates it (unique constraint)', async () => {
    const w = await world();
    const emp2 = await dbA.user.create({ data: { username: `e2-${randomUUID().slice(0, 6)}`, password: 'x', organizationId: w.orgId, employeeCode: `ZZ${randomUUID().slice(0, 5)}`.toUpperCase() } });
    const call = (s: PayrollService) => s.saveSalarySlip(w.orgId, w.periodId, w.actorId, { employeeCode: emp2.employeeCode!, items: [{ name: 'L', group: 'INCOME', amount: 1_000_000 }] } as any);
    const settled = await Promise.allSettled([call(svcA), call(svcB), call(svcA), call(svcB)]);
    assert.ok(settled.filter((s) => s.status === 'fulfilled').length >= 1);
    assert.equal(await dbA.payrollSlip.count({ where: { periodId: w.periodId, userId: emp2.id } }), 1);
  });

  await test('F03/F04 real DB: override racing a publication ends consistent and published rows stay immutable (15 rounds)', async () => {
    for (let round = 0; round < 15; round++) {
      const w = await world();
      const [pub, ovr] = await Promise.allSettled([
        svcA.publishSalaryPeriod(w.orgId, w.periodId, w.actorId, { role: 'ACCOUNTANT' }),
        svcB.overridePayrollItem(w.orgId, w.slipId, { itemId: w.items[0], amount: 8_000_000 + round }, { id: w.actorId })
      ]);
      assert.equal(pub.status, 'fulfilled', pub.status === 'rejected' ? String(pub.reason) : '');
      const slip = await assertConsistent(w);
      assert.equal(slip.salaryStatus, 'PUBLISHED');
      if (ovr.status === 'rejected') {
        assert.ok(ovr.reason instanceof PayrollLockedError || /Không tìm thấy|DRAFT/.test(String(ovr.reason?.message)), String(ovr.reason));
      }
      // after publication nothing may change it
      const frozen = slip.netSalary;
      await assert.rejects(svcA.overridePayrollItem(w.orgId, w.slipId, { itemId: w.items[1], amount: 1 }, { id: w.actorId }), (e: any) => e instanceof PayrollLockedError);
      assert.equal((await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId } })).netSalary, frozen);
    }
  });

  await test('F02 real DB: cross-organisation slip/file/user ids are rejected and the foreign row is unchanged', async () => {
    const a = await world();
    const b = await world();
    await dbA.payrollSlip.update({ where: { id: b.slipId }, data: { salaryFileUrl: `${b.orgId}/${b.periodId}/b.pdf` } });
    for (const key of [`${a.orgId}/${a.periodId}/x.pdf`, `${b.orgId}/${b.periodId}/b.pdf`, `${a.orgId}/${a.periodId}/unassigned/ok.pdf`]) putFile(key);
    await assert.rejects(svcA.assignSalaryFile(a.orgId, a.periodId, a.actorId, { slipId: b.slipId, fileKey: `${a.orgId}/${a.periodId}/x.pdf`, mimeType: 'application/pdf' }), /trong kỳ này/);
    await assert.rejects(svcA.assignSalaryFile(a.orgId, a.periodId, a.actorId, { slipId: a.slipId, fileKey: `${b.orgId}/${b.periodId}/b.pdf`, mimeType: 'application/pdf' }), /File không thuộc/);
    await assert.rejects(svcA.assignSalaryFile(a.orgId, a.periodId, a.actorId, { userId: b.userId, fileKey: `${a.orgId}/${a.periodId}/x.pdf`, mimeType: 'application/pdf' }), /không thuộc cùng tổ chức/);
    assert.equal((await dbA.payrollSlip.findUniqueOrThrow({ where: { id: b.slipId } })).salaryFileUrl, `${b.orgId}/${b.periodId}/b.pdf`);
    const ok = await svcA.assignSalaryFile(a.orgId, a.periodId, a.actorId, { slipId: a.slipId, fileKey: `${a.orgId}/${a.periodId}/unassigned/ok.pdf`, mimeType: 'application/pdf' });
    assert.doesNotThrow(() => JSON.stringify(ok), 'response is JSON-safe');
  });

  await test('F04 real DB: money stays exact in BIGINT columns at the maximum amount', async () => {
    const w = await world();
    await svcA.overridePayrollItem(w.orgId, w.slipId, { itemId: w.items[0], amount: 999_999_999_999 }, { id: w.actorId });
    const slip = await assertConsistent(w);
    assert.equal(slip.items.find((i) => i.id === w.items[0])!.amount, BigInt('999999999999'));
    assert.equal(slip.netSalary, BigInt('999999999999') + BigInt(1_000_000) + BigInt(500_000) + BigInt(200_000) - BigInt(500_000));
  });


  // ====================================================================== adjustments (post-publication)
  const publish = async (w: World) => {
    await svcA.publishSalaryPeriod(w.orgId, w.periodId, w.actorId, { role: 'ACCOUNTANT' });
  };
  const superAdmin = async (w: World) => (await dbA.user.create({ data: { username: `sa-${randomUUID().slice(0, 8)}`, password: 'x', organizationId: w.orgId, role: 'SUPER_ADMIN' } })).id;
  const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x)));

  await test('Adjustment: only published slips; original slip and items are never rewritten; delta is computed by the server', async () => {
    const w = await world();
    await assert.rejects(svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, { reason: 'Điều chỉnh phụ cấp', lines: [{ itemId: w.items[0], afterAmount: 1 }] }), /đã phát hành/);
    await publish(w);
    const before = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId }, include: { items: { orderBy: { order: 'asc' } } } });
    const adj = await svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, {
      reason: 'Bổ sung thưởng và giảm khấu trừ',
      lines: [
        { itemId: w.items[0], afterAmount: 6_000_000 },
        { itemId: w.items[4], afterAmount: 300_000 },
        { name: 'Thưởng thêm', group: 'INCOME', afterAmount: 200_000 },
        { itemId: w.items[1], afterAmount: 1_000_000 }
      ]
    });
    assert.equal(adj.status, 'PENDING');
    assert.equal(adj.originalNetSalary, 6_200_000);
    assert.equal(adj.deltaNetSalary, 1_300_000);
    assert.equal(adj.proposedNetSalary, 7_500_000);
    assert.equal(adj.lines!.length, 3, 'unchanged line is not recorded');
    assert.equal(adj.lines!.find((l: any) => l.itemId === w.items[0])!.beforeAmount, 5_000_000, 'before-values come from the database');
    const after = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId }, include: { items: { orderBy: { order: 'asc' } } } });
    assert.deepEqual(plain(after), plain(before), 'published slip is untouched');
    const audit = await dbA.auditLog.findFirstOrThrow({ where: { organizationId: w.orgId, action: 'PAYROLL_ADJUSTMENT_REQUEST' } });
    const meta = JSON.parse(audit.metadata!);
    assert.equal(meta.reason, 'Bổ sung thưởng và giảm khấu trừ');
    assert.equal(meta.after.deltaNetSalary, '1300000');
    await assert.rejects(svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, { reason: 'Yêu cầu thứ hai', lines: [{ itemId: w.items[0], afterAmount: 1 }] }), /chờ duyệt/);
  });

  await test('Adjustment: validation failures leave nothing behind and other organisations stay out of reach', async () => {
    const w = await world();
    await publish(w);
    const other = await world();
    const actor = { id: w.actorId, role: 'ACCOUNTANT' };
    const bad = (lines: any[], reason = 'Lý do hợp lệ') => assert.rejects(svcA.createAdjustment(w.orgId, w.slipId, actor, { reason, lines }));
    await bad([{ itemId: w.items[0], afterAmount: 1 }], 'ngắn');
    await bad([]);
    await bad([{ itemId: other.items[0], afterAmount: 1 }]);
    await bad([{ itemId: w.items[0], afterAmount: 1 }, { itemId: w.items[0], afterAmount: 2 }]);
    await bad([{ itemId: w.items[0], afterAmount: 5_000_000 }]);
    await bad([{ itemId: w.items[0], afterAmount: -1 }]);
    await bad([{ itemId: w.items[0], afterAmount: 1_000_000_000_000 }]);
    await bad([{ name: 'X', group: 'BONUS', afterAmount: 1 }]);
    assert.equal(await dbA.payrollAdjustment.count({ where: { organizationId: w.orgId } }), 0);
    await assert.rejects(svcA.createAdjustment(w.orgId, other.slipId, actor, { reason: 'Thử chéo tổ chức', lines: [{ itemId: other.items[0], afterAmount: 1 }] }), /Không tìm thấy phiếu lương/);
  });

  await test('Adjustment: approval is SUPER_ADMIN only, never the requester, creates no payment and never touches the slip', async () => {
    const w = await world();
    await publish(w);
    const sa = await superAdmin(w);
    const adj = await svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, { reason: 'Điều chỉnh thưởng', lines: [{ itemId: w.items[0], afterAmount: 5_500_000 }] });
    for (const role of ['ACCOUNTANT', 'IT', 'ADMIN', 'EMPLOYEE', 'MANAGER']) {
      await assert.rejects(svcA.decideAdjustment(w.orgId, adj.id, { id: sa, role }, 'APPROVE'), (e: any) => e instanceof PayrollPermissionError, role);
    }
    await assert.rejects(svcA.decideAdjustment(w.orgId, adj.id, { id: w.actorId, role: 'SUPER_ADMIN' }, 'APPROVE'), (e: any) => e instanceof PayrollPermissionError, 'self approval');
    await assert.rejects(svcA.decideAdjustment(w.orgId, adj.id, { id: sa, role: 'SUPER_ADMIN' }, 'REJECT', 'x'), /lý do/);
    const slipBefore = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId } });
    const done = await svcA.decideAdjustment(w.orgId, adj.id, { id: sa, role: 'SUPER_ADMIN', ip: '1.2.3.4' }, 'APPROVE', 'Đã đối chiếu');
    assert.equal(done.status, 'APPROVED');
    assert.equal(done.decidedById, sa);
    const slipAfter = await dbA.payrollSlip.findUniqueOrThrow({ where: { id: w.slipId } });
    assert.equal(slipAfter.netSalary, slipBefore.netSalary, 'original net salary unchanged');
    assert.equal(slipAfter.updatedAt.getTime(), slipBefore.updatedAt.getTime(), 'original slip row not even touched');
    assert.equal((await dbA.payrollItem.findUniqueOrThrow({ where: { id: w.items[0] } })).amount, BigInt(5_000_000));
    assert.equal(await dbA.accountingEntry.count({ where: { organizationId: w.orgId } }), 0, 'no accounting entry created');
    assert.equal(await dbA.accountingMovement.count({ where: { organizationId: w.orgId } }), 0, 'no payment movement created');
    const audit = await dbA.auditLog.findFirstOrThrow({ where: { organizationId: w.orgId, action: 'PAYROLL_ADJUSTMENT_APPROVE' } });
    assert.equal(audit.actorUserId, sa);
    assert.equal(JSON.parse(audit.metadata!).role, 'SUPER_ADMIN');
    assert.equal(audit.ipAddress, '1.2.3.4');
    await assert.rejects(svcA.decideAdjustment(w.orgId, adj.id, { id: sa, role: 'SUPER_ADMIN' }, 'APPROVE'), /đã được xử lý/);
  });

  await test('Adjustment: approve / reject / cancel racing from two connections give exactly one decision (20 rounds)', async () => {
    for (let round = 0; round < 20; round++) {
      const w = await world();
      await publish(w);
      const saA = await superAdmin(w);
      const saB = await superAdmin(w);
      const adj = await svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, { reason: 'Điều chỉnh đồng thời', lines: [{ itemId: w.items[0], afterAmount: 5_000_001 + round }] });
      const settled = await Promise.allSettled([
        svcA.decideAdjustment(w.orgId, adj.id, { id: saA, role: 'SUPER_ADMIN' }, 'APPROVE'),
        svcB.decideAdjustment(w.orgId, adj.id, { id: saB, role: 'SUPER_ADMIN' }, 'REJECT', 'Không hợp lệ'),
        svcB.cancelAdjustment(w.orgId, adj.id, { id: w.actorId })
      ]);
      assert.equal(settled.filter((x) => x.status === 'fulfilled').length, 1, 'exactly one of approve/reject/cancel wins');
      const row = await dbA.payrollAdjustment.findUniqueOrThrow({ where: { id: adj.id } });
      assert.notEqual(row.status, 'PENDING');
      const decisions = await dbA.auditLog.count({ where: { organizationId: w.orgId, action: { in: ['PAYROLL_ADJUSTMENT_APPROVE', 'PAYROLL_ADJUSTMENT_REJECT', 'PAYROLL_ADJUSTMENT_CANCEL'] } } });
      assert.equal(decisions, 1, 'one audit row for the one decision');
    }
  });

  await test('Adjustment: stale original cannot be approved; only the requester cancels', async () => {
    const w = await world();
    await publish(w);
    const sa = await superAdmin(w);
    const adj = await svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, { reason: 'Điều chỉnh sẽ lỗi thời', lines: [{ itemId: w.items[0], afterAmount: 5_100_000 }] });
    await assert.rejects(svcA.cancelAdjustment(w.orgId, adj.id, { id: sa }), (e: any) => e instanceof PayrollPermissionError);
    await dbA.payrollSlip.update({ where: { id: w.slipId }, data: { netSalary: BigInt(1) } });
    await assert.rejects(svcA.decideAdjustment(w.orgId, adj.id, { id: sa, role: 'SUPER_ADMIN' }, 'APPROVE'), /Phiếu gốc đã thay đổi/);
    assert.equal((await dbA.payrollAdjustment.findUniqueOrThrow({ where: { id: adj.id } })).status, 'PENDING');
    assert.equal((await svcA.cancelAdjustment(w.orgId, adj.id, { id: w.actorId })).status, 'CANCELLED');
  });

  await test('Adjustment: a failure while deciding (FK violation on the decider) rolls the decision back', async () => {
    const w = await world();
    await publish(w);
    const adj = await svcA.createAdjustment(w.orgId, w.slipId, { id: w.actorId, role: 'ACCOUNTANT' }, { reason: 'Điều chỉnh rollback', lines: [{ itemId: w.items[0], afterAmount: 5_200_000 }] });
    await assert.rejects(svcA.decideAdjustment(w.orgId, adj.id, { id: randomUUID(), role: 'SUPER_ADMIN' }, 'APPROVE'));
    const row = await dbA.payrollAdjustment.findUniqueOrThrow({ where: { id: adj.id } });
    assert.equal(row.status, 'PENDING');
    assert.equal(row.decidedById, null);
  });

  // ====================================================================== F06: every payroll write path audits atomically
  await test('F06 real DB: every payroll write path writes exactly one audit row and rolls back together with it', async () => {
    const tag = randomUUID().slice(0, 8);
    const org = await dbA.organization.create({ data: { name: `aud-${tag}` } });
    const actor = await dbA.user.create({ data: { username: `a-${tag}`, password: 'x', organizationId: org.id, role: 'ACCOUNTANT' } });
    const emp = await dbA.user.create({ data: { username: `e-${tag}`, password: 'x', organizationId: org.id, employeeCode: `AU${tag}`.toUpperCase() } });
    const ctx = { role: 'ACCOUNTANT', ip: '9.9.9.9' };
    const A = { id: actor.id, ...ctx };
    const ghost = { id: randomUUID(), ...ctx };
    const audits = (action: string) => dbA.auditLog.count({ where: { organizationId: org.id, action } });

    await assert.rejects(svcA.createPeriod(org.id, ghost.id, { month: 1, year: 2026, name: 'rollback' }, ctx));
    assert.equal(await dbA.payrollPeriod.count({ where: { organizationId: org.id } }), 0, 'failed audit leaves no period');
    const period: any = await svcA.createPeriod(org.id, actor.id, { month: 1, year: 2026, name: 'Kỳ 1' }, ctx);
    assert.equal(await audits('PAYROLL_PERIOD_CREATE'), 1);

    await svcA.updatePeriod(org.id, period.id, { name: 'Kỳ 1 (sửa)', note: 'ghi chú' }, A);
    const upd = JSON.parse((await dbA.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'PAYROLL_PERIOD_UPDATE' } })).metadata!);
    assert.equal(upd.before.name, 'Kỳ 1');
    assert.equal(upd.after.name, 'Kỳ 1 (sửa)');

    const slip: any = await svcA.upsertSlip(org.id, period.id, { userId: emp.id, items: [{ name: 'L', group: 'INCOME', amount: 1_000_000 }] } as any, A);
    assert.equal(await audits('PAYROLL_SLIP_UPSERT'), 1);
    await svcA.saveSalarySlip(org.id, period.id, actor.id, { employeeCode: emp.employeeCode!, items: [{ name: 'L', group: 'INCOME', amount: 2_000_000 }] } as any, ctx);
    assert.equal(await audits('PAYROLL_SALARY_SLIP_SAVE'), 1);

    const itemId = (await dbA.payrollItem.findFirstOrThrow({ where: { slipId: slip.id } })).id;
    await svcA.overridePayrollItem(org.id, slip.id, { itemId, amount: 2_500_000 }, A);
    assert.equal(await audits('PAYROLL_ITEM_MANUAL_OVERRIDE'), 1);

    putFile(`${org.id}/${period.id}/unassigned/f.pdf`);
    await svcA.assignSalaryFile(org.id, period.id, actor.id, { slipId: slip.id, fileKey: `${org.id}/${period.id}/unassigned/f.pdf`, mimeType: 'application/pdf' }, ctx);
    assert.equal(await audits('PAYROLL_SALARY_FILE_ASSIGN'), 1);

    await assert.rejects(svcA.deleteSlip(org.id, slip.id, ghost));
    assert.equal(await dbA.payrollSlip.count({ where: { id: slip.id } }), 1, 'failed audit keeps the slip');
    await svcA.deleteSlip(org.id, slip.id, A);
    assert.equal(await audits('PAYROLL_SLIP_DELETE'), 1);

    const imp = await svcA.importTimesheet(org.id, actor.id, { month: 2, year: 2026, rows: [{ employeeCode: emp.employeeCode!, standardWorkDays: 28, actualWorkDays: 20 }] }, ctx);
    assert.equal(imp.matchedCount, 1);
    assert.equal(await audits('PAYROLL_TIMESHEET_IMPORT'), 1);

    await assert.rejects(svcA.upsertSalaryProfiles(org.id, { rows: [{ employeeCode: emp.employeeCode!, baseSalary: 9_876_543 }] }, ghost));
    assert.equal(await dbA.employeeSalaryProfile.count({ where: { organizationId: org.id } }), 0, 'failed audit leaves no profile');
    await svcA.upsertSalaryProfiles(org.id, { rows: [{ employeeCode: emp.employeeCode!, baseSalary: 9_876_543 }] }, A);
    const imported = (await dbA.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'SALARY_PROFILES_IMPORT' } })).metadata!;
    assert.ok(!imported.includes('9876543'), 'salary amounts never enter the import audit');
    await svcA.deleteSalaryProfile(org.id, emp.id, A);
    const deleted = JSON.parse((await dbA.auditLog.findFirstOrThrow({ where: { organizationId: org.id, action: 'SALARY_PROFILE_DELETE' } })).metadata!);
    assert.equal(deleted.before.baseSalary, '9876543', 'deleted rates are kept for recovery');

    const p2: any = await svcA.createPeriod(org.id, actor.id, { month: 3, year: 2026, name: 'Kỳ 3' }, ctx);
    await svcA.upsertSlip(org.id, p2.id, { userId: emp.id, items: [{ name: 'L', group: 'INCOME', amount: 1 }] } as any, A);
    await svcA.publishPeriod(org.id, p2.id, actor.id, ctx);
    await svcA.revokePeriod(org.id, p2.id, actor.id, 'Sai số liệu', ctx);
    await svcA.reopenPeriod(org.id, p2.id, actor.id, 'Mở lại sửa', ctx);
    for (const action of ['PAYROLL_PERIOD_PUBLISH', 'PAYROLL_PERIOD_REVOKE', 'PAYROLL_PERIOD_REOPEN']) assert.equal(await audits(action), 1, action);
    const p3: any = await svcA.createPeriod(org.id, actor.id, { month: 4, year: 2026, name: 'Kỳ 4' }, ctx);
    await assert.rejects(svcA.deletePeriod(org.id, p3.id, ghost));
    assert.equal(await dbA.payrollPeriod.count({ where: { id: p3.id } }), 1, 'failed audit keeps the period');
    await svcA.deletePeriod(org.id, p3.id, A);
    assert.equal(await audits('PAYROLL_PERIOD_DELETE'), 1);

    const rows = await dbA.auditLog.findMany({ where: { organizationId: org.id } });
    assert.ok(rows.length >= 14, `expected >= 14 audit rows, got ${rows.length}`);
    for (const r of rows) {
      assert.equal(r.organizationId, org.id);
      assert.ok(r.actorUserId && r.timestamp && r.action && r.resourceType);
      assert.equal(JSON.parse(r.metadata!).role, 'ACCOUNTANT');
      assert.equal(JSON.parse(r.metadata!).result, 'SUCCESS');
    }
  });

  await test('F02 real DB: stored salary file keys of another organisation are never signed', async () => {
    const a = await world();
    const b = await world();
    await dbA.payrollSlip.update({ where: { id: a.slipId }, data: { salaryFileUrl: `${b.orgId}/${b.periodId}/b.pdf` } });
    await assert.rejects(svcA.getSalaryFilePreviewUrl(a.orgId, a.slipId), /không thuộc tổ chức/);
    putFile(`${a.orgId}/${a.periodId}/unassigned/own.pdf`);
    await dbA.payrollSlip.update({ where: { id: a.slipId }, data: { salaryFileUrl: `${a.orgId}/${a.periodId}/unassigned/own.pdf` } });
    const ok = await svcA.getSalaryFilePreviewUrl(a.orgId, a.slipId);
    assert.ok(ok.url.includes(a.orgId));
  });

  await dbA.$disconnect();
  await dbB.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed against real PostgreSQL`);
  process.exit(failed.length ? 1 : 0);
}

void main();
