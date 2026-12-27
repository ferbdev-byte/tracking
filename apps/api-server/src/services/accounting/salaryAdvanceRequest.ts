/**
 * B259, xin ứng lương trên app. The employee asks from the phone with an id made once there; an ask records no money and never
 * reaches payroll. It waits in the accountant's Cần làm until the accountant confirms the advance the usual way (confirmBatch with
 * the ask's requestId: the ask becomes DONE in the same transaction) or presses Không duyệt (REFUSED, the employee is told in the app).
 *
 * The limit is the owner's number, per person per month, kept per organisation in SystemSetting. The code has no rule of its own:
 * while nothing is saved the phone cannot ask (ADVANCE_LIMIT_NOT_SET). Left = the limit − this month's advances − every waiting ask.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, amount as parseAmount, isAccountingOwner, uuid } from "./rules";
import type { Actor } from "./workflow";
import { stableId, vnd } from "./salaryAdvanceHook";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Person = { id: string; organizationId: string };

export const REQUEST_LIMIT_KEY = "salaryAdvance.requestLimit";
const notSet = () => new AccountingError("Công ty chưa đặt hạn mức xin ứng trên app. Báo kế toán giúp bạn.", 409, { code: "ADVANCE_LIMIT_NOT_SET" });

/** The owner's limit per person per month, or null while the owner has not set one. */
export async function requestLimit(db: Pick<DB, "$queryRaw">, org: string): Promise<bigint | null> {
  const rows = await db.$queryRaw<{ v: string | null }[]>`SELECT "value" #>> '{}' AS v FROM "SystemSetting" WHERE "organizationId"=${org} AND "key"=${REQUEST_LIMIT_KEY}`;
  const v = rows[0]?.v;
  return v && /^[1-9]\d{0,11}$/.test(v) ? BigInt(v) : null;
}

/** Owner only. Plain digits or digits grouped by dots ("2.000.000"); anything else (a sign, decimals, text) is refused. */
export async function setRequestLimit(tx: DB, actor: Actor, input: any) {
  if (!isAccountingOwner(actor.role)) throw new AccountingError("Chỉ chủ công ty đặt hạn mức xin ứng.", 403, { code: "OWNER_ONLY" });
  const typed = String(input?.amount ?? "").trim();
  const raw = /^(\d{1,3}(\.\d{3})+|\d+)$/.test(typed) ? typed.replace(/\D/g, "").replace(/^0+(?=\d)/, "") : "";
  if (!/^[1-9]\d{0,11}$/.test(raw)) throw new AccountingError("Nhập hạn mức là số tiền lớn hơn 0, ví dụ 2.000.000.", 400);
  const before = await requestLimit(tx, actor.organizationId);
  await tx.$executeRaw`INSERT INTO "SystemSetting" ("id","organizationId","key","value","updatedAt") VALUES (${randomUUID()},${actor.organizationId},${REQUEST_LIMIT_KEY},to_jsonb(${raw}::text),NOW())
    ON CONFLICT ("organizationId","key") DO UPDATE SET "value"=EXCLUDED."value","updatedAt"=NOW()`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'SALARY_ADVANCE_REQUEST_LIMIT','SystemSetting',${REQUEST_LIMIT_KEY},${JSON.stringify({ role: actor.role, result: "SUCCESS", before: before?.toString() ?? null, after: raw })})`;
  return raw;
}

/** What the person may still ask: the limit − their advances dated this month (Vietnam time) − their asks still waiting, never below 0. */
async function left(db: Pick<DB, "$queryRaw">, who: Person, limit: bigint) {
  const rows = await db.$queryRaw<{ used: string }[]>`SELECT (
      COALESCE((SELECT SUM("amount") FROM "SalaryAdvance" WHERE "organizationId"=${who.organizationId} AND "userId"=${who.id}
        AND "advanceDate">=date_trunc('month',NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND "advanceDate"<(date_trunc('month',NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')+INTERVAL '1 month')::date),0)
      + COALESCE((SELECT SUM("amount") FROM "SalaryAdvanceRequest" WHERE "organizationId"=${who.organizationId} AND "userId"=${who.id} AND "status"='WAITING'),0))::text AS used`;
  const rest = limit - BigInt(rows[0].used);
  return rest > BigInt(0) ? rest : BigInt(0);
}

/** GET /salary-advances/mine/limit: what the signed-in employee may still ask this month. */
export async function myLimit(db: Pick<DB, "$queryRaw">, who: Person) {
  const limit = await requestLimit(db, who.organizationId);
  if (limit === null) throw notSet();
  return left(db, who, limit);
}

/**
 * POST /salary-advances/mine/requests: the signed-in employee's own ask (the person comes from the sign-in, never from the body).
 * One person's sends are taken one at a time (lock per person, released at commit): a double tap or sends at the same moment
 * cannot pass the limit together, and the same id sent again answers the first ask.
 */
export async function ask(tx: DB, who: Person, input: any) {
  const id = uuid(input?.id);
  const value = parseAmount(String(input?.amount ?? ""));
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"salary-advance-request:" + who.organizationId + ":" + who.id}))) l`;
  const kept = async () => {
    const rows = await tx.$queryRaw<any[]>`SELECT "organizationId","userId","amount"::text AS amount FROM "SalaryAdvanceRequest" WHERE "id"=${id}`;
    if (!rows.length) return null;
    // an id that is not this person's: say so without telling anything about it
    if (rows[0].organizationId !== who.organizationId || rows[0].userId !== who.id)
      throw new AccountingError("Mã yêu cầu này đã được dùng. Đóng rồi mở lại Ứng lương.", 409, { code: "REQUEST_ID_TAKEN" });
    return { id, amount: rows[0].amount as string, created: false };
  };
  const first = await kept();
  if (first) return first;
  const limit = await requestLimit(tx, who.organizationId);
  if (limit === null) throw notSet();
  const rest = await left(tx, who, limit);
  if (value > rest) throw new AccountingError("Số này vượt hạn mức còn lại tháng này. Chọn số nhỏ hơn.", 422, { code: "OVER_ADVANCE_LIMIT", max: rest.toString() });
  const n = await tx.$executeRaw`INSERT INTO "SalaryAdvanceRequest" ("id","organizationId","userId","amount") VALUES (${id},${who.organizationId},${who.id},${value}) ON CONFLICT ("id") DO NOTHING`;
  // another person sent the same id at the same moment (they hold their own lock): kept() answers it as taken
  if (!n) return (await kept())!;
  return { id, amount: value.toString(), created: true };
}

/** The organisation's waiting asks, oldest first (Kế toán › Ứng và lương, and Cần làm with `take` 5). */
export function waiting(db: Pick<DB, "$queryRaw">, org: string, take = 200) {
  return db.$queryRaw<any[]>`SELECT r."id",r."userId",r."amount"::text AS amount,r."createdAt",COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "employeeName",u."employeeCode",COUNT(*) OVER()::int AS "groupTotal"
    FROM "SalaryAdvanceRequest" r JOIN "User" u ON u."id"=r."userId" AND u."organizationId"=r."organizationId"
    WHERE r."organizationId"=${org} AND r."status"='WAITING' ORDER BY r."createdAt" ASC,r."id" LIMIT ${take}`;
}

/**
 * confirmBatch, before it writes the advance for an ask: locks the ask, so when two accountants press Ghi ứng at the same moment
 * the second waits, then finds it handled (409). Only a waiting ask of this employee in this organisation can be used.
 */
export async function takeRequest(tx: DB, org: string, requestId: string, userId: string) {
  const rows = await tx.$queryRaw<any[]>`SELECT "userId","status" FROM "SalaryAdvanceRequest" WHERE "id"=${requestId} AND "organizationId"=${org} FOR UPDATE`;
  if (!rows.length || rows[0].userId !== userId) throw new AccountingError("Không tìm thấy yêu cầu xin ứng này của nhân viên. Tải lại trang.", 404);
  if (rows[0].status !== "WAITING") throw new AccountingError("Yêu cầu xin ứng này đã được xử lý. Tải lại trang để xem.", 409, { code: "REQUEST_HANDLED" });
}
export async function markDone(tx: DB, actor: Actor, requestId: string, advanceId: string) {
  await tx.$executeRaw`UPDATE "SalaryAdvanceRequest" SET "status"='DONE',"decidedAt"=NOW(),"decidedBy"=${actor.id},"advanceId"=${advanceId}
    WHERE "id"=${requestId} AND "organizationId"=${actor.organizationId} AND "status"='WAITING'`;
}

/** Không duyệt: the ask is closed and the employee is told in the app (their amount only). Pressing again changes nothing. */
export async function refuse(tx: DB, actor: Actor, requestId: string) {
  const r = (await tx.$queryRaw<any[]>`SELECT "userId","amount"::text AS amount,"status" FROM "SalaryAdvanceRequest" WHERE "id"=${requestId} AND "organizationId"=${actor.organizationId} FOR UPDATE`)[0];
  if (!r) throw new AccountingError("Không tìm thấy yêu cầu xin ứng này.", 404);
  if (r.status === "REFUSED") return { id: requestId, already: true };
  if (r.status !== "WAITING") throw new AccountingError("Yêu cầu này đã được ghi ứng, không bấm Không duyệt được nữa.", 409, { code: "REQUEST_HANDLED" });
  await tx.$executeRaw`UPDATE "SalaryAdvanceRequest" SET "status"='REFUSED',"decidedAt"=NOW(),"decidedBy"=${actor.id} WHERE "id"=${requestId} AND "organizationId"=${actor.organizationId} AND "status"='WAITING'`;
  await tx.$executeRaw`INSERT INTO "Notification" ("id","organizationId","userId","type","title","body","isRead","timestamp","resourceType","resourceId")
    VALUES (${stableId("salary-advance-request", requestId, "REFUSED")},${actor.organizationId},${r.userId},'SALARY_ADVANCE','Ứng lương',${`Kế toán chưa duyệt khoản xin ứng ${vnd(r.amount)} của bạn. Hỏi kế toán nếu cần.`},FALSE,NOW(),'SalaryAdvanceRequest',${requestId})
    ON CONFLICT ("id") DO NOTHING`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'SALARY_ADVANCE_REQUEST_REFUSED','SalaryAdvanceRequest',${requestId},${JSON.stringify({ role: actor.role, result: "SUCCESS" })})`;
  return { id: requestId, already: false };
}
