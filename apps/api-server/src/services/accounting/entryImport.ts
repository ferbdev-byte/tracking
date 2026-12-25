/**
 * "Chứng từ & dữ liệu" › Nhập thu chi / công nợ từ Excel (master plan, Giai đoạn 2).
 *
 *   tải tệp lên (web đọc tệp, không gửi tệp) → xem trước → ánh xạ cột → kiểm lỗi / trùng → "Nhập dữ liệu" → hồ sơ thật.
 *
 * Nothing is written on upload or preview. The confirmed import writes ordinary AccountingEntry records through the normal
 * workflow (create → POST, and the payment line when the row says it was paid), so imported records follow the same rules,
 * history, money figures and bank matching as records typed by hand. There is no second operational database: the import
 * tables only remember where each record came from (file name, SHA-256, who, when, row number) and what each row became.
 *
 * Duplicates:
 *  - a row whose content was already imported (any file, any time) is skipped: the partial unique index makes that permanent;
 *  - a row that looks like a record already in the books (same direction, amount and person, ±3 days) or like an earlier row
 *    of the same file is held back unless the accountant ticks "Vẫn nhập" for that row;
 *  - sending the same confirmation twice (double click, retry) returns the first result and writes nothing more.
 */
import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, date as day, direction, text, uuid } from "./rules";
import * as workflow from "./workflow";
import type { Actor } from "./workflow";
import { exactKey, normalizeName, NO_PARTY_LABEL } from "./parties";
import { stableId } from "./salaryAdvanceHook";
import { DEBT_KINDS, scrapOn } from "./features";

type DB = Prisma.TransactionClient;
type Reader = Pick<DB, "$queryRaw">;
export const MAX_IMPORT_ROWS = 500;
export const IMPORT_KINDS = ["INCOME", "EXPENSE", "RECEIVABLE", "PAYABLE"];
const SOURCES = ["EXCEL", "CSV", "GOOGLE_SHEETS_EXPORT"];
const KIND_VI: Record<string, string> = { INCOME: "Thu", EXPENSE: "Chi", RECEIVABLE: "Phải thu", PAYABLE: "Phải trả" };
const NEEDS_DOCUMENT = ["EXPENSE", "PAYABLE"];
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const vnDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const vnd = (n: bigint | string) => `${BigInt(n).toLocaleString("vi-VN")} đ`;
export const importNoDocument = (fileName: string, line: number) =>
  `Nhập từ tệp ${fileName || "Excel"}, dòng ${line}; chứng từ gốc bổ sung sau.`;

export type RowStatus = "NEW" | "DUPLICATE" | "SUSPECT" | "INVALID";
export type ImportRow = {
  line: number;
  kind: string;
  date: string;
  title: string;
  party: string; // "" = không có đối tượng (thu/chi)
  amount: bigint;
  category: string;
  dueDate: string | null;
  paid: boolean;
  method: "CASH" | "BANK" | null;
  reference: string;
  note: string;
};
export type Item = { line: number; status: RowStatus; message: string; warnings: string[]; rowHash: string; row?: ImportRow; entryId?: string };

class RowProblem extends Error {}
const str = (v: unknown, max: number, label: string, required = false) => {
  const s = v === undefined || v === null ? "" : typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : null;
  if (s === null) throw new RowProblem(`${label} không hợp lệ.`);
  if (required && !s) throw new RowProblem(`Thiếu ${label.toLowerCase()}.`);
  if (s.length > max) throw new RowProblem(`${label} quá dài (tối đa ${max} ký tự).`);
  return s;
};

/** One row exactly as the server will store it. The page already turned cells into plain values; nothing is guessed here. */
export function parseRow(raw: any): ImportRow {
  if (!raw || typeof raw !== "object") throw new RowProblem("Dòng không hợp lệ.");
  // the page could not read this row (a word or number it did not understand): logged as an error with that reason, never imported
  if (typeof raw.problem === "string" && raw.problem.trim()) throw new RowProblem(raw.problem.trim().slice(0, 300));
  const line = Number(raw.line);
  if (!IMPORT_KINDS.includes(raw.kind)) throw new RowProblem("Loại phải là Thu, Chi, Phải thu hoặc Phải trả.");
  const kind = raw.kind as string;
  if (DEBT_KINDS.includes(kind) && !scrapOn()) throw new RowProblem("Phần công nợ đã ngừng nên không nhập dòng Phải thu, Phải trả."); // B242
  let date: string;
  try {
    date = day(raw.date);
  } catch {
    throw new RowProblem("Ngày không hợp lệ (dùng ngày/tháng/năm, 2000–2099).");
  }
  const title = str(raw.title, 200, "Nội dung", true);
  const party = str(raw.party, 200, "Người nhận / người trả");
  if (!party && !["INCOME", "EXPENSE"].includes(kind)) throw new RowProblem("Công nợ cần tên người hoặc đơn vị.");
  if (typeof raw.amount !== "string" || !/^[1-9]\d{0,11}$/.test(raw.amount))
    throw new RowProblem("Số tiền phải là số nguyên dương VND, tối đa 999.999.999.999.");
  const category = str(raw.category, 100, "Nhóm") || "Khác";
  let dueDate: string | null = null;
  if (raw.dueDate) {
    try {
      dueDate = day(raw.dueDate);
    } catch {
      throw new RowProblem("Hạn thanh toán không hợp lệ.");
    }
  }
  if (["RECEIVABLE", "PAYABLE"].includes(kind) && !dueDate) throw new RowProblem("Công nợ cần hạn thanh toán (cột Hạn).");
  const paid = raw.paid === true;
  const method = raw.method === "CASH" || raw.method === "BANK" ? raw.method : null;
  if (paid && !method) throw new RowProblem("Ghi là đã thanh toán nhưng chưa rõ tiền mặt hay chuyển khoản.");
  if (paid && date > today()) throw new RowProblem("Ngày trong tương lai nên chưa ghi được là đã thanh toán.");
  return {
    line, kind, date, title, party, amount: BigInt(raw.amount), category, dueDate, paid, method: paid ? method : null,
    reference: str(raw.reference, 100, "Số chứng từ"), note: str(raw.note, 2000, "Ghi chú"),
  };
}

/** The duplicate key: what the record IS (kind, date, amount, person, content, document number), not how it was paid. */
const contentKey = (org: string, r: ImportRow) =>
  JSON.stringify([org, r.kind, r.date, String(r.amount), exactKey(r.party), exactKey(r.title), exactKey(r.reference)]);
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function checkLines(rows: unknown): any[] {
  if (!Array.isArray(rows) || !rows.length) throw new AccountingError("Chưa có dòng nào để nhập.", 400);
  if (rows.length > MAX_IMPORT_ROWS) throw new AccountingError(`Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} dòng. Chia tệp thành nhiều phần.`, 400);
  const seen = new Set<number>();
  for (const r of rows as any[]) {
    const line = Number(r?.line);
    if (!Number.isSafeInteger(line) || line < 1 || line > 1000000 || seen.has(line))
      throw new AccountingError("Số dòng trong tệp không hợp lệ. Tải lại tệp rồi thử lại.", 400);
    seen.add(line);
  }
  return rows as any[];
}

export async function hasImportTables(db: Reader): Promise<boolean> {
  const r = await db.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."AccountingImportRow"') IS NOT NULL AS ok`;
  return !!r[0]?.ok;
}
async function requireTables(db: Reader) {
  if (!(await hasImportTables(db)))
    throw new AccountingError("Máy chủ chưa cập nhật tính năng nhập Excel (thiếu bảng dữ liệu). Nhờ IT chạy bản cập nhật cơ sở dữ liệu.", 503, { code: "IMPORT_NOT_INSTALLED" });
}

/** Read-only: what an import of these rows would do. Used by the preview and again, inside the lock, by the real import. */
export async function analyse(db: Reader, actor: Actor, rows: unknown): Promise<Item[]> {
  const list = checkLines(rows);
  const org = actor.organizationId;
  const ordinals = new Map<string, number[]>();
  const items: Item[] = list.map((raw) => {
    const line = Number(raw.line);
    let row: ImportRow;
    try {
      row = parseRow(raw);
    } catch (e: any) {
      if (!(e instanceof RowProblem)) throw e;
      return { line, status: "INVALID", message: e.message, warnings: [], rowHash: sha(JSON.stringify([org, "INVALID", line, raw])) };
    }
    const key = contentKey(org, row);
    const earlier = ordinals.get(key) ?? [];
    ordinals.set(key, [...earlier, line]);
    // identical rows in one file get their own hash (1st, 2nd…), so the same file imported again matches row for row
    const item: Item = { line, status: "NEW", message: "Sẽ được nhập.", warnings: [], rowHash: sha(`${key}|${earlier.length + 1}`), row };
    if (earlier.length) {
      item.status = "SUSPECT";
      item.message = `Giống hệt dòng ${earlier[0]} trong cùng tệp. Chỉ nhập nếu đây là hai khoản khác nhau.`;
    }
    return item;
  });

  const hashes = items.filter((i) => i.row).map((i) => i.rowHash);
  const done = hashes.length
    ? await db.$queryRaw<any[]>`SELECT r."rowHash",r."rowNumber",r."entryId",i."fileName",to_char(i."createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY') AS day,e."status"
        FROM "AccountingImportRow" r JOIN "AccountingImport" i ON i."id"=r."importId" AND i."organizationId"=r."organizationId"
        LEFT JOIN "AccountingEntry" e ON e."id"=r."entryId" AND e."organizationId"=r."organizationId"
        WHERE r."organizationId"=${org} AND r."outcome"='CREATED' AND r."rowHash" = ANY(${hashes}::text[])`
    : [];
  const byHash = new Map(done.map((d) => [d.rowHash, d]));
  for (const i of items) {
    const d = byHash.get(i.rowHash);
    if (!d) continue;
    i.status = "DUPLICATE";
    i.entryId = d.entryId;
    i.message = `Đã nhập ngày ${d.day} từ tệp “${d.fileName}” (dòng ${d.rowNumber})${d.status === "CANCELLED" ? ", hồ sơ đó đã hủy" : ""}. Bỏ qua.`;
  }

  // records already in the books (typed by hand or imported with other wording): same direction, amount and person, ±3 days
  const fresh = items.filter((i) => i.status === "NEW" && i.row) as Array<Item & { row: ImportRow }>;
  if (fresh.length) {
    const amounts = [...new Set(fresh.map((i) => String(i.row.amount)))];
    const dates = fresh.map((i) => i.row.date).sort();
    const existing = await db.$queryRaw<any[]>`SELECT "id","kind","title","party","amount"::text AS amount,to_char("date",'YYYY-MM-DD') AS date
      FROM "AccountingEntry" WHERE "organizationId"=${org} AND "status"<>'CANCELLED' AND "amount"::text = ANY(${amounts}::text[])
        AND "date" BETWEEN (${dates[0]}::date-3) AND (${dates[dates.length - 1]}::date+3) LIMIT 5000`;
    const dayNo = (iso: string) => Date.parse(iso + "T00:00:00Z") / 86400000;
    for (const i of fresh) {
      const r = i.row;
      const who = normalizeName(r.party || "");
      const what = normalizeName(r.title);
      const hit = existing.find((e) =>
        e.amount === String(r.amount) && direction(e.kind) === direction(r.kind) && Math.abs(dayNo(e.date) - dayNo(r.date)) <= 3 &&
        (who && e.party !== NO_PARTY_LABEL ? normalizeName(e.party) === who : normalizeName(e.title) === what));
      if (hit) {
        i.status = "SUSPECT";
        i.entryId = hit.id;
        i.message = `Có thể đã ghi: “${hit.title}”, ${hit.party}, ${vnd(hit.amount)}, ngày ${vnDate(hit.date)}. Chỉ nhập nếu là khoản khác.`;
      }
    }
  }
  return items;
}

/** How a "đã chuyển khoản" row can be booked: through the one company bank account, the one chosen, or not yet. */
async function bankPlan(db: Reader, actor: Actor, chosen: unknown) {
  const rows = await db.$queryRaw<any[]>`SELECT "id","name" FROM "AccountingAccount" WHERE "organizationId"=${actor.organizationId} AND "type"='BANK' AND "isActive"=TRUE AND "bookTreatment"='COMPANY' ORDER BY "name" LIMIT 20`;
  if (chosen) {
    const id = uuid(chosen);
    const a = rows.find((r) => r.id === id);
    if (!a) throw new AccountingError("Tài khoản ngân hàng đã chọn không hợp lệ. Chọn lại.", 400, { code: "ACCOUNT_INVALID" });
    return { accountId: a.id as string, accounts: rows };
  }
  return { accountId: rows.length === 1 ? (rows[0].id as string) : null, accounts: rows };
}
const unpaidWarning = (accounts: any[]) =>
  accounts.length
    ? "Đã chuyển khoản nhưng chưa chọn tài khoản ngân hàng: hồ sơ được ghi, phần tiền ghi sau trong hồ sơ."
    : "Đã chuyển khoản nhưng công ty chưa khai báo tài khoản ngân hàng: hồ sơ được ghi, phần tiền ghi sau khi chủ thiết lập tài khoản.";

const summarise = (items: Item[]) => ({
  total: items.length,
  new: items.filter((i) => i.status === "NEW").length,
  duplicate: items.filter((i) => i.status === "DUPLICATE").length,
  suspect: items.filter((i) => i.status === "SUSPECT").length,
  invalid: items.filter((i) => i.status === "INVALID").length,
});
const fileHashOf = (value: unknown) => {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) throw new AccountingError("Thiếu mã tệp. Chọn lại tệp rồi thử lại.", 400);
  return value;
};

/** Dry run, writes nothing: per row what will happen, plus whether this very file was imported before. */
export async function preview(db: Reader, actor: Actor, input: any) {
  await requireTables(db);
  const items = await analyse(db, actor, input?.rows);
  const fileHash = fileHashOf(input?.fileHash);
  const plan = await bankPlan(db, actor, input?.accountId);
  for (const i of items)
    if (i.row?.paid && i.row.method === "BANK" && !plan.accountId && i.status !== "DUPLICATE" && i.status !== "INVALID") i.warnings.push(unpaidWarning(plan.accounts));
  const before = await db.$queryRaw<any[]>`SELECT i."id",i."fileName",i."createdAt",i."created",COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "byName"
    FROM "AccountingImport" i JOIN "User" u ON u."id"=i."createdBy" WHERE i."organizationId"=${actor.organizationId} AND i."fileHash"=${fileHash} ORDER BY i."createdAt" DESC LIMIT 1`;
  return {
    summary: summarise(items),
    items: items.map((i) => ({ line: i.line, status: i.status, message: i.message, warnings: i.warnings, entryId: i.entryId ?? null })),
    bankAccounts: plan.accounts.map((a) => ({ id: a.id, name: a.name })),
    sameFileBefore: before[0] ? { id: before[0].id, fileName: before[0].fileName, at: before[0].createdAt, created: before[0].created, byName: before[0].byName } : null,
  };
}

/**
 * The confirmed import. Valid NEW rows (and the SUSPECT rows the accountant ticked) become records; invalid rows and duplicates are
 * logged and skipped. One row that fails on the server is rolled back on its own (savepoint) and logged as an error; the others stay.
 */
export async function commit(tx: DB, actor: Actor, input: any) {
  await requireTables(tx);
  const org = actor.organizationId;
  const batchId = uuid(input?.batchId);
  const importId = stableId("entry-import", org, batchId);
  // one import at a time per organisation: two people importing the same rows at once cannot both create them
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${"entry-import:" + org}))) l`;
  const prior = await tx.$queryRaw<any[]>`SELECT "id","created","duplicates","failed","rowCount" FROM "AccountingImport" WHERE "id"=${importId} AND "organizationId"=${org}`;
  if (prior.length) return { importId, already: true, ...counts(prior[0]), rows: await rowsOf(tx, org, importId) };

  const fileName = text(input?.fileName ?? "", 200, false) || "Excel";
  const fileHash = fileHashOf(input?.fileHash);
  const source = SOURCES.includes(input?.source) ? input.source : "EXCEL";
  const mapping = input?.mapping && typeof input.mapping === "object" && !Array.isArray(input.mapping) ? input.mapping : {};
  if (JSON.stringify(mapping).length > 4000) throw new AccountingError("Thông tin ánh xạ cột quá dài.", 400);
  const include = new Set<number>(Array.isArray(input?.includeSuspects) ? input.includeSuspects.map(Number).filter(Number.isSafeInteger) : []);
  const items = await analyse(tx, actor, input?.rows);
  const plan = await bankPlan(tx, actor, input?.accountId);

  await tx.$executeRaw`INSERT INTO "AccountingImport" ("id","organizationId","kind","fileName","fileHash","source","rowCount","mapping","createdBy")
    VALUES (${importId},${org},'ENTRIES',${fileName},${fileHash},${source},${items.length},${JSON.stringify(mapping)}::jsonb,${actor.id})`;
  const out: Array<{ line: number; outcome: string; message: string; entryId: string | null }> = [];
  const log = async (i: Item, outcome: "CREATED" | "DUPLICATE" | "ERROR", message: string, entryId: string | null) => {
    await tx.$executeRaw`INSERT INTO "AccountingImportRow" ("id","importId","organizationId","rowNumber","rowHash","outcome","message","entryId")
      VALUES (${stableId("entry-import-row", importId, String(i.line))},${importId},${org},${i.line},${i.rowHash},${outcome},${message.slice(0, 500)},${entryId})`;
    out.push({ line: i.line, outcome, message, entryId });
  };

  for (const i of items) {
    if (i.status === "INVALID") { await log(i, "ERROR", i.message, null); continue; }
    if (i.status === "DUPLICATE") { await log(i, "DUPLICATE", i.message, null); continue; }
    if (i.status === "SUSPECT" && !include.has(i.line)) { await log(i, "DUPLICATE", `${i.message} Không nhập.`, null); continue; }
    const r = i.row!;
    const entryId = stableId("entry-import-entry", org, i.rowHash);
    await tx.$executeRawUnsafe(`SAVEPOINT import_row`);
    try {
      const notes: string[] = [];
      const party = r.party
        ? await tx.$queryRaw<any[]>`SELECT "id" FROM "AccountingParty" WHERE "organizationId"=${org} AND "isActive"=TRUE AND "normalizedName"=${exactKey(r.party)} LIMIT 2`
        : [];
      await workflow.create(tx, actor, {
        id: entryId, kind: r.kind, title: r.title, category: r.category, amount: String(r.amount), date: r.date, dueDate: r.dueDate,
        note: r.note, missingDocumentReason: NEEDS_DOCUMENT.includes(r.kind) ? importNoDocument(fileName, r.line) : "",
        ...(party.length === 1 ? { partyId: party[0].id } : r.party ? { party: r.party } : { noParty: true }),
      });
      const v = await tx.$queryRaw<any[]>`SELECT "version" FROM "AccountingEntry" WHERE "id"=${entryId} AND "organizationId"=${org}`;
      await workflow.transition(tx, actor, entryId, { action: "POST", version: v[0].version, note: `Nhập từ Excel: ${fileName}, dòng ${r.line}` });
      await workflow.history(tx, actor, entryId, "IMPORT", { importId, fileName, fileHash, source, line: r.line });
      if (r.paid) {
        if (r.method === "BANK" && !plan.accountId) notes.push(unpaidWarning(plan.accounts));
        else {
          const w = await tx.$queryRaw<any[]>`SELECT "version" FROM "AccountingEntry" WHERE "id"=${entryId} AND "organizationId"=${org}`;
          const prefix = direction(r.kind) === "IN" ? "PT" : "PC";
          await workflow.pay(tx, actor, entryId, {
            id: stableId("entry-import-pay", org, i.rowHash), version: w[0].version, amount: String(r.amount), date: r.date, method: r.method,
            reference: r.reference || `${prefix}-${r.date.replace(/-/g, "")}-${i.rowHash.slice(0, 6).toUpperCase()}`,
            note: `Nhập từ Excel: ${fileName}, dòng ${r.line}`, bankBalanceAfter: "", ...(r.method === "BANK" ? { accountId: plan.accountId } : {}),
          });
        }
      }
      await log(i, "CREATED", notes.join(" ") || `${KIND_VI[r.kind]} ${vnd(r.amount)} đã ghi${r.paid && !notes.length ? ", đã ghi tiền" : ""}.`, entryId);
      await tx.$executeRawUnsafe(`RELEASE SAVEPOINT import_row`);
    } catch (e: any) {
      await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT import_row`);
      await tx.$executeRawUnsafe(`RELEASE SAVEPOINT import_row`);
      // a business rule (shown as-is) or an unexpected database error (generic text, no values echoed)
      await log(i, "ERROR", e instanceof AccountingError ? e.message : "Máy chủ không ghi được dòng này. Kiểm tra lại nội dung dòng.", null);
    }
  }

  const created = out.filter((o) => o.outcome === "CREATED").length;
  const duplicates = out.filter((o) => o.outcome === "DUPLICATE").length;
  const failed = out.filter((o) => o.outcome === "ERROR").length;
  await tx.$executeRaw`UPDATE "AccountingImport" SET "created"=${created},"duplicates"=${duplicates},"failed"=${failed} WHERE "id"=${importId} AND "organizationId"=${org}`;
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${stableId("entry-import-audit", importId)},${org},${actor.id},'ACCOUNTING_ENTRY_IMPORT','AccountingImport',${importId},
      ${JSON.stringify({ role: actor.role, fileName, fileHash, source, rows: items.length, created, duplicates, failed })},NOW()) ON CONFLICT ("id") DO NOTHING`;
  return { importId, already: false, rowCount: items.length, created, duplicates, failed, rows: out };
}

const counts = (r: any) => ({ rowCount: Number(r.rowCount), created: Number(r.created), duplicates: Number(r.duplicates), failed: Number(r.failed) });
async function rowsOf(db: Reader, org: string, importId: string) {
  return db.$queryRaw<any[]>`SELECT r."rowNumber" AS line,r."outcome",r."message",r."entryId",e."title",e."kind",e."amount"::text AS amount,e."status"
    FROM "AccountingImportRow" r LEFT JOIN "AccountingEntry" e ON e."id"=r."entryId" AND e."organizationId"=r."organizationId"
    WHERE r."importId"=${importId} AND r."organizationId"=${org} ORDER BY r."rowNumber"`;
}

/** The import log: latest imports of the organisation, who did them and what came out. */
export async function list(db: Reader, actor: Actor) {
  if (!(await hasImportTables(db))) return [];
  return db.$queryRaw<any[]>`SELECT i."id",i."fileName",i."fileHash",i."source",i."rowCount",i."created",i."duplicates",i."failed",i."createdAt",
      COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "byName"
    FROM "AccountingImport" i JOIN "User" u ON u."id"=i."createdBy" WHERE i."organizationId"=${actor.organizationId} ORDER BY i."createdAt" DESC LIMIT 50`;
}

/** One import with every row's outcome and the record it became: the trace from file to record. */
export async function detail(db: Reader, actor: Actor, id: string) {
  await requireTables(db);
  const rows = await db.$queryRaw<any[]>`SELECT i."id",i."fileName",i."fileHash",i."source",i."rowCount",i."created",i."duplicates",i."failed",i."createdAt",i."mapping",
      COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "byName"
    FROM "AccountingImport" i JOIN "User" u ON u."id"=i."createdBy" WHERE i."id"=${uuid(id)} AND i."organizationId"=${actor.organizationId}`;
  if (!rows.length) throw new AccountingError("Không tìm thấy lần nhập.", 404);
  return { ...rows[0], rows: await rowsOf(db, actor.organizationId, rows[0].id) };
}

/** Where a record came from, for its detail screen: file, row, who and when. Null for records typed by hand. */
export async function sourceOf(db: Reader, actor: Actor, entryId: string) {
  if (!(await hasImportTables(db))) return null;
  const rows = await db.$queryRaw<any[]>`SELECT i."id" AS "importId",i."fileName",i."source",i."createdAt",r."rowNumber" AS line,COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "byName"
    FROM "AccountingImportRow" r JOIN "AccountingImport" i ON i."id"=r."importId" AND i."organizationId"=r."organizationId" JOIN "User" u ON u."id"=i."createdBy"
    WHERE r."entryId"=${uuid(entryId)} AND r."organizationId"=${actor.organizationId} AND r."outcome"='CREATED' LIMIT 1`;
  return rows[0] ?? null;
}
