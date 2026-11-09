/**
 * The part of "Ứng lương" that the payment workflow itself calls (kept apart so workflow.ts does not import the salary-advance
 * service, which imports workflow.ts). Everything here runs INSIDE the caller's transaction: the advance's state and the
 * employee's in-app notification are saved together with the money line, or not at all.
 */
import { createHash } from "crypto";
import { Prisma } from "@prisma/client";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Who = { id: string; organizationId: string };

/** Same parts → same UUID-shaped id. Used so a retried request maps to the rows the first one wrote (never a second record). */
export function stableId(...parts: string[]): string {
  const h = createHash("sha256").update(parts.join("\u0000")).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const vnd = (value: string | bigint) => `${BigInt(value).toLocaleString("vi-VN")} đ`;

/** The two messages the employee receives (the owner's wording). Never "đã nhận tiền": nobody has proof of receipt. */
export const SALARY_ADVANCE_TEXT = {
  CONFIRMED: (amount: string) => ({ title: "Ứng lương", body: `Kế toán đã ghi nhận ứng lương ${vnd(amount)} của bạn. Đang chờ chuyển khoản.` }),
  TRANSFERRED: (amount: string) => ({ title: "Ứng lương", body: `Khoản ứng lương ${vnd(amount)} đã được kế toán ghi nhận chuyển khoản.` }),
};

/**
 * One in-app notification per advance and event, whatever happens: its id is derived from (advance, event), so a second
 * attempt hits the primary key and writes nothing. Returns true only when this call created it (then a push may follow).
 */
export async function notifyAdvance(tx: DB, org: string, advance: { id: string; userId: string; amount: string }, event: keyof typeof SALARY_ADVANCE_TEXT): Promise<boolean> {
  const { title, body } = SALARY_ADVANCE_TEXT[event](advance.amount);
  const created = await tx.$executeRaw`INSERT INTO "Notification" ("id","organizationId","userId","type","title","body","isRead","timestamp","resourceType","resourceId")
    VALUES (${stableId("salary-advance", advance.id, event)},${org},${advance.userId},'SALARY_ADVANCE',${title},${body},FALSE,NOW(),'SalaryAdvance',${advance.id})
    ON CONFLICT ("id") DO NOTHING`;
  return created > 0;
}

/** Whether this database has the salary-advance table (no error, so it is safe inside a transaction). */
export async function hasSalaryAdvances(db: Pick<DB, "$queryRaw">): Promise<boolean> {
  const r = await db.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."SalaryAdvance"') IS NOT NULL AS ok`;
  return !!r[0]?.ok;
}

/**
 * Called by workflow.pay after a money line was written for an entry. If that entry is a salary advance that is still waiting
 * and is now fully paid, it becomes "đã ghi chuyển khoản" and the employee is told — whichever screen recorded the payment.
 */
export async function salaryAdvancePaid(tx: DB, actor: Who, entryId: string, movementId: string, reference: string) {
  // A database without the salary-advance table (an older environment) simply has no salary advances. Checked first:
  // an error inside the transaction would abort the payment itself.
  if (!(await hasSalaryAdvances(tx))) return;
  const rows = await tx.$queryRaw<any[]>`SELECT sa."id",sa."userId",sa."amount"::text AS amount,sa."status",
      (SELECT COALESCE(SUM(m."amount"),0) FROM "AccountingMovement" m WHERE m."entryId"=sa."entryId" AND m."organizationId"=sa."organizationId" AND m."kind"='PAYMENT')::text AS paid
    FROM "SalaryAdvance" sa WHERE sa."entryId"=${entryId} AND sa."organizationId"=${actor.organizationId} FOR UPDATE OF sa`;
  const a = rows[0];
  if (!a || a.status !== "WAITING_TRANSFER" || BigInt(a.paid) < BigInt(a.amount)) return;
  await tx.$executeRaw`UPDATE "SalaryAdvance" SET "status"='TRANSFERRED',"transferredAt"=NOW(),"transferredBy"=${actor.id},"transferReference"=${reference},"movementId"=${movementId}
    WHERE "id"=${a.id} AND "organizationId"=${actor.organizationId} AND "status"='WAITING_TRANSFER'`;
  await notifyAdvance(tx, actor.organizationId, a, "TRANSFERRED");
}

/** The payroll line of salary advances. Written by the system from the advance list, never typed. */
export const SALARY_ADVANCE_PAYROLL_ITEM = "Ứng lương";

/**
 * Puts the employee's TRANSFERRED salary advances (dated up to the end of the slip's month, not deducted by any other slip) on a
 * DRAFT payroll slip as ONE system line "Ứng lương", ties those advances to this slip, and recomputes the slip totals from its
 * lines (same sums as the payroll import: income + other − deduction).
 *   - Run again: the line is rebuilt with the same advances, never doubled.
 *   - An advance tied to another slip (an earlier month) is never deducted again.
 *   - Advances still waiting for their transfer are not deducted (the employee has not received them).
 *   - A line of the same name typed by hand is respected: nothing added, nothing tied (a warning says why).
 * Publishing stays the owner's step; nothing here publishes or changes a published slip.
 */
export async function applySalaryAdvancesToSlip(tx: Prisma.TransactionClient, org: string, slipId: string): Promise<{ applied: string[]; amount: string; waiting: number; warning: string | null }> {
  const none = { applied: [] as string[], amount: "0", waiting: 0, warning: null as string | null };
  if (!(await hasSalaryAdvances(tx))) return none;
  const slips = await tx.$queryRaw<any[]>`SELECT s."id",s."userId",s."salaryStatus",p."month",p."year" FROM "PayrollSlip" s JOIN "PayrollPeriod" p ON p."id"=s."periodId"
    WHERE s."id"=${slipId} AND s."organizationId"=${org} FOR UPDATE OF s`;
  const slip = slips[0];
  if (!slip) return none;
  if (slip.salaryStatus !== "DRAFT") return { ...none, warning: "Phiếu lương đã phát hành: không thay đổi." };
  const lastDay = new Date(Date.UTC(slip.year, slip.month, 0)).toISOString().slice(0, 10);
  const rows = await tx.$queryRaw<any[]>`SELECT "id","amount"::text AS amount,"status" FROM "SalaryAdvance"
    WHERE "organizationId"=${org} AND "userId"=${slip.userId} AND "advanceDate"<=${lastDay}::date AND ("payrollSlipId" IS NULL OR "payrollSlipId"=${slipId})
    ORDER BY "id" FOR UPDATE`;
  const transferred = rows.filter((r) => r.status === "TRANSFERRED");
  const waiting = rows.length - transferred.length;
  const manual = await tx.payrollItem.findFirst({ where: { slipId, group: "DEDUCTION", name: SALARY_ADVANCE_PAYROLL_ITEM, isManualOverride: true }, select: { id: true } });
  if (manual) return { ...none, waiting, warning: "Phiếu có dòng “Ứng lương” do người nhập tay: hệ thống không tự trừ thêm. Kiểm tra lại dòng đó." };
  const sum = transferred.reduce((n, r) => n + BigInt(r.amount), BigInt(0));
  await tx.payrollItem.deleteMany({ where: { slipId, group: "DEDUCTION", name: SALARY_ADVANCE_PAYROLL_ITEM, isManualOverride: false } });
  const items = await tx.payrollItem.findMany({ where: { slipId }, select: { group: true, amount: true } });
  let income = BigInt(0), other = BigInt(0), deduction = BigInt(0);
  for (const it of items) {
    if (it.group === "INCOME") income += it.amount;
    else if (it.group === "OTHER") other += it.amount;
    else deduction += it.amount;
  }
  if (sum > BigInt(0) && income + other - deduction - sum < BigInt(0))
    return { ...none, waiting, warning: "Tiền ứng lương lớn hơn số lương còn lại của phiếu này: chưa trừ. Kiểm tra phiếu trước." };
  if (sum > BigInt(0)) {
    await tx.payrollItem.create({ data: { slipId, group: "DEDUCTION", name: SALARY_ADVANCE_PAYROLL_ITEM, amount: sum, order: 90, isManualOverride: false, note: `${transferred.length} khoản ứng lương đã chuyển khoản` } });
    await tx.$executeRaw`UPDATE "SalaryAdvance" SET "payrollSlipId"=${slipId},"payrollLinkedAt"=COALESCE("payrollLinkedAt",NOW())
      WHERE "organizationId"=${org} AND "id" IN (${Prisma.join(transferred.map((r) => r.id))})`;
    deduction += sum;
  }
  await tx.payrollSlip.update({ where: { id: slipId }, data: { totalIncome: income, totalOther: other, totalDeduction: deduction, netSalary: income + other - deduction } });
  return { applied: transferred.map((r) => r.id), amount: sum.toString(), waiting, warning: waiting ? `Còn ${waiting} khoản ứng lương chưa ghi chuyển khoản: chưa trừ.` : null };
}
