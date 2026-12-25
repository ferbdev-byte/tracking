import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, isAccountingOwner, text, uuid } from "./rules";
import { requireKeeperOrOwner } from "./keeper";
import { history, type Actor } from "./workflow";
import { resolveParty } from "./parties";
import { requirePrivateAccess } from "./privacy";
import { likelyCashTransfer, transferFromLine } from "./cash";
import { attachPaired } from "./receiptMatch";
import { requireScrap } from "./features";

/**
 * M2: the accountant turns ONE verified bank line into ONE income/expense record, in ONE database transaction, with no separate approver
 * (ordinary entries only: payroll is never created here). Nothing is created automatically: a person chose the label and pressed the button.
 *
 * Protection against duplicates (any one of these is enough, all of them are in place):
 *  - the bank line is locked FOR UPDATE and must have no movement yet (a second click, or a second person, waits and then sees it taken);
 *  - AccountingBankTransaction.movementId is UNIQUE (one line, one movement) and AccountingEntry.createdFromBankTxId is UNIQUE (one line, one record);
 *  - the request id is the entry id: sending the same request again returns the same record instead of creating another.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

/** What each label becomes. FUNDING and INTERNAL_TRANSFER are NOT here on purpose: they are neither income nor expense.
 *  An INTERNAL_TRANSFER line between two company bank accounts is still recorded, as one transfer pair (cash.transferFromLine). */
export const POSTABLE: Record<string, { kind: "INCOME" | "EXPENSE" | "ADVANCE"; direction: "IN" | "OUT"; defaultCategory: string | null; label: string }> = {
  REVENUE: { kind: "INCOME", direction: "IN", defaultCategory: null, label: "doanh thu" },
  EXPENSE: { kind: "EXPENSE", direction: "OUT", defaultCategory: null, label: "chi phí" },
  PURCHASE: { kind: "EXPENSE", direction: "OUT", defaultCategory: "Mua hàng", label: "mua hàng" },
  ADVANCE: { kind: "ADVANCE", direction: "OUT", defaultCategory: "Tạm ứng", label: "tạm ứng" },
};
const hash = (parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
/** Only lines that are real and proven may create a record: provider lines verified by the provider's API, or lines a person typed from a statement. */
const POSTABLE_LINE = Prisma.sql`"visibility"='SHARED' AND "isSandbox"=FALSE AND "scope"='REAL' AND "verification" IN ('VERIFIED','MANUAL')`;

export async function createEntryFromLine(tx: DB, actor: Actor, lineId: string, input: any): Promise<{ entryId: string | null; movementId: string; replay: boolean; transferId?: string }> {
  const entryId = uuid(input?.id);
  const lines = await tx.$queryRaw<any[]>(Prisma.sql`SELECT * FROM "AccountingBankTransaction" WHERE "id"=${uuid(lineId)} AND "organizationId"=${actor.organizationId} AND ${POSTABLE_LINE} FOR UPDATE`);
  if (!lines.length) throw new AccountingError("Không tìm thấy giao dịch, hoặc giao dịch chưa được xác minh / đang giữ kín / là dữ liệu thử nghiệm nên chưa thể ghi sổ.", 404);
  const line = lines[0];
  // Người giữ tài khoản (07/11/2026): outside the SUPER_ADMIN, only the keeper records from the lines of the account they keep
  // (checked before anything else, so nobody else learns anything about the line from the answer).
  await requireKeeperOrOwner(tx, actor, line.accountId);
  // Chuyển giữa hai tài khoản ngân hàng của công ty (B164): the person named the other account, so the line is recorded as one transfer pair.
  if (line.classification === "INTERNAL_TRANSFER" && input?.transferAccountId) {
    const done = await transferFromLine(tx, actor, line, input);
    return { entryId: null, movementId: done.bankMovementId, replay: done.replay, transferId: done.id };
  }
  // Retry of the same request: the record already exists for this line and this request id
  if (line.movementId) {
    const same = await tx.$queryRaw<any[]>`SELECT e."id" FROM "AccountingEntry" e JOIN "AccountingMovement" m ON m."entryId"=e."id" AND m."organizationId"=e."organizationId" WHERE m."id"=${line.movementId} AND e."id"=${entryId} AND e."createdFromBankTxId"=${line.id}`;
    if (same.length) return { entryId, movementId: line.movementId, replay: true };
    throw new AccountingError("Giao dịch này đã được đối soát với một hồ sơ thu/chi (có thể do người khác vừa làm). Tải lại để xem, không ghi thêm.", 409, { code: "ALREADY_RECONCILED" });
  }
  if (line.classification === "PURCHASE") requireScrap(actor.role); // B242: an old "Mua hàng" line is relabelled "Chi" first
  const plan = POSTABLE[line.classification];
  if (!plan) {
    const why = line.classification === "UNCLASSIFIED" ? "Phân loại giao dịch trước (doanh thu, chi phí, mua hàng hoặc tạm ứng)."
      : line.classification === "FUNDING" ? "Tiền nạp không phải thu/chi: ghi nhận ở phần tiền nạp, không tạo hồ sơ thu/chi."
      : line.classification === "ADVANCE_RETURN" ? "Tiền hoàn ứng không phải doanh thu: hãy khớp với khoản hoàn ứng đã ghi (Quyết toán → Đã nhận hoàn tiền), không tạo khoản thu mới."
      : line.classification === "PERSONAL" ? "Khoản riêng của chủ tài khoản không tạo hồ sơ công ty."
      : "Chuyển nội bộ không phải thu/chi: không tạo hồ sơ thu/chi. Nếu là tiền chuyển giữa hai tài khoản ngân hàng của công ty, chọn tài khoản bên kia để ghi một lần chuyển.";
    throw new AccountingError(`Loại hiện tại của giao dịch không tạo hồ sơ thu/chi. ${why}`, 409, { code: "NOT_POSTABLE" });
  }
  if (plan.direction !== line.direction) throw new AccountingError("Loại giao dịch không khớp chiều tiền. Phân loại lại rồi thử lại.", 409);
  if (!line.accountId) throw new AccountingError("Giao dịch chưa gắn với tài khoản trong danh mục nên chưa thể ghi sổ.", 409, { code: "ACCOUNT_REQUIRED" });
  // Cash moving between the bank and the cash box is an internal transfer: cash received is not income a second time when
  // it is handed in, and cash withdrawn is not an expense (the expense is recorded when the cash is spent).
  const moved = await likelyCashTransfer(tx, actor.organizationId, line);
  // Only the amount, account and dates point to the cash transfer: a customer can pay exactly the same round sum. The keeper
  // may say so, with a reason that stays in the record's history.
  const notTransfer = moved && input?.notCashTransfer === true ? text(input?.notCashTransferReason, 300) : "";
  if (moved && !notTransfer) {
    const when = String(moved.date).split("-").reverse().join("/");
    // The other half is on a bank account too: same codes (the screens' "ghi lý do" path still applies), words for a bank transfer.
    if (moved.otherAccountId) throw plan.direction === "IN"
      ? new AccountingError(`Khoản tiền vào này trùng số tiền với lần chuyển từ tài khoản khác của công ty ngày ${when} chưa khớp: đó là tiền chuyển nội bộ, không phải doanh thu. Chọn “Chuyển giữa tài khoản” để khớp, không ghi doanh thu lần nữa.`, 409, { code: "DEPOSIT_LIKELY", depositId: moved.depositId })
      : new AccountingError(`Khoản tiền ra này trùng số tiền với lần chuyển sang tài khoản khác của công ty ngày ${when} chưa khớp: đó là tiền chuyển nội bộ, không phải chi phí. Chọn “Chuyển giữa tài khoản” để khớp.`, 409, { code: "WITHDRAWAL_LIKELY", depositId: moved.depositId });
    throw plan.direction === "IN"
      ? new AccountingError(`Khoản tiền vào này trùng số tiền với lần nộp tiền mặt ngày ${when} chưa khớp: đó là tiền mặt nộp vào, không phải doanh thu. Chọn “Nộp tiền mặt” để khớp, không ghi doanh thu lần nữa.`, 409, { code: "DEPOSIT_LIKELY", depositId: moved.depositId })
      : new AccountingError(`Khoản tiền ra này trùng số tiền với lần rút tiền mặt ngày ${when} chưa khớp: đó là tiền rút về quỹ tiền mặt, không phải chi phí. Chọn “Rút tiền mặt” để khớp; khoản chi ghi khi tiêu tiền mặt.`, 409, { code: "WITHDRAWAL_LIKELY", depositId: moved.depositId });
  }
  const account = (await tx.$queryRaw<any[]>`SELECT "name","bookTreatment","isActive" FROM "AccountingAccount" WHERE "id"=${line.accountId} AND "organizationId"=${actor.organizationId}`)[0];
  // A person's own account never becomes company income/expense by default: the SUPER_ADMIN decides how each account counts.
  if (!account || account.bookTreatment !== "COMPANY")
    throw new AccountingError(`Tài khoản “${account?.name ?? "?"}” chưa được SUPER_ADMIN xác định là tính vào sổ công ty nên không ghi thu/chi từ tài khoản này.`, 409, { code: "BOOK_TREATMENT_REQUIRED" });

  const who = await resolveParty(tx, actor, input, plan.kind);
  const title = text(input?.title || line.description || `Giao dịch ngân hàng ${line.reference}`, 200);
  const category = text(input?.category || plan.defaultCategory || "Khác", 100);
  const workplace = text(input?.workplace || "", 200, false);
  const note = text(input?.note || "", 2000, false);
  const missing = text(input?.missingDocumentReason || "", 500, false) || (plan.kind === "EXPENSE" ? "Chưa có chứng từ khi ghi nhận từ sao kê ngân hàng." : "");
  const amount = BigInt(line.amount);
  const date = new Date(line.date).toISOString().slice(0, 10);

  const inserted = await tx.$executeRaw`INSERT INTO "AccountingEntry" ("id","organizationId","createdBy","kind","title","party","partyId","category","workplace","amount","date","status","note","missingDocumentReason","approvedBy","approvedAt","createdFromBankTxId","postedDirectly","version")
    VALUES (${entryId},${actor.organizationId},${actor.id},${plan.kind},${title},${who.party},${who.partyId},${category},${workplace},${amount},${date}::date,'APPROVED',${note},${missing},${actor.id},NOW(),${line.id},TRUE,2) ON CONFLICT DO NOTHING`;
  if (!inserted) throw new AccountingError("Mã yêu cầu đã được dùng cho một hồ sơ khác. Tải lại và thử lại.", 409, { code: "REQUEST_ID_USED" });
  await history(tx, actor, entryId, "CREATE", { kind: plan.kind, title, party: who.party, partyId: who.partyId, category, amount: String(amount), date, source: "BANK_LINE", bankTransactionId: line.id });
  await history(tx, actor, entryId, "POST_DIRECT", { from: "DRAFT", to: "APPROVED", reason: "Ghi nhận trực tiếp từ giao dịch ngân hàng đã xác minh (không cần người duyệt riêng)", ...(isAccountingOwner(actor.role) ? { byOwner: true } : {}) });
  if (notTransfer) await history(tx, actor, entryId, "NOT_CASH_TRANSFER", { transferId: moved.depositId, transferDate: moved.date, reason: notTransfer });

  // The movement. A reference is unique per organisation and method; the same bank reference on two accounts is possible, so disambiguate by account.
  let reference = line.reference as string;
  const taken = async (r: string) => (await tx.$queryRaw<any[]>`SELECT 1 FROM "AccountingMovement" WHERE "organizationId"=${actor.organizationId} AND "method"='BANK' AND "reference"=${r}`).length > 0;
  if (await taken(reference)) reference = `${line.reference}~${String(line.accountId).slice(0, 8)}`;
  if (await taken(reference)) throw new AccountingError("Mã tham chiếu của giao dịch đã được dùng cho một khoản chi khác. Đối soát thủ công với khoản đó.", 409, { code: "REFERENCE_TAKEN" });
  const movementId = randomUUID();
  await tx.$executeRaw`INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","requestHash","accountId")
    VALUES (${movementId},${entryId},${actor.organizationId},${actor.id},'PAYMENT',${plan.direction},${amount},'BANK',${reference},${date}::date,${"Từ giao dịch ngân hàng " + line.reference},${hash(["BANKPOST", actor.organizationId, line.id, entryId])},${line.accountId})`;
  await history(tx, actor, entryId, "PAYMENT", { id: movementId, amount: String(amount), date, method: "BANK", reference, accountId: line.accountId, source: "BANK_LINE" });
  await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "movementId"=${movementId},"matchedBy"=${actor.id},"matchedAt"=NOW() WHERE "id"=${line.id} AND "organizationId"=${actor.organizationId}`;
  await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${actor.organizationId},${line.id},${actor.id},'CREATE_ENTRY',${JSON.stringify({ entryId, movementId, kind: plan.kind, classification: line.classification })}::jsonb)`;
  await history(tx, actor, entryId, "BANK_MATCH", { transactionId: line.id, reference: line.reference, note: "Tạo từ chính giao dịch này" });
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BANK_CREATE_ENTRY','AccountingEntry',${entryId},${JSON.stringify({ role: actor.role, result: "SUCCESS", bankTransactionId: line.id, kind: plan.kind, amount: String(amount) })})`;
  // Chụp hóa đơn (B116 GĐ1): receipt photos paired with this line on the phone become the new record's documents
  await attachPaired(tx as Prisma.TransactionClient, actor, line.id, entryId);
  return { entryId, movementId, replay: false };
}

const dayMs = 86400000;
/** Existing records that could be the same money, with the REASON for each suggestion. Nothing is matched automatically. */
export async function candidatesFor(db: DB, org: string, lineId: string, role?: string | null) {
  const line = (await db.$queryRaw<any[]>(Prisma.sql`SELECT "id","direction","amount","date","reference","description","accountId","movementId","classification",(SELECT a."holderType" FROM "AccountingAccount" a WHERE a."id"="AccountingBankTransaction"."accountId") AS "holderType" FROM "AccountingBankTransaction" WHERE "id"=${uuid(lineId)} AND "organizationId"=${org} AND ${POSTABLE_LINE}`))[0];
  if (!line) throw new AccountingError("Không tìm thấy giao dịch hoặc giao dịch chưa được xác minh / đang giữ kín.", 404);
  requirePrivateAccess(role, { holderType: line.holderType, classification: line.classification }, AccountingError);
  if (line.movementId) return { line: { id: line.id }, reconciled: true, candidates: [] as any[] };
  // Đợt 1: a personal line is never matched to company records; a refund line only to recorded refunds; other labels never to refunds.
  if (line.classification === "PERSONAL") return { line: { id: line.id }, reconciled: false, candidates: [] as any[], personal: true };
  const kindRule = line.classification === "ADVANCE_RETURN" ? Prisma.sql`m."kind"='ADVANCE_RETURN'`
    : line.classification === "UNCLASSIFIED" ? Prisma.sql`TRUE` : Prisma.sql`m."kind"<>'ADVANCE_RETURN'`;
  const rows = await db.$queryRaw<any[]>`SELECT m."id",m."entryId",m."amount"::text AS amount,m."direction",m."reference",m."date",m."accountId",e."title",e."party",e."kind",m."kind" AS "movementKind"
    FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
    WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND ${kindRule} AND e."status"='APPROVED' AND m."direction"=${line.direction} AND m."amount"=${line.amount}
      AND (m."accountId" IS NULL OR m."accountId"=${line.accountId}) AND m."date" BETWEEN (${new Date(line.date).toISOString().slice(0, 10)}::date-10) AND (${new Date(line.date).toISOString().slice(0, 10)}::date+10)
      AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" rev WHERE rev."originalMovementId"=m."id")
      AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
    ORDER BY m."date" DESC LIMIT 10`;
  const norm = (s: string) => String(s ?? "").toLowerCase();
  return {
    line: { id: line.id },
    reconciled: false,
    candidates: rows.map((m) => {
      const reasons = ["SAME_AMOUNT", "SAME_DIRECTION"];
      const gap = Math.abs(new Date(m.date).getTime() - new Date(line.date).getTime()) / dayMs;
      if (gap <= 3) reasons.push("CLOSE_IN_TIME");
      if (m.accountId && m.accountId === line.accountId) reasons.push("SAME_ACCOUNT");
      if (line.reference && m.reference && (norm(m.reference).includes(norm(line.reference)) || norm(line.reference).includes(norm(m.reference)))) reasons.push("SAME_BANK_REFERENCE");
      return { ...m, reasons, daysApart: Math.round(gap) };
    }),
  };
}
