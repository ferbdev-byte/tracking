import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, actualDate, amount, text, uuid } from "./rules";
import { create, entry, LOCK_ONLY, pay, transition, type Actor } from "./workflow";
import { requireKeeperOrOwner } from "./keeper";
import { matchMovement } from "./bank";

/**
 * Tiền mặt (owner 09/11/2026: "trả tiền mặt thì sao? kiểu gì cũng phải đi nộp tiền lại tài khoản").
 *
 *  - Tiền mặt theo sổ = every cash receipt minus every cash payment recorded (reversals included, they carry the opposite
 *    direction). It is what the books say the cash box should hold; the person who holds the cash counts it against this.
 *  - Nộp tiền mặt vào tài khoản = ONE deposit, recorded as the two halves of an internal transfer in ONE transaction: a
 *    TRANSFER_OUT paid in cash and a TRANSFER_IN received on the company bank account, both carrying the deposit id in
 *    transferGroupId. Neither is income nor expense, so the money is never counted twice. When the bank line for it arrives
 *    (ACB balance movement), it matches the bank half — automatically ("ghép chắc chắn") or with one press in Biến động ACB.
 *
 * Writes only through the existing workflow functions (create → POST → pay); ids are derived from the client's deposit id,
 * and the deposit is serialised by an advisory lock, so a second press, a retry or two devices at once give one deposit.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

const derived = (org: string, id: string, part: string) => {
  const h = createHash("sha256").update(`deposit:${org}:${id}:${part}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const vnToday = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);

export async function cashOnHand(db: DB, org: string) {
  const today = vnToday();
  const rows = await db.$queryRaw<any[]>`
    SELECT COALESCE(SUM(CASE WHEN m."direction"='IN' THEN m."amount" ELSE -m."amount" END),0)::text AS balance,
      COALESCE(SUM(m."amount") FILTER (WHERE m."direction"='IN' AND m."date"=${today}::date),0)::text AS "inToday",
      COALESCE(SUM(m."amount") FILTER (WHERE m."direction"='OUT' AND m."date"=${today}::date),0)::text AS "outToday",
      MIN(m."date")::text AS since, COUNT(*)::int AS movements
    FROM "AccountingMovement" m WHERE m."organizationId"=${org} AND m."method"='CASH'`;
  const last = await db.$queryRaw<any[]>`
    SELECT e."date"::text AS date, e."amount"::text AS amount, e."transferGroupId" AS id
    FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."kind"='TRANSFER_IN' AND e."transferGroupId" IS NOT NULL
    ORDER BY e."date" DESC, e."createdAt" DESC LIMIT 1`;
  return { ...rows[0], lastDeposit: last[0] ?? null };
}

/** The deposits recorded, newest first, with whether the bank has shown the money yet. */
export async function deposits(db: DB, org: string) {
  return db.$queryRaw<any[]>`
    SELECT e."transferGroupId" AS id, e."date"::text AS date, e."amount"::text AS amount, a."name" AS "accountName", m."reference",
      EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id" AND b."organizationId"=m."organizationId") AS "seenOnBank"
    FROM "AccountingEntry" e
    JOIN "AccountingMovement" m ON m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT' AND m."method"='BANK'
    LEFT JOIN "AccountingAccount" a ON a."id"=m."accountId" AND a."organizationId"=m."organizationId"
    WHERE e."organizationId"=${org} AND e."kind"='TRANSFER_IN' AND e."transferGroupId" IS NOT NULL
    ORDER BY e."date" DESC, e."createdAt" DESC LIMIT 30`;
}

/** An unmatched deposit (bank half) of this amount on this account within ±3 days of a bank line: the line is that deposit. */
export async function likelyDeposit(db: DB, org: string, line: { amount: unknown; accountId: string | null; date: unknown }) {
  if (!line.accountId) return null;
  const day = new Date(line.date as any).toISOString().slice(0, 10);
  const rows = await db.$queryRaw<any[]>`
    SELECT m."id" AS "movementId", e."transferGroupId" AS "depositId", e."date"::text AS date
    FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"='PAYMENT' AND m."direction"='IN' AND m."amount"=${BigInt(String(line.amount))}
      AND m."accountId"=${line.accountId} AND e."kind"='TRANSFER_IN' AND e."transferGroupId" IS NOT NULL AND e."status"='APPROVED'
      AND m."date" BETWEEN ${day}::date-3 AND ${day}::date+3
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id")
      AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
    ORDER BY ABS(m."date"-${day}::date), m."date" DESC LIMIT 1`;
  return rows[0] ?? null;
}

async function existing(tx: DB, org: string, id: string) {
  return tx.$queryRaw<any[]>`
    SELECT e."id", e."kind", e."amount"::text AS amount, e."date"::text AS date, m."id" AS "movementId", m."accountId"
    FROM "AccountingEntry" e LEFT JOIN "AccountingMovement" m ON m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT'
    WHERE e."organizationId"=${org} AND e."transferGroupId"=${id} ORDER BY e."kind"`;
}

async function half(tx: DB, actor: Actor, p: { id: string; movementId: string; groupId: string; kind: "TRANSFER_OUT" | "TRANSFER_IN"; title: string; value: bigint; day: string; via: "CASH" | "BANK"; accountId?: string | null; reference: string; note: string }) {
  await create(tx, actor, {
    id: p.id, kind: p.kind, title: p.title, noParty: true, category: "Nộp tiền mặt", amount: String(p.value), date: p.day, note: p.note,
    missingDocumentReason: p.kind === "TRANSFER_OUT" ? "Nộp tiền mặt vào tài khoản công ty: chuyển nội bộ, không phải thu chi. Giấy nộp tiền (nếu có) đính kèm sau." : "",
  });
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "transferGroupId"=${p.groupId} WHERE "id"=${p.id} AND "organizationId"=${actor.organizationId}`;
  await transition(tx, actor, p.id, { action: "POST", version: (await entry(tx, actor, p.id, LOCK_ONLY)).version });
  await pay(tx, actor, p.id, {
    id: p.movementId, amount: String(p.value), date: p.day, method: p.via, reference: p.reference, note: p.note,
    version: (await entry(tx, actor, p.id, LOCK_ONLY)).version, ...(p.accountId ? { accountId: p.accountId } : {}),
  });
}

/**
 * Record one cash deposit. `input`: { id (made once by the client), amount, date, accountId?, reference?, note? }.
 * Returns the deposit and the cash on hand after it (it may go below zero when earlier cash receipts were never recorded;
 * the screen says so before the person presses).
 */
export async function deposit(tx: DB, actor: Actor, input: any, fromLine?: { amount: bigint; date: string; accountId: string; reference: string }) {
  const id = uuid(input?.id);
  const value = fromLine ? fromLine.amount : amount(input?.amount);
  const day = fromLine ? fromLine.date : actualDate(input?.date);
  const note = text(input?.note || "", 500, false);
  const bankRef = fromLine ? fromLine.reference : text(input?.reference || "", 80, false);
  const accountId = fromLine ? fromLine.accountId : input?.accountId ? uuid(input.accountId) : null;
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"cash-deposit:" + actor.organizationId + ":" + id}))) l`;
  const found = await existing(tx, actor.organizationId, id);
  if (found.length) {
    const bank = found.find((r) => r.kind === "TRANSFER_IN");
    const same = found.length === 2 && found.every((r) => r.amount === value.toString() && r.date === day) && (!accountId || bank?.accountId === accountId);
    if (!same) throw new AccountingError("Mã lần nộp này đã dùng cho một lần nộp khác. Tải lại để xem.", 409, { code: "REQUEST_ID_USED" });
    return { id, replay: true, bankMovementId: bank!.movementId, ...(await cashOnHand(tx, actor.organizationId)) };
  }
  const outId = derived(actor.organizationId, id, "out"), inId = derived(actor.organizationId, id, "in");
  const bankMovementId = derived(actor.organizationId, id, "in-move");
  const ref = `NOP-${id}`;
  await half(tx, actor, { id: outId, movementId: derived(actor.organizationId, id, "out-move"), groupId: id, kind: "TRANSFER_OUT", title: "Nộp tiền mặt vào tài khoản", value, day, via: "CASH", reference: ref, note });
  await half(tx, actor, { id: inId, movementId: bankMovementId, groupId: id, kind: "TRANSFER_IN", title: "Tiền mặt nộp vào tài khoản", value, day, via: "BANK", accountId, reference: bankRef && !fromLine ? bankRef : ref, note });
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${derived(actor.organizationId, id, "audit")},${actor.organizationId},${actor.id},'ACCOUNTING_CASH_DEPOSIT','AccountingEntry',${inId},${JSON.stringify({ role: actor.role, result: "SUCCESS", depositId: id, amount: value.toString(), date: day, fromBankLine: !!fromLine })})`;
  return { id, replay: false, bankMovementId, ...(await cashOnHand(tx, actor.organizationId)) };
}

/**
 * Biến động ACB → "Nộp tiền mặt": the incoming line IS cash handed in. If that deposit was already recorded (unmatched, same
 * amount, same account, ±3 days) the line is matched to it; otherwise the deposit is recorded from the line and matched.
 * Either way the line becomes an internal transfer, never revenue. `input.id` is the deposit id (made once by the client).
 */
export async function depositFromLine(tx: DB, actor: Actor, lineId: string, input: any) {
  const rows = await tx.$queryRaw<any[]>`SELECT "id","accountId","direction","amount","date","reference","movementId" FROM "AccountingBankTransaction"
    WHERE "id"=${uuid(lineId)} AND "organizationId"=${actor.organizationId} AND "visibility"='SHARED' AND "isSandbox"=FALSE AND "scope"='REAL' AND "verification" IN ('VERIFIED','MANUAL') FOR UPDATE`;
  const line = rows[0];
  if (!line) throw new AccountingError("Không tìm thấy giao dịch, hoặc giao dịch chưa được xác minh hay là dữ liệu thử nghiệm.", 404);
  await requireKeeperOrOwner(tx, actor, line.accountId);
  if (line.direction !== "IN") throw new AccountingError("Chỉ tiền vào tài khoản mới là tiền mặt nộp vào.", 409, { code: "NOT_INCOMING" });
  if (!line.accountId) throw new AccountingError("Giao dịch chưa gắn với tài khoản trong danh mục.", 409, { code: "ACCOUNT_REQUIRED" });
  const id = uuid(input?.id);
  if (line.movementId) {
    const mine = await tx.$queryRaw<any[]>`SELECT e."transferGroupId" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."id"=${line.movementId} AND m."organizationId"=${actor.organizationId}`;
    if (mine[0]?.transferGroupId) return { id: mine[0].transferGroupId, replay: true, ...(await cashOnHand(tx, actor.organizationId)) };
    throw new AccountingError("Giao dịch này đã được đối soát với một hồ sơ khác. Tải lại để xem.", 409, { code: "ALREADY_RECONCILED" });
  }
  const day = new Date(line.date).toISOString().slice(0, 10);
  const earlier = await likelyDeposit(tx, actor.organizationId, line);
  if (earlier) {
    await matchMovement(tx, actor, line.id, { movementId: earlier.movementId, confirm: true, note: `Tiền mặt nộp vào tài khoản: khớp với lần nộp đã ghi ngày ${earlier.date.split("-").reverse().join("/")}.` });
    return { id: earlier.depositId, replay: false, matchedExisting: true, ...(await cashOnHand(tx, actor.organizationId)) };
  }
  const recorded = await deposit(tx, actor, { id, note: input?.note }, { amount: BigInt(line.amount), date: day, accountId: line.accountId, reference: `NOP-${id}` });
  await matchMovement(tx, actor, line.id, { movementId: recorded.bankMovementId, confirm: true, note: "Tiền mặt nộp vào tài khoản: ghi lần nộp từ chính giao dịch này." });
  return { ...recorded, matchedExisting: false };
}
