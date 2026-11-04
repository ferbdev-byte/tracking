import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, text, uuid } from "./rules";
import type { Actor } from "./workflow";

/**
 * Shared partner list per organisation (decision D-16, docs/financial-audit/13 §4 L4).
 *  - `AccountingEntry.party` remains the printed snapshot; `partyId` is an OPTIONAL link.
 *  - Names are unique per organisation regardless of case, accents and punctuation (`normalizedName`).
 *  - A record without a counterparty is legitimate for INCOME/EXPENSE only and must be stated explicitly.
 *  - Renaming a partner never rewrites old records (they keep the name as it was printed then).
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export const NO_PARTY_LABEL = "(Không có đối tượng)";
export const KINDS_WITHOUT_PARTY = ["INCOME", "EXPENSE", "TRANSFER_OUT", "TRANSFER_IN"];

/** lower-case, accent-free, punctuation-free, single-spaced: the case/accent-insensitive identity of a name. */
/** Uniqueness key: case, spacing and punctuation are ignored, ACCENTS ARE NOT (Nam ≠ Năm). */
export function exactKey(name: string): string {
  return name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
/** Search / "similar name" key: additionally accent-free. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const optional = (value: unknown, max: number, label: string) => {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  if (typeof value !== "string" || value.trim().length > max)
    throw new AccountingError(`${label} quá dài (tối đa ${max} ký tự).`, 400);
  return value.trim();
};

function clean(input: any) {
  const name = text(input?.name, 200);
  if (!exactKey(name))
    throw new AccountingError("Tên đối tượng cần có chữ hoặc số.", 400);
  const taxCode = optional(input?.taxCode, 20, "Mã số thuế");
  if (taxCode && !/^[0-9][0-9-]{5,19}$/.test(taxCode))
    throw new AccountingError("Mã số thuế chỉ gồm chữ số và dấu gạch ngang.", 400);
  return {
    name,
    normalizedName: exactKey(name),
    searchName: normalizeName(name),
    taxCode,
    phone: optional(input?.phone, 30, "Số điện thoại"),
    note: optional(input?.note, 500, "Ghi chú") ?? "",
  };
}

async function audit(tx: DB, actor: Actor, action: string, resourceId: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'AccountingParty',${resourceId},${JSON.stringify({ role: actor.role, result: "SUCCESS", ...(detail as object) })})`;
}

const existing = async (db: DB, org: string, normalized: string, exceptId?: string) =>
  (
    await db.$queryRaw<any[]>`SELECT "id","name","isActive" FROM "AccountingParty" WHERE "organizationId"=${org} AND "normalizedName"=${normalized} AND (${exceptId ?? null}::text IS NULL OR "id"<>${exceptId ?? null}) LIMIT 1`
  )[0];

const byTaxCode = async (db: DB, org: string, taxCode: string | null, exceptId?: string) =>
  taxCode
    ? (
        await db.$queryRaw<any[]>`SELECT "id","name","isActive" FROM "AccountingParty" WHERE "organizationId"=${org} AND "taxCode"=${taxCode} AND (${exceptId ?? null}::text IS NULL OR "id"<>${exceptId ?? null}) LIMIT 1`
      )[0]
    : undefined;
const similar = (db: DB, org: string, searchName: string, exceptId?: string) =>
  db.$queryRaw<any[]>`SELECT "id","name","taxCode","isActive" FROM "AccountingParty" WHERE "organizationId"=${org} AND "searchName"=${searchName} AND (${exceptId ?? null}::text IS NULL OR "id"<>${exceptId ?? null}) ORDER BY "name" LIMIT 5`;

/** Same tax code or same name → it IS the same partner (blocked). Same name apart from accents → ask, never block. */
async function guard(tx: DB, org: string, p: { normalizedName: string; searchName: string; taxCode: string | null }, confirmDistinct: boolean, exceptId?: string) {
  const sameName = await existing(tx, org, p.normalizedName, exceptId);
  if (sameName) throw exists(sameName);
  const sameTax = await byTaxCode(tx, org, p.taxCode, exceptId);
  if (sameTax)
    throw new AccountingError(
      `Mã số thuế này đã thuộc về “${sameTax.name}”${sameTax.isActive ? "" : " (đang ngừng sử dụng)"}. Hãy chọn lại đối tượng đó.`,
      409,
      { code: "PARTY_EXISTS", existing: { id: sameTax.id, name: sameTax.name, isActive: sameTax.isActive } },
    );
  if (!confirmDistinct) {
    const near = await similar(tx, org, p.searchName, exceptId);
    if (near.length)
      throw new AccountingError(
        `Đã có đối tượng tên gần giống: ${near.map((n) => `“${n.name}”`).join(", ")}. Nếu là cùng một đối tượng, hãy chọn lại; nếu là đối tượng khác, xác nhận để thêm mới.`,
        409,
        { code: "PARTY_SIMILAR", similar: near.map((n) => ({ id: n.id, name: n.name, taxCode: n.taxCode, isActive: n.isActive })) },
      );
  }
}

function exists(found: any) {
  return new AccountingError(
    `Đối tượng “${found.name}” đã có trong danh mục${found.isActive ? "" : " (đang ngừng sử dụng)"}. Hãy chọn lại đối tượng đó.`,
    409,
    { code: "PARTY_EXISTS", existing: { id: found.id, name: found.name, isActive: found.isActive } },
  );
}

export async function createParty(tx: DB, actor: Actor, input: any) {
  const p = clean(input);
  await guard(tx, actor.organizationId, p, input?.confirmDistinct === true);
  const id = randomUUID();
  const count = await tx.$executeRaw`INSERT INTO "AccountingParty" ("id","organizationId","name","normalizedName","searchName","taxCode","phone","note","createdBy") VALUES (${id},${actor.organizationId},${p.name},${p.normalizedName},${p.searchName},${p.taxCode},${p.phone},${p.note},${actor.id}) ON CONFLICT ("organizationId","normalizedName") DO NOTHING`;
  if (!count) throw exists(await existing(tx, actor.organizationId, p.normalizedName)); // lost a race: reuse the winner
  await audit(tx, actor, "ACCOUNTING_PARTY_CREATE", id, { after: { name: p.name, taxCode: p.taxCode } });
  return { id, name: p.name, taxCode: p.taxCode, phone: p.phone, note: p.note, isActive: true };
}

export async function updateParty(tx: DB, actor: Actor, id: string, input: any) {
  const rows = await tx.$queryRaw<any[]>`SELECT * FROM "AccountingParty" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy đối tượng.", 404);
  const before = rows[0];
  const p = input?.name === undefined ? { name: before.name, normalizedName: before.normalizedName, searchName: before.searchName, taxCode: before.taxCode, phone: before.phone, note: before.note } : clean({ ...before, ...input });
  const taxCode = input?.taxCode === undefined ? before.taxCode : clean({ name: p.name, taxCode: input.taxCode }).taxCode;
  const phone = input?.phone === undefined ? before.phone : optional(input.phone, 30, "Số điện thoại");
  const note = input?.note === undefined ? before.note : optional(input.note, 500, "Ghi chú") ?? "";
  const isActive = input?.isActive === undefined ? before.isActive : input.isActive === true;
  if (p.normalizedName !== before.normalizedName || taxCode !== before.taxCode)
    await guard(tx, actor.organizationId, { normalizedName: p.normalizedName, searchName: p.searchName, taxCode }, input?.confirmDistinct === true, id);
  await tx.$executeRaw`UPDATE "AccountingParty" SET "name"=${p.name},"normalizedName"=${p.normalizedName},"searchName"=${p.searchName},"taxCode"=${taxCode},"phone"=${phone},"note"=${note},"isActive"=${isActive},"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${actor.organizationId}`;
  await audit(tx, actor, "ACCOUNTING_PARTY_UPDATE", id, {
    before: { name: before.name, taxCode: before.taxCode, phone: before.phone, isActive: before.isActive },
    after: { name: p.name, taxCode, phone, isActive },
  });
  return { id, name: p.name, taxCode, phone, note, isActive };
}

/** Active partners matching `q` (name or tax code, accent/case-insensitive), plus names already typed on old records. */
export async function searchParties(db: DB, org: string, q: string, limit = 20) {
  const needle = normalizeName(q);
  const like = `%${needle.replace(/[\\%_]/g, "\\$&")}%`;
  const data = await db.$queryRaw<any[]>`SELECT p."id",p."name",p."taxCode",p."phone",p."isActive",
      (SELECT COUNT(*)::int FROM "AccountingEntry" e WHERE e."organizationId"=p."organizationId" AND e."partyId"=p."id") AS uses
    FROM "AccountingParty" p WHERE p."organizationId"=${org} AND p."isActive"
      AND (${needle} = '' OR p."searchName" LIKE ${like} OR COALESCE(p."taxCode",'') LIKE ${like})
    ORDER BY uses DESC, p."name" LIMIT ${limit}`;
  // Names typed freely on older records that are not in the list yet: offered as one-click "add to list".
  let suggestions: any[] = [];
  if (needle) {
    const raw = await db.$queryRaw<any[]>`SELECT e."party" AS name,COUNT(*)::int AS uses,MAX(e."date")::text AS "lastDate" FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."partyId" IS NULL AND e."party"<>'' AND e."party"<>${NO_PARTY_LABEL} AND e."kind"<>'PAYROLL' GROUP BY e."party" ORDER BY uses DESC LIMIT 200`;
    const known = new Set(data.map((d) => normalizeName(d.name)));
    suggestions = raw
      .filter((r) => normalizeName(r.name).includes(needle) && !known.has(normalizeName(r.name)))
      .slice(0, 5);
  }
  return { data, suggestions };
}

/** Decides the printed party text and the optional link for a record. Legacy free text keeps working. */
export async function resolveParty(tx: DB, actor: Actor, input: any, kind: string) {
  if (input?.partyId) {
    const rows = await tx.$queryRaw<any[]>`SELECT "name","isActive" FROM "AccountingParty" WHERE "id"=${uuid(input.partyId)} AND "organizationId"=${actor.organizationId}`;
    if (!rows.length) throw new AccountingError("Đối tượng đã chọn không còn trong danh mục. Hãy chọn lại.", 400);
    if (!rows[0].isActive) throw new AccountingError("Đối tượng này đã ngừng sử dụng. Hãy chọn đối tượng khác hoặc bật lại trong danh mục.", 400);
    return { party: rows[0].name as string, partyId: uuid(input.partyId) as string | null };
  }
  if (input?.noParty === true) {
    if (!KINDS_WITHOUT_PARTY.includes(kind))
      throw new AccountingError("Loại nghiệp vụ này cần có đối tượng liên quan (khách hàng, nhà cung cấp hoặc người nhận ứng).", 400);
    return { party: NO_PARTY_LABEL, partyId: null as string | null };
  }
  return { party: text(input?.party, 200), partyId: null as string | null };
}

/** Same counterparty + same amount within ±3 days: a WARNING for the user, never a block. */
export async function duplicateCheck(db: DB, org: string, q: { party?: string; partyId?: string; amount: bigint; date: string; excludeId?: string }) {
  const name = normalizeName(q.party ?? "");
  if (!q.partyId && !name) return [];
  return db.$queryRaw<any[]>`SELECT e."id",e."title",e."party",e."amount"::text AS amount,e."date"::text AS date,e."status",e."kind",u."fullName" AS "creatorName"
    FROM "AccountingEntry" e JOIN "User" u ON u."id"=e."createdBy"
    WHERE e."organizationId"=${org} AND e."status"<>'CANCELLED' AND e."amount"=${q.amount}
      AND e."date" BETWEEN (${q.date}::date-3) AND (${q.date}::date+3)
      AND (${q.excludeId ?? null}::text IS NULL OR e."id"<>${q.excludeId ?? null})
      AND ((${q.partyId ?? null}::text IS NOT NULL AND e."partyId"=${q.partyId ?? null}) OR (${name} <> '' AND lower(e."party")=lower(${q.party ?? ""})))
    ORDER BY e."date" DESC LIMIT 5`;
}

/** Categories already used in this organisation (most used first). No invented accounting categories. */
export async function categories(db: DB, org: string) {
  return db.$queryRaw<any[]>`SELECT "category" AS name,COUNT(*)::int AS uses FROM "AccountingEntry" WHERE "organizationId"=${org} AND "category"<>'' GROUP BY "category" ORDER BY uses DESC,"category" LIMIT 30`;
}
