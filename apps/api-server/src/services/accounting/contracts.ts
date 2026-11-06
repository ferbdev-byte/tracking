/**
 * Hợp đồng bản nhẹ (docs/accounting-research/DAC-TA-WEB-CAP-CAO.md, bước 2): the company's contracts with each partner
 * (UBND xã…), priced per tonne. The accountant creates and edits them (owner 07/11/2026: "kế toán sửa giá … không cần biết,
 * nhưng khớp chứng từ hóa đơn biến động số dư là được"), so every change is in the audit log with the values before and
 * after. A contract is a label: stored files and money records point to it; no money is written here.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, uuid, version } from "./rules";
import * as workflow from "./workflow";
import type { Actor } from "./workflow";

type DB = Prisma.TransactionClient;
type Reader = Pick<DB, "$queryRaw">;
const INCOMING = Prisma.sql`('INCOME','RECEIVABLE')`;
const OUTGOING = Prisma.sql`('EXPENSE','PAYABLE','ADVANCE')`;

export async function hasContracts(db: Reader): Promise<boolean> {
  const r = await db.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."AccountingContract"') IS NOT NULL AS ok`;
  return !!r[0]?.ok;
}
async function requireTable(db: Reader) {
  if (!(await hasContracts(db)))
    throw new AccountingError("Máy chủ chưa cập nhật tính năng hợp đồng (thiếu bảng dữ liệu). Nhờ IT chạy bản cập nhật cơ sở dữ liệu.", 503, { code: "CONTRACTS_NOT_INSTALLED" });
}

type Fields = { partyId: string; code: string; title: string; signedDate: string | null; endDate: string | null; unitPrice: string; vatIncluded: boolean; maxKg: string | null; value: string | null; note: string };
const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
function words(v: unknown, max: number, label: string, required = false) {
  const s = String(v ?? "").trim();
  if (required && !s) throw new AccountingError(`Cần ${label}.`, 400);
  if (s.length > max) throw new AccountingError(`${label[0].toUpperCase()}${label.slice(1)} tối đa ${max} ký tự.`, 400);
  return s;
}
function day(v: unknown, label: string) {
  if (blank(v)) return null;
  const s = String(v);
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s || s < "2000-01-01" || s > "2100-12-31")
    throw new AccountingError(`${label} không hợp lệ.`, 400);
  return s;
}
/** A whole number of đồng or kg typed with or without thousand separators ("43.900.000"). */
function whole(v: unknown, label: string, { optional = false, positive = false } = {}) {
  if (blank(v)) {
    if (optional) return null;
    throw new AccountingError(`Cần ${label}.`, 400);
  }
  const s = String(v).replace(/[.\s,]/g, "");
  if (!/^\d{1,15}$/.test(s) || (positive && BigInt(s) <= BigInt(0))) throw new AccountingError(`${label[0].toUpperCase()}${label.slice(1)} không hợp lệ.`, 400);
  return String(BigInt(s));
}
async function party(db: Reader, actor: Actor, id: unknown) {
  if (blank(id)) throw new AccountingError("Chọn đối tác (UBND xã…) của hợp đồng.", 400);
  const p = await db.$queryRaw<any[]>`SELECT "id" FROM "AccountingParty" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId}`;
  if (!p.length) throw new AccountingError("Không tìm thấy đối tác.", 404);
  return p[0].id as string;
}
/** The fields of a contract: those in `input` over `base` (on create, base is empty and partner, number, price are needed). */
async function clean(db: Reader, actor: Actor, input: any, base?: Fields): Promise<Fields> {
  const has = (k: string) => input?.[k] !== undefined;
  const f: Fields = {
    partyId: !base || has("partyId") ? await party(db, actor, input?.partyId) : base.partyId,
    code: !base || has("code") ? words(input?.code, 60, "số hợp đồng", true) : base.code,
    title: !base || has("title") ? words(input?.title, 200, "tên hợp đồng") : base.title,
    signedDate: !base || has("signedDate") ? day(input?.signedDate, "Ngày ký") : base.signedDate,
    endDate: !base || has("endDate") ? day(input?.endDate, "Ngày hết hạn") : base.endDate,
    unitPrice: !base || has("unitPrice") ? (whole(input?.unitPrice, "đơn giá mỗi tấn") as string) : base.unitPrice,
    vatIncluded: !base || has("vatIncluded") ? input?.vatIncluded === true : base.vatIncluded,
    maxKg: !base || has("maxKg") ? whole(input?.maxKg, "khối lượng tối đa (kg)", { optional: true, positive: true }) : base.maxKg,
    value: !base || has("value") ? whole(input?.value, "giá trị hợp đồng", { optional: true }) : base.value,
    note: !base || has("note") ? words(input?.note, 1000, "ghi chú") : base.note,
  };
  if (f.signedDate && f.endDate && f.endDate < f.signedDate) throw new AccountingError("Ngày hết hạn phải sau ngày ký.", 400);
  return f;
}
const SELECT_FIELDS = Prisma.sql`c."id",c."partyId",c."code",c."title",to_char(c."signedDate",'YYYY-MM-DD') AS "signedDate",to_char(c."endDate",'YYYY-MM-DD') AS "endDate",
  c."unitPrice"::text AS "unitPrice",c."vatIncluded",c."maxKg"::text AS "maxKg",c."value"::text AS "value",c."note",c."version",c."createdAt",c."updatedAt"`;
const fieldsOf = (r: any): Fields => ({ partyId: r.partyId, code: r.code, title: r.title, signedDate: r.signedDate, endDate: r.endDate, unitPrice: r.unitPrice, vatIncluded: r.vatIncluded, maxKg: r.maxKg, value: r.value, note: r.note });
async function audit(tx: DB, actor: Actor, action: string, id: string, metadata: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'AccountingContract',${id},${JSON.stringify(metadata)},NOW())`;
}
const duplicate = () => new AccountingError("Đối tác này đã có hợp đồng cùng số. Mở hợp đồng đó, hoặc đổi số hợp đồng.", 409, { code: "CONTRACT_EXISTS" });

/** Create a contract with the id made once on the person's screen: sending it again (double click, lost answer) adds nothing. */
export async function create(tx: DB, actor: Actor, input: any) {
  await requireTable(tx);
  const id = uuid(input?.id);
  const f = await clean(tx, actor, input);
  const count = await tx.$executeRaw`INSERT INTO "AccountingContract" ("id","organizationId","partyId","code","title","signedDate","endDate","unitPrice","vatIncluded","maxKg","value","note","createdBy")
    VALUES (${id},${actor.organizationId},${f.partyId},${f.code},${f.title},${f.signedDate}::date,${f.endDate}::date,${f.unitPrice}::bigint,${f.vatIncluded},${f.maxKg}::bigint,${f.value}::bigint,${f.note},${actor.id})
    ON CONFLICT DO NOTHING`;
  if (!count) {
    const same = await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingContract" WHERE "id"=${id} AND "organizationId"=${actor.organizationId} AND "createdBy"=${actor.id} AND "partyId"=${f.partyId} AND "code"=${f.code}`;
    if (same.length) return { id, already: true };
    throw duplicate();
  }
  await audit(tx, actor, "ACCOUNTING_CONTRACT_CREATE", id, { after: f });
  return { id, already: false };
}

/** Change a contract the person was looking at (its version). Same values again → nothing written. Audited before/after. */
export async function update(tx: DB, actor: Actor, id: string, input: any) {
  await requireTable(tx);
  const rows = await tx.$queryRaw<any[]>`SELECT ${SELECT_FIELDS} FROM "AccountingContract" c WHERE c."id"=${uuid(id)} AND c."organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy hợp đồng.", 404);
  const before = fieldsOf(rows[0]);
  if (rows[0].version !== version(input?.version))
    throw new AccountingError("Hợp đồng vừa được người khác sửa. Tải lại để xem bản mới rồi sửa lại.", 409, { code: "STALE_VERSION" });
  const after = await clean(tx, actor, input, before);
  if (JSON.stringify(after) === JSON.stringify(before)) return { id: rows[0].id as string, version: rows[0].version as number, already: true };
  const taken = await tx.$queryRaw<any[]>`SELECT 1 FROM "AccountingContract" WHERE "organizationId"=${actor.organizationId} AND "partyId"=${after.partyId} AND "code"=${after.code} AND "id"<>${rows[0].id}`;
  if (taken.length) throw duplicate();
  await tx.$executeRaw`UPDATE "AccountingContract" SET "partyId"=${after.partyId},"code"=${after.code},"title"=${after.title},"signedDate"=${after.signedDate}::date,"endDate"=${after.endDate}::date,
      "unitPrice"=${after.unitPrice}::bigint,"vatIncluded"=${after.vatIncluded},"maxKg"=${after.maxKg}::bigint,"value"=${after.value}::bigint,"note"=${after.note},"version"="version"+1,"updatedAt"=NOW()
    WHERE "id"=${rows[0].id} AND "organizationId"=${actor.organizationId}`;
  await audit(tx, actor, "ACCOUNTING_CONTRACT_UPDATE", rows[0].id, { before, after });
  return { id: rows[0].id as string, version: (rows[0].version as number) + 1, already: false };
}

/** Money of the records labelled with a contract (cancelled ones left out): recorded and actually paid, in and out. */
const totals = (contract: Prisma.Sql) => Prisma.sql`SELECT COUNT(*)::int AS "entries",
    COALESCE(SUM(e."amount") FILTER (WHERE e."kind" IN ${INCOMING}),0)::text AS "inTotal",
    COALESCE(SUM(pp."paid") FILTER (WHERE e."kind" IN ${INCOMING}),0)::text AS "inPaid",
    COALESCE(SUM(e."amount") FILTER (WHERE e."kind" IN ${OUTGOING}),0)::text AS "outTotal",
    COALESCE(SUM(pp."paid") FILTER (WHERE e."kind" IN ${OUTGOING}),0)::text AS "outPaid"
  FROM "AccountingEntry" e
  LEFT JOIN LATERAL (SELECT COALESCE(SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END),0) AS "paid"
    FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId"
    WHERE m."entryId"=e."id" AND m."organizationId"=e."organizationId") pp ON TRUE
  WHERE e."contractId"=${contract} AND e."organizationId"=c."organizationId" AND e."status"<>'CANCELLED'`;

/** The organisation's contracts (optionally of one partner), newest first, each with its money and its number of papers. */
export async function list(db: Reader, actor: Actor, query: any) {
  if (!(await hasContracts(db))) return [];
  const partyId = query?.partyId ? uuid(query.partyId) : "";
  const byParty = partyId ? Prisma.sql` AND c."partyId"=${partyId}` : Prisma.empty;
  return db.$queryRaw<any[]>`SELECT ${SELECT_FIELDS},p."name" AS "partyName",
      (SELECT COUNT(*)::int FROM "AccountingFile" f WHERE f."contractId"=c."id" AND f."organizationId"=c."organizationId") AS "documents",t.*
    FROM "AccountingContract" c JOIN "AccountingParty" p ON p."id"=c."partyId" AND p."organizationId"=c."organizationId"
    LEFT JOIN LATERAL (${totals(Prisma.sql`c."id"`)}) t ON TRUE
    WHERE c."organizationId"=${actor.organizationId}${byParty}
    ORDER BY COALESCE(c."signedDate",(c."createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) DESC,c."code",c."id" LIMIT 500`;
}

/** One contract with its money records (newest first). Its papers are listed by the store (GET /library?contractId=). */
export async function detail(db: Reader, actor: Actor, id: string) {
  await requireTable(db);
  const rows = await db.$queryRaw<any[]>`SELECT ${SELECT_FIELDS},p."name" AS "partyName",t.*
    FROM "AccountingContract" c JOIN "AccountingParty" p ON p."id"=c."partyId" AND p."organizationId"=c."organizationId"
    LEFT JOIN LATERAL (${totals(Prisma.sql`c."id"`)}) t ON TRUE
    WHERE c."id"=${uuid(id)} AND c."organizationId"=${actor.organizationId}`;
  if (!rows.length) throw new AccountingError("Không tìm thấy hợp đồng.", 404);
  const entries = await db.$queryRaw<any[]>`SELECT e."id",e."kind",e."title",e."party",e."amount"::text AS "amount",to_char(e."date",'YYYY-MM-DD') AS "date",e."status",e."version"
    FROM "AccountingEntry" e WHERE e."contractId"=${rows[0].id} AND e."organizationId"=${actor.organizationId}
    ORDER BY e."date" DESC,e."createdAt" DESC,e."id" LIMIT 500`;
  return { contract: rows[0], entries };
}

/**
 * Say which contract a money record belongs to (or none). Only the label changes, never the money; the record's history says
 * who changed it from what to what. A record already checked against the bank stays "đã đối chiếu": the label is not money.
 */
export async function linkEntry(tx: DB, actor: Actor, entryId: string, input: any) {
  await requireTable(tx);
  const e = await workflow.entry(tx, actor, entryId, input?.version);
  if (e.status === "CANCELLED") throw new AccountingError("Hồ sơ đã hủy: không gắn hợp đồng.", 409);
  let contractId: string | null = null;
  if (!blank(input?.contractId)) {
    const c = await tx.$queryRaw<any[]>`SELECT "id","code" FROM "AccountingContract" WHERE "id"=${uuid(input.contractId)} AND "organizationId"=${actor.organizationId}`;
    if (!c.length) throw new AccountingError("Không tìm thấy hợp đồng.", 404);
    contractId = c[0].id;
  }
  if ((e.contractId ?? null) === contractId) return { entryId: e.id as string, contractId, version: e.version as number, already: true };
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "contractId"=${contractId},"version"="version"+1,
      "reconciledVersion"=CASE WHEN "reconciledVersion"="version" THEN "version"+1 ELSE "reconciledVersion" END,"updatedAt"=NOW()
    WHERE "id"=${e.id} AND "organizationId"=${actor.organizationId}`;
  await workflow.history(tx, actor, e.id, "CONTRACT_LINK", { before: e.contractId ?? null, after: contractId });
  return { entryId: e.id as string, contractId, version: (e.version as number) + 1, already: false };
}
