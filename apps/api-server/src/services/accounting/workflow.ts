import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import {
  AccountingError,
  amount,
  uuid,
  text,
  date,
  actualDate,
  version,
  method,
  canEdit,
  requireState,
  requireOtherActor,
  assertWithin,
  direction,
  serialize,
  ACCOUNTING_KINDS,
  isAccountingOwner,
} from "./rules";
import { SPEND_KINDS, needsOwnerApproval, spendLimit } from "./spendLimit";
import { resolveParty } from "./parties";
import { bankBalance } from "./cashbook";
import { salaryAdvancePaid, vnd } from "./salaryAdvanceHook";
import { goodsOf, parseGoods, requireGoodsTotal, saveGoods } from "./goods";
import { DEBT_KINDS, requireScrap } from "./features";
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export interface Actor {
  id: string;
  organizationId: string;
  role: string;
}
const hash = (actor: Actor, values: unknown[]) =>
  createHash("sha256")
    .update(JSON.stringify([actor.id, actor.organizationId, ...values]))
    .digest("hex");
/** Lock the row but leave the version comparison to the caller (pay/settle check idempotency first). */
export const LOCK_ONLY = Symbol("lock-only");
const vnTime = (value: unknown) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(value as any));
/** Optimistic-concurrency conflict told in plain words: who changed it, when, and that nothing was written. */
export async function staleVersion(tx: DB, actor: Actor, row: any) {
  const last = await tx.$queryRaw<
    any[]
  >`SELECT h."createdAt",u."fullName",u."username" FROM "AccountingHistory" h JOIN "User" u ON u."id"=h."actorId" WHERE h."entryId"=${row.id} AND h."organizationId"=${actor.organizationId} ORDER BY h."createdAt" DESC LIMIT 1`;
  const who = last[0] ? last[0].fullName || last[0].username : "người khác";
  const when = last[0] ? ` lúc ${vnTime(last[0].createdAt)}` : "";
  return new AccountingError(
    `Hồ sơ vừa được ${who} cập nhật${when}. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất rồi thực hiện lại nếu vẫn cần.`,
    409,
    { code: "STALE_VERSION", currentVersion: row.version },
  );
}
export async function entry(
  tx: DB,
  actor: Actor,
  id: string,
  expected?: unknown,
) {
  const rows = await tx.$queryRaw<
    any[]
  >`SELECT * FROM "AccountingEntry" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy hồ sơ.", 404);
  if (expected === LOCK_ONLY) return rows[0];
  // Sensitive edits/decisions must say which version the user was looking at; silence is not accepted.
  if (expected === undefined || expected === null)
    throw new AccountingError(
      "Thiếu số phiên bản của hồ sơ nên chưa thể ghi. Tải lại hồ sơ rồi thao tác lại.",
      400,
      { code: "VERSION_REQUIRED" },
    );
  if (rows[0].version !== version(expected))
    throw await staleVersion(tx, actor, rows[0]);
  return rows[0];
}
export async function totals(tx: DB, actor: Actor, id: string) {
  const m = await tx.$queryRaw<
    any[]
  >`SELECT COALESCE(SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END),0)::text AS paid, COALESCE(SUM(CASE WHEN m."kind"='ADVANCE_RETURN' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='ADVANCE_RETURN' THEN -m."amount" ELSE 0 END),0)::text AS returned FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."entryId"=${id} AND m."organizationId"=${actor.organizationId}`;
  const s = await tx.$queryRaw<
    any[]
  >`SELECT COALESCE(SUM("amount"),0)::text AS expensed FROM "AccountingSettlement" WHERE "entryId"=${id} AND "organizationId"=${actor.organizationId} AND "kind"='EXPENSE' AND "status"='RECORDED'`;
  return {
    paid: BigInt(m[0].paid),
    returned: BigInt(m[0].returned),
    expensed: BigInt(s[0].expensed),
  };
}
export async function history(
  tx: DB,
  actor: Actor,
  id: string,
  action: string,
  detail: unknown,
) {
  await tx.$executeRaw`INSERT INTO "AccountingHistory" ("id","entryId","organizationId","actorId","action","detail") VALUES (${randomUUID()},${id},${actor.organizationId},${actor.id},${action},${JSON.stringify(serialize(detail))}::jsonb)`;
}
async function touch(tx: DB, actor: Actor, id: string) {
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "version"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
}
async function sourceSlip(tx: DB, actor: Actor, id: string) {
  const rows = await tx.$queryRaw<
    any[]
  >`SELECT s."id",s."netSalary",u."fullName",u."username",p."name" FROM "PayrollSlip" s JOIN "User" u ON u."id"=s."userId" JOIN "PayrollPeriod" p ON p."id"=s."periodId" WHERE s."id"=${uuid(id)} AND s."organizationId"=${actor.organizationId} AND s."salaryStatus"='PUBLISHED' FOR UPDATE OF s`;
  if (!rows.length || BigInt(rows[0].netSalary) <= BigInt(0))
    throw new AccountingError(
      "Chỉ dùng phiếu lương đã phát hành, cùng tổ chức và có số thực lãnh dương.",
    );
  return rows[0];
}
function fields(input: any) {
  const kind = text(input.kind, 20);
  if (!ACCOUNTING_KINDS.includes(kind))
    throw new AccountingError("Loại nghiệp vụ không hợp lệ.", 400);
  const due = input.dueDate ? date(input.dueDate) : null;
  if (["RECEIVABLE", "PAYABLE"].includes(kind) && !due)
    throw new AccountingError("Công nợ cần ngày đến hạn.", 400);
  return {
    kind,
    title: text(input.title, 200),
    party: text(input.party, 200),
    category: text(input.category || "Khác", 100),
    workplace: text(input.workplace || "", 200, false),
    amount: amount(input.amount),
    date: date(input.date),
    dueDate: due,
    note: text(input.note || "", 2000, false),
    missingDocumentReason: text(input.missingDocumentReason || "", 500, false),
  };
}
export async function create(tx: DB, actor: Actor, input: any) {
  const id = uuid(input.id);
  let source: any = null;
  if (input.kind === "PAYROLL") {
    source = await sourceSlip(tx, actor, input.payrollSlipId);
    input = {
      ...input,
      title: `Thanh toán ${source.name}`,
      party: source.fullName || source.username,
      amount: String(source.netSalary),
      category: "Tiền lương",
    };
  } else if (input.payrollSlipId)
    throw new AccountingError(
      "Phiếu lương nguồn chỉ dùng cho nghiệp vụ lương.",
      400,
    );
  // Counterparty: a chosen partner (printed name + link), an explicit "none", or legacy free text.
  const who =
    input.kind === "PAYROLL"
      ? { party: input.party as string, partyId: null as string | null }
      : await resolveParty(tx, actor, input, String(input.kind));
  const a = fields({ ...input, party: who.party });
  // What was sold or bought (owner 09/11/2026): goods lines whose sum must be the record's amount.
  const goods = parseGoods(a.kind, input.goods);
  // B242: with the scrap trade off, no new debt (phải thu / phải trả) and no goods lines
  if (DEBT_KINDS.includes(a.kind) || goods?.length) requireScrap(actor.role);
  requireGoodsTotal(goods, a.amount);
  const count =
    await tx.$executeRaw`INSERT INTO "AccountingEntry" ("id","organizationId","createdBy","kind","title","party","partyId","category","workplace","amount","date","dueDate","note","missingDocumentReason","payrollSlipId") VALUES (${id},${actor.organizationId},${actor.id},${a.kind},${a.title},${a.party},${who.partyId},${a.category},${a.workplace},${a.amount},${a.date}::date,${a.dueDate}::date,${a.note},${a.missingDocumentReason},${source?.id || null}) ON CONFLICT DO NOTHING`;
  if (!count) {
    // Same request sent again (double click, retry after a timeout): the first one already won. Accept it
    // without writing a second record — but only when it is really the same content from the same person.
    const same = await tx.$queryRaw<
      any[]
    >`SELECT 1 FROM "AccountingEntry" WHERE "id"=${id} AND "organizationId"=${actor.organizationId} AND "createdBy"=${actor.id} AND "kind"=${a.kind} AND "title"=${a.title} AND "amount"=${a.amount} AND "date"=${a.date}::date AND "party"=${a.party}`;
    if (same.length) return id;
    throw new AccountingError(
      "Mã hồ sơ hoặc phiếu lương đã được dùng. Tải lại danh sách để kiểm tra.",
    );
  }
  if (goods?.length) await saveGoods(tx, actor.organizationId, id, goods);
  await history(tx, actor, id, "CREATE", { ...a, partyId: who.partyId, ...(goods?.length ? { goods } : {}) });
  return id;
}
export async function edit(tx: DB, actor: Actor, id: string, input: any) {
  const e = await entry(tx, actor, id, input.version);
  if (!canEdit(e, actor.id))
    throw new AccountingError(
      "Chỉ người lập được sửa bản nháp hoặc hồ sơ bị trả lại.",
      403,
    );
  if (input.kind !== e.kind || input.payrollSlipId)
    throw new AccountingError(
      "Không đổi loại nghiệp vụ hoặc phiếu nguồn sau khi lập.",
    );
  const who =
    e.kind === "PAYROLL"
      ? { party: e.party as string, partyId: null as string | null }
      : await resolveParty(tx, actor, input, e.kind);
  const a = fields(
    e.kind === "PAYROLL"
      ? { ...input, title: e.title, party: e.party, amount: String(e.amount) }
      : { ...input, party: who.party },
  );
  // Goods lines are replaced only when sent; otherwise the lines already on the record must still add up to the amount.
  const goods = parseGoods(e.kind, input.goods);
  const before = await goodsOf(tx, actor.organizationId, id);
  if (goods !== undefined && (goods.length || before.length)) requireScrap(actor.role); // B242: the old goods lines stay as they are
  requireGoodsTotal(goods ?? (before.length ? parseGoods(e.kind, before) : undefined), a.amount);
  if (goods !== undefined) await saveGoods(tx, actor.organizationId, id, goods);
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "title"=${a.title},"party"=${a.party},"partyId"=${who.partyId},"category"=${a.category},"workplace"=${a.workplace},"amount"=${a.amount},"date"=${a.date}::date,"dueDate"=${a.dueDate}::date,"note"=${a.note},"missingDocumentReason"=${a.missingDocumentReason},"status"='DRAFT',"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  await history(tx, actor, id, "EDIT", { before: before.length ? { ...e, goods: before } : e, after: { ...a, partyId: who.partyId, ...(goods !== undefined ? { goods } : {}) } });
}
/** `opts.skipSpendLimit`: only for in-process callers whose record already rests on another approval (a confirmed salary advance). */
export async function transition(tx: DB, actor: Actor, id: string, input: any, opts: { skipSpendLimit?: boolean } = {}) {
  const owner = isAccountingOwner(actor.role);
  const e = await entry(tx, actor, id, input.version);
  const action = text(input.action, 30),
    note = text(input.note || "", 1000, false);
  let next = "";
  if (action === "SUBMIT") {
    if (!canEdit(e, actor.id))
      throw new AccountingError(
        "Chỉ người lập gửi bản nháp/bản trả lại để duyệt.",
        403,
      );
    if (["EXPENSE", "PAYABLE", "TRANSFER_OUT"].includes(e.kind)) {
      const docs = await tx.$queryRaw<
        any[]
      >`SELECT COUNT(*)::int AS count FROM "AccountingDocument" WHERE "entryId"=${id} AND "organizationId"=${actor.organizationId}`;
      if (!docs[0].count && !e.missingDocumentReason)
        throw new AccountingError(
          "Bổ sung chứng từ hoặc ghi lý do chưa có trước khi gửi duyệt.",
        );
    }
    if (e.kind === "PAYROLL") {
      const s = await sourceSlip(tx, actor, e.payrollSlipId);
      if (BigInt(s.netSalary) !== BigInt(e.amount))
        throw new AccountingError(
          "Phiếu lương nguồn đã đổi. Hủy bản nháp và kiểm tra lại.",
        );
    }
    next = "SUBMITTED";
  } else if (action === "POST") {
    // Ordinary income/expense/advance/debt records are recorded by the accountant directly: no separate approver, no "waiting for approval".
    // Payroll is the one exception and keeps its independent approval.
    if (e.kind === "PAYROLL")
      throw new AccountingError("Lương luôn cần người duyệt riêng, không ghi nhận trực tiếp.", 403, { code: "PAYROLL_NEEDS_APPROVER" });
    if (!canEdit(e, actor.id))
      throw new AccountingError("Chỉ người lập ghi nhận bản nháp/bản bị trả lại.", 403);
    // B116 GĐ1: spending above the owner's limit goes through "Xin chi" (SUBMIT) unless the owner records it.
    if (!opts.skipSpendLimit && !owner && SPEND_KINDS.includes(e.kind)) {
      const limit = await spendLimit(tx, actor.organizationId);
      if (needsOwnerApproval(e.kind, e.amount, limit))
        throw new AccountingError(`Khoản chi trên ${vnd(limit)} cần chủ công ty duyệt. Bấm “Xin chi” để gửi.`, 403, { code: "NEEDS_OWNER_APPROVAL", limit: limit.toString() });
    }
    if (["EXPENSE", "PAYABLE", "TRANSFER_OUT"].includes(e.kind)) {
      const docs = await tx.$queryRaw<
        any[]
      >`SELECT COUNT(*)::int AS count FROM "AccountingDocument" WHERE "entryId"=${id} AND "organizationId"=${actor.organizationId}`;
      if (!docs[0].count && !e.missingDocumentReason)
        throw new AccountingError(
          "Bổ sung chứng từ hoặc ghi lý do chưa có trước khi ghi nhận.",
        );
    }
    next = "APPROVED";
  } else if (action === "APPROVE" || action === "REJECT") {
    requireState(e, ["SUBMITTED"]);
    requireOtherActor(e.createdBy, actor.id);
    if (!owner && SPEND_KINDS.includes(e.kind) && needsOwnerApproval(e.kind, e.amount, await spendLimit(tx, actor.organizationId)))
      throw new AccountingError("Khoản xin chi này trên mức phải duyệt: chỉ chủ công ty duyệt hoặc từ chối.", 403, { code: "OWNER_APPROVES" });
    if (action === "APPROVE" && e.kind === "PAYROLL") {
      const source = await sourceSlip(tx, actor, e.payrollSlipId);
      if (BigInt(source.netSalary) !== BigInt(e.amount))
        throw new AccountingError(
          "Phiếu lương nguồn đã đổi số tiền. Trả lại để người lập đọc lại nguồn và gửi duyệt.",
        );
    }
    if (action === "REJECT" && !note)
      throw new AccountingError("Cần lý do trả lại.", 400);
    next = action === "APPROVE" ? "APPROVED" : "REJECTED";
  } else if (action === "CANCEL") {
    if (!canEdit(e, actor.id))
      throw new AccountingError(
        "Chỉ người lập hủy bản nháp/bản bị trả lại.",
        403,
      );
    if (!note) throw new AccountingError("Cần lý do hủy.", 400);
    next = "CANCELLED";
  } else if (action === "REFRESH_PAYROLL") {
    if (e.kind !== "PAYROLL" || e.createdBy !== actor.id)
      throw new AccountingError(
        "Chỉ người lập được đọc lại phiếu lương nguồn.",
        403,
      );
    requireState(e, ["DRAFT", "REJECTED", "SUBMITTED", "APPROVED"]);
    const t = await totals(tx, actor, id);
    if (t.paid !== BigInt(0))
      throw new AccountingError(
        "Hồ sơ đã ghi tiền. Phải kiểm tra và xử lý điều chỉnh trước, không tự đổi số lương.",
      );
    if (!note)
      throw new AccountingError(
        "Cần ghi lý do đọc lại nguồn và gửi duyệt lại.",
        400,
      );
    const source = await sourceSlip(tx, actor, e.payrollSlipId);
    await tx.$executeRaw`UPDATE "AccountingEntry" SET "amount"=${source.netSalary},"party"=${source.fullName || source.username},"title"=${"Thanh toán " + source.name} WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
    await history(tx, actor, id, "PAYROLL_SOURCE_REFRESH", {
      beforeAmount: String(e.amount),
      afterAmount: String(source.netSalary),
      note,
    });
    next = "DRAFT";
  } else if (action === "RESTORE") {
    requireState(e, ["CANCELLED"]);
    if (e.createdBy !== actor.id)
      throw new AccountingError("Chỉ người lập khôi phục bản nháp.", 403);
    if (!note) throw new AccountingError("Cần lý do khôi phục.", 400);
    if (e.kind === "PAYROLL") {
      const source = await sourceSlip(tx, actor, e.payrollSlipId);
      await tx.$executeRaw`UPDATE "AccountingEntry" SET "amount"=${source.netSalary},"party"=${source.fullName || source.username},"title"=${"Thanh toán " + source.name} WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
    }
    next = "DRAFT";
  } else throw new AccountingError("Thao tác không hợp lệ.", 400);
  // POST sets postedDirectly in the same statement as approvedBy: the self-approve CHECK is evaluated per statement.
  if (action === "POST") await tx.$executeRaw`UPDATE "AccountingEntry" SET "status"=${next},"approvedBy"=${actor.id},"approvedAt"=${new Date()},"postedDirectly"=TRUE,"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  else await tx.$executeRaw`UPDATE "AccountingEntry" SET "status"=${next},"approvedBy"=${next === "APPROVED" ? actor.id : null},"approvedAt"=${next === "APPROVED" ? new Date() : null},"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  // byOwner: the SUPER_ADMIN approved or recorded it; a large bank line backed by such a record is not "chi lớn chưa duyệt".
  await history(tx, actor, id, action === "POST" ? "POST_DIRECT" : action, { from: e.status, to: next, note, ...(owner && ["POST", "APPROVE"].includes(action) ? { byOwner: true } : {}) });
}
async function duplicate(
  tx: DB,
  actor: Actor,
  table: "AccountingMovement" | "AccountingSettlement",
  id: string,
  requestHash: string,
) {
  const rows =
    table === "AccountingMovement"
      ? await tx.$queryRaw<
          any[]
        >`SELECT "requestHash" FROM "AccountingMovement" WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`
      : await tx.$queryRaw<
          any[]
        >`SELECT "requestHash" FROM "AccountingSettlement" WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  if (!rows.length) return false;
  if (rows[0].requestHash !== requestHash)
    throw new AccountingError("Mã yêu cầu đã dùng cho nội dung khác.");
  return true;
}
/**
 * Which bank account a BANK payment/receipt went through (spec 34, B2 / P0). A bank movement is NEVER recorded without one.
 * Only an active BANK account the owner declared as company books ("COMPANY") can be used:
 *  - chosen explicitly → it must be such an account of this organisation (inactive / other treatment / unknown → refused);
 *  - not chosen → the single such account is used; several → the person must choose; none → refused with how to set it up.
 * Cash (and any non-bank method) never carries an account. Nothing here writes; the caller writes after all checks pass.
 */
export async function bankAccountFor(tx: DB, actor: Actor, via: string, input: any): Promise<string | null> {
  if (via !== "BANK") return null;
  if (input.accountId) {
    const rows = await tx.$queryRaw<any[]>`SELECT "id","type","isActive","bookTreatment" FROM "AccountingAccount" WHERE "id"=${uuid(input.accountId)} AND "organizationId"=${actor.organizationId}`;
    const a = rows[0];
    if (!a || a.type !== "BANK") throw new AccountingError("Tài khoản ngân hàng không hợp lệ. Chọn lại tài khoản.", 400, { code: "ACCOUNT_INVALID" });
    if (!a.isActive) throw new AccountingError("Tài khoản này đã ngừng dùng. Chọn tài khoản khác hoặc nhờ chủ mở lại ở Thiết lập › Tài khoản.", 400, { code: "ACCOUNT_INACTIVE" });
    if (a.bookTreatment !== "COMPANY")
      throw new AccountingError("Tài khoản này không phải tài khoản kế toán của công ty nên không ghi thu/chi qua đây. Chọn tài khoản kế toán.", 400, { code: "ACCOUNT_NOT_COMPANY" });
    return a.id;
  }
  const company = await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingAccount" WHERE "organizationId"=${actor.organizationId} AND "type"='BANK' AND "isActive"=TRUE AND "bookTreatment"='COMPANY' ORDER BY "name" LIMIT 2`;
  if (company.length === 1) return company[0].id;
  if (company.length > 1) throw new AccountingError("Có nhiều tài khoản kế toán. Chọn tài khoản đã chuyển hoặc nhận tiền.", 400, { code: "ACCOUNT_REQUIRED" });
  throw new AccountingError("Chưa có tài khoản kế toán nên chưa ghi được chuyển khoản. Nhờ chủ khai báo tài khoản ở Thiết lập › Tài khoản (tính vào sổ công ty), hoặc chọn tiền mặt nếu trả bằng tiền mặt.", 400, { code: "NO_COMPANY_ACCOUNT" });
}
export async function pay(tx: DB, actor: Actor, id: string, input: any) {
  const requestId = uuid(input.id),
    value = amount(input.amount),
    paidDate = actualDate(input.date),
    via = method(input.method),
    reference = text(input.reference, 100),
    note = text(input.note || "", 1000, false),
    bankAfter = via === "BANK" ? bankBalance(input.bankBalanceAfter) : null;
  const requestHash = hash(actor, [
    "PAYMENT",
    id,
    String(value),
    paidDate,
    via,
    reference,
    note,
    ...(bankAfter === null ? [] : [String(bankAfter)]),
    ...(input.accountId ? [`account:${input.accountId}`] : []),
  ]);
  // Lock before idempotency lookup: parallel retries wait, then see the first committed request.
  const e = await entry(tx, actor, id, LOCK_ONLY);
  if (await duplicate(tx, actor, "AccountingMovement", requestId, requestHash))
    return;
  if (e.version !== version(input.version))
    throw await staleVersion(tx, actor, e);
  requireState(e, ["APPROVED"]);
  const t = await totals(tx, actor, id);
  assertWithin(value, BigInt(e.amount) - t.paid);
  const accountId = await bankAccountFor(tx, actor, via, input);
  if (e.kind === "PAYROLL") {
    const s = await sourceSlip(tx, actor, e.payrollSlipId);
    if (BigInt(s.netSalary) !== BigInt(e.amount))
      throw new AccountingError(
        "Phiếu lương đã đổi số tiền. Chưa được ghi thanh toán.",
      );
  }
  await tx.$executeRaw`INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","requestHash","bankBalanceAfter","accountId") VALUES (${requestId},${id},${actor.organizationId},${actor.id},'PAYMENT',${direction(e.kind)},${value},${via},${reference},${paidDate}::date,${note},${requestHash},${bankAfter},${accountId})`;
  await touch(tx, actor, id);
  // A salary advance becomes "đã ghi chuyển khoản" (and its employee is told) in the same transaction, whichever screen paid it.
  await salaryAdvancePaid(tx, actor, id, requestId, reference);
  await history(tx, actor, id, "PAYMENT", {
    id: requestId,
    amount: String(value),
    date: paidDate,
    method: via,
    reference,
    note,
    bankBalanceAfter: bankAfter === null ? null : String(bankAfter),
  });
}
export async function settle(tx: DB, actor: Actor, id: string, input: any) {
  const requestId = uuid(input.id),
    value = amount(input.amount),
    at = actualDate(input.date),
    note = text(input.note, 1000),
    kind = input.kind;
  if (!["EXPENSE", "CASH_RETURN"].includes(kind))
    throw new AccountingError("Chọn quyết toán chi phí hoặc hoàn tiền.", 400);
  const via = kind === "CASH_RETURN" ? method(input.method) : "",
    reference = kind === "CASH_RETURN" ? text(input.reference, 100) : "",
    bankAfter = via === "BANK" ? bankBalance(input.bankBalanceAfter) : null;
  const missing = text(input.missingDocumentReason || "", 500, false);
  const requestHash = hash(actor, [
    "SETTLE",
    id,
    kind,
    String(value),
    at,
    note,
    via,
    reference,
    missing,
    ...(bankAfter === null ? [] : [String(bankAfter)]),
    ...(input.accountId ? [`account:${input.accountId}`] : []),
  ]);
  const e = await entry(tx, actor, id, LOCK_ONLY);
  if (
    await duplicate(tx, actor, "AccountingSettlement", requestId, requestHash)
  )
    return;
  if (e.version !== version(input.version))
    throw await staleVersion(tx, actor, e);
  requireState(e, ["APPROVED"]);
  if (e.kind !== "ADVANCE")
    throw new AccountingError("Chỉ quyết toán hồ sơ tạm ứng.");
  const t = await totals(tx, actor, id);
  assertWithin(value, t.paid - t.returned - t.expensed);
  if (kind === "EXPENSE") {
    const docs = await tx.$queryRaw<
      any[]
    >`SELECT COUNT(*)::int AS count FROM "AccountingDocument" WHERE "entryId"=${id} AND "organizationId"=${actor.organizationId}`;
    if (!docs[0].count && !missing)
      throw new AccountingError(
        "Cần chứng từ chi phí hoặc lý do chưa có chứng từ.",
      );
  }
  const accountId = kind === "CASH_RETURN" ? await bankAccountFor(tx, actor, via, input) : null;
  await tx.$executeRaw`INSERT INTO "AccountingSettlement" ("id","entryId","organizationId","createdBy","kind","amount","date","note","requestHash") VALUES (${requestId},${id},${actor.organizationId},${actor.id},${kind},${value},${at}::date,${note},${requestHash})`;
  if (kind === "CASH_RETURN")
    await tx.$executeRaw`INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","settlementId","requestHash","bankBalanceAfter","accountId") VALUES (${randomUUID()},${id},${actor.organizationId},${actor.id},'ADVANCE_RETURN','IN',${value},${via},${reference},${at}::date,${note},${requestId},${requestHash},${bankAfter},${accountId})`;
  await touch(tx, actor, id);
  await history(tx, actor, id, "SETTLEMENT", {
    id: requestId,
    kind,
    amount: String(value),
    date: at,
    note,
    missingDocumentReason: missing,
    method: via,
    reference,
    bankBalanceAfter: bankAfter === null ? null : String(bankAfter),
  });
}
export async function reconcile(tx: DB, actor: Actor, id: string, input: any) {
  const e = await entry(tx, actor, id, input.version);
  requireState(e, ["APPROVED"]);
  const t = await totals(tx, actor, id);
  const balance =
    e.kind === "ADVANCE"
      ? t.paid - t.returned - t.expensed
      : BigInt(e.amount) - t.paid;
  if (String(input.balance) !== String(balance))
    throw new AccountingError("Số đối chiếu không khớp số còn lại hiện tại.");
  const note = text(input.note, 1000);
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "version"="version"+1,"reconciledVersion"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  await history(tx, actor, id, "RECONCILE", { balance: String(balance), note });
}
export async function adjustment(tx: DB, actor: Actor, id: string, input: any) {
  const e = await entry(tx, actor, id, input.version);
  requireState(e, ["APPROVED"]);
  const adjustmentId = uuid(input.id),
    targetId = uuid(input.targetId),
    reason = text(input.reason, 1000),
    targetType = input.targetType;
  if (!["MOVEMENT", "SETTLEMENT"].includes(targetType))
    throw new AccountingError("Đối tượng điều chỉnh không hợp lệ.", 400);
  const target =
    targetType === "MOVEMENT"
      ? await tx.$queryRaw<
          any[]
        >`SELECT m."id" FROM "AccountingMovement" m WHERE m."id"=${targetId} AND m."entryId"=${id} AND m."organizationId"=${actor.organizationId} AND m."kind"!='REVERSAL' AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId")`
      : await tx.$queryRaw<
          any[]
        >`SELECT "id" FROM "AccountingSettlement" WHERE "id"=${targetId} AND "entryId"=${id} AND "organizationId"=${actor.organizationId} AND "kind"='EXPENSE' AND "status"='RECORDED'`;
  if (!target.length)
    throw new AccountingError("Khoản này không khả dụng để điều chỉnh.");
  await tx.$executeRaw`INSERT INTO "AccountingAdjustment" ("id","entryId","organizationId","requestedBy","targetType","targetId","reason") VALUES (${adjustmentId},${id},${actor.organizationId},${actor.id},${targetType},${targetId},${reason})`;
  await touch(tx, actor, id);
  await history(tx, actor, id, "ADJUSTMENT_REQUEST", {
    id: adjustmentId,
    targetType,
    targetId,
    reason,
  });
}
export async function decideAdjustment(
  tx: DB,
  actor: Actor,
  id: string,
  input: any,
) {
  const e = await entry(tx, actor, id, input.version),
    adjustmentId = uuid(input.id);
  const rows = await tx.$queryRaw<
    any[]
  >`SELECT * FROM "AccountingAdjustment" WHERE "id"=${adjustmentId} AND "entryId"=${id} AND "organizationId"=${actor.organizationId} AND "status"='SUBMITTED' FOR UPDATE`;
  if (!rows.length)
    throw new AccountingError("Yêu cầu điều chỉnh đã được xử lý.");
  const a = rows[0];
  requireOtherActor(a.requestedBy, actor.id);
  const note = text(input.note, 1000),
    approved = input.decision === "APPROVE";
  if (!["APPROVE", "REJECT"].includes(input.decision))
    throw new AccountingError("Quyết định không hợp lệ.", 400);
  if (approved) {
    if (a.targetType === "MOVEMENT") {
      const target = await tx.$queryRaw<
        any[]
      >`SELECT * FROM "AccountingMovement" WHERE "id"=${a.targetId} AND "entryId"=${id} AND "organizationId"=${actor.organizationId} AND "kind"!='REVERSAL' FOR UPDATE`;
      if (!target.length)
        throw new AccountingError("Không tìm thấy dòng tiền gốc.");
      const original = target[0],
        t = await totals(tx, actor, id);
      if (
        e.kind === "ADVANCE" &&
        original.kind === "PAYMENT" &&
        t.paid - BigInt(original.amount) < t.returned + t.expensed
      )
        throw new AccountingError(
          "Phải xử lý các khoản quyết toán/hoàn ứng liên quan trước khi đảo khoản chi ứng.",
        );
      const at = actualDate(input.date),
        reversalId = randomUUID();
      await tx.$executeRaw`INSERT INTO "AccountingMovement" ("id","entryId","organizationId","createdBy","kind","direction","amount","method","reference","date","note","originalMovementId","requestHash") VALUES (${reversalId},${id},${actor.organizationId},${actor.id},'REVERSAL',${original.direction === "IN" ? "OUT" : "IN"},${original.amount},${original.method},${"DC-" + adjustmentId},${at}::date,${note},${original.id},${hash(actor, ["REVERSAL", adjustmentId])})`;
      if (original.settlementId)
        await tx.$executeRaw`UPDATE "AccountingSettlement" SET "status"='VOIDED' WHERE "id"=${original.settlementId} AND "organizationId"=${actor.organizationId}`;
    } else {
      const changed =
        await tx.$executeRaw`UPDATE "AccountingSettlement" SET "status"='VOIDED' WHERE "id"=${a.targetId} AND "entryId"=${id} AND "organizationId"=${actor.organizationId} AND "kind"='EXPENSE' AND "status"='RECORDED'`;
      if (!changed) throw new AccountingError("Khoản quyết toán đã thay đổi.");
    }
  }
  await tx.$executeRaw`UPDATE "AccountingAdjustment" SET "status"=${approved ? "APPROVED" : "REJECTED"},"decidedBy"=${actor.id},"decisionNote"=${note},"decidedAt"=NOW() WHERE "id"=${adjustmentId} AND "organizationId"=${actor.organizationId}`;
  await touch(tx, actor, id);
  await history(
    tx,
    actor,
    id,
    approved ? "ADJUSTMENT_APPROVE" : "ADJUSTMENT_REJECT",
    { id: adjustmentId, note },
  );
}
