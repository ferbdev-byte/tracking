/**
 * B259, đề nghị ứng lương trên app (the owner's rules, 27/12 16:05). The employee types the amount (whole VND above 0) and an
 * optional note, with an id made once on the phone; a request records no money and never reaches payroll. No limit and no preset
 * amounts: people also see the accountant in person, the app only carries the ask. One request waits per person at a time; to
 * change the amount the employee cancels it first. The accountant or the owner presses Duyệt (the usual advance via confirmBatch:
 * an expense in the books waiting for the transfer, the employee told, then "Đã chuyển khoản" as before) or Từ chối with a reason
 * the employee sees. The system never moves money.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, amount as parseAmount, text, uuid } from "./rules";
import type { Actor } from "./workflow";
import { stableId, vnd } from "./salaryAdvanceHook";
import { confirmBatch } from "./salaryAdvance";

type DB = Prisma.TransactionClient;
type Person = { id: string; organizationId: string };

const audit = (tx: DB, org: string, by: string, action: string, id: string, meta: Record<string, unknown>) =>
  tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${org},${by},${action},'SalaryAdvanceRequest',${id},${JSON.stringify({ result: "SUCCESS", ...meta })})`;

/**
 * POST /salary-advances/mine/requests: the signed-in employee's own request (the person comes from the sign-in, never from the
 * body). One person's sends are taken one at a time (lock per person, released at commit): the same id sent again (a double tap,
 * a resend after a lost answer) answers the first request, and a second request while one waits is refused with the waiting one.
 */
export async function ask(tx: DB, who: Person, input: any) {
  const id = uuid(input?.id);
  const value = parseAmount(String(input?.amount ?? ""));
  const note = text(input?.note ?? "", 500, false);
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"salary-advance-request:" + who.organizationId + ":" + who.id}))) l`;
  const kept = async () => {
    const rows = await tx.$queryRaw<any[]>`SELECT "organizationId","userId","amount"::text AS amount,"status" FROM "SalaryAdvanceRequest" WHERE "id"=${id}`;
    if (!rows.length) return null;
    // an id that is not this person's: say so without telling anything about it
    if (rows[0].organizationId !== who.organizationId || rows[0].userId !== who.id)
      throw new AccountingError("Mã đề nghị này đã được dùng. Đóng rồi mở lại Ứng lương.", 409, { code: "REQUEST_ID_TAKEN" });
    return { id, amount: rows[0].amount as string, status: rows[0].status as string, created: false };
  };
  const first = await kept();
  if (first) return first;
  const open = await tx.$queryRaw<any[]>`SELECT "id","amount"::text AS amount FROM "SalaryAdvanceRequest" WHERE "organizationId"=${who.organizationId} AND "userId"=${who.id} AND "status"='WAITING'`;
  if (open.length)
    throw new AccountingError(`Bạn đang có đề nghị ứng ${vnd(open[0].amount)} chờ duyệt. Muốn đổi số tiền thì hủy đề nghị đó trước.`, 409, { code: "REQUEST_WAITING", waiting: { id: open[0].id, amount: open[0].amount } });
  const n = await tx.$executeRaw`INSERT INTO "SalaryAdvanceRequest" ("id","organizationId","userId","amount","note") VALUES (${id},${who.organizationId},${who.id},${value},${note || null}) ON CONFLICT ("id") DO NOTHING`;
  // another person sent the same id at the same moment (they hold their own lock): kept() answers it as taken
  if (!n) return (await kept())!;
  return { id, amount: value.toString(), status: "WAITING", created: true };
}

/** GET /salary-advances/mine/requests: the signed-in employee's own requests, newest first, and where an approved one is now. */
export function mine(db: Pick<DB, "$queryRaw">, who: Person) {
  return db.$queryRaw<any[]>`SELECT r."id",r."amount"::text AS amount,COALESCE(r."note",'') AS note,r."status",r."createdAt",r."decidedAt",r."refuseReason",sa."status" AS "advanceState"
    FROM "SalaryAdvanceRequest" r LEFT JOIN "SalaryAdvance" sa ON sa."id"=r."advanceId" AND sa."organizationId"=r."organizationId"
    WHERE r."organizationId"=${who.organizationId} AND r."userId"=${who.id} ORDER BY r."createdAt" DESC,r."id" LIMIT 20`;
}

/** The employee takes back their own request while it still waits. Pressing again answers the first; a decided one stays. */
export async function cancel(tx: DB, who: Person, requestId: unknown) {
  const id = uuid(requestId);
  const r = (await tx.$queryRaw<any[]>`SELECT "status" FROM "SalaryAdvanceRequest" WHERE "id"=${id} AND "organizationId"=${who.organizationId} AND "userId"=${who.id} FOR UPDATE`)[0];
  if (!r) throw new AccountingError("Không tìm thấy đề nghị này.", 404);
  if (r.status === "CANCELLED") return { id, status: "CANCELLED", already: true };
  if (r.status !== "WAITING") throw new AccountingError("Kế toán đã xử lý đề nghị này, không hủy được nữa.", 409, { code: "REQUEST_HANDLED", status: r.status });
  await tx.$executeRaw`UPDATE "SalaryAdvanceRequest" SET "status"='CANCELLED',"decidedAt"=NOW(),"decidedBy"=${who.id} WHERE "id"=${id} AND "status"='WAITING'`;
  await audit(tx, who.organizationId, who.id, "SALARY_ADVANCE_REQUEST_CANCELLED", id, {});
  return { id, status: "CANCELLED", already: false };
}

/** The organisation's waiting requests, oldest first (Kế toán › Ứng lương, and Cần làm with `take` 5). */
export function waiting(db: Pick<DB, "$queryRaw">, org: string, take = 200) {
  return db.$queryRaw<any[]>`SELECT r."id",r."userId",r."amount"::text AS amount,COALESCE(r."note",'') AS note,r."createdAt",COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "employeeName",u."employeeCode",COUNT(*) OVER()::int AS "groupTotal"
    FROM "SalaryAdvanceRequest" r JOIN "User" u ON u."id"=r."userId" AND u."organizationId"=r."organizationId"
    WHERE r."organizationId"=${org} AND r."status"='WAITING' ORDER BY r."createdAt" ASC,r."id" LIMIT ${take}`;
}

/** A request of this organisation, locked until commit: two presses (or two accountants) are answered one after the other. */
async function take(tx: DB, org: string, id: string) {
  const r = (await tx.$queryRaw<any[]>`SELECT "userId","amount"::text AS amount,COALESCE("note",'') AS note,"status","advanceId" FROM "SalaryAdvanceRequest" WHERE "id"=${id} AND "organizationId"=${org} FOR UPDATE`)[0];
  if (!r) throw new AccountingError("Không tìm thấy đề nghị ứng này. Tải lại trang.", 404);
  return r;
}
const handled = (status: string) =>
  new AccountingError(status === "CANCELLED" ? "Nhân viên đã hủy đề nghị này." : status === "APPROVED" ? "Đề nghị này đã được duyệt." : "Đề nghị này đã bị từ chối.", 409, { code: "REQUEST_HANDLED", status });

/**
 * Duyệt: the usual advance for the request's employee and amount (confirmBatch, one batch per request: an expense in the books,
 * waiting for the transfer, the employee told in the app) and the request APPROVED, in one transaction. Pressing again answers
 * the first advance.
 */
export async function approve(tx: DB, actor: Actor, requestId: unknown) {
  const id = uuid(requestId);
  const r = await take(tx, actor.organizationId, id);
  if (r.status === "APPROVED") return { id, advanceId: r.advanceId as string, notified: [] as string[], already: true };
  if (r.status !== "WAITING") throw handled(r.status);
  const note = `Đề nghị ứng trên app${r.note ? `: ${r.note}` : ""}`.slice(0, 500);
  const batch = await confirmBatch(tx, actor, { batchId: stableId("salary-advance-request", actor.organizationId, id), items: [{ userId: r.userId, amount: r.amount, note }] });
  const advanceId = batch.created[0] ?? batch.existing[0];
  await tx.$executeRaw`UPDATE "SalaryAdvanceRequest" SET "status"='APPROVED',"decidedAt"=NOW(),"decidedBy"=${actor.id},"advanceId"=${advanceId} WHERE "id"=${id} AND "organizationId"=${actor.organizationId} AND "status"='WAITING'`;
  await audit(tx, actor.organizationId, actor.id, "SALARY_ADVANCE_REQUEST_APPROVED", id, { role: actor.role, advanceId });
  return { id, advanceId, notified: batch.notified, already: false };
}

/** Từ chối with the reason (required); the employee sees it in the app and is told once. Pressing again changes nothing. */
export async function refuse(tx: DB, actor: Actor, requestId: unknown, input: any) {
  const id = uuid(requestId);
  const reason = text(input?.reason ?? "", 500, false);
  if (!reason) throw new AccountingError("Nhập lý do từ chối để nhân viên biết.", 400, { code: "REASON_REQUIRED" });
  const r = await take(tx, actor.organizationId, id);
  if (r.status === "REFUSED") return { id, already: true, told: null };
  if (r.status !== "WAITING") throw handled(r.status);
  await tx.$executeRaw`UPDATE "SalaryAdvanceRequest" SET "status"='REFUSED',"refuseReason"=${reason},"decidedAt"=NOW(),"decidedBy"=${actor.id} WHERE "id"=${id} AND "organizationId"=${actor.organizationId} AND "status"='WAITING'`;
  const told = { userId: r.userId as string, title: "Ứng lương", body: `Kế toán không duyệt đề nghị ứng ${vnd(r.amount)} của bạn. Lý do: ${reason}` };
  await tx.$executeRaw`INSERT INTO "Notification" ("id","organizationId","userId","type","title","body","isRead","timestamp","resourceType","resourceId")
    VALUES (${stableId("salary-advance-request", id, "REFUSED")},${actor.organizationId},${told.userId},'SALARY_ADVANCE',${told.title},${told.body},FALSE,NOW(),'SalaryAdvanceRequest',${id})
    ON CONFLICT ("id") DO NOTHING`;
  await audit(tx, actor.organizationId, actor.id, "SALARY_ADVANCE_REQUEST_REFUSED", id, { role: actor.role });
  return { id, already: false, told };
}
