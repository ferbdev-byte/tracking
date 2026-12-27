/**
 * Chứng từ (master plan, Giai đoạn 4): the document inbox and one file linked to many records.
 *
 *   tải tệp lên (web hoặc điện thoại) → "Đã nhận file" → lưu trong database của công ty → "Đã lưu an toàn" → chờ gắn
 *   → gắn vào một hay nhiều hồ sơ → "Đã liên kết hồ sơ".
 *
 * Each file is stored once per organisation (the SHA-256 of its bytes is unique): uploading it again finds the stored one.
 * Linking adds an ordinary AccountingDocument row that points to the file (no second copy of the bytes), so the record's
 * document count, list, download and the "chứng từ hoặc lý do" rule work exactly as for a document uploaded on the record.
 * "Đã sao lưu offline" is never claimed: no backup agent reports on these files yet.
 *
 * Kho tài liệu (DAC-TA-WEB-CAP-CAO.md, bước 1): a stored file also says what kind of paper it is, which partner it belongs to,
 * the date written on it and a note, so a contract, a permit or an acceptance record is kept and found without any money
 * record. `library` lists the stored files together with the documents uploaded straight onto a record (those keep no kind).
 */
import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, uuid, version } from "./rules";
import * as workflow from "./workflow";
import type { Actor } from "./workflow";
import * as fileStore from "../storage/fileStore";

type DB = Prisma.TransactionClient;
type Reader = Pick<DB, "$queryRaw">;
/** The client itself (not a transaction): `store` uploads before its own short transaction. */
type Client = Pick<DB, "$queryRaw" | "$executeRaw"> & { $transaction: <T>(fn: (tx: DB) => Promise<T>) => Promise<T> };
export const FILE_MAX = 5 * 1024 * 1024;
export const MAX_DOCS_PER_ENTRY = 5;
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "application/pdf": ".pdf", [XLSX]: ".xlsx", [DOCX]: ".docx" };
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
export const FILE_TYPES_TEXT = "ảnh JPG/PNG, PDF, Excel (.xlsx) hoặc Word (.docx)";
/** What a paper in the store is (the same list as the database CHECK of 20261117090000_accounting_file_library). */
export const KINDS = ["CONTRACT", "ACCEPTANCE", "HAZARD_MANIFEST", "WEIGH_TICKET", "HANDOVER", "INVOICE", "PERMIT", "GUARANTEE", "BANK_RECEIPT", "OTHER"] as const;
export type Kind = (typeof KINDS)[number];
type Meta = { kind: Kind; partyId: string | null; docDate: string | null; note: string; contractId: string | null; expiresAt: string | null };
const NO_META: Meta = { kind: "OTHER", partyId: null, docDate: null, note: "", contractId: null, expiresAt: null };

/** What the bytes really are — never the file name or what the browser claims. Office files are zip packages named inside. */
export function sniff(b: Buffer): string | null {
  if (b.length < 4) return null;
  if (b.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (b.subarray(0, 8).equals(PNG)) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) {
    const names = b.toString("latin1");
    if (names.includes("word/document.xml")) return DOCX;
    if (names.includes("xl/workbook.xml")) return XLSX;
  }
  return null;
}

/**
 * multer 1.4 hands over the file name decoded as latin1, so "Biên nhận.jpg" arrives as "BiÃªn nháº­n.jpg". Read the same bytes
 * back as UTF-8; keep the name as it came when it was not UTF-8.
 */
export function utf8Name(name: string) {
  const s = String(name || "");
  const back = Buffer.from(s, "latin1").toString("utf8");
  return back.includes("�") ? s : back;
}

/** The original name without path or odd characters, with the extension of what the file really is. */
export function safeName(original: string, mime: string) {
  const base = (utf8Name(original).split(/[\\/]/).pop() || "chung-tu").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\.[^.]*$/, "").trim().slice(0, 150) || "chung-tu";
  return base + (EXT[mime] || "");
}

export async function hasFiles(db: Reader): Promise<boolean> {
  const r = await db.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."AccountingFile"') IS NOT NULL AS ok`;
  return !!r[0]?.ok;
}
async function requireTable(db: Reader) {
  if (!(await hasFiles(db)))
    throw new AccountingError("Máy chủ chưa cập nhật tính năng hộp chứng từ (thiếu bảng dữ liệu). Nhờ IT chạy bản cập nhật cơ sở dữ liệu.", 503, { code: "FILES_NOT_INSTALLED" });
}

/**
 * The description fields a person may set (kind, partner, date on the paper, note), checked against `base`: a field left
 * out keeps its value, an empty partner or date clears it. The partner must be one of the organisation's partners.
 */
async function cleanMeta(db: Reader, actor: Actor, input: any, base: Meta): Promise<Meta> {
  const blank = (v: unknown) => v === null || (typeof v === "string" && v.trim() === "");
  let kind = base.kind;
  if (input?.kind !== undefined) {
    if (!KINDS.includes(input.kind)) throw new AccountingError("Loại tài liệu không hợp lệ.", 400);
    kind = input.kind;
  }
  let partyId = base.partyId;
  if (input?.partyId !== undefined) {
    partyId = blank(input.partyId) ? null : uuid(input.partyId);
    if (partyId) {
      const p = await db.$queryRaw<any[]>`SELECT 1 FROM "AccountingParty" WHERE "id"=${partyId} AND "organizationId"=${actor.organizationId}`;
      if (!p.length) throw new AccountingError("Không tìm thấy đối tác.", 404);
    }
  }
  let docDate = base.docDate;
  if (input?.docDate !== undefined) {
    docDate = blank(input.docDate) ? null : String(input.docDate);
    const d = docDate ? new Date(`${docDate}T00:00:00Z`) : null;
    if (docDate && !(/^\d{4}-\d{2}-\d{2}$/.test(docDate) && d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === docDate && docDate >= "2000-01-01" && docDate <= "2100-12-31"))
      throw new AccountingError("Ngày trên giấy không hợp lệ.", 400);
  }
  let note = base.note;
  if (input?.note !== undefined) {
    note = String(input.note ?? "").trim();
    if (note.length > 500) throw new AccountingError("Ghi chú tối đa 500 ký tự.", 400);
  }
  // Hợp đồng (bước 2): the paper may belong to one of the organisation's contracts; with no partner chosen it takes the
  // contract's partner, and a partner other than the contract's is refused (a contract paper is that partner's paper).
  let contractId = base.contractId;
  if (input?.contractId !== undefined) {
    contractId = blank(input.contractId) ? null : uuid(input.contractId);
    if (contractId) {
      const c = await db.$queryRaw<any[]>`SELECT "partyId" FROM "AccountingContract" WHERE "id"=${contractId} AND "organizationId"=${actor.organizationId}`;
      if (!c.length) throw new AccountingError("Không tìm thấy hợp đồng.", 404);
      if (!partyId) partyId = c[0].partyId;
      else if (partyId !== c[0].partyId) throw new AccountingError("Hợp đồng này thuộc đối tác khác: chọn lại đối tác hoặc hợp đồng.", 400);
    }
  }
  // Bước 5: the day the paper stops being valid (permit, guarantee…), for the "sắp hết hạn" reminder.
  let expiresAt = base.expiresAt;
  if (input?.expiresAt !== undefined) {
    expiresAt = blank(input.expiresAt) ? null : String(input.expiresAt);
    const e = expiresAt ? new Date(`${expiresAt}T00:00:00Z`) : null;
    if (expiresAt && !(/^\d{4}-\d{2}-\d{2}$/.test(expiresAt) && e && !Number.isNaN(e.getTime()) && e.toISOString().slice(0, 10) === expiresAt && expiresAt >= "2000-01-01" && expiresAt <= "2100-12-31"))
      throw new AccountingError("Ngày hết hạn không hợp lệ.", 400);
  }
  return { kind, partyId, docDate, note, contractId, expiresAt };
}

/**
 * Store one uploaded file (once per organisation). Returns the stored file; `already` when the same bytes were there before —
 * then the description it was stored with is kept (change it with `describe`), so a resend never overwrites anything.
 */
export async function store(db: Client, actor: Actor, file: { buffer: Buffer; originalname: string }, source: "WEB" | "MOBILE", input: any = {}) {
  await requireTable(db);
  const b = file.buffer;
  const mime = sniff(b);
  if (!mime)
    throw new AccountingError(`Chỉ nhận ${FILE_TYPES_TEXT}. Tệp Excel/Word đời cũ (.xls, .doc): mở rồi lưu lại dạng .xlsx, .docx.`, 400, { code: "FILE_TYPE" });
  if (b.length > FILE_MAX) throw new AccountingError("Mỗi tệp tối đa 5 MB.", 400);
  const meta = await cleanMeta(db, actor, input, NO_META);
  const sha256 = createHash("sha256").update(b).digest("hex");
  const name = safeName(file.originalname, mime);
  const stored = async () => {
    const old = await db.$queryRaw<any[]>`SELECT "id","name","mime","kind","partyId",to_char("docDate",'YYYY-MM-DD') AS "docDate","note","contractId",to_char("expiresAt",'YYYY-MM-DD') AS "expiresAt" FROM "AccountingFile" WHERE "organizationId"=${actor.organizationId} AND "sha256"=${sha256}`;
    const o = old[0];
    return o && { id: o.id as string, name: o.name as string, mime: o.mime as string, size: b.length, sha256, kind: o.kind as Kind, partyId: o.partyId as string | null, docDate: o.docDate as string | null, note: o.note as string, contractId: o.contractId as string | null, expiresAt: o.expiresAt as string | null, already: true };
  };
  // the same bytes again: the stored file, nothing uploaded again
  const before = await stored();
  if (before) return before;
  // the bytes go to Drive (when connected) BEFORE the short transaction: no pooled connection waits on Google
  const at = await fileStore.save(db, actor.organizationId, { bytes: b, name, mime });
  const id = randomUUID();
  let count = 0;
  try {
    count = await db.$transaction(async (tx) => {
      const n = await tx.$executeRaw`INSERT INTO "AccountingFile" ("id","organizationId","name","mime","content","storage","externalId","byteSize","sha256","source","uploadedBy","kind","partyId","docDate","note","contractId","expiresAt")
        VALUES (${id},${actor.organizationId},${name},${mime},${at.content},${at.storage},${at.externalId},${at.byteSize},${sha256},${source},${actor.id},${meta.kind},${meta.partyId},${meta.docDate}::date,${meta.note},${meta.contractId},${meta.expiresAt}::date)
        ON CONFLICT ("organizationId","sha256") DO NOTHING`;
      if (n) await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
        VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FILE_UPLOAD','AccountingFile',${id},${JSON.stringify({ name, mime, bytes: b.length, sha256, source, storage: at.storage, ...meta })},NOW())`;
      return n;
    });
  } catch (error) {
    await fileStore.discard(db, actor.organizationId, at).catch(() => undefined);
    throw error;
  }
  if (!count) {
    // someone stored the same bytes at the same moment: theirs is kept, this Drive copy is removed
    await fileStore.discard(db, actor.organizationId, at).catch(() => undefined);
    return (await stored())!;
  }
  return { id, name, mime, size: b.length, sha256, ...meta, already: false };
}

/**
 * Change what a stored file says about itself (kind, partner, date, note). Never the bytes. The row is locked, so two people
 * saving at once wait for each other; saving the same values again changes nothing and writes nothing. Every change is in the
 * audit log with the values before and after.
 */
export async function describe(tx: DB, actor: Actor, id: string, input: any) {
  await requireTable(tx);
  const rows = await tx.$queryRaw<any[]>`SELECT "id","kind","partyId",to_char("docDate",'YYYY-MM-DD') AS "docDate","note","contractId",to_char("expiresAt",'YYYY-MM-DD') AS "expiresAt" FROM "AccountingFile"
    WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy tệp.", 404);
  const before: Meta = { kind: rows[0].kind, partyId: rows[0].partyId, docDate: rows[0].docDate, note: rows[0].note, contractId: rows[0].contractId, expiresAt: rows[0].expiresAt };
  const after = await cleanMeta(tx, actor, input, before);
  if (JSON.stringify(after) === JSON.stringify(before)) return { id: rows[0].id as string, ...after, already: true };
  await tx.$executeRaw`UPDATE "AccountingFile" SET "kind"=${after.kind},"partyId"=${after.partyId},"docDate"=${after.docDate}::date,"note"=${after.note},"contractId"=${after.contractId},"expiresAt"=${after.expiresAt}::date
    WHERE "id"=${rows[0].id} AND "organizationId"=${actor.organizationId}`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FILE_DESCRIBE','AccountingFile',${rows[0].id},${JSON.stringify({ before, after })},NOW())`;
  return { id: rows[0].id as string, ...after, already: false };
}

// Accent-insensitive search without a database extension: fold Vietnamese letters to ASCII on both sides.
// Upper-case letters are listed too: lower() in a database with the C locale leaves "Đ" and "Ố" as they are.
const FOLD_LOWER = "àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ";
const FOLD_TO_LOWER = "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd";
const FOLD_FROM = FOLD_LOWER + FOLD_LOWER.toUpperCase();
const FOLD_TO = FOLD_TO_LOWER + FOLD_TO_LOWER;
export const fold = (column: Prisma.Sql) => Prisma.sql`translate(lower(${column}),${FOLD_FROM},${FOLD_TO})`;
export const LIBRARY_PAGE = 50;

/**
 * Kho tài liệu: every paper of the organisation, newest first, 50 a page — the stored files (with their description and the
 * records they are linked to) and the documents uploaded straight onto a record (origin ENTRY: no kind, the record is the
 * link). Filters: status (waiting = a stored file linked to nothing; linked), kind, partner (the file's, or a linked record's),
 * month (the date on the paper, else the record date, else the upload day in Vietnam), and words (name, note, partner, record
 * title; accents optional) or an amount (a linked record of exactly that amount).
 */
export async function library(db: Reader, actor: Actor, query: any) {
  if (!(await hasFiles(db))) return { data: [], hasMore: false };
  const page = Number(query?.page || 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new AccountingError("Trang không hợp lệ.", 400);
  const rows = await items(db, actor, query, LIBRARY_PAGE + 1, page * LIBRARY_PAGE);
  return { data: rows.slice(0, LIBRARY_PAGE), hasMore: rows.length > LIBRARY_PAGE };
}

/** The papers matching the store's filters (see `library`), plus: year (YYYY) and entryId (the papers of one record). */
async function items(db: Reader, actor: Actor, query: any, limit: number, offset: number) {
  const status = query?.status === "waiting" || query?.status === "linked" ? query.status : "all";
  if (query?.kind && !KINDS.includes(query.kind)) throw new AccountingError("Loại tài liệu không hợp lệ.", 400);
  const kind: string = query?.kind || "";
  const partyId = query?.partyId ? uuid(query.partyId) : "";
  const contractId = query?.contractId ? uuid(query.contractId) : "";
  const month = String(query?.month || "");
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new AccountingError("Tháng không hợp lệ.", 400);
  const year = String(query?.year || "");
  if (year && !/^(20\d\d|2100)$/.test(year)) throw new AccountingError("Năm không hợp lệ.", 400);
  const entryId = query?.entryId ? uuid(query.entryId) : "";
  const words = String(query?.q || "").trim().slice(0, 100);
  const org = actor.organizationId;
  const where: Prisma.Sql[] = [];
  if (status === "waiting") where.push(Prisma.sql`i."origin"='FILE' AND json_array_length(i."links")=0`);
  if (status === "linked") where.push(Prisma.sql`json_array_length(i."links")>0`);
  if (kind) where.push(Prisma.sql`i."kind"=${kind}`);
  if (partyId) where.push(Prisma.sql`(i."partyId"=${partyId} OR EXISTS (SELECT 1 FROM json_array_elements(i."links") l WHERE l->>'partyId'=${partyId}))`);
  if (contractId) where.push(Prisma.sql`(i."contractId"=${contractId} OR EXISTS (SELECT 1 FROM json_array_elements(i."links") l WHERE l->>'contractId'=${contractId}))`);
  if (month) where.push(Prisma.sql`to_char(i."day",'YYYY-MM')=${month}`);
  if (year) where.push(Prisma.sql`to_char(i."day",'YYYY')=${year}`);
  // bước 5: papers whose validity ends within 30 days (or already ended)
  if (query?.expiring === "1") where.push(Prisma.sql`i."expiresAt" IS NOT NULL AND i."expiresAt"::date<=((NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+30)`);
  if (entryId) where.push(Prisma.sql`EXISTS (SELECT 1 FROM json_array_elements(i."links") l WHERE l->>'entryId'=${entryId})`);
  if (words) {
    const digits = words.replace(/[.,\s]/g, "");
    if (/^\d{1,15}$/.test(digits)) {
      where.push(Prisma.sql`EXISTS (SELECT 1 FROM json_array_elements(i."links") l WHERE l->>'amount'=${String(BigInt(digits))})`);
    } else {
      const like = `%${normalizeWords(words).replace(/[\\%_]/g, "\\$&")}%`;
      where.push(Prisma.sql`(${fold(Prisma.sql`i."name"`)} LIKE ${like} OR ${fold(Prisma.sql`i."note"`)} LIKE ${like} OR ${fold(Prisma.sql`COALESCE(i."partyName",'')`)} LIKE ${like}
        OR EXISTS (SELECT 1 FROM json_array_elements(i."links") l WHERE ${fold(Prisma.sql`(l->>'title')`)} LIKE ${like}))`);
    }
  }
  const filter = where.length ? Prisma.sql` WHERE ${Prisma.join(where, " AND ")}` : Prisma.empty;
  const link = (e: Prisma.Sql) => Prisma.sql`json_build_object('entryId',${e}."id",'title',${e}."title",'amount',${e}."amount"::text,'date',to_char(${e}."date",'YYYY-MM-DD'),'partyId',${e}."partyId",'contractId',${e}."contractId")`;
  const name = (u: Prisma.Sql) => Prisma.sql`COALESCE(NULLIF(TRIM(${u}."fullName"),''),${u}."username")`;
  const rows = await db.$queryRaw<any[]>`WITH items AS (
      SELECT 'FILE'::text AS "origin",f."id",f."name",f."mime",COALESCE(octet_length(f."content"),f."byteSize")::int AS "size",f."kind",f."partyId",p."name" AS "partyName",
        to_char(f."docDate",'YYYY-MM-DD') AS "docDate",f."note",f."source",f."createdAt",${name(Prisma.sql`u`)} AS "uploadedByName",
        f."contractId",k."code" AS "contractCode",to_char(f."expiresAt",'YYYY-MM-DD') AS "expiresAt",
        COALESCE((SELECT json_agg(${link(Prisma.sql`e`)} ORDER BY d."createdAt")
          FROM "AccountingDocument" d JOIN "AccountingEntry" e ON e."id"=d."entryId" AND e."organizationId"=d."organizationId"
          WHERE d."fileId"=f."id" AND d."organizationId"=f."organizationId"),'[]'::json) AS "links",
        COALESCE(f."docDate",(f."createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS "day"
      FROM "AccountingFile" f JOIN "User" u ON u."id"=f."uploadedBy"
        LEFT JOIN "AccountingParty" p ON p."id"=f."partyId" AND p."organizationId"=f."organizationId"
        LEFT JOIN "AccountingContract" k ON k."id"=f."contractId" AND k."organizationId"=f."organizationId"
      WHERE f."organizationId"=${org}
      UNION ALL
      SELECT 'ENTRY'::text,d."id",d."name",d."mime",COALESCE(octet_length(d."content"),d."byteSize")::int,NULL,e."partyId",COALESCE(p."name",NULLIF(e."party",'')),
        to_char(e."date",'YYYY-MM-DD'),'',NULL::text,d."createdAt",
        (SELECT ${name(Prisma.sql`hu`)} FROM "AccountingHistory" h JOIN "User" hu ON hu."id"=h."actorId"
          WHERE h."entryId"=d."entryId" AND h."organizationId"=d."organizationId" AND h."action"='DOCUMENT_ADD' AND h."detail"->>'sha256'=d."sha256"
          ORDER BY h."createdAt" LIMIT 1),
        e."contractId",k."code",NULL::text,
        json_build_array(${link(Prisma.sql`e`)}),e."date"
      FROM "AccountingDocument" d JOIN "AccountingEntry" e ON e."id"=d."entryId" AND e."organizationId"=d."organizationId"
        LEFT JOIN "AccountingParty" p ON p."id"=e."partyId" AND p."organizationId"=e."organizationId"
        LEFT JOIN "AccountingContract" k ON k."id"=e."contractId" AND k."organizationId"=e."organizationId"
      WHERE d."organizationId"=${org} AND d."fileId" IS NULL
    )
    SELECT i."origin",i."id",i."name",i."mime",i."size",i."kind",i."partyId",i."partyName",i."docDate",i."note",i."source",i."createdAt",i."uploadedByName",
      i."contractId",i."contractCode",i."expiresAt",i."links"
    FROM items i${filter}
    ORDER BY i."createdAt" DESC,i."id" LIMIT ${limit} OFFSET ${offset}`;
  return rows;
}

export const BUNDLE_MAX_FILES = 200;
export const BUNDLE_MAX_BYTES = 80 * 1024 * 1024;
const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const zipName = (i: number, name: string) => `${String(i + 1).padStart(3, "0")} - ${name.replace(/[\\/:*?"<>|]/g, "_")}`;

/**
 * Tải bộ hồ sơ (DAC-TA-WEB-CAP-CAO.md, bước 3): the papers matching the store's filters as one ZIP, oldest first, numbered,
 * with a table of contents (00-MUC-LUC.csv, opens in Excel) saying for each paper its kind, partner, contract, date, note,
 * the records it belongs to and who uploaded it. Checked before anything is sent: at most 200 papers and 80 MB (narrow the
 * filters otherwise). Who took which bundle is written to the audit log. The files go out one at a time.
 */
export async function bundle(db: Pick<DB, "$queryRaw" | "$executeRaw">, actor: Actor, query: any) {
  if (!(await hasFiles(db))) throw new AccountingError("Chưa có tài liệu nào.", 404);
  const rows = (await items(db, actor, query, BUNDLE_MAX_FILES + 1, 0)).reverse();
  if (!rows.length) throw new AccountingError("Không có tài liệu nào khớp bộ lọc.", 404);
  const bytes = rows.reduce((s, r) => s + Number(r.size || 0), 0);
  if (rows.length > BUNDLE_MAX_FILES || bytes > BUNDLE_MAX_BYTES)
    throw new AccountingError(`Bộ hồ sơ quá lớn (hơn ${BUNDLE_MAX_FILES} tệp hoặc ${BUNDLE_MAX_BYTES / 1024 / 1024} MB). Lọc hẹp lại theo tháng, xã hoặc hợp đồng rồi tải từng phần.`, 413, { code: "BUNDLE_TOO_LARGE" });
  const filters = Object.fromEntries(["status", "kind", "partyId", "contractId", "month", "year", "entryId", "q"].filter((k) => query?.[k]).map((k) => [k, String(query[k]).slice(0, 100)]));
  await db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_LIBRARY_BUNDLE','AccountingFile',NULL,${JSON.stringify({ filters, files: rows.length, bytes })},NOW())`;
  const head = ["STT", "Tên trong gói", "Tên tệp", "Loại", "Đối tác", "Hợp đồng", "Ngày trên giấy", "Ghi chú", "Khoản thu chi", "Người tải lên", "Lúc tải lên"];
  const label = (k: string | null) => (k ? KIND_LABELS[k as Kind] ?? k : "Chứng từ của khoản thu chi");
  const lines = rows.map((r, i) => [i + 1, zipName(i, r.name), r.name, label(r.kind), r.partyName ?? "", r.contractCode ?? "", r.docDate ?? "", r.note ?? "",
    (r.links || []).map((l: any) => `${l.title} · ${l.amount} đ · ${l.date}`).join(" | "), r.uploadedByName ?? "",
    new Date(r.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })].map(csvCell).join(","));
  const contents = Buffer.from("﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n", "utf8");
  /** The bytes of each paper, read one at a time (never all at once). */
  async function content(r: any): Promise<Buffer> {
    const got = r.origin === "FILE"
      ? await db.$queryRaw<any[]>`SELECT "content","storage","externalId","sha256" FROM "AccountingFile" WHERE "id"=${r.id} AND "organizationId"=${actor.organizationId}`
      : await db.$queryRaw<any[]>`SELECT "content","storage","externalId","sha256" FROM "AccountingDocument" WHERE "id"=${r.id} AND "organizationId"=${actor.organizationId}`;
    return got[0] ? fileStore.load(db, actor.organizationId, got[0]) : Buffer.alloc(0);
  }
  return { rows, bytes, contents, content, name: (i: number) => zipName(i, rows[i].name) };
}
/** The kinds in words, for the table of contents (the web shows the same words). */
const KIND_LABELS: Record<Kind, string> = {
  CONTRACT: "Hợp đồng, phụ lục", ACCEPTANCE: "Biên bản nghiệm thu, xác nhận khối lượng", HAZARD_MANIFEST: "Chứng từ chất thải nguy hại",
  WEIGH_TICKET: "Phiếu cân", HANDOVER: "Biên bản giao nhận", INVOICE: "Hóa đơn", PERMIT: "Giấy phép, hồ sơ năng lực",
  GUARANTEE: "Bảo lãnh, bảo đảm hợp đồng", BANK_RECEIPT: "Sao kê, biên lai", OTHER: "Khác",
};

/** The search words folded the way the database side is folded (lower case, Vietnamese letters to ASCII). */
export function normalizeWords(s: string) {
  return s.normalize("NFC").toLowerCase().split("").map((ch) => { const i = FOLD_FROM.indexOf(ch); return i >= 0 ? FOLD_TO[i] : ch; }).join("");
}

/** The organisation's stored files, newest first: only those still waiting for a record, or all with the records they belong to. */
export async function list(db: Reader, actor: Actor, which: "waiting" | "all") {
  if (!(await hasFiles(db))) return [];
  const waiting = which === "waiting" ? Prisma.sql` AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."fileId"=f."id" AND d."organizationId"=f."organizationId")` : Prisma.empty;
  return db.$queryRaw<any[]>`SELECT f."id",f."name",f."mime",COALESCE(octet_length(f."content"),f."byteSize")::int AS size,f."source",f."createdAt",f."bankTransactionId",
      COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "uploadedByName",
      COALESCE((SELECT json_agg(json_build_object('entryId',d."entryId",'title',e."title",'amount',e."amount"::text) ORDER BY d."createdAt")
        FROM "AccountingDocument" d JOIN "AccountingEntry" e ON e."id"=d."entryId" AND e."organizationId"=d."organizationId"
        WHERE d."fileId"=f."id" AND d."organizationId"=f."organizationId"),'[]'::json) AS links
    FROM "AccountingFile" f JOIN "User" u ON u."id"=f."uploadedBy"
    WHERE f."organizationId"=${actor.organizationId}${waiting}
    ORDER BY f."createdAt" DESC,f."id" LIMIT 100`;
}

/** One stored file's bytes, for opening it (every view is written to the audit log). */
export async function read(db: Pick<DB, "$queryRaw" | "$executeRaw">, actor: Actor, id: string) {
  await requireTable(db);
  const rows = await db.$queryRaw<any[]>`SELECT "id","name","mime","content","storage","externalId","sha256" FROM "AccountingFile" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId}`;
  if (!rows.length) throw new AccountingError("Không tìm thấy tệp.", 404);
  const content = await fileStore.load(db, actor.organizationId, rows[0]);
  await db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FILE_VIEW','AccountingFile',${rows[0].id},${JSON.stringify({ name: rows[0].name })},NOW())`;
  return { name: rows[0].name as string, mime: rows[0].mime as string, content };
}

/**
 * Link a stored file to a record (the record the person is looking at, at its version). The same file linked twice to the same
 * record changes nothing; a cancelled record or one with 5 documents takes no more. The record's history says who linked what.
 */
export async function link(tx: DB, actor: Actor, fileId: string, input: any) {
  await requireTable(tx);
  const files = await tx.$queryRaw<any[]>`SELECT "id","name","mime","sha256" FROM "AccountingFile" WHERE "id"=${uuid(fileId)} AND "organizationId"=${actor.organizationId}`;
  if (!files.length) throw new AccountingError("Không tìm thấy tệp.", 404);
  const f = files[0];
  // lock the record first: two links at the same moment wait for each other
  const e = await workflow.entry(tx, actor, uuid(input?.entryId), workflow.LOCK_ONLY);
  const same = await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingDocument" WHERE "entryId"=${e.id} AND "organizationId"=${actor.organizationId} AND ("fileId"=${f.id} OR "sha256"=${f.sha256}) LIMIT 1`;
  if (same.length) return { already: true, documentId: same[0].id as string, entryId: e.id as string };
  if (e.version !== version(input?.version)) throw await workflow.staleVersion(tx, actor, e);
  if (e.status === "CANCELLED") throw new AccountingError("Hồ sơ đã hủy: không gắn thêm chứng từ.", 409);
  const count = await tx.$queryRaw<any[]>`SELECT COUNT(*)::int AS count FROM "AccountingDocument" WHERE "entryId"=${e.id} AND "organizationId"=${actor.organizationId}`;
  if (count[0].count >= MAX_DOCS_PER_ENTRY) throw new AccountingError(`Mỗi hồ sơ tối đa ${MAX_DOCS_PER_ENTRY} chứng từ.`, 409);
  const documentId = randomUUID();
  await tx.$executeRaw`INSERT INTO "AccountingDocument" ("id","entryId","organizationId","name","mime","content","sha256","fileId")
    VALUES (${documentId},${e.id},${actor.organizationId},${f.name},${f.mime},NULL,${f.sha256},${f.id})`;
  await tx.$executeRaw`UPDATE "AccountingEntry" SET "version"="version"+1,"updatedAt"=NOW() WHERE "id"=${e.id} AND "organizationId"=${actor.organizationId}`;
  await workflow.history(tx, actor, e.id, "DOCUMENT_LINK", { fileId: f.id, name: f.name, mime: f.mime, sha256: f.sha256 });
  return { already: false, documentId, entryId: e.id as string };
}
