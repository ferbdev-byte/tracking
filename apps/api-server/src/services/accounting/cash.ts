import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, actualDate, amount, text, uuid } from "./rules";
import { bankAccountFor, create, entry, LOCK_ONLY, pay, transition, type Actor } from "./workflow";
import { requireKeeperOrOwner } from "./keeper";
import { matchMovement } from "./bank";
import * as accounts from "./accounts";

/**
 * Tiền mặt (owner 09/11/2026: "trả tiền mặt thì sao? kiểu gì cũng phải đi nộp tiền lại tài khoản").
 *
 *  - Tiền mặt theo sổ = every cash receipt minus every cash payment recorded (reversals included, they carry the opposite
 *    direction). It is what the books say the cash box should hold; the person who holds the cash counts it against this.
 *  - Nộp tiền mặt vào tài khoản (DEPOSIT) and Rút tiền mặt từ tài khoản (WITHDRAWAL) are each ONE internal transfer, recorded
 *    as its two halves in ONE transaction — a TRANSFER_OUT and a TRANSFER_IN, one in cash and one on the company bank account —
 *    carrying the transfer id in transferGroupId. Neither half is income or expense, so the money is never counted twice. When
 *    the bank line arrives (ACB balance movement) it matches the bank half — automatically ("ghép chắc chắn") or with one press.
 *
 * Writes only through the existing workflow functions (create → POST → pay); ids are derived from the client's transfer id,
 * and each transfer is serialised by an advisory lock, so a second press, a retry or two devices at once give one transfer.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export type CashTransferKind = "DEPOSIT" | "WITHDRAWAL";
const PLAN: Record<CashTransferKind, { outVia: "CASH" | "BANK"; inVia: "CASH" | "BANK"; outTitle: string; inTitle: string; category: string; reason: string }> = {
  DEPOSIT: { outVia: "CASH", inVia: "BANK", outTitle: "Nộp tiền mặt vào tài khoản", inTitle: "Tiền mặt nộp vào tài khoản", category: "Nộp tiền mặt",
    reason: "Nộp tiền mặt vào tài khoản công ty: chuyển nội bộ, không phải thu chi. Giấy nộp tiền (nếu có) đính kèm sau." },
  WITHDRAWAL: { outVia: "BANK", inVia: "CASH", outTitle: "Rút tiền từ tài khoản về tiền mặt", inTitle: "Tiền mặt rút từ tài khoản", category: "Rút tiền mặt",
    reason: "Rút tiền từ tài khoản công ty về tiền mặt: chuyển nội bộ, không phải thu chi. Phiếu rút tiền (nếu có) đính kèm sau." },
};
const kindOf = (value: unknown): CashTransferKind => {
  if (value === undefined || value === null || value === "DEPOSIT") return "DEPOSIT";
  if (value === "WITHDRAWAL") return "WITHDRAWAL";
  throw new AccountingError("Chọn nộp tiền mặt vào tài khoản hoặc rút tiền mặt từ tài khoản.", 400, { code: "CASH_TRANSFER_KIND" });
};

const derived = (org: string, id: string, part: string) => {
  const h = createHash("sha256").update(`deposit:${org}:${id}:${part}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const vnToday = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
/** A transfer with a cash half is a deposit or a withdrawal; a transfer between two bank accounts (transferFromLine) has none. `e` is the entry. */
const CASH_HALF = Prisma.sql`EXISTS (SELECT 1 FROM "AccountingEntry" ce JOIN "AccountingMovement" cm ON cm."entryId"=ce."id" AND cm."organizationId"=ce."organizationId"
  WHERE ce."organizationId"=e."organizationId" AND ce."transferGroupId"=e."transferGroupId" AND cm."method"='CASH')`;
/** The bank account of the other half of the transfer the entry `e` belongs to: NULL when that half is cash, or `e` is no transfer pair. */
const OTHER_ACCOUNT = Prisma.sql`(SELECT om."accountId" FROM "AccountingEntry" oe JOIN "AccountingMovement" om ON om."entryId"=oe."id" AND om."organizationId"=oe."organizationId" AND om."kind"='PAYMENT' AND om."method"='BANK'
  WHERE oe."organizationId"=e."organizationId" AND oe."transferGroupId"=e."transferGroupId" AND oe."id"<>e."id" LIMIT 1)`;

/**
 * Tiền mặt đầu kỳ (owner 09/11/2026): what the cash box held when it was counted at the start of day D, kept as the opening
 * balance of the company cash fund (an active COMPANY "CASH" account, Thiết lập › Tài khoản & quỹ). Never guessed: with no
 * opening, cash on hand is every cash movement recorded; two funds opened on different days are not added up (said instead).
 */
async function cashOpening(db: DB, org: string) {
  const funds = await db.$queryRaw<any[]>`
    SELECT "id","openingBalance"::text AS amount,"openingDate"::text AS date,"version" FROM "AccountingAccount"
    WHERE "organizationId"=${org} AND "type"='CASH' AND "isActive"=TRUE AND "bookTreatment"='COMPANY' ORDER BY "name","id"`;
  const declared = funds.filter((f) => f.amount !== null && f.date !== null);
  const days = [...new Set(declared.map((f) => f.date as string))];
  if (days.length > 1)
    return { funds, opening: null, problem: "Có nhiều quỹ tiền mặt công ty với ngày đầu kỳ khác nhau: khai cùng một ngày ở Thiết lập › Tài khoản & quỹ." };
  if (!declared.length) return { funds, opening: null, problem: null };
  return { funds, opening: { amount: declared.reduce((n, f) => n + BigInt(f.amount), BigInt(0)).toString(), date: days[0] }, problem: null };
}

export async function cashOnHand(db: DB, org: string) {
  const today = vnToday();
  // B255: the day's totals and the last deposit do not depend on the opening, so they are read alongside it (one round trip to
  // the database instead of three; inside a transaction Prisma still runs them one after another on its connection).
  const [{ opening, problem }, rows, last] = await Promise.all([
    cashOpening(db, org),
    db.$queryRaw<any[]>`
    SELECT COALESCE(SUM(m."amount") FILTER (WHERE m."direction"='IN' AND m."date"=${today}::date),0)::text AS "inToday",
      COALESCE(SUM(m."amount") FILTER (WHERE m."direction"='OUT' AND m."date"=${today}::date),0)::text AS "outToday",
      COUNT(*)::int AS movements
    FROM "AccountingMovement" m WHERE m."organizationId"=${org} AND m."method"='CASH'`,
    db.$queryRaw<any[]>`
    SELECT e."date"::text AS date, e."amount"::text AS amount, e."transferGroupId" AS id
    FROM "AccountingEntry" e
    WHERE e."organizationId"=${org} AND e."kind"='TRANSFER_IN' AND e."transferGroupId" IS NOT NULL AND ${CASH_HALF}
      AND EXISTS (SELECT 1 FROM "AccountingMovement" m WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."method"='BANK')
    ORDER BY e."date" DESC, e."createdAt" DESC LIMIT 1`,
  ]);
  // From D on only: what was paid or received before D is already in the counted amount.
  const from = opening?.date ?? null;
  const counted = await db.$queryRaw<any[]>`
    SELECT COALESCE(SUM(CASE WHEN m."direction"='IN' THEN m."amount" ELSE -m."amount" END),0)::text AS moved,
      MIN(m."date")::text AS "firstMove", COUNT(*)::int AS n
    FROM "AccountingMovement" m WHERE m."organizationId"=${org} AND m."method"='CASH' AND (${from}::date IS NULL OR m."date">=${from}::date)`;
  const balance = (BigInt(opening?.amount ?? "0") + BigInt(counted[0].moved)).toString();
  const base = {
    balance, inToday: rows[0].inToday, outToday: rows[0].outToday, movements: rows[0].movements,
    since: opening?.date ?? counted[0].firstMove ?? null,
    opening, openingProblem: problem,
    // cash movements dated before D: left out of the figure (the count at D already holds them)
    beforeOpening: rows[0].movements - counted[0].n,
  };
  return { ...base, lastDeposit: last[0] ?? null };
}

const FUND_NAME = "Quỹ tiền mặt công ty";
/**
 * "Khai tiền mặt đầu kỳ" (SUPER_ADMIN, like every opening balance — owner decision 06/11/2026): the cash counted at the start of
 * day D. Written through the account catalogue's own create/update (validation, version, AuditLog before/after): the company
 * cash fund is created when there is none. The same figure and day again change nothing; two presses at once wait for each other.
 */
export async function setOpening(tx: DB, actor: Actor, input: any) {
  if (actor.role !== "SUPER_ADMIN")
    throw new AccountingError("Chỉ SUPER_ADMIN được khai tiền mặt đầu kỳ.", 403, { code: "OPENING_OWNER_ONLY" });
  const raw = typeof input?.amount === "string" ? input.amount.trim() : "";
  if (!/^\d{1,12}$/.test(raw))
    throw new AccountingError("Nhập số tiền mặt đếm được (đồng, không âm).", 400, { code: "OPENING_AMOUNT" });
  const value = BigInt(raw).toString();
  const day = actualDate(input?.date);
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"cash-opening:" + actor.organizationId}))) l`;
  const { funds } = await cashOpening(tx, actor.organizationId);
  if (funds.length > 1)
    throw new AccountingError("Công ty có nhiều quỹ tiền mặt: khai số đầu kỳ cho từng quỹ ở Thiết lập › Tài khoản & quỹ.", 409, { code: "CASH_FUNDS_MANY" });
  if (!funds.length)
    await accounts.create(tx, actor, { name: FUND_NAME, type: "CASH", holderType: "COMPANY", bookTreatment: "COMPANY", openingBalance: value, openingDate: day });
  else if (funds[0].amount !== value || funds[0].date !== day)
    await accounts.update(tx, actor, funds[0].id, { openingBalance: value, openingDate: day, version: funds[0].version });
  return cashOnHand(tx, actor.organizationId);
}

/** The deposits and withdrawals recorded, newest first, with whether the bank has shown the money yet. */
export async function deposits(db: DB, org: string) {
  return db.$queryRaw<any[]>`
    SELECT e."transferGroupId" AS id, CASE WHEN e."kind"='TRANSFER_IN' THEN 'DEPOSIT' ELSE 'WITHDRAWAL' END AS kind,
      e."date"::text AS date, e."amount"::text AS amount, a."name" AS "accountName", m."reference",
      EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id" AND b."organizationId"=m."organizationId") AS "seenOnBank"
    FROM "AccountingEntry" e
    JOIN "AccountingMovement" m ON m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT' AND m."method"='BANK'
    LEFT JOIN "AccountingAccount" a ON a."id"=m."accountId" AND a."organizationId"=m."organizationId"
    WHERE e."organizationId"=${org} AND e."transferGroupId" IS NOT NULL AND ${CASH_HALF}
    ORDER BY e."date" DESC, e."createdAt" DESC LIMIT 30`;
}

/**
 * An unmatched cash transfer whose bank half is this bank line (same direction, amount and account, ±3 days): money in = a
 * deposit, money out = a withdrawal. Such a line is that transfer — never income, never expense.
 * `otherAccountId` is set when the other half is on a bank account too (a transfer between two bank accounts), null for cash.
 */
export async function likelyCashTransfer(db: DB, org: string, line: { amount: unknown; accountId: string | null; date: unknown; direction: string }) {
  if (!line.accountId) return null;
  const day = new Date(line.date as any).toISOString().slice(0, 10);
  const kind = line.direction === "IN" ? "TRANSFER_IN" : "TRANSFER_OUT";
  const rows = await db.$queryRaw<any[]>`
    SELECT m."id" AS "movementId", e."transferGroupId" AS "depositId", e."date"::text AS date, ${OTHER_ACCOUNT} AS "otherAccountId"
    FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"='PAYMENT' AND m."direction"=${line.direction} AND m."amount"=${BigInt(String(line.amount))}
      AND m."accountId"=${line.accountId} AND e."kind"=${kind} AND e."transferGroupId" IS NOT NULL AND e."status"='APPROVED'
      AND m."date" BETWEEN ${day}::date-3 AND ${day}::date+3
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id")
      AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
    ORDER BY ABS(m."date"-${day}::date), m."date" DESC LIMIT 1`;
  return rows[0] ?? null;
}

async function existing(tx: DB, org: string, id: string) {
  return tx.$queryRaw<any[]>`
    SELECT e."id", e."kind", e."amount"::text AS amount, e."date"::text AS date, m."id" AS "movementId", m."accountId", m."method"
    FROM "AccountingEntry" e LEFT JOIN "AccountingMovement" m ON m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT'
    WHERE e."organizationId"=${org} AND e."transferGroupId"=${id} ORDER BY e."kind"`;
}

async function half(tx: DB, actor: Actor, p: { id: string; movementId: string; groupId: string; kind: "TRANSFER_OUT" | "TRANSFER_IN"; title: string; category: string; reason: string; value: bigint; day: string; via: "CASH" | "BANK"; accountId?: string | null; reference: string; note: string }) {
  await create(tx, actor, {
    id: p.id, kind: p.kind, title: p.title, noParty: true, category: p.category, amount: String(p.value), date: p.day, note: p.note,
    missingDocumentReason: p.kind === "TRANSFER_OUT" ? p.reason : "",
  });
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "transferGroupId"=${p.groupId} WHERE "id"=${p.id} AND "organizationId"=${actor.organizationId}`;
  await transition(tx, actor, p.id, { action: "POST", version: (await entry(tx, actor, p.id, LOCK_ONLY)).version });
  await pay(tx, actor, p.id, {
    id: p.movementId, amount: String(p.value), date: p.day, method: p.via, reference: p.reference, note: p.note,
    version: (await entry(tx, actor, p.id, LOCK_ONLY)).version, ...(p.via === "BANK" && p.accountId ? { accountId: p.accountId } : {}),
  });
}

/**
 * Record one cash transfer. `input`: { id (made once by the client), kind: DEPOSIT | WITHDRAWAL (default DEPOSIT), amount, date,
 * accountId?, reference?, note? }. Returns the transfer and the cash on hand after it (it may go below zero when earlier cash
 * receipts were never recorded; the screen says so before the person presses).
 */
export async function deposit(tx: DB, actor: Actor, input: any, fromLine?: { amount: bigint; date: string; accountId: string; kind: CashTransferKind }) {
  const id = uuid(input?.id);
  const kind = fromLine ? fromLine.kind : kindOf(input?.kind);
  const plan = PLAN[kind];
  const value = fromLine ? fromLine.amount : amount(input?.amount);
  const day = fromLine ? fromLine.date : actualDate(input?.date);
  const note = text(input?.note || "", 500, false);
  const bankRef = fromLine ? "" : text(input?.reference || "", 80, false);
  const accountId = fromLine ? fromLine.accountId : input?.accountId ? uuid(input.accountId) : null;
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"cash-deposit:" + actor.organizationId + ":" + id}))) l`;
  const found = await existing(tx, actor.organizationId, id);
  if (found.length) {
    const bank = found.find((r) => r.method === "BANK");
    const sameKind = bank && (bank.kind === "TRANSFER_IN") === (kind === "DEPOSIT");
    const same = found.length === 2 && found.some((r) => r.method === "CASH") && sameKind && found.every((r) => r.amount === value.toString() && r.date === day) && (!accountId || bank?.accountId === accountId);
    if (!same) throw new AccountingError("Mã lần chuyển này đã dùng cho một lần nộp hoặc rút khác. Tải lại để xem.", 409, { code: "REQUEST_ID_USED" });
    return { id, kind, replay: true, bankMovementId: bank!.movementId, ...(await cashOnHand(tx, actor.organizationId)) };
  }
  // The same money recorded twice under two ids — by hand and from the bank line, by two people, or by hand with the wrong
  // account or date — is the double count that matters here. A transfer of the same direction and amount within ±7 days, on
  // any account, stops the press until the person says why this is another one. The amount lock makes two such presses at
  // the same moment wait for each other, so the second one sees the first.
  // the bank account first (company books, active; the only one when none is chosen), so a wrong account is said before anything else
  const bankAccount = await bankAccountFor(tx, actor, "BANK", { accountId });
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"cash-transfer-amount:" + actor.organizationId + ":" + kind + ":" + value.toString()}))) l`;
  const bankHalf = kind === "DEPOSIT" ? "TRANSFER_IN" : "TRANSFER_OUT";
  const similar = await tx.$queryRaw<any[]>`
    SELECT e."transferGroupId" AS id, e."date"::text AS date, a."name" AS "accountName"
    FROM "AccountingEntry" e
    JOIN "AccountingMovement" m ON m."entryId"=e."id" AND m."organizationId"=e."organizationId" AND m."kind"='PAYMENT' AND m."method"='BANK'
    LEFT JOIN "AccountingAccount" a ON a."id"=m."accountId" AND a."organizationId"=m."organizationId"
    WHERE e."organizationId"=${actor.organizationId} AND e."transferGroupId" IS NOT NULL AND e."transferGroupId"<>${id} AND e."kind"=${bankHalf}
      AND e."amount"=${value} AND e."date" BETWEEN ${day}::date-7 AND ${day}::date+7 AND ${CASH_HALF}
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId")
    ORDER BY ABS(e."date"-${day}::date) LIMIT 3`;
  let duplicateNote = "";
  if (similar.length) {
    const what = kind === "DEPOSIT" ? "nộp" : "rút";
    const list = similar.map((s) => `ngày ${String(s.date).split("-").reverse().join("/")}${s.accountName ? ` (${s.accountName})` : ""}`).join(", ");
    if (input?.confirmDuplicate !== true)
      throw new AccountingError(`Đã có lần ${what} ${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} đ ${list}. Nếu đó chính là lần này thì không ghi nữa${fromLine ? " (nhờ SUPER_ADMIN ghép dòng với lần đó nếu khác tài khoản)" : ""}. Nếu đây là một lần ${what} khác, ghi lý do rồi bấm lại.`, 409, { code: "POSSIBLE_DUPLICATE", similar });
    const why = text(input?.duplicateReason, 300);
    duplicateNote = `Vẫn ghi dù đã có lần ${what} cùng số tiền ${list}: ${why}`;
  }
  const ref = `${kind === "DEPOSIT" ? "NOP" : "RUT"}-${id}`;
  const bankMovementId = derived(actor.organizationId, id, kind === "DEPOSIT" ? "in-move" : "out-move");
  const common = { groupId: id, category: plan.category, reason: plan.reason, value, day, note: [note, duplicateNote].filter(Boolean).join(" · ").slice(0, 1000), accountId: bankAccount };
  await half(tx, actor, { ...common, id: derived(actor.organizationId, id, "out"), movementId: derived(actor.organizationId, id, "out-move"), kind: "TRANSFER_OUT", title: plan.outTitle, via: plan.outVia, reference: plan.outVia === "BANK" && bankRef ? bankRef : ref });
  await half(tx, actor, { ...common, id: derived(actor.organizationId, id, "in"), movementId: derived(actor.organizationId, id, "in-move"), kind: "TRANSFER_IN", title: plan.inTitle, via: plan.inVia, reference: plan.inVia === "BANK" && bankRef ? bankRef : ref });
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${derived(actor.organizationId, id, "audit")},${actor.organizationId},${actor.id},${kind === "DEPOSIT" ? "ACCOUNTING_CASH_DEPOSIT" : "ACCOUNTING_CASH_WITHDRAWAL"},'AccountingEntry',${derived(actor.organizationId, id, "in")},${JSON.stringify({ role: actor.role, result: "SUCCESS", transferId: id, amount: value.toString(), date: day, fromBankLine: !!fromLine, ...(duplicateNote ? { similar: similar.map((s) => s.id), duplicateNote } : {}) })})`;
  return { id, kind, replay: false, bankMovementId, ...(await cashOnHand(tx, actor.organizationId)) };
}

/**
 * Biến động ACB → "Nộp tiền mặt" (money in) or "Rút tiền mặt" (money out): the line IS cash moving between the bank and the cash
 * box. If that transfer was already recorded (unmatched, same amount, same account, ±3 days) the line is matched to it;
 * otherwise the transfer is recorded from the line and matched. Either way the line is an internal transfer, never income or
 * expense. `input.id` is the transfer id (made once by the client).
 */
export async function depositFromLine(tx: DB, actor: Actor, lineId: string, input: any) {
  const rows = await tx.$queryRaw<any[]>`SELECT "id","accountId","direction","amount","date","reference","movementId" FROM "AccountingBankTransaction"
    WHERE "id"=${uuid(lineId)} AND "organizationId"=${actor.organizationId} AND "visibility"='SHARED' AND "isSandbox"=FALSE AND "scope"='REAL' AND "verification" IN ('VERIFIED','MANUAL') FOR UPDATE`;
  const line = rows[0];
  if (!line) throw new AccountingError("Không tìm thấy giao dịch, hoặc giao dịch chưa được xác minh hay là dữ liệu thử nghiệm.", 404);
  await requireKeeperOrOwner(tx, actor, line.accountId);
  const kind: CashTransferKind = line.direction === "IN" ? "DEPOSIT" : "WITHDRAWAL";
  if (input?.expect && input.expect !== kind)
    throw new AccountingError(kind === "DEPOSIT" ? "Tiền vào tài khoản là nộp tiền mặt, không phải rút." : "Tiền ra khỏi tài khoản là rút tiền mặt, không phải nộp.", 409, { code: "CASH_TRANSFER_DIRECTION" });
  if (!line.accountId) throw new AccountingError("Giao dịch chưa gắn với tài khoản trong danh mục.", 409, { code: "ACCOUNT_REQUIRED" });
  const id = uuid(input?.id);
  if (line.movementId) {
    const mine = await tx.$queryRaw<any[]>`SELECT e."transferGroupId" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."id"=${line.movementId} AND m."organizationId"=${actor.organizationId}`;
    if (mine[0]?.transferGroupId) return { id: mine[0].transferGroupId, kind, replay: true, ...(await cashOnHand(tx, actor.organizationId)) };
    throw new AccountingError("Giao dịch này đã được đối soát với một hồ sơ khác. Tải lại để xem.", 409, { code: "ALREADY_RECONCILED" });
  }
  const day = new Date(line.date).toISOString().slice(0, 10);
  const words = kind === "DEPOSIT" ? "Tiền mặt nộp vào tài khoản" : "Rút tiền mặt từ tài khoản";
  const earlier = await likelyCashTransfer(tx, actor.organizationId, line);
  if (earlier?.otherAccountId)
    throw new AccountingError("Khoản này trùng số tiền với một lần chuyển giữa hai tài khoản ngân hàng của công ty chưa khớp. Chọn “Chuyển giữa tài khoản” để khớp, không ghi nộp hay rút tiền mặt.", 409, { code: "BANK_TRANSFER_LIKELY", transferId: earlier.depositId });
  if (earlier) {
    await matchMovement(tx, actor, line.id, { movementId: earlier.movementId, confirm: true, note: `${words}: khớp với lần đã ghi ngày ${earlier.date.split("-").reverse().join("/")}.` });
    return { id: earlier.depositId, kind, replay: false, matchedExisting: true, ...(await cashOnHand(tx, actor.organizationId)) };
  }
  const recorded = await deposit(tx, actor, { id, note: input?.note, confirmDuplicate: input?.confirmDuplicate, duplicateReason: input?.duplicateReason }, { amount: BigInt(line.amount), date: day, accountId: line.accountId, kind });
  await matchMovement(tx, actor, line.id, { movementId: recorded.bankMovementId, confirm: true, note: `${words}: ghi từ chính giao dịch này.` });
  return { ...recorded, matchedExisting: false };
}

/**
 * Dòng sao kê "chuyển nội bộ" giữa hai tài khoản ngân hàng của công ty (B164): ONE transfer, recorded as its two halves in ONE
 * transaction — a TRANSFER_OUT on the account the money left and a TRANSFER_IN on the account it reached — and the line is
 * matched to its own half. Neither half is income or expense. The other account is chosen by the person (`input.transferAccountId`),
 * never guessed. When the line of the other account arrives, it finds the half waiting for it and is matched: nothing is recorded again.
 *
 * `line` is the bank line already locked FOR UPDATE and checked for the keeper (bankPosting.createEntryFromLine). `input.id` is the
 * transfer id, made once by the client. The two lines of one transfer confirmed at the same moment wait for each other on the
 * advisory lock, so the second one sees the first one's record.
 */
export async function transferFromLine(tx: DB, actor: Actor, line: any, input: any) {
  const id = uuid(input?.id);
  const org = actor.organizationId;
  if (line.movementId) {
    // a second press is answered with what exists only when it names the same transfer: this line, the same other account
    const mine = await tx.$queryRaw<any[]>`SELECT e."transferGroupId", ${OTHER_ACCOUNT} AS "otherAccountId" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."id"=${line.movementId} AND m."organizationId"=${org}`;
    if (mine[0]?.transferGroupId && mine[0].otherAccountId === uuid(input?.transferAccountId)) return { id: mine[0].transferGroupId as string, bankMovementId: line.movementId as string, replay: true, matchedExisting: false };
    throw new AccountingError("Giao dịch này đã được đối soát với một hồ sơ khác. Tải lại để xem.", 409, { code: "ALREADY_RECONCILED" });
  }
  if (!line.accountId) throw new AccountingError("Giao dịch chưa gắn với tài khoản trong danh mục.", 409, { code: "ACCOUNT_REQUIRED" });
  // both ends are active bank accounts counted in the company books, of this organisation
  const own = (await bankAccountFor(tx, actor, "BANK", { accountId: line.accountId })) as string;
  const other = (await bankAccountFor(tx, actor, "BANK", { accountId: input?.transferAccountId })) as string;
  if (other === own) throw new AccountingError("Chọn tài khoản bên kia, khác với tài khoản của giao dịch này.", 400, { code: "TRANSFER_SAME_ACCOUNT" });
  const [from, to] = line.direction === "OUT" ? [own, other] : [other, own];
  const value = BigInt(line.amount);
  const day = new Date(line.date).toISOString().slice(0, 10);
  // by amount only, not by the chosen accounts: a wrong choice on one of the two lines still waits and then sees the other's record
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"bank-transfer-amount:" + org + ":" + value.toString()}))) l`;
  const earlier = await likelyCashTransfer(tx, org, line);
  if (earlier && earlier.otherAccountId !== other)
    throw new AccountingError(earlier.otherAccountId
      ? "Khoản này trùng số tiền với một lần chuyển chưa khớp giữa tài khoản này và một tài khoản khác với tài khoản vừa chọn. Chọn lại tài khoản bên kia."
      : "Khoản này trùng số tiền với một lần nộp hoặc rút tiền mặt chưa khớp. Chọn “Nộp tiền mặt” hoặc “Rút tiền mặt” để khớp.", 409, { code: "OTHER_TRANSFER_LIKELY", transferId: earlier.depositId });
  if (earlier) {
    await matchMovement(tx, actor, line.id, { movementId: earlier.movementId, confirm: true, note: `Chuyển giữa hai tài khoản: khớp với lần đã ghi ngày ${earlier.date.split("-").reverse().join("/")}.` });
    return { id: earlier.depositId as string, bankMovementId: earlier.movementId as string, replay: false, matchedExisting: true };
  }
  if ((await existing(tx, org, id)).length) throw new AccountingError("Mã lần chuyển này đã dùng cho một lần chuyển khác. Tải lại để xem.", 409, { code: "REQUEST_ID_USED" });
  // The same money under two transfers is the double count that matters here (as in deposit()), within ±7 days:
  //  - a half still waiting for its line on this account, further away than the ±3 days above (the two lines dated days apart);
  //  - a transfer already recorded on the other account that does not involve this one (the other account chosen wrongly on the
  //    first line, a transfer typed by hand, a cash deposit).
  // Such a press stops until the person says why this is another transfer. A complete transfer between the same two accounts
  // (each half matched to its own line) is another day's transfer and does not stop anything.
  const [ownKind, otherKind] = line.direction === "OUT" ? ["TRANSFER_OUT", "TRANSFER_IN"] : ["TRANSFER_IN", "TRANSFER_OUT"];
  const similar = await tx.$queryRaw<any[]>`
    SELECT e."id", m."date"::text AS date, a."name" AS "accountName"
    FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    LEFT JOIN "AccountingAccount" a ON a."id"=m."accountId" AND a."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"='PAYMENT' AND m."amount"=${value} AND e."status"='APPROVED'
      AND m."date" BETWEEN ${day}::date-7 AND ${day}::date+7
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId")
      AND ((m."accountId"=${own} AND e."kind"=${ownKind} AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id" AND b."organizationId"=m."organizationId"))
        OR (m."accountId"=${other} AND e."kind"=${otherKind} AND ${OTHER_ACCOUNT} IS DISTINCT FROM ${own}))
    ORDER BY ABS(m."date"-${day}::date) LIMIT 3`;
  let duplicateNote = "";
  if (similar.length) {
    const list = similar.map((s) => `ngày ${String(s.date).split("-").reverse().join("/")}${s.accountName ? ` (${s.accountName})` : ""}`).join(", ");
    if (input?.confirmDuplicate !== true)
      throw new AccountingError(`Đã có lần chuyển ${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} đ ${list} ghi trong sổ. Nếu đó chính là lần này thì không ghi nữa (nhờ SUPER_ADMIN ghép dòng với lần đó). Nếu đây là một lần chuyển khác, ghi lý do rồi bấm lại.`, 409, { code: "POSSIBLE_DUPLICATE", similar });
    duplicateNote = `Vẫn ghi dù đã có lần chuyển cùng số tiền ${list}: ${text(input?.duplicateReason, 300)}`;
  }
  const names = await tx.$queryRaw<any[]>`SELECT "id","name" FROM "AccountingAccount" WHERE "organizationId"=${org} AND "id" IN (${from},${to})`;
  const name = (accountId: string) => String(names.find((a) => a.id === accountId)?.name ?? "tài khoản khác").slice(0, 120);
  const common = { groupId: id, category: "Chuyển giữa tài khoản", value, day, via: "BANK" as const,
    reason: "Chuyển tiền giữa hai tài khoản ngân hàng của công ty: chuyển nội bộ, không phải thu chi. Căn cứ là dòng sao kê ngân hàng.",
    note: [`Từ giao dịch ngân hàng ${line.reference}`, text(input?.note || "", 500, false), duplicateNote].filter(Boolean).join(" · ").slice(0, 1000) };
  // a movement reference is unique per organisation and method: the two bank halves carry different ones
  await half(tx, actor, { ...common, id: derived(org, id, "out"), movementId: derived(org, id, "out-move"), kind: "TRANSFER_OUT", title: `Chuyển tiền sang ${name(to)}`, accountId: from, reference: `CK-RA-${id}` });
  await half(tx, actor, { ...common, id: derived(org, id, "in"), movementId: derived(org, id, "in-move"), kind: "TRANSFER_IN", title: `Nhận tiền từ ${name(from)}`, accountId: to, reference: `CK-VAO-${id}` });
  const bankMovementId = derived(org, id, line.direction === "OUT" ? "out-move" : "in-move");
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${derived(org, id, "audit")},${org},${actor.id},'ACCOUNTING_BANK_TRANSFER','AccountingEntry',${derived(org, id, "out")},${JSON.stringify({ role: actor.role, result: "SUCCESS", transferId: id, amount: value.toString(), date: day, fromAccountId: from, toAccountId: to, bankTransactionId: line.id, ...(duplicateNote ? { duplicateNote } : {}) })})`;
  await matchMovement(tx, actor, line.id, { movementId: bankMovementId, confirm: true, note: "Chuyển giữa hai tài khoản: ghi từ chính giao dịch này." });
  return { id, bankMovementId, replay: false, matchedExisting: false };
}
