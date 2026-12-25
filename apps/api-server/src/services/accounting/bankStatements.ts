import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, actualDate, text, uuid } from "./rules";
import type { Actor } from "./workflow";
import { seesPrivateDetail } from "./privacy";
import { classifyNewLines } from "./bankRules";
import { isKeptBy, keeperError } from "./keeper";
import { requireScrap } from "./features";

/**
 * M1: manual bank-statement import per PHYSICAL account (AccountingAccount), preview, classification.
 * Nothing in this file creates a ledger entry, a money movement, changes a book balance or marks a line
 * reconciled: it only stores what the statement says and what a person labelled it.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

export const CLASSIFICATIONS = ["UNCLASSIFIED", "FUNDING", "REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER", "PERSONAL", "ADVANCE_RETURN"];
/** Which statement direction each label can describe (UNCLASSIFIED, INTERNAL_TRANSFER and PERSONAL fit both). */
const ONLY_IN = ["FUNDING", "REVENUE", "ADVANCE_RETURN"];
const ONLY_OUT = ["EXPENSE", "PURCHASE", "ADVANCE"];
const LABEL_VI: Record<string, string> = { FUNDING: "tiền nạp", REVENUE: "doanh thu", ADVANCE_RETURN: "thu hồi tạm ứng", EXPENSE: "chi phí", PURCHASE: "mua hàng", ADVANCE: "tạm ứng" };
/** A personal line that looks like an unrecorded company payment needs a written reason (same amount, same direction, ±10 days). */
const SUSPECT_DAYS = 10;
export const MAX_ROWS = 500;
const MAX = BigInt("999999999999");

const accountKey = (accountId: string) => `ID:${accountId}`;

export type RowStatus = "NEW" | "DUPLICATE" | "CONFLICT" | "INVALID";
type Parsed = {
  line: number;
  date: string;
  direction: "IN" | "OUT";
  amount: bigint;
  description: string;
  reference: string;
  referenceSource: "STATEMENT" | "GENERATED";
  balanceAfter: bigint | null;
};
export type Analysis = { line: number; status: RowStatus; message: string; row?: Parsed };

function money(value: unknown, label: string): bigint {
  if (typeof value !== "string" || !/^\d{1,12}$/.test(value)) throw new Error(`${label} phải là số nguyên VND dương.`);
  const n = BigInt(value);
  if (n <= BigInt(0) || n > MAX) throw new Error(`${label} phải lớn hơn 0 và không quá 999.999.999.999.`);
  return n;
}
function balance(value: unknown): bigint | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^-?\d{1,12}$/.test(value)) throw new Error("Số dư sau giao dịch phải là số nguyên VND.");
  return BigInt(value);
}

/** Validate one statement row exactly as the server will store it; throws a plain message on the first problem. */
function parseRow(raw: any, line: number): Omit<Parsed, "reference" | "referenceSource"> & { reference: string } {
  if (!raw || typeof raw !== "object") throw new Error("Dòng không hợp lệ.");
  let date: string;
  try {
    date = actualDate(raw.date);
  } catch {
    throw new Error("Ngày giao dịch không hợp lệ hoặc là ngày tương lai.");
  }
  if (!["IN", "OUT"].includes(raw.direction)) throw new Error("Chưa rõ là tiền vào hay tiền ra.");
  const description = typeof raw.description === "string" ? raw.description.trim() : "";
  if (description.length > 1000) throw new Error("Nội dung quá dài (tối đa 1000 ký tự).");
  const reference = typeof raw.reference === "string" ? raw.reference.trim() : "";
  if (reference.length > 120) throw new Error("Mã tham chiếu quá dài (tối đa 120 ký tự).");
  return { line, date, direction: raw.direction, amount: money(raw.amount, "Số tiền"), description, reference, balanceAfter: balance(raw.balanceAfter) };
}

/**
 * A statement line may have no reference. Then we derive one from the line's own content plus its ordinal among
 * identical lines of the same file, so re-uploading the same file is idempotent. This is explicitly marked GENERATED.
 */
function withReference(p: ReturnType<typeof parseRow>, accountId: string, ordinals: Map<string, number>): Parsed {
  if (p.reference) return { ...p, referenceSource: "STATEMENT" };
  const content = [accountId, p.date, p.direction, String(p.amount), p.description, p.balanceAfter === null ? "" : String(p.balanceAfter)].join("|");
  const n = (ordinals.get(content) ?? 0) + 1;
  ordinals.set(content, n);
  const digest = createHash("sha256").update(`${content}|${n}`).digest("hex").slice(0, 20);
  return { ...p, reference: `AUTO-${digest}`, referenceSource: "GENERATED" };
}

async function loadAccount(db: DB, actor: Actor, accountId: unknown) {
  const id = uuid(accountId);
  const rows = await db.$queryRaw<any[]>`SELECT "id","name","type","isActive","holderType","bookTreatment","keeperUserId" FROM "AccountingAccount" WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  if (!rows.length) throw new AccountingError("Không tìm thấy tài khoản trong danh mục.", 404);
  // B116 GĐ1: outside the SUPER_ADMIN, only the keeper imports, and only the account they keep (its lines are no secret to them).
  const keeper = isKeptBy(rows[0], actor.id);
  if (!seesPrivateDetail(actor.role) && !keeper) throw keeperError();
  // Privacy: comparing a file with the stored lines of a personal account (new / duplicate / conflict) would confirm guessed private content.
  if (rows[0].holderType === "PERSONAL" && !seesPrivateDetail(actor.role) && !keeper)
    throw new AccountingError("Sao kê tài khoản cá nhân do SUPER_ADMIN nhập (để giữ kín các giao dịch riêng).", 403, { code: "PRIVATE_ACCOUNT_OWNER_ONLY" });
  if (!rows[0].isActive) throw new AccountingError("Tài khoản này đã ngừng dùng. Bật lại trước khi nhập sao kê.", 409);
  if (rows[0].type !== "BANK") throw new AccountingError("Quỹ tiền mặt không có sao kê ngân hàng.", 400);
  return rows[0] as { id: string; name: string };
}

const same = (old: any, p: Parsed) =>
  String(old.amount) === String(p.amount) &&
  old.direction === p.direction &&
  new Date(old.date).toISOString().slice(0, 10) === p.date &&
  String(old.description) === p.description;

/** Read-only comparison of the rows against what is stored. Used by both the preview and the real import. */
async function analyse(db: DB, actor: Actor, accountId: string, rows: unknown): Promise<Analysis[]> {
  if (!Array.isArray(rows) || !rows.length) throw new AccountingError("Chưa có dòng nào để nhập.", 400);
  if (rows.length > MAX_ROWS) throw new AccountingError(`Mỗi lần nhập tối đa ${MAX_ROWS} dòng. Chia nhỏ sao kê.`, 400);
  const ordinals = new Map<string, number>();
  const parsed: Array<{ ok: true; row: Parsed } | { ok: false; line: number; message: string }> = rows.map((raw, i) => {
    try {
      return { ok: true as const, row: withReference(parseRow(raw, i + 1), accountId, ordinals) };
    } catch (e: any) {
      return { ok: false as const, line: i + 1, message: e.message };
    }
  });
  const refs = parsed.filter((p): p is { ok: true; row: Parsed } => p.ok).map((p) => p.row.reference);
  const stored = refs.length
    ? await db.$queryRaw<any[]>`SELECT "reference","amount","direction","date","description" FROM "AccountingBankTransaction" WHERE "organizationId"=${actor.organizationId} AND ("accountId"=${accountId} OR "account"=${accountKey(accountId)}) AND "scope"='REAL' AND "reference" = ANY(${refs}::text[])`
    : [];
  const byRef = new Map(stored.map((s) => [s.reference, s]));
  const seen = new Map<string, Parsed>();
  return parsed.map((p): Analysis => {
    if (!p.ok) return { line: p.line, status: "INVALID", message: p.message };
    const r = p.row;
    const prior = seen.get(r.reference);
    if (prior) return same({ amount: prior.amount, direction: prior.direction, date: prior.date, description: prior.description }, r)
      ? { line: r.line, status: "DUPLICATE", message: `Trùng với dòng ${prior.line} trong cùng tệp.`, row: r }
      : { line: r.line, status: "CONFLICT", message: `Mã ${r.reference} xuất hiện ở dòng ${prior.line} với nội dung khác.`, row: r };
    seen.set(r.reference, r);
    const old = byRef.get(r.reference);
    if (!old) return { line: r.line, status: "NEW", message: "Sẽ được nhập.", row: r };
    return same(old, r)
      ? { line: r.line, status: "DUPLICATE", message: "Đã nhập trước đó. Sẽ bỏ qua.", row: r }
      : { line: r.line, status: "CONFLICT", message: "Mã giao dịch đã có với số tiền, ngày hoặc nội dung khác. Kiểm tra lại sao kê.", row: r };
  });
}

const summarise = (items: Analysis[]) => ({
  total: items.length,
  new: items.filter((i) => i.status === "NEW").length,
  duplicate: items.filter((i) => i.status === "DUPLICATE").length,
  conflict: items.filter((i) => i.status === "CONFLICT").length,
  invalid: items.filter((i) => i.status === "INVALID").length,
});

const hashOrNull = (value: unknown) => {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) throw new AccountingError("Mã tệp không hợp lệ.", 400);
  return value;
};

/** Dry run: tells the accountant what an import would do, writes nothing. */
export async function previewImport(db: DB, actor: Actor, input: any) {
  const account = await loadAccount(db, actor, input?.accountId);
  const items = await analyse(db, actor, account.id, input?.rows);
  const fileHash = hashOrNull(input?.fileHash);
  const previous = fileHash
    ? await db.$queryRaw<any[]>`SELECT "createdAt","fileName","imported" FROM "AccountingBankImport" WHERE "organizationId"=${actor.organizationId} AND "accountId"=${account.id} AND "fileHash"=${fileHash} ORDER BY "createdAt" DESC LIMIT 1`
    : [];
  return {
    account: { id: account.id, name: account.name },
    summary: summarise(items),
    items: items.map((i) => ({ line: i.line, status: i.status, message: i.message, reference: i.row?.reference, referenceSource: i.row?.referenceSource })),
    sameFileBefore: previous[0] ? { at: previous[0].createdAt, fileName: previous[0].fileName, imported: previous[0].imported } : null,
  };
}

/** All-or-nothing: any invalid or conflicting line stops the whole import and nothing is written. */
export async function importForAccount(tx: DB, actor: Actor, input: any) {
  const account = await loadAccount(tx, actor, input?.accountId);
  // Two people importing the same statement at once must not both insert: serialise per account.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"bank-import:" + account.id}))`;
  const items = await analyse(tx, actor, account.id, input?.rows);
  const bad = items.filter((i) => i.status === "INVALID" || i.status === "CONFLICT");
  if (bad.length)
    throw new AccountingError(
      `Không nhập vì ${bad.length} dòng có lỗi, chưa có dòng nào được lưu. ${bad.slice(0, 3).map((b) => `Dòng ${b.line}: ${b.message}`).join(" ")}`,
      400,
      { code: "STATEMENT_INVALID", problems: bad.slice(0, 20).map((b) => ({ line: b.line, status: b.status, message: b.message })) },
    );
  const fileName = text(input?.fileName ?? "", 200, false);
  const fileHash = hashOrNull(input?.fileHash);
  const importId = randomUUID();
  const fresh = items.filter((i) => i.status === "NEW");
  await tx.$executeRaw`INSERT INTO "AccountingBankImport" ("id","organizationId","accountId","fileName","fileHash","rowCount","imported","duplicate","importedBy") VALUES (${importId},${actor.organizationId},${account.id},${fileName},${fileHash},${items.length},${fresh.length},${items.length - fresh.length},${actor.id})`;
  const stored: string[] = [];
  for (const item of fresh) {
    const r = item.row!;
    const id = randomUUID();
    await tx.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","balanceAfter","referenceSource","importId") VALUES (${id},${actor.organizationId},${accountKey(account.id)},${r.reference},${r.date}::date,${r.direction},${r.amount},${r.description},${actor.id},${account.id},${r.balanceAfter},${r.referenceSource},${importId})`;
    await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${actor.organizationId},${id},${actor.id},'IMPORT',${JSON.stringify({ source: "manual statement import", importId, accountId: account.id })}::jsonb)`;
    stored.push(id);
  }
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BANK_IMPORT','AccountingBankImport',${importId},${JSON.stringify({ role: actor.role, result: "SUCCESS", accountId: account.id, fileName, fileHash, rows: items.length, imported: fresh.length, duplicate: items.length - fresh.length })})`;
  // đợt 5: the account's rules label the new lines they fit ("lines like this are always X"); nothing else is written
  const autoClassified = await classifyNewLines(tx, actor, account.id, stored);
  return { importId, imported: fresh.length, duplicate: items.length - fresh.length, autoClassified };
}

export async function listImports(db: DB, org: string, accountId?: string) {
  const id = accountId ? uuid(accountId) : null;
  return db.$queryRaw<any[]>`SELECT i."id",i."accountId",a."name" AS "accountName",i."fileName",i."rowCount",i."imported",i."duplicate",i."createdAt",u."fullName" AS "importedByName" FROM "AccountingBankImport" i JOIN "AccountingAccount" a ON a."id"=i."accountId" AND a."organizationId"=i."organizationId" JOIN "User" u ON u."id"=i."importedBy" WHERE i."organizationId"=${org} AND (${id}::text IS NULL OR i."accountId"=${id}) ORDER BY i."createdAt" DESC LIMIT 20`;
}

/**
 * Label statement lines (co-founder funding / revenue / expense / internal transfer). A label is a human statement
 * about what the money was; it never posts anything, and a line already matched to a record keeps that record's meaning.
 */
export async function classify(tx: DB, actor: Actor, input: any) {
  const label = input?.classification;
  if (!CLASSIFICATIONS.includes(label)) throw new AccountingError("Loại giao dịch không hợp lệ.", 400);
  if (label === "PURCHASE") requireScrap(actor.role); // B242: "Mua hàng" (scrap bought) is off with the scrap trade; use "Chi"
  // A personal line leaves the company books entirely: the person must say so explicitly (Đợt 1, T4).
  if (label === "PERSONAL" && input?.confirmPersonal !== true)
    throw new AccountingError("Xác nhận khoản này không liên quan công ty và sẽ không tính vào thu chi công ty.", 400, { code: "CONFIRM_PERSONAL" });
  if (!Array.isArray(input?.ids) || !input.ids.length || input.ids.length > 100) throw new AccountingError("Chọn từ 1 đến 100 giao dịch.", 400);
  const ids = Array.from(new Set(input.ids.map((i: unknown) => uuid(i)))) as string[];
  const rows = await tx.$queryRaw<any[]>`SELECT t."id",t."direction",t."classification",t."classifiedByRuleId",t."movementId",t."reference",a."holderType",a."type",a."bookTreatment",a."isActive",a."keeperUserId" FROM "AccountingBankTransaction" t LEFT JOIN "AccountingAccount" a ON a."id"=t."accountId" AND a."organizationId"=t."organizationId" WHERE t."organizationId"=${actor.organizationId} AND t."visibility"='SHARED' AND t."isSandbox"=FALSE AND t."id" = ANY(${ids}::text[]) ORDER BY t."id" FOR UPDATE OF t`;
  if (rows.length !== ids.length) throw new AccountingError("Có giao dịch không tồn tại hoặc không thuộc tổ chức của bạn.", 404);
  for (const r of rows) {
    if (!seesPrivateDetail(actor.role)) {
      // Người giữ tài khoản (07/11/2026): outside the SUPER_ADMIN only the keeper labels, and only lines of the account they keep
      // (their own account, so its content is no secret to them). Personal money stays the SUPER_ADMIN's call, line by line.
      if (!isKeptBy(r, actor.id)) throw keeperError();
      if (label === "PERSONAL" || r.classification === "PERSONAL")
        throw new AccountingError("Chỉ SUPER_ADMIN ghi hoặc đổi khoản riêng.", 403, { code: "PERSONAL_OWNER_ONLY" });
    }
    if (r.movementId) throw new AccountingError(`Giao dịch ${r.reference} đã đối soát với một hồ sơ thu/chi nên không đổi loại ở đây.`, 409);
    if (ONLY_IN.includes(label) && r.direction !== "IN") throw new AccountingError(`Giao dịch ${r.reference} là tiền ra, không thể là “${LABEL_VI[label]}”.`, 400);
    if (ONLY_OUT.includes(label) && r.direction !== "OUT") throw new AccountingError(`Giao dịch ${r.reference} là tiền vào, không thể là ${LABEL_VI[label]}.`, 400);
  }
  const classNote = text(input?.note || "", 500, false) || null;
  if (label === "PERSONAL" && !classNote) {
    // Guard against hiding company spending as personal: if a recorded company bank payment matches this line, a reason is required.
    const suspects = await tx.$queryRaw<any[]>`SELECT b."id" FROM "AccountingBankTransaction" b
      WHERE b."organizationId"=${actor.organizationId} AND b."id" = ANY(${ids}::text[]) AND EXISTS (
        SELECT 1 FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
        WHERE m."organizationId"=b."organizationId" AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND e."status"='APPROVED'
          AND m."direction"=b."direction" AND m."amount"=b."amount" AND (m."accountId" IS NULL OR m."accountId"=b."accountId")
          AND m."date" BETWEEN b."date"-${SUSPECT_DAYS}::int AND b."date"+${SUSPECT_DAYS}::int
          AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" x WHERE x."movementId"=m."id")
          AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id"))`;
    if (suspects.length)
      throw new AccountingError("Có khoản chi/thu công ty đã ghi cùng số tiền, gần ngày, chưa ghép sao kê. Nếu đây thật sự là khoản riêng, ghi lý do; nếu không, hãy khớp với khoản công ty đó.", 400, { code: "PERSONAL_NEEDS_REASON", ids: suspects.map((s) => s.id) });
  }
  let updated = 0;
  for (const r of rows) {
    // a label a rule gave and the person now confirms becomes the person's (the rule id is cleared below)
    if (r.classification === label && !classNote && !r.classifiedByRuleId) continue;
    // a person's label replaces a rule's in the same statement (đợt 5: "Hoàn tác" sends UNCLASSIFIED)
    await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "classification"=${label},"classificationNote"=${classNote},"classifiedByRuleId"=NULL,"classifiedBy"=${actor.id},"classifiedAt"=NOW() WHERE "id"=${r.id} AND "organizationId"=${actor.organizationId}`;
    await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${actor.organizationId},${r.id},${actor.id},'CLASSIFY',${JSON.stringify({ before: r.classification, after: label, ...(classNote ? { note: classNote } : {}), ...(r.classifiedByRuleId ? { replacesRuleId: r.classifiedByRuleId } : {}) })}::jsonb)`;
    updated++;
  }
  if (updated)
    await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_BANK_CLASSIFY','AccountingBankTransaction',${ids[0]},${JSON.stringify({ role: actor.role, result: "SUCCESS", classification: label, count: updated, ids: ids.slice(0, 20) })})`;
  return { updated, unchanged: rows.length - updated };
}
