/**
 * Ứng lương nhân viên (salary advance), as the accountant really works:
 *   pick employees → type one amount each → confirm once → transfer by hand → mark "đã chuyển khoản".
 *
 * No parallel money system: each advance is an ordinary recorded expense (AccountingEntry EXPENSE, category "Ứng lương",
 * recorded directly like any daily expense) and its transfer is an ordinary payment line, so the cash book, the bank
 * statement match and the money figures see it like any other payment. SalaryAdvance only ties that record to the employee,
 * the confirmation batch, the transfer and the payroll slip that deducts it.
 *
 * Not a work advance ("Tạm ứng", kind ADVANCE, settled with receipts): a salary advance is settled by the payroll deduction.
 * The system never moves bank money; "đã chuyển khoản" records what the accountant did outside it.
 */
import { Prisma } from "@prisma/client";
import { AccountingError, amount as parseAmount, text, actualDate, method as parseMethod, uuid } from "./rules";
import * as workflow from "./workflow";
import type { Actor } from "./workflow";
import { stableId, notifyAdvance, hasSalaryAdvances, applySalaryAdvancesToSlip } from "./salaryAdvanceHook";
import { markDone, takeRequest } from "./salaryAdvanceRequest";

type DB = Prisma.TransactionClient;
export const SALARY_ADVANCE_CATEGORY = "Ứng lương";
export const SALARY_ADVANCE_NO_DOCUMENT = "Ứng lương nhân viên: căn cứ là danh sách ứng lương kế toán đã xác nhận, không có hóa đơn.";
const MAX_PER_BATCH = 200;
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);

async function requireTable(db: Pick<DB, "$queryRaw">) {
  if (!(await hasSalaryAdvances(db)))
    throw new AccountingError("Máy chủ chưa cập nhật tính năng Ứng lương (thiếu bảng dữ liệu). Nhờ IT chạy bản cập nhật cơ sở dữ liệu.", 503, { code: "SALARY_ADVANCE_NOT_INSTALLED" });
}

/** Employees of the organisation who can receive an advance: every ACTIVE account of this organisation, nothing else. */
export async function employees(db: Pick<DB, "$queryRaw">, actor: Actor) {
  await requireTable(db);
  const rows = await db.$queryRaw<any[]>`SELECT u."id",COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS name,u."username",u."employeeCode",u."position",u."role",u."department",
      COALESCE((SELECT SUM(sa."amount") FROM "SalaryAdvance" sa LEFT JOIN "PayrollSlip" ps ON ps."id"=sa."payrollSlipId"
        WHERE sa."organizationId"=u."organizationId" AND sa."userId"=u."id" AND (ps."id" IS NULL OR ps."salaryStatus"<>'PUBLISHED')),0)::text AS "openAdvance"
    FROM "User" u WHERE u."organizationId"=${actor.organizationId} AND u."isActive"=TRUE
    ORDER BY LOWER(COALESCE(NULLIF(TRIM(u."fullName"),''),u."username")),u."id" LIMIT 1000`;
  return rows;
}

/** One state word per advance, from facts only. "Đã đối soát" needs a matched statement line; "đã xử lý vào kỳ lương" a PUBLISHED slip. */
export const STATE_SQL = Prisma.sql`CASE
    WHEN ps."id" IS NOT NULL AND ps."salaryStatus"='PUBLISHED' THEN 'PAYROLL_DONE'
    WHEN sa."status"='TRANSFERRED' AND EXISTS (SELECT 1 FROM "AccountingBankTransaction" bt WHERE bt."movementId"=sa."movementId" AND bt."organizationId"=sa."organizationId") THEN 'RECONCILED'
    WHEN sa."status"='TRANSFERRED' THEN 'TRANSFERRED'
    ELSE 'WAITING_TRANSFER' END`;

const LIST_SQL = (where: Prisma.Sql) => Prisma.sql`SELECT sa."id",sa."userId",sa."entryId",sa."amount"::text AS amount,to_char(sa."advanceDate",'YYYY-MM-DD') AS "advanceDate",sa."status",sa."createdAt",
    sa."transferredAt",sa."transferReference",sa."movementId" IS NOT NULL AS "inBooks",sa."payrollSlipId",
    COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "employeeName",u."employeeCode",
    COALESCE(NULLIF(TRIM(c."fullName"),''),c."username") AS "createdByName",
    COALESCE(NULLIF(TRIM(t."fullName"),''),t."username") AS "transferredByName",
    pp."name" AS "payrollPeriodName",ps."salaryStatus" AS "payrollSlipStatus",
    (${STATE_SQL}) AS state,COALESCE(e."note",'') AS note
  FROM "SalaryAdvance" sa
  JOIN "User" u ON u."id"=sa."userId"
  LEFT JOIN "AccountingEntry" e ON e."id"=sa."entryId" AND e."organizationId"=sa."organizationId"
  JOIN "User" c ON c."id"=sa."createdBy"
  LEFT JOIN "User" t ON t."id"=sa."transferredBy"
  LEFT JOIN "PayrollSlip" ps ON ps."id"=sa."payrollSlipId"
  LEFT JOIN "PayrollPeriod" pp ON pp."id"=ps."periodId"
  WHERE ${where}
  ORDER BY sa."createdAt" DESC,sa."id" LIMIT 500`;

/** The advances of the organisation (newest first); `month` = YYYY-MM of the advance date, or every month when empty. */
export async function list(db: Pick<DB, "$queryRaw">, actor: Actor, month?: string) {
  await requireTable(db);
  const m = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null;
  return db.$queryRaw<any[]>(LIST_SQL(m
    ? Prisma.sql`sa."organizationId"=${actor.organizationId} AND to_char(sa."advanceDate",'YYYY-MM')=${m}`
    : Prisma.sql`sa."organizationId"=${actor.organizationId}`));
}

/** The signed-in employee's own advances (the mobile app); never anyone else's. */
export async function mine(db: Pick<DB, "$queryRaw">, user: { id: string; organizationId: string }) {
  if (!(await hasSalaryAdvances(db))) return [];
  const rows = await db.$queryRaw<any[]>(LIST_SQL(Prisma.sql`sa."organizationId"=${user.organizationId} AND sa."userId"=${user.id}`));
  // the employee sees amount, date, state and payroll period; not who in the office typed it, nor the office's note
  return rows.map(({ id, amount, advanceDate, state, transferredAt, payrollPeriodName }) => ({ id, amount, advanceDate, state, transferredAt, payrollPeriodName }));
}

/**
 * Confirm once for several employees. The screen sends one batchId per confirmation: the same batch can never create a second
 * advance for the same employee (a double click, a retry after a timeout). Each advance and its employee's in-app notification
 * are written in this one transaction; pushes go out after it commits.
 */
export async function confirmBatch(tx: DB, actor: Actor, input: any) {
  await requireTable(tx);
  const batchId = uuid(input?.batchId);
  // two clicks at the same moment: the second waits for the first, then finds its rows (never a second advance)
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"salary-advance:" + actor.organizationId + ":" + batchId}))) l`;
  const items: any[] = Array.isArray(input?.items) ? input.items : [];
  if (!items.length) throw new AccountingError("Chọn ít nhất một nhân viên và nhập số tiền ứng.", 400);
  if (items.length > MAX_PER_BATCH) throw new AccountingError(`Mỗi lần xác nhận tối đa ${MAX_PER_BATCH} nhân viên.`, 400);
  const date = input?.date ? actualDate(input.date) : today();
  // the note (optional) is the money record's own note: office-only, never in the employee's notification or app
  // B259: `requestId` (optional) = the employee's ask on the app this advance answers; it becomes DONE with this advance
  const wanted = items.map((i) => ({ userId: text(i?.userId, 100), amount: parseAmount(String(i?.amount ?? "")), note: text(i?.note ?? "", 500, false), requestId: i?.requestId ? uuid(i.requestId) : null }));
  if (new Set(wanted.map((w) => w.userId)).size !== wanted.length) throw new AccountingError("Một nhân viên chỉ được nhập một lần trong mỗi lần xác nhận.", 400);
  const people = await tx.$queryRaw<any[]>`SELECT "id",COALESCE(NULLIF(TRIM("fullName"),''),"username") AS name FROM "User"
    WHERE "organizationId"=${actor.organizationId} AND "isActive"=TRUE AND "id" IN (${Prisma.join(wanted.map((w) => w.userId))})`;
  if (people.length !== wanted.length)
    throw new AccountingError("Có nhân viên không thuộc công ty hoặc đã ngừng hoạt động. Tải lại danh sách rồi chọn lại.", 400, { code: "EMPLOYEE_NOT_IN_ORG" });
  const nameOf = new Map(people.map((p) => [p.id, p.name as string]));

  const created: string[] = [];
  const existing: string[] = [];
  const notified: string[] = [];
  for (const w of wanted) {
    const id = stableId("salary-advance", actor.organizationId, batchId, w.userId);
    const prior = await tx.$queryRaw<any[]>`SELECT sa."id",sa."amount"::text AS amount,COALESCE(e."note",'') AS note FROM "SalaryAdvance" sa
      LEFT JOIN "AccountingEntry" e ON e."id"=sa."entryId" AND e."organizationId"=sa."organizationId"
      WHERE sa."organizationId"=${actor.organizationId} AND sa."batchId"=${batchId} AND sa."userId"=${w.userId} FOR UPDATE OF sa`;
    if (prior.length) {
      if (BigInt(prior[0].amount) !== w.amount || prior[0].note !== w.note)
        throw new AccountingError("Lần xác nhận này đã được lưu với số tiền hoặc ghi chú khác. Tải lại trang để xem danh sách ứng lương.", 409, { code: "BATCH_CHANGED" });
      existing.push(prior[0].id);
      continue;
    }
    // B259: an advance for an ask on the app: the ask must still be waiting (locked until commit, so it is answered once)
    if (w.requestId) await takeRequest(tx, actor.organizationId, w.requestId, w.userId);
    const name = nameOf.get(w.userId)!;
    const entryId = stableId("salary-advance-entry", actor.organizationId, batchId, w.userId);
    // the money record: an ordinary expense recorded directly by the accountant (same rules, history and checks as any expense)
    await workflow.create(tx, actor, {
      id: entryId, kind: "EXPENSE", title: `Ứng lương ${name}`, party: name, category: SALARY_ADVANCE_CATEGORY,
      amount: w.amount.toString(), date, note: w.note, missingDocumentReason: SALARY_ADVANCE_NO_DOCUMENT,
    });
    const v = await tx.$queryRaw<any[]>`SELECT "version" FROM "AccountingEntry" WHERE "id"=${entryId} AND "organizationId"=${actor.organizationId}`;
    // a salary advance rests on the confirmed advance list (its own rule), not on the spending limit
    await workflow.transition(tx, actor, entryId, { action: "POST", version: v[0].version, note: "Ứng lương đã xác nhận" }, { skipSpendLimit: true });
    await tx.$executeRaw`INSERT INTO "SalaryAdvance" ("id","organizationId","userId","batchId","entryId","amount","advanceDate","status","createdBy")
      VALUES (${id},${actor.organizationId},${w.userId},${batchId},${entryId},${w.amount},${date}::date,'WAITING_TRANSFER',${actor.id})`;
    if (w.requestId) await markDone(tx, actor, w.requestId, id);
    if (await notifyAdvance(tx, actor.organizationId, { id, userId: w.userId, amount: w.amount.toString() }, "CONFIRMED")) notified.push(id);
    created.push(id);
  }
  if (created.length) {
    const total = wanted.reduce((n, w) => n + w.amount, BigInt(0));
    await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
      VALUES (${stableId("salary-advance-batch", actor.organizationId, batchId)},${actor.organizationId},${actor.id},'SALARY_ADVANCE_CONFIRMED','SalaryAdvanceBatch',${batchId},
        ${JSON.stringify({ count: created.length, total: total.toString(), advances: created })},NOW()) ON CONFLICT ("id") DO NOTHING`;
  }
  return { batchId, created, existing, notified };
}

/**
 * "Đã chuyển khoản" for one advance. When the transfer can be recorded in the books (cash, or a bank transfer through the
 * company's bank account) it is an ordinary payment line, and the payment workflow itself turns the advance to TRANSFERRED and
 * tells the employee. Without any company bank account yet (production today) the transfer is still marked — the feature does
 * not wait for the bank setup — and the book line is recorded later from the record. Marking twice changes nothing.
 */
export async function markTransferred(tx: DB, actor: Actor, advanceId: string, input: any) {
  await requireTable(tx);
  const rows = await tx.$queryRaw<any[]>`SELECT sa."id",sa."userId",sa."entryId",sa."amount"::text AS amount,sa."status",e."version",e."status" AS "entryStatus"
    FROM "SalaryAdvance" sa JOIN "AccountingEntry" e ON e."id"=sa."entryId"
    WHERE sa."id"=${uuid(advanceId)} AND sa."organizationId"=${actor.organizationId} FOR UPDATE OF sa`;
  const a = rows[0];
  if (!a) throw new AccountingError("Không tìm thấy khoản ứng lương.", 404);
  if (a.status === "TRANSFERRED") return { id: a.id, already: true, notified: false, inBooks: null as boolean | null };
  if (a.entryStatus !== "APPROVED") throw new AccountingError("Hồ sơ tiền của khoản ứng này không còn ở trạng thái đã ghi nhận. Mở hồ sơ để kiểm tra.", 409);
  const via = parseMethod(input?.method ?? "BANK");
  const reference = text(input?.reference ?? "", 100);
  const date = actualDate(input?.date ?? today());
  let bookable = true;
  if (via === "BANK" && !input?.accountId) {
    const company = await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingAccount" WHERE "organizationId"=${actor.organizationId} AND "type"='BANK' AND "isActive"=TRUE AND "bookTreatment"='COMPANY' LIMIT 1`;
    bookable = company.length > 0;
  }
  if (bookable) {
    await workflow.pay(tx, actor, a.entryId, {
      id: stableId("salary-advance-transfer", a.id), version: a.version, amount: a.amount, date, method: via, reference,
      note: "Chuyển khoản ứng lương", bankBalanceAfter: "", accountId: input?.accountId,
    });
    const after = await tx.$queryRaw<any[]>`SELECT "status" FROM "SalaryAdvance" WHERE "id"=${a.id}`;
    if (after[0]?.status !== "TRANSFERRED") throw new AccountingError("Chưa ghi được chuyển khoản. Tải lại rồi thử lại.", 409);
    return { id: a.id, already: false, notified: true, inBooks: true };
  }
  await tx.$executeRaw`UPDATE "SalaryAdvance" SET "status"='TRANSFERRED',"transferredAt"=NOW(),"transferredBy"=${actor.id},"transferReference"=${reference}
    WHERE "id"=${a.id} AND "organizationId"=${actor.organizationId} AND "status"='WAITING_TRANSFER'`;
  const notified = await notifyAdvance(tx, actor.organizationId, { id: a.id, userId: a.userId, amount: a.amount }, "TRANSFERRED");
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${stableId("salary-advance-transfer-mark", a.id)},${actor.organizationId},${actor.id},'SALARY_ADVANCE_TRANSFER_MARKED','SalaryAdvance',${a.id},
      ${JSON.stringify({ reference, method: via, inBooks: false, reason: "NO_COMPANY_BANK_ACCOUNT" })},NOW()) ON CONFLICT ("id") DO NOTHING`;
  return { id: a.id, already: false, notified, inBooks: false };
}

/** In-app notifications about these advances created since `since` (this request): the ones to push now, once. */
export async function freshNotifications(db: Pick<DB, "$queryRaw">, org: string, advanceIds: string[], since: Date) {
  if (!advanceIds.length) return [];
  return db.$queryRaw<any[]>`SELECT "id","userId","title","body","resourceId" FROM "Notification"
    WHERE "organizationId"=${org} AND "type"='SALARY_ADVANCE' AND "resourceType"='SalaryAdvance' AND "resourceId" IN (${Prisma.join(advanceIds)}) AND "timestamp">=${since}`;
}

/**
 * "Trừ ứng lương vào phiếu lương nháp" for one payroll period: every DRAFT slip of an employee who has transferred advances
 * gets its "Ứng lương" line (see applySalaryAdvancesToSlip). Published slips are never touched; publishing stays the owner's.
 */
export async function applyToPeriod(tx: DB, actor: Actor, periodId: string) {
  await requireTable(tx);
  const period = await tx.$queryRaw<any[]>`SELECT "id","name" FROM "PayrollPeriod" WHERE "id"=${uuid(periodId)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!period.length) throw new AccountingError("Không tìm thấy kỳ lương.", 404);
  const slips = await tx.$queryRaw<any[]>`SELECT s."id",COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS name FROM "PayrollSlip" s JOIN "User" u ON u."id"=s."userId"
    WHERE s."periodId"=${period[0].id} AND s."organizationId"=${actor.organizationId} AND s."salaryStatus"='DRAFT'
      AND EXISTS (SELECT 1 FROM "SalaryAdvance" sa WHERE sa."organizationId"=s."organizationId" AND sa."userId"=s."userId" AND (sa."payrollSlipId" IS NULL OR sa."payrollSlipId"=s."id"))
    ORDER BY s."id"`;
  const results = [];
  for (const s of slips) results.push({ slipId: s.id, name: s.name, ...(await applySalaryAdvancesToSlip(tx, actor.organizationId, s.id)) });
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${stableId("salary-advance-payroll", period[0].id, new Date().toISOString())},${actor.organizationId},${actor.id},'SALARY_ADVANCE_PAYROLL_APPLIED','PayrollPeriod',${period[0].id},
      ${JSON.stringify(results.map((r) => ({ slipId: r.slipId, amount: r.amount, advances: r.applied.length, warning: r.warning })))},NOW())`;
  return { periodId: period[0].id, periodName: period[0].name, results };
}
