/**
 * Chụp hóa đơn (B116 GĐ1, Đề xuất 5): the accountant photographs a receipt on the phone (one or several pages, each a file in
 * the document inbox), the machine reads it, finds the ACB lines it could pay for (money out, same amount, near the date), and
 * the person pairs it with one ("Đúng, lưu") or leaves it in "Chờ ghép" (the inbox, unpaired).
 *
 * Nothing is recorded and no money moves here. Pairing only remembers which line the photo belongs to. When that line has a
 * record, or later gets one (createEntryFromLine), the photo is attached to the record as an ordinary document (files.link).
 * Who sees which lines is the same as Biến động ACB: the SUPER_ADMIN every company account, a keeper only the account they keep.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, isAccountingOwner, uuid } from "./rules";
import type { Actor } from "./workflow";
import { isKeptBy, keeperError } from "./keeper";
import * as files from "./files";
import * as fileStore from "../storage/fileStore";
import type { ScanResult } from "./receiptScan";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
/** Days either side of the date read on the receipt. shortcut: a constant; make it a setting if receipts are often dated further from the transfer. */
export const MATCH_DAYS = 3;
/** Without a date on the receipt, look this many days back from today. */
export const NO_DATE_DAYS = 31;
const SHOWN = 5;
const REAL_LINE = Prisma.sql`b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')`;
const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * ACB lines a receipt of this amount could belong to: money out, exactly this amount, within MATCH_DAYS of the receipt's date,
 * a label that can carry a receipt (not yet known, expense, purchase, advance), and no paper yet (no photo paired, no document on
 * its record). Closest date first.
 */
export async function candidates(db: DB, actor: Actor, input: { amount?: unknown; date?: unknown }) {
  const amount = String(input?.amount ?? "");
  if (!/^[1-9]\d{0,11}$/.test(amount)) throw new AccountingError("Số tiền không hợp lệ.", 400, { code: "AMOUNT" });
  const day = DAY.test(String(input?.date ?? "")) ? String(input.date) : null;
  const today = vnToday();
  const owner = isAccountingOwner(actor.role);
  return db.$queryRaw<any[]>`SELECT b."id",b."accountId",a."name" AS "accountName",b."date"::text AS "date",b."amount"::text AS "amount",
      LEFT(b."description",200) AS "description",b."reference",b."classification",m."entryId"
    FROM "AccountingBankTransaction" b
    JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
    LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId"
    WHERE b."organizationId"=${actor.organizationId} AND ${REAL_LINE} AND b."direction"='OUT' AND b."amount"=${amount}::bigint
      AND b."classification" IN ('UNCLASSIFIED','EXPENSE','PURCHASE','ADVANCE')
      AND a."type"='BANK' AND a."bookTreatment"='COMPANY' AND a."isActive"=TRUE AND (${owner} OR a."keeperUserId"=${actor.id})
      AND b."date">=COALESCE(${day}::date-${MATCH_DAYS}::int, ${today}::date-${NO_DATE_DAYS}::int)
      AND b."date"<=COALESCE(${day}::date+${MATCH_DAYS}::int, ${today}::date)
      AND NOT EXISTS (SELECT 1 FROM "AccountingFile" f WHERE f."bankTransactionId"=b."id" AND f."organizationId"=b."organizationId")
      AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."entryId"=m."entryId" AND d."organizationId"=b."organizationId")
    ORDER BY ABS(b."date"-COALESCE(${day}::date,b."date")),b."date" DESC,b."id"
    LIMIT ${SHOWN}`;
}

/**
 * Read one inbox file (the receipt), then look for its ACB lines. The photo goes to the reading service, so every reading is in
 * the audit log (who, which file). The reading is only a suggestion: nothing is filled in or saved from it.
 */
export async function scanFile(db: DB, actor: Actor, fileId: string, scan: (content: Buffer, mime: string, today: string) => Promise<ScanResult>) {
  const rows = await db.$queryRaw<any[]>`SELECT "id","name","mime","content","storage","externalId" FROM "AccountingFile" WHERE "id"=${uuid(fileId)} AND "organizationId"=${actor.organizationId}`;
  if (!rows.length) throw new AccountingError("Không tìm thấy tệp.", 404);
  const f = rows[0];
  if (!["image/jpeg", "image/png", "application/pdf"].includes(f.mime)) throw new AccountingError("Chỉ đọc được ảnh hoặc PDF.", 400, { code: "SCAN_TYPE" });
  const content = await fileStore.load(db, actor.organizationId, f);
  await db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_FILE_SCAN','AccountingFile',${f.id},${JSON.stringify({ name: f.name })},NOW())`;
  const reading = await scan(content, f.mime, vnToday());
  const matches = reading.amount ? await candidates(db, actor, { amount: reading.amount, date: reading.date }) : [];
  return { reading, matches };
}

/** Attach one paired file to a record at the record's current version (files.link keeps its own rules: 5 papers, not cancelled). */
async function attach(tx: Prisma.TransactionClient, actor: Actor, fileId: string, entryId: string) {
  const v = await tx.$queryRaw<any[]>`SELECT "version" FROM "AccountingEntry" WHERE "id"=${entryId} AND "organizationId"=${actor.organizationId}`;
  if (!v.length) return null;
  return files.link(tx, actor, fileId, { entryId, version: v[0].version });
}

/**
 * "Đúng, lưu": this file is the receipt of this ACB line. The same press again changes nothing; a file already paired with
 * another line is refused (so two people cannot pair one photo twice). When the line already has its record, the photo is
 * attached to that record in the same transaction.
 */
export async function pair(tx: Prisma.TransactionClient, actor: Actor, fileId: string, input: any) {
  const org = actor.organizationId;
  const found = await tx.$queryRaw<any[]>`SELECT "id","bankTransactionId" FROM "AccountingFile" WHERE "id"=${uuid(fileId)} AND "organizationId"=${org} FOR UPDATE`;
  if (!found.length) throw new AccountingError("Không tìm thấy tệp.", 404);
  const f = found[0];
  const lines = await tx.$queryRaw<any[]>`SELECT b."id",b."direction",b."classification",a."type",a."bookTreatment",a."isActive",a."keeperUserId",m."entryId"
    FROM "AccountingBankTransaction" b
    LEFT JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
    LEFT JOIN "AccountingMovement" m ON m."id"=b."movementId" AND m."organizationId"=b."organizationId"
    WHERE b."id"=${uuid(input?.lineId)} AND b."organizationId"=${org} AND ${REAL_LINE} FOR UPDATE OF b`;
  const line = lines[0];
  if (!line) throw new AccountingError("Không tìm thấy giao dịch, hoặc giao dịch chưa được xác minh.", 404);
  // the same check as Biến động ACB, before anything about the line is said
  if (!isAccountingOwner(actor.role) && !isKeptBy(line, actor.id)) throw keeperError();
  if (line.direction !== "OUT" || line.classification === "PERSONAL")
    throw new AccountingError("Chỉ ghép hóa đơn với khoản tiền ra của công ty.", 409, { code: "NOT_SPENDING" });
  if (f.bankTransactionId && f.bankTransactionId !== line.id)
    throw new AccountingError("Ảnh này đã ghép với một dòng ACB khác.", 409, { code: "PAIRED_ELSEWHERE" });
  const already = f.bankTransactionId === line.id;
  if (!already) {
    await tx.$executeRaw`UPDATE "AccountingFile" SET "bankTransactionId"=${line.id} WHERE "id"=${f.id} AND "organizationId"=${org}`;
    await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${org},${line.id},${actor.id},'RECEIPT_PAIR',${JSON.stringify({ fileId: f.id })}::jsonb)`;
    await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
      VALUES (${randomUUID()},${org},${actor.id},'ACCOUNTING_FILE_PAIR','AccountingFile',${f.id},${JSON.stringify({ bankTransactionId: line.id })},NOW())`;
  }
  const linked = line.entryId ? await attach(tx, actor, f.id, line.entryId) : null;
  return { fileId: f.id as string, lineId: line.id as string, already, entryId: (line.entryId as string | null) ?? null, documentId: linked?.documentId ?? null };
}

/** After a line becomes a record: the photos paired with it are attached to that record (at most the record's paper limit). */
export async function attachPaired(tx: Prisma.TransactionClient, actor: Actor, lineId: string, entryId: string) {
  const paired = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AccountingFile" WHERE "organizationId"=${actor.organizationId} AND "bankTransactionId"=${lineId}
    ORDER BY "createdAt","id" LIMIT ${files.MAX_DOCS_PER_ENTRY}`;
  for (const p of paired) await attach(tx, actor, p.id, entryId);
  return paired.length;
}
