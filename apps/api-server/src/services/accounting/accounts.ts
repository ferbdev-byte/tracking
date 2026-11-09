import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, date, text, uuid, version } from "./rules";
import { normalizeName, exactKey } from "./parties";
import type { Actor } from "./workflow";

/**
 * Catalogue of PHYSICAL money holders (a bank account or a cash fund), independent of "purpose groups"
 * (business / purchasing / payroll / operating… are labels on transactions, never accounts).
 *
 * Nothing here is assumed: ownership, who may transfer money and how an account counts in the company
 * books are all DECLARED by people and default to "unspecified". No opening balance is ever invented; it stays
 * empty until someone enters a figure and its date. This catalogue does not change any money logic.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

export const ACCOUNT_TYPES = ["BANK", "CASH"];
/** Descriptive only — never used for permissions. */
export const HOLDER_TYPES = ["UNSPECIFIED", "COMPANY", "PERSONAL"];
/** How the account takes part in the company books. UNDECIDED = statement lines may be imported but nothing is counted yet. */
export const BOOK_TREATMENTS = ["UNDECIDED", "COMPANY", "FUNDING_SOURCE", "OUTSIDE_BOOKS"];
const MAX_BALANCE = BigInt("999999999999");

const optional = (value: unknown, max: number, label: string) => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  if (typeof value !== "string" || value.trim().length > max)
    throw new AccountingError(`${label} quá dài (tối đa ${max} ký tự).`, 400);
  return value.trim();
};
const oneOf = (value: unknown, allowed: string[], label: string) => {
  if (typeof value !== "string" || !allowed.includes(value))
    throw new AccountingError(`${label} không hợp lệ.`, 400);
  return value;
};
/** Opening balance may legitimately be zero or negative (overdraft) — unlike a transaction amount. */
function balance(value: unknown): bigint | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^-?\d{1,12}$/.test(value))
    throw new AccountingError("Số dư đầu kỳ phải là số nguyên VND, có thể âm, tối đa 12 chữ số.", 400);
  const n = BigInt(value);
  if (n > MAX_BALANCE || n < -MAX_BALANCE) throw new AccountingError("Số dư đầu kỳ vượt giới hạn.", 400);
  return n;
}

const COLUMNS = `"id","name","type","bankName","accountLast4","statementKey","holderType","holderNote","bookTreatment","openingBalance"::text AS "openingBalance","companyOpeningBalance"::text AS "companyOpeningBalance","openingDate"::text AS "openingDate","isActive","keeperUserId",(SELECT k."fullName" FROM "User" k WHERE k."id"="AccountingAccount"."keeperUserId") AS "keeperName","version","updatedAt"`;
const shape = (r: any) => ({ ...r, openingBalance: r.openingBalance ?? null, companyOpeningBalance: r.companyOpeningBalance ?? null, openingDate: r.openingDate ?? null });

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'AccountingAccount',${id},${JSON.stringify({ role: actor.role, result: "SUCCESS", ...(detail as object) })})`;
}

function clean(input: any, current?: any) {
  const pick = (k: string) => (input?.[k] !== undefined ? input[k] : current?.[k]);
  const name = text(pick("name"), 100);
  if (!exactKey(name)) throw new AccountingError("Tên tài khoản cần có chữ hoặc số.", 400);
  const type = oneOf(pick("type") ?? "BANK", ACCOUNT_TYPES, "Loại tài khoản");
  const bankName = optional(pick("bankName"), 60, "Tên ngân hàng");
  const accountLast4 = optional(pick("accountLast4"), 4, "4 số cuối");
  if (accountLast4 && !/^\d{4}$/.test(accountLast4))
    throw new AccountingError("Chỉ nhập đúng 4 chữ số cuối của tài khoản, không nhập số tài khoản đầy đủ.", 400);
  if (type === "CASH" && (bankName || accountLast4))
    throw new AccountingError("Quỹ tiền mặt không có ngân hàng hay số tài khoản.", 400);
  const statementKey = optional(pick("statementKey"), 80, "Mã tài khoản trên sao kê");
  const openingBalance = balance(pick("openingBalance"));
  const openingDate = pick("openingDate") ? date(pick("openingDate")) : null;
  if ((openingBalance === null) !== (openingDate === null))
    throw new AccountingError("Số dư đầu kỳ và ngày bắt đầu theo dõi phải nhập cùng nhau, hoặc để trống cả hai.", 400);
  // Đợt 1: of the bank balance at the START of day D, how much is company money (the rest is the holder's own money).
  const companyOpeningBalance = balance(pick("companyOpeningBalance"));
  if (companyOpeningBalance !== null) {
    if (openingBalance === null) throw new AccountingError("Nhập số dư đầu ngày D theo sao kê trước, rồi mới nhập phần tiền công ty trong đó.", 400, { code: "OPENING_REQUIRED" });
    if (companyOpeningBalance < BigInt(0)) throw new AccountingError("Tiền công ty tại đầu ngày D không được âm.", 400, { code: "COMPANY_OPENING_NEGATIVE" });
    if (companyOpeningBalance > (openingBalance > BigInt(0) ? openingBalance : BigInt(0)))
      throw new AccountingError("Tiền công ty không thể lớn hơn số dư ngân hàng đầu ngày D. Kiểm tra lại theo sao kê.", 400, { code: "COMPANY_OPENING_TOO_HIGH" });
  }
  return {
    name,
    normalizedName: exactKey(name),
    searchName: normalizeName(name),
    type,
    bankName,
    accountLast4,
    statementKey,
    holderType: oneOf(pick("holderType") ?? "UNSPECIFIED", HOLDER_TYPES, "Loại chủ tài khoản"),
    holderNote: optional(pick("holderNote"), 300, "Ghi chú chủ tài khoản") ?? "",
    bookTreatment: oneOf(pick("bookTreatment") ?? "UNDECIDED", BOOK_TREATMENTS, "Cách tính vào sổ công ty"),
    openingBalance,
    companyOpeningBalance,
    openingDate,
  };
}
/** Opening balance, D and its company part decide what counts as company money: like the treatment, only the owner sets them. */
function requireAdminForOpening(actor: Actor, a: { openingBalance: bigint | null; openingDate: string | null; companyOpeningBalance: bigint | null }, before?: any) {
  const s = (v: unknown) => (v === null || v === undefined ? null : String(v));
  const changed = !before
    ? a.companyOpeningBalance !== null
    : s(a.companyOpeningBalance) !== s(before.companyOpeningBalance) || (before.companyOpeningBalance !== null && (s(a.openingBalance) !== s(before.openingBalance) || s(a.openingDate) !== s(before.openingDate)));
  if (changed && actor.role !== "SUPER_ADMIN")
    throw new AccountingError("Chỉ SUPER_ADMIN được nhập số dư đầu ngày D và phần tiền công ty trong đó.", 403, { code: "OPENING_OWNER_ONLY" });
}

function clash(found: any, why: string) {
  return new AccountingError(
    `${why} Tài khoản “${found.name}” đã có trong danh mục${found.isActive ? "" : " (đang ngừng dùng)"}.`,
    409,
    { code: "ACCOUNT_EXISTS", existing: { id: found.id, name: found.name, isActive: found.isActive } },
  );
}
async function guard(tx: DB, org: string, a: ReturnType<typeof clean>, confirmDistinct: boolean, exceptId?: string) {
  const except = exceptId ?? null;
  const byName = (
    await tx.$queryRaw<any[]>`SELECT "id","name","isActive" FROM "AccountingAccount" WHERE "organizationId"=${org} AND "normalizedName"=${a.normalizedName} AND (${except}::text IS NULL OR "id"<>${except}) LIMIT 1`
  )[0];
  if (byName) throw clash(byName, "Tên này đã được dùng.");
  if (a.statementKey) {
    const byKey = (
      await tx.$queryRaw<any[]>`SELECT "id","name","isActive" FROM "AccountingAccount" WHERE "organizationId"=${org} AND "statementKey"=${a.statementKey} AND (${except}::text IS NULL OR "id"<>${except}) LIMIT 1`
    )[0];
    if (byKey) throw clash(byKey, "Mã trên sao kê này đã gắn với một tài khoản khác.");
  }
  // Bank + last 4 digits is NOT a reliable identity (different accounts can share them), so it never blocks:
  // it only asks the person to confirm. Only a name or a statement code the user declared blocks outright.
  if (!confirmDistinct && a.bankName && a.accountLast4) {
    const near = await tx.$queryRaw<any[]>`SELECT "id","name","isActive" FROM "AccountingAccount" WHERE "organizationId"=${org} AND lower("bankName")=lower(${a.bankName}) AND "accountLast4"=${a.accountLast4} AND (${except}::text IS NULL OR "id"<>${except}) ORDER BY "name" LIMIT 5`;
    if (near.length)
      throw new AccountingError(
        `Đã có tài khoản cùng ngân hàng và 4 số cuối: ${near.map((n) => `“${n.name}”`).join(", ")}. 4 số cuối trùng chưa chắc là cùng một tài khoản. Nếu đây là tài khoản khác, hãy xác nhận để thêm.`,
        409,
        { code: "ACCOUNT_POSSIBLE_DUPLICATE", similar: near.map((n) => ({ id: n.id, name: n.name, isActive: n.isActive })) },
      );
  }
}

/** Only a SUPER_ADMIN decides how an account counts in the company books (a policy/tax matter, not daily work). */
function requireAdminForTreatment(actor: Actor, next: string, previous: string) {
  if (next !== previous && actor.role !== "SUPER_ADMIN")
    throw new AccountingError("Chỉ SUPER_ADMIN được quyết định cách tính tài khoản vào sổ công ty.", 403);
}

export async function list(db: DB, org: string, includeInactive: boolean) {
  const rows = await db.$queryRaw<any[]>(
    Prisma.sql`SELECT ${Prisma.raw(COLUMNS)} FROM "AccountingAccount" WHERE "organizationId"=${org} AND (${includeInactive} OR "isActive") ORDER BY "isActive" DESC,"name" LIMIT 200`,
  );
  return rows.map(shape);
}

export async function create(tx: DB, actor: Actor, input: any) {
  const a = clean(input);
  requireAdminForTreatment(actor, a.bookTreatment, "UNDECIDED");
  requireAdminForOpening(actor, a);
  await guard(tx, actor.organizationId, a, input?.confirmDistinct === true);
  const id = randomUUID();
  const count = await tx.$executeRaw`INSERT INTO "AccountingAccount" ("id","organizationId","name","normalizedName","type","bankName","accountLast4","statementKey","holderType","holderNote","bookTreatment","openingBalance","companyOpeningBalance","openingDate","createdBy") VALUES (${id},${actor.organizationId},${a.name},${a.normalizedName},${a.type},${a.bankName},${a.accountLast4},${a.statementKey},${a.holderType},${a.holderNote},${a.bookTreatment},${a.openingBalance},${a.companyOpeningBalance},${a.openingDate}::date,${actor.id}) ON CONFLICT DO NOTHING`;
  if (!count) await guard(tx, actor.organizationId, a, input?.confirmDistinct === true); // lost a race: report the winner
  if (!count) throw new AccountingError("Tài khoản vừa được tạo bởi người khác. Tải lại danh mục.", 409);
  await audit(tx, actor, "ACCOUNTING_ACCOUNT_CREATE", id, { after: { ...a, openingBalance: a.openingBalance?.toString() ?? null, companyOpeningBalance: a.companyOpeningBalance?.toString() ?? null } });
  return (await list(tx, actor.organizationId, true)).find((r) => r.id === id);
}

export async function update(tx: DB, actor: Actor, id: string, input: any) {
  const rows = await tx.$queryRaw<any[]>(
    Prisma.sql`SELECT ${Prisma.raw(COLUMNS)},"organizationId" FROM "AccountingAccount" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`,
  );
  if (!rows.length) throw new AccountingError("Không tìm thấy tài khoản.", 404);
  const before = rows[0];
  if (input?.version === undefined || input?.version === null)
    throw new AccountingError("Thiếu số phiên bản của tài khoản. Tải lại danh mục rồi thao tác lại.", 400, { code: "VERSION_REQUIRED" });
  if (before.version !== version(input.version))
    throw new AccountingError("Tài khoản vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: before.version });
  const a = clean(input, before);
  requireAdminForTreatment(actor, a.bookTreatment, before.bookTreatment);
  // Đợt 1 privacy: re-declaring a personal account as company-held would unmask its held lines. Once such lines exist, the holder stays PERSONAL.
  if (before.holderType === "PERSONAL" && a.holderType !== "PERSONAL") {
    const held = await tx.$queryRaw<any[]>`SELECT 1 FROM "AccountingBankTransaction" WHERE "accountId"=${before.id} AND "organizationId"=${actor.organizationId} AND "classification" IN ('UNCLASSIFIED','PERSONAL') LIMIT 1`;
    if (held.length)
      throw new AccountingError("Tài khoản cá nhân đã có giao dịch đang được giữ kín (chưa phân loại hoặc khoản riêng) nên không đổi chủ tài khoản được.", 409, { code: "HOLDER_LOCKED" });
  }
  requireAdminForOpening(actor, a, before);
  // Người giữ tài khoản: only a company-book bank account has a keeper (also a CHECK). Hand the account over first.
  if (before.keeperUserId && (a.type !== "BANK" || a.bookTreatment !== "COMPANY"))
    throw new AccountingError(`Tài khoản đang giao cho ${before.keeperName || "một người giữ"}. Thôi giao tài khoản trước khi đổi loại hoặc cách tính vào sổ.`, 409, { code: "KEEPER_SET" });
  // Re-asking about a shared bank + last-4 on every edit would be noise: only ask when those two fields change.
  const identityUnchanged = (a.bankName ?? null) === (before.bankName ?? null) && (a.accountLast4 ?? null) === (before.accountLast4 ?? null);
  await guard(tx, actor.organizationId, a, input?.confirmDistinct === true || identityUnchanged, id);
  const isActive = input?.isActive === undefined ? before.isActive : input.isActive === true;
  await tx.$executeRaw`UPDATE "AccountingAccount" SET "name"=${a.name},"normalizedName"=${a.normalizedName},"type"=${a.type},"bankName"=${a.bankName},"accountLast4"=${a.accountLast4},"statementKey"=${a.statementKey},"holderType"=${a.holderType},"holderNote"=${a.holderNote},"bookTreatment"=${a.bookTreatment},"openingBalance"=${a.openingBalance},"companyOpeningBalance"=${a.companyOpeningBalance},"openingDate"=${a.openingDate}::date,"isActive"=${isActive},"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  await audit(tx, actor, "ACCOUNTING_ACCOUNT_UPDATE", id, {
    before: { name: before.name, openingBalance: before.openingBalance, companyOpeningBalance: before.companyOpeningBalance, openingDate: before.openingDate, bookTreatment: before.bookTreatment, holderType: before.holderType, isActive: before.isActive },
    after: { name: a.name, openingBalance: a.openingBalance?.toString() ?? null, companyOpeningBalance: a.companyOpeningBalance?.toString() ?? null, openingDate: a.openingDate, bookTreatment: a.bookTreatment, holderType: a.holderType, isActive },
  });
  return (await list(tx, actor.organizationId, true)).find((r) => r.id === id);
}

/**
 * Người giữ tài khoản (07/11/2026), SUPER_ADMIN only. Giao: name the ACCOUNTANT who keeps this company-book bank account in
 * their own name. Thôi giao (userId null, e.g. the accountant leaves): their access to its lines ends at once; nothing is
 * deleted — records, papers, bank lines and history stay with the company. The page shows, before confirming, how much company
 * money the account still holds (from the money metrics) so the SUPER_ADMIN can ask for it back.
 */
export async function setKeeper(tx: DB, actor: Actor, id: string, input: any) {
  if (actor.role !== "SUPER_ADMIN") throw new AccountingError("Chỉ SUPER_ADMIN giao hoặc thôi giao tài khoản.", 403, { code: "OWNER_ONLY" });
  const rows = await tx.$queryRaw<any[]>(
    Prisma.sql`SELECT ${Prisma.raw(COLUMNS)} FROM "AccountingAccount" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`,
  );
  if (!rows.length) throw new AccountingError("Không tìm thấy tài khoản.", 404);
  const before = rows[0];
  if (input?.version === undefined || input?.version === null)
    throw new AccountingError("Thiếu số phiên bản của tài khoản. Tải lại danh mục rồi thao tác lại.", 400, { code: "VERSION_REQUIRED" });
  if (before.version !== version(input.version))
    throw new AccountingError("Tài khoản vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: before.version });
  // a user id is checked against the organisation below (and by the foreign key); ids are not always UUIDs (seeded users)
  const userId = input?.userId ? text(String(input.userId), 64) : null;
  if (userId === (before.keeperUserId ?? null)) return (await list(tx, actor.organizationId, true)).find((r) => r.id === before.id);
  const reason = text(input?.reason || "", 300, false);
  // Changing or ending a keeper takes company money out of one person's hands: say why (kept in the audit log).
  if (before.keeperUserId && reason.length < 5)
    throw new AccountingError("Ghi lý do thôi giao (ví dụ: kế toán nghỉ việc, đã bàn giao tiền).", 400, { code: "REASON_REQUIRED" });
  if (userId) {
    if (before.type !== "BANK" || before.bookTreatment !== "COMPANY" || !before.isActive)
      throw new AccountingError("Chỉ giao được tài khoản ngân hàng đang dùng và tính vào sổ công ty.", 409, { code: "KEEPER_ACCOUNT" });
    const users = await tx.$queryRaw<any[]>`SELECT "id","role","isActive" FROM "User" WHERE "id"=${userId} AND "organizationId"=${actor.organizationId}`;
    if (!users.length) throw new AccountingError("Không tìm thấy người được giao trong tổ chức.", 404);
    if (users[0].role !== "ACCOUNTANT" || users[0].isActive === false)
      throw new AccountingError("Chỉ giao tài khoản cho kế toán đang làm việc.", 400, { code: "KEEPER_ROLE" });
  }
  await tx.$executeRaw`UPDATE "AccountingAccount" SET "keeperUserId"=${userId},"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${before.id} AND "organizationId"=${actor.organizationId}`;
  await audit(tx, actor, userId ? "ACCOUNTING_ACCOUNT_KEEPER_SET" : "ACCOUNTING_ACCOUNT_KEEPER_CLEAR", before.id, {
    before: { keeperUserId: before.keeperUserId ?? null }, after: { keeperUserId: userId }, ...(reason ? { reason } : {}),
  });
  return (await list(tx, actor.organizationId, true)).find((r) => r.id === before.id);
}
