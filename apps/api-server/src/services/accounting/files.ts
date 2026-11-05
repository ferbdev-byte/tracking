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
 */
import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, uuid, version } from "./rules";
import * as workflow from "./workflow";
import type { Actor } from "./workflow";

type DB = Prisma.TransactionClient;
type Reader = Pick<DB, "$queryRaw">;
export const FILE_MAX = 5 * 1024 * 1024;
export const MAX_DOCS_PER_ENTRY = 5;
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "application/pdf": ".pdf", [XLSX]: ".xlsx", [DOCX]: ".docx" };
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
export const FILE_TYPES_TEXT = "ảnh JPG/PNG, PDF, Excel (.xlsx) hoặc Word (.docx)";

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

/** Store one uploaded file (once per organisation). Returns the stored file; `already` when the same bytes were there before. */
export async function store(tx: DB, actor: Actor, file: { buffer: Buffer; originalname: string }, source: "WEB" | "MOBILE") {
  await requireTable(tx);
  const b = file.buffer;
  const mime = sniff(b);
  if (!mime)
    throw new AccountingError(`Chỉ nhận ${FILE_TYPES_TEXT}. Tệp Excel/Word đời cũ (.xls, .doc): mở rồi lưu lại dạng .xlsx, .docx.`, 400, { code: "FILE_TYPE" });
  if (b.length > FILE_MAX) throw new AccountingError("Mỗi tệp tối đa 5 MB.", 400);
  const sha256 = createHash("sha256").update(b).digest("hex");
  const name = safeName(file.originalname, mime);
  const id = randomUUID();
  const count = await tx.$executeRaw`INSERT INTO "AccountingFile" ("id","organizationId","name","mime","content","sha256","source","uploadedBy")
    VALUES (${id},${actor.organizationId},${name},${mime},${b},${sha256},${source},${actor.id}) ON CONFLICT ("organizationId","sha256") DO NOTHING`;
  if (!count) {
    const old = await tx.$queryRaw<any[]>`SELECT "id","name","mime","createdAt" FROM "AccountingFile" WHERE "organizationId"=${actor.organizationId} AND "sha256"=${sha256}`;
    return { id: old[0].id as string, name: old[0].name as string, mime: old[0].mime as string, size: b.length, sha256, already: true };
  }
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FILE_UPLOAD','AccountingFile',${id},${JSON.stringify({ name, mime, bytes: b.length, sha256, source })},NOW())`;
  return { id, name, mime, size: b.length, sha256, already: false };
}

/** The organisation's stored files, newest first: only those still waiting for a record, or all with the records they belong to. */
export async function list(db: Reader, actor: Actor, which: "waiting" | "all") {
  if (!(await hasFiles(db))) return [];
  const waiting = which === "waiting" ? Prisma.sql` AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."fileId"=f."id" AND d."organizationId"=f."organizationId")` : Prisma.empty;
  return db.$queryRaw<any[]>`SELECT f."id",f."name",f."mime",octet_length(f."content")::int AS size,f."source",f."createdAt",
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
  const rows = await db.$queryRaw<any[]>`SELECT "id","name","mime","content" FROM "AccountingFile" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId}`;
  if (!rows.length) throw new AccountingError("Không tìm thấy tệp.", 404);
  await db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FILE_VIEW','AccountingFile',${rows[0].id},${JSON.stringify({ name: rows[0].name })},NOW())`;
  return { name: rows[0].name as string, mime: rows[0].mime as string, content: Buffer.from(rows[0].content) };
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
