/**
 * B266 phase 2, Hồ sơ và hợp đồng: the stored contracts. A file uploaded on the admin is read at once and waits as a DRAFT until a
 * person checks it and presses Lưu, which gives it its record code (HS-YYYY-NNNN, the year it is saved). A file the assistant got
 * on Zalo waits as a draft too, for anyone on the admin (owner 31/12/2026 13:54). A change asked for on Zalo is a request
 * (ContractChangeRequest) until a signed-in person presses Duyệt. Every change is in ContractRecordEvent.
 * The file is in the private bucket; a link to it works for one hour. Nothing here is money.
 */
import { createHash, randomUUID } from "crypto";
import { EventEmitter } from "events";
import { Prisma } from "@prisma/client";
import { AccountingError } from "../accounting/rules";
import { deleteStorageObject, downloadPrivateFile, getSignedUrl, uploadPrivateFile } from "../../utils/storage";
import { FIELDS, agree, cannotRead, fileType, fromHost, heicToJpeg, hostReads, pdfText, readByMachine, readerEnabled, readCheck, readFast, readSecond, toReading, verify, type Bill, type Checked, type Field, type ReadError, type Reading } from "./reader";

type Tx = Prisma.TransactionClient;
type DB = Pick<Tx, "$queryRaw" | "$executeRaw">;
type Client = DB & { $transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> };
/** Who acts: a signed-in person, or the assistant on Zalo writing on behalf of `name`. */
export type By = { organizationId: string; id: string | null; name: string };

export const BUCKET = process.env.SUPABASE_CONTRACTS_BUCKET || "contracts";
export const FILE_MAX = 15 * 1024 * 1024;
/** A link to the file works this long (owner, 30/12/2026 23:29). */
export const LINK_SECONDS = 3600;
export const ADMIN_URL = "https://admin.baolongscrap.vn";
const EXT: Record<string, string> = { "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", heic: ".heic" };
const MIME: Record<string, string> = { heic: "image/heic" };
const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const READ_NOTE: Record<ReadError, string> = {
  OFF: "Trợ lý chưa bật đọc. Nhập các ô theo giấy.",
  HEIC: "Trợ lý chưa mở được ảnh HEIC này. Nhập các ô theo giấy, hoặc gửi ảnh JPG.",
  TOO_BIG: "Ảnh lớn quá 5 MB nên trợ lý chưa đọc. Nhập các ô theo giấy.",
  TYPE: "Trợ lý chưa đọc được tệp này. Nhập các ô theo giấy.",
  BUDGET: "Trợ lý tạm nghỉ đọc vì đã hết tiền đọc của tháng này. Nhập các ô theo giấy.",
};
/** A check not back after this (the server restarted half-way) counts as failed, so Lưu is never locked for good. */
const CHECK_GIVE_UP = Prisma.sql`interval '5 minutes'`;
/** A check runs inside the process that took the file: one taken before this process started was lost with the old one (a deploy). */
const BOOT = new Date();
/**
 * What the reader spent this month (owner 31/12/2026 06:52: 5 USD a month for reading contracts). At the cap a file is still
 * kept, unread, for a person to fill in. shortcut: counted per organisation while the API credit is one account; fine with one org.
 */
const SPEND_KEY = () => `contracts.readerSpendUsd.${vnToday().slice(0, 7)}`;
const READ_BUDGET_USD = () => Number(process.env.CONTRACT_READ_BUDGET_USD || 5);
export async function readerSpend(db: DB, org: string) {
  const r = await db.$queryRaw<{ v: string | null }[]>`SELECT "value" #>> '{}' AS "v" FROM "SystemSetting" WHERE "organizationId"=${org} AND "key"=${SPEND_KEY()}`;
  return Number(r[0]?.v ?? 0);
}
async function addSpend(db: DB, org: string, bill: Bill) {
  if (!(bill.usd > 0)) return;
  await db.$executeRaw`INSERT INTO "SystemSetting" ("id","organizationId","key","value","updatedAt") VALUES (${randomUUID()},${org},${SPEND_KEY()},to_jsonb(${bill.usd}::numeric),NOW())
    ON CONFLICT ("organizationId","key") DO UPDATE SET "value"=to_jsonb(("SystemSetting"."value" #>> '{}')::numeric + ${bill.usd}::numeric),"updatedAt"=NOW()`;
}
const recordSpend = (db: DB, org: string, bill: Bill) => addSpend(db, org, bill).catch(() => console.error("[contracts] spend not recorded"));

const COLS = Prisma.sql`c."id",c."status",c."code",c."title",c."number",c."party",to_char(c."signedDate",'YYYY-MM-DD') AS "signedDate",
  to_char(c."startDate",'YYYY-MM-DD') AS "startDate",c."term",to_char(c."endDate",'YYYY-MM-DD') AS "endDate",c."value"::text AS "value",
  c."endComputed",COALESCE(c."reading"->'check'->'termComputed',c."reading"->'fast'->'termComputed','false'::jsonb)='true'::jsonb AS "termComputed",c."unsure",c."quotes",c."readState",
  CASE WHEN c."checkState"='PENDING' AND ((c."createdAt" < ${BOOT} AND c."reading"->>'queue' IS NULL) OR COALESCE((c."reading"->>'askedA')::timestamptz,c."createdAt") < NOW() - ${CHECK_GIVE_UP}) THEN 'FAILED' ELSE c."checkState" END AS "checkState",c."confirmed",c."ended",c."reminded",c."source",c."uploadedBy",
  COALESCE(NULLIF(TRIM(u."fullName"),''),u."username",c."uploadedByName") AS "uploadedByName",c."fileName",c."fileMime",c."fileSize",
  c."reading"->>'note' AS "note",COALESCE(c."status"='DRAFT' AND c."reading"->>'by'='B' AND c."reading"->'askedA' IS NULL,false) AS "canAskA",to_char(c."createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI') AS "createdAt"`;
type Row = {
  id: string; status: "DRAFT" | "SAVED"; code: string | null; title: string; number: string; party: string; signedDate: string | null; startDate: string | null;
  term: string; endDate: string | null; value: string | null; endComputed: boolean; termComputed: boolean; unsure: Field[]; quotes: Record<string, string>; readState: string; checkState: string;
  confirmed: boolean; ended: boolean; reminded: number; source: "ADMIN" | "ZALO"; uploadedBy: string | null; uploadedByName: string; fileName: string; fileMime: string; fileSize: number;
  note: string | null; canAskA: boolean; createdAt: string;
};
export type Contract = Row & { history?: { at: string; text: string }[] };

const one = async (db: DB, org: string, id: string, lock = false): Promise<Row | null> =>
  (await db.$queryRaw<Row[]>`SELECT ${COLS} FROM "ContractRecord" c LEFT JOIN "User" u ON u."id"=c."uploadedBy"
    WHERE c."organizationId"=${org} AND c."id"=${id} ${lock ? Prisma.sql`FOR UPDATE OF c` : Prisma.empty}`)[0] ?? null;
const notFound = () => new AccountingError("Không tìm thấy hợp đồng.", 404);
/** Lưu (and "đúng" on Zalo) waits until both background readings are back (owner 31/12/2026 06:25). */
const stillChecking = () => new AccountingError("Trợ lý đang kiểm lại tệp này. Đợi kiểm xong rồi lưu.", 409, { code: "CHECKING" });
const event = (db: DB, by: By, id: string, kind: string, text: string, remindKey: string | null = null) =>
  db.$executeRaw`INSERT INTO "ContractRecordEvent" ("id","organizationId","contractId","at","actorId","actorName","kind","text","remindKey")
    VALUES (${randomUUID()},${by.organizationId},${id},clock_timestamp(),${by.id},${by.name.slice(0, 120)},${kind},${text},${remindKey})
    ON CONFLICT DO NOTHING`;
export async function nameOf(db: DB, org: string, userId: string) {
  const r = await db.$queryRaw<{ n: string }[]>`SELECT COALESCE(NULLIF(TRIM("fullName"),''),"username") AS "n" FROM "User" WHERE "id"=${userId} AND "organizationId"=${org}`;
  return r[0]?.n ?? "";
}
const dmy = (d: string) => d.split("-").reverse().join("/");

// ---- values a person (or the assistant) sends ----
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s) && s >= "1990-01-01" && s <= "2100-12-31";
const MAX: Partial<Record<Field, number>> = { title: 300, number: 100, party: 300, term: 50 };
/** One field as typed: '' when empty; a day as YYYY-MM-DD or dd/mm/yyyy; the value as digits (dots and "đ" taken off). Wrong is a 400. */
export function clean(f: Field, raw: unknown): string {
  const s = raw == null ? "" : String(raw).trim();
  if (!s) return "";
  if (f.endsWith("Date")) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    const d = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s;
    if (!isDay(d)) throw new AccountingError("Ngày không hợp lệ. Viết ngày/tháng/năm, ví dụ 15/02/2027.", 400, { field: f });
    return d;
  }
  if (f === "value") {
    const digits = s.replace(/[.,\s]/g, "").replace(/(vnđ|vnd|đồng|đ|₫)$/i, "");
    if (!/^[1-9]\d{0,14}$/.test(digits)) throw new AccountingError("Giá trị không hợp lệ.", 400, { field: f });
    return digits;
  }
  if (s.length > (MAX[f] ?? 300)) throw new AccountingError(`Mỗi ô tối đa ${MAX[f]} ký tự.`, 400, { field: f });
  return s;
}
function cleanAll(input: any): Record<Field, string> {
  const v = Object.fromEntries(FIELDS.map((f) => [f, clean(f, input?.[f])])) as Record<Field, string>;
  if (!v.title) throw new AccountingError("Nhập tên hợp đồng.", 400, { field: "title" });
  if (!v.party) throw new AccountingError("Nhập tên đối tác.", 400, { field: "party" });
  if (v.endDate && v.startDate && v.endDate < v.startDate) throw new AccountingError("Ngày kết thúc phải sau ngày hiệu lực.", 400, { field: "endDate" });
  return v;
}
const setValues = (v: Record<Field, string>) => Prisma.sql`"title"=${v.title},"number"=${v.number},"party"=${v.party},"signedDate"=${v.signedDate || null}::date,
  "startDate"=${v.startDate || null}::date,"term"=${v.term},"endDate"=${v.endDate || null}::date,"value"=${v.value || null}::bigint`;
const valuesOf = (r: Row): Record<Field, string> => Object.fromEntries(FIELDS.map((f) => [f, (r as any)[f] ?? ""])) as Record<Field, string>;

/** The next record code of this year, under a lock so two saves at once never get the same one. */
/** One saver at a time per organisation: record codes and the duplicate check below both rely on it. */
const lockOrg = (tx: DB, org: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"ContractRecord:code:" + org}))`;
/** Another saved contract with the same number, partner and signing day (owner 31/12/2026 06:50): the same paper again. */
async function twinOf(db: DB, org: string, id: string, v: Record<Field, string>): Promise<{ id: string; code: string } | null> {
  if (!v.number || !v.party || !v.signedDate) return null;
  const rows = await db.$queryRaw<{ id: string; code: string; number: string; party: string }[]>`SELECT "id","code","number","party" FROM "ContractRecord"
    WHERE "organizationId"=${org} AND "status"='SAVED' AND "id"<>${id} AND "signedDate"=${v.signedDate}::date`;
  const t = rows.find((r) => agree("number", r.number, v.number) && agree("party", r.party, v.party));
  return t ? { id: t.id, code: t.code } : null;
}
const twinNote = (code: string) => `Hợp đồng này đã có ở ${code}, cùng số, đối tác và ngày ký. Bỏ tệp này nếu là cùng một giấy.`;
/** A field's value as the history shows it. */
const shownValue = (f: Field, s: string) => (!s ? "trống" : f.endsWith("Date") ? dmy(s) : f === "value" ? `${s.replace(/\B(?=(\d{3})+(?!\d))/g, ".")} đ` : `"${s.slice(0, 80)}"`);
/** What a person changed, kept on the record (who, when, each field before and after) to measure the reader on real papers. */
const editsOf = (by: By, before: Record<Field, string>, after: Record<Field, string>, fields: Field[], draft: boolean) =>
  fields.map((field) => ({ at: new Date().toISOString(), by: by.name, byId: by.id, field, before: before[field] ?? "", after: after[field] ?? "", draft }));
const addEdits = (edits: unknown[]) => Prisma.sql`jsonb_build_object('edits',COALESCE("reading"->'edits','[]'::jsonb)||${JSON.stringify(edits)}::jsonb)`;

async function nextCode(tx: DB, org: string) {
  const year = vnToday().slice(0, 4);
  await lockOrg(tx, org);
  const r = await tx.$queryRaw<{ n: number }[]>`SELECT COALESCE(MAX(substring("code" from 9)::int),0)+1 AS "n" FROM "ContractRecord"
    WHERE "organizationId"=${org} AND "code" LIKE ${`HS-${year}-%`}`;
  return `HS-${year}-${String(r[0].n).padStart(4, "0")}`;
}

// ---- upload ----
/** What the reading says about the file as a whole, told to the person checking it. */
const noteOf = (r: { notContract: boolean; count: number }) =>
  r.notContract ? "Giấy này không giống hợp đồng. Kiểm lại trước khi lưu." : r.count > 1 ? `Tệp có ${r.count} hợp đồng. Trợ lý điền hợp đồng đầu tiên.` : null;

/**
 * The background readings, once back, for a record still as the machine left it: Sonnet's values, yellow wherever Sonnet was not
 * sure, the second reading of a photo or scan reads otherwise, the quote is not on the paper, or the fields do not fit. A person's values are never
 * overwritten. A check that fails leaves every field of an unconfirmed record yellow.
 */
async function applyCheck(db: Client, org: string, id: string, buf: Buffer, type: string) {
  const bill: Bill = { usd: 0 };
  let found: Found = null;
  try {
    // a PDF with text is read once and its quotes looked for in that text; a photo or a scan is read twice (owner 31/12/2026 06:52)
    const own = type === "application/pdf" ? await pdfText(buf) : "";
    const once = own.replace(/\s/g, "").length > 400;
    const [main, other] = await Promise.allSettled([readCheck(buf, type, bill, own), once ? Promise.resolve(null) : readSecond(buf, type, bill)]);
    if (main.status === "rejected") throw main.reason;
    if (other.status === "rejected") throw other.reason;
    found = checked(main.value, other.value?.papers ?? null, other.value ? other.value.text : own);
  } catch (error: any) {
    console.error("[contracts] check failed:", /^check \d+$/.test(String(error?.message)) ? error.message : "error");
  }
  await recordSpend(db, org, bill);
  await storeCheck(db, org, id, found);
}
type Found = { out: ReturnType<typeof verify>; second: Record<Field, string> | null; from: string } | null;
const checked = (main: Checked[], second: Checked[] | null, text: string): Found =>
  ({ out: verify(main, second, text), second: second ? toReading(second).values : null, from: second ? "copy" : "pdf" });
/** The check's result stored on the record, whoever read it (this process, or the reader on the Host); null: the check failed. */
async function storeCheck(db: Client, org: string, id: string, found: Found) {
  if (!found) {
    await db.$executeRaw`UPDATE "ContractRecord" SET "checkState"='FAILED',"unsure"=CASE WHEN "status"='DRAFT' OR NOT "confirmed" THEN ${JSON.stringify(FIELDS)}::jsonb ELSE "unsure" END,
      "updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${org}`;
    return;
  }
  const { out: { reading, differ, noQuote, logic }, second, from } = found;
  const kept: Record<string, unknown> = { check: reading, second, differ, noQuote, logic, from, ...(noteOf(reading) ? { note: noteOf(reading) } : {}) };
  let dropped: string | null = null;
  await db.$transaction(async (tx) => {
    const r = await one(tx, org, id, true);
    if (!r) return;
    // untouched by a person: the record takes the checked reading
    if (r.status === "DRAFT" || (!r.confirmed && r.source === "ZALO")) {
      const fixed: string[] = ((await tx.$queryRaw<{ f: string[] }[]>`SELECT COALESCE("reading"->'fixed','[]'::jsonb) AS "f" FROM "ContractRecord" WHERE "id"=${id}`)[0]?.f) ?? [];
      const v = { ...reading.values };
      for (const f of fixed as Field[]) v[f] = valuesOf(r)[f];
      if (v.endDate && v.startDate && v.endDate < v.startDate) v.endDate = "";
      await lockOrg(tx, org);
      const twin = await twinOf(tx, org, id, v);
      if (twin && r.source === "ZALO") {
        // the same paper sent again on Zalo is not kept twice: the saved one notes it; the assistant asking for this id gets that one
        dropped = (await tx.$queryRaw<{ k: string }[]>`SELECT "fileKey" AS "k" FROM "ContractRecord" WHERE "id"=${id}`)[0]?.k ?? null;
        await tx.$executeRaw`DELETE FROM "ContractRecord" WHERE "id"=${id} AND "organizationId"=${org}`;
        await event(tx, { organizationId: org, id: null, name: r.uploadedByName }, twin.id, "CHECK", `${r.uploadedByName} gửi lại giấy này qua Zalo. Trùng hợp đồng đã có, không tạo bản mới.`, `dup:${id}`);
        return;
      }
      if (twin) Object.assign(kept, { note: twinNote(twin.code), twin: twin.code });
      const unsure = reading.unsure.filter((f) => !fixed.includes(f));
      await tx.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},"unsure"=${JSON.stringify(unsure)}::jsonb,"quotes"=${JSON.stringify(reading.quotes)}::jsonb,
        "endComputed"=${reading.endComputed},"checkState"='DONE',"reading"="reading"||${JSON.stringify(kept)}::jsonb,"updatedAt"=NOW() WHERE "id"=${id}`;
    } else {
      // a person saved it already: their values stay; a field the check reads otherwise is marked unconfirmed, with what it read
      const now = valuesOf(r);
      const doubt = FIELDS.filter((f) => reading.values[f] !== now[f]);
      await tx.$executeRaw`UPDATE "ContractRecord" SET "unsure"=(SELECT COALESCE(jsonb_agg(DISTINCT x),'[]'::jsonb) FROM jsonb_array_elements_text("unsure"||${JSON.stringify(doubt)}::jsonb) x),
        "checkState"='DONE',"reading"="reading"||${JSON.stringify(kept)}::jsonb,"updatedAt"=NOW() WHERE "id"=${id}`;
      if (doubt.length) await event(tx, { organizationId: org, id: null, name: "Trợ lý" }, id, "CHECK", `Lần đọc kỹ thấy khác ở: ${doubt.map((f) => LABEL[f].toLowerCase()).join(", ")}. Cần xem lại.`);
    }
  });
  if (dropped) await deleteStorageObject(BUCKET, dropped).catch(() => undefined);
}
export const LABEL: Record<Field, string> = { title: "Tên hợp đồng", number: "Số hợp đồng", party: "Đối tác", signedDate: "Ngày ký", startDate: "Ngày hiệu lực", term: "Thời hạn", endDate: "Ngày kết thúc", value: "Giá trị" };

/**
 * Store one file and read it (the fast reading; the check follows in the background). The same bytes again, or the same id again,
 * return the first record (`already`), nothing is stored twice. It waits as a DRAFT until a person presses Lưu on the admin; one
 * sent on Zalo too (owner 31/12/2026 13:54: the assistant creates drafts, it never saves or confirms).
 */
export async function upload(db: Client, by: By, input: { id?: unknown; buffer: Buffer; originalname: string }, source: "ADMIN" | "ZALO") {
  const t0 = Date.now();
  let buf = input.buffer;
  const id = typeof input.id === "string" && UUID.test(input.id) ? input.id.toLowerCase() : randomUUID();
  let type = fileType(buf);
  if (!type) throw new AccountingError("Chỉ nhận tệp PDF hoặc ảnh (JPG, PNG, WEBP, HEIC).", 400, { code: "FILE_TYPE" });
  if (buf.length > FILE_MAX) throw new AccountingError("Mỗi tệp tối đa 15 MB.", 400, { code: "FILE_SIZE" });
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const before = async () => (await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ContractRecord" WHERE "organizationId"=${by.organizationId} AND ("id"=${id} OR "sha256"=${sha256}) LIMIT 1`)[0]?.id;
  const old = await before();
  if (old) return { contract: (await one(db, by.organizationId, old))!, already: true };
  // an iPhone photo is read and kept as a JPEG, which the reader and every browser open (owner 31/12/2026 06:20)
  const jpg = type === "heic" ? await heicToJpeg(buf) : null;
  if (jpg) { buf = jpg; type = "image/jpeg"; }

  const key = `${by.organizationId}/${id}${EXT[type]}`;
  // with no Claude key here the reader on the Host reads it, under the Host's money cap (owner 31/12/2026 11:30)
  const queue = hostReads();
  const why = cannotRead(buf);
  // owner 02/01/2027 16:43 (as little API as can be): B (the machine) reads first, while the file goes up
  const [stored, first] = await Promise.allSettled([uploadPrivateFile(BUCKET, key, buf, MIME[type] ?? type), why ? Promise.resolve(null) : machineRead(buf, type, "FIRST", id)]);
  if (stored.status === "rejected") throw new AccountingError("Chưa lưu được tệp. Thử lại.", 502);
  const byMachine = first.status === "fulfilled" ? first.value : null;
  let reading = byMachine;
  const missing = byMachine ? needed(byMachine) : [];
  // A (Claude) only for a field B could not read; A at its money cap, or out of money in the last 30 minutes: B's reading stands
  let machine: string | null = why ? null : !missing.length && byMachine ? "FIRST"
    : !queue && (await readerSpend(db, by.organizationId)) >= READ_BUDGET_USD() ? "BUDGET" : queue && aOff() ? "CREDIT" : null;
  if (!why && !machine) console.log(`[contracts] ${id.slice(0, 8)}: B did not read ${missing.join(", ") || "it"}, asking A`);
  const queued = queue && !why && !machine;
  if (queued) reading = null;
  if (!why && !machine && !queued) {
    const bill: Bill = { usd: 0 };
    try {
      reading = toReading(await readFast(buf, type, bill));
    } catch (error: any) {
      console.error("[contracts] reading failed:", /^reader \d+$/.test(String(error?.message)) ? error.message : "error");
      // A failed in this request: B's reading stands
      machine = "ERROR";
    }
    await recordSpend(db, by.organizationId, bill);
  }
  // a file A read is read twice more in the background, even when the fast reading did not come back
  const note = why ? READ_NOTE[why] : machine === "FIRST" ? FIRST_NOTE : machine ? MACHINE_NOTE : reading ? noteOf(reading) : null;
  const v = reading?.values ?? (Object.fromEntries(FIELDS.map((f) => [f, ""])) as Record<Field, string>);
  if (v.endDate && v.startDate && v.endDate < v.startDate) v.endDate = "";
  const unsure = reading ? reading.unsure : (["title", "party", "endDate"] as Field[]);
  const name = (input.originalname || "hop-dong").split(/[\\/]/).pop()!.replace(/[^\p{L}\p{N} ._()-]/gu, "").slice(0, 150).replace(/\.hei[cf]$/i, (ext) => (jpg ? ".jpg" : ext)) || "hop-dong";
  const readState = why === "OFF" ? "OFF" : reading ? "READ" : queued ? "READING" : "FAILED";
  // read by machine: nothing more comes, Lưu is open once a person has checked the yellow fields
  const checkState = why ? "OFF" : machine ? "DONE" : "PENDING";
  const zalo = source === "ZALO";
  let inserted = false;
  try {
    await db.$transaction(async (tx) => {
      const n = await tx.$executeRaw`INSERT INTO "ContractRecord" ("id","organizationId","status","code","title","number","party","signedDate","startDate","term","endDate","value",
          "endComputed","unsure","quotes","reading","readState","checkState","confirmed","source","uploadedBy","uploadedByName","fileKey","fileName","fileMime","fileSize","sha256","savedAt")
        VALUES (${id},${by.organizationId},'DRAFT',NULL,${v.title.slice(0, 300)},${v.number.slice(0, 100)},${v.party.slice(0, 300)},${v.signedDate || null}::date,
          ${v.startDate || null}::date,${v.term.slice(0, 50)},${v.endDate || null}::date,${v.value || null}::bigint,${reading?.endComputed ?? false},${JSON.stringify(unsure)}::jsonb,
          ${JSON.stringify(reading?.quotes ?? {})}::jsonb,${JSON.stringify({ fast: reading, note, ...(queued ? { queue: true } : {}), ...(machine ? { by: "B", why: machine } : {}) })}::jsonb,${readState},${checkState},FALSE,${source},${by.id},${by.name.slice(0, 120)},
          ${key},${name},${MIME[type] ?? type},${buf.length},${sha256},NULL)
        ON CONFLICT DO NOTHING`;
      if (!n) return;
      inserted = true;
      await event(tx, by, id, "UPLOAD", zalo ? `${by.name} gửi qua Zalo. Bản nháp chờ người kiểm và bấm Lưu trên admin.` : `${by.name} tải lên từ admin.`);
    });
  } catch (error) {
    await deleteStorageObject(BUCKET, key).catch(() => undefined);
    throw error;
  }
  if (!inserted) {
    // the same file (or the same send) at the same moment: the first one is kept; our copy goes unless it is the same object
    const first = await before();
    if (first !== id) await deleteStorageObject(BUCKET, key).catch(() => undefined);
    if (!first) throw new AccountingError("Chưa lưu được tệp. Thử lại.", 409);
    return { contract: (await one(db, by.organizationId, first))!, already: true };
  }
  if (!why && !queued && !machine) void applyCheck(db, by.organizationId, id, buf, type).catch(() => undefined);
  if (queued) {
    // B's reading is there at once if A fails, and 15 seconds after the upload if A has not read it by then
    waitingB.set(id, Promise.resolve(byMachine));
    // both waits count from the upload, B's own reading time included
    const left = (ms: number) => Math.max(0, ms - (Date.now() - t0));
    setTimeout(() => void takeOver(db, by.organizationId, id, "SLOW").catch(() => console.error("[contracts] machine reading not stored")), left(A_WAIT_MS())).unref();
    setTimeout(() => void checkLate(db, by.organizationId, id).catch(() => console.error("[contracts] late check not marked")), left(CHECK_WAIT_MS())).unref();
    fileQueued.emit("file");
  }
  return { contract: (await one(db, by.organizationId, id))!, already: false };
}

// ---- B, the reading by machine (owner 01/01/2027 15:09): A (Claude) first; out of money, refused, down or slow, B reads it ----
const MACHINE_NOTE = "Trợ lý đọc bằng máy vì dịch vụ đọc chính đang lỗi. Mọi ô đều cần kiểm theo giấy trước khi lưu.";
const FIRST_NOTE = "Trợ lý đọc bằng máy. Mọi ô đều cần kiểm theo giấy trước khi lưu.";
/**
 * The fields every contract needs (owner 02/01/2027 16:43: the parties, the amount, the date, the term) that B left empty;
 * A is asked only when this is not empty. A date is the signing or the start date; a term, the term or the end date.
 */
export function needed(r: Reading): string[] {
  const v = r.values;
  return [!v.party && "party", !v.value && "value", !v.signedDate && !v.startDate && "date", !v.term && !v.endDate && "term"].filter(Boolean) as string[];
}
/** How long A has to put its fast reading on a queued file before B does (owner: 15 seconds); a test sets it shorter. */
const A_WAIT_MS = () => Number(process.env.CONTRACT_A_WAIT_MS || 15_000);
/** A out of money: not asked for 30 minutes, then tried once again (owner 01/01/2027 15:09). In memory: a restart tries A again. */
const A_OFF_MS = 30 * 60_000;
let aOffUntil = 0;
export const aOff = () => Date.now() < aOffUntil;
/** A asked again at once, as after a restart (the HTTP test). */
export const resetA = () => { aOffUntil = 0; };
export function tripA(why: string) {
  if (why !== "CREDIT" && why !== "BUDGET") return;
  aOffUntil = Date.now() + A_OFF_MS;
  console.log(`[contracts] A off for 30 minutes (${why})`);
}
/**
 * A's check not back 15 s after the upload (owner 01/01/2027 22:52: B once A is over 15 s, Lưu under 20 s): Lưu opens with every
 * field yellow, as for a failed check, instead of waiting out A's 90 s. A's checks on the Host took 6 to 18 s (31/12/2026), so a
 * check that still comes in later is taken.
 */
const CHECK_WAIT_MS = () => Number(process.env.CONTRACT_CHECK_WAIT_MS || 15_000);
/** Waiting for the Host's check: queued and not checked yet, or marked late by checkLate. */
const CHECK_OPEN = Prisma.sql`"reading"->>'queue'='true' AND ("checkState"='PENDING' OR ("checkState"='FAILED' AND "reading"->>'late'='true'))`;
async function checkLate(db: Client, org: string, id: string) {
  const n = await db.$executeRaw`UPDATE "ContractRecord" SET "checkState"='FAILED',"reading"="reading"||'{"late":true}'::jsonb,
    "unsure"=CASE WHEN "status"='DRAFT' OR NOT "confirmed" THEN ${JSON.stringify(FIELDS)}::jsonb ELSE "unsure" END,"updatedAt"=NOW()
    WHERE "id"=${id} AND "organizationId"=${org} AND ${QUEUED} AND "readState"='READ'`;
  if (n) console.log(`[contracts] check ${id.slice(0, 8)} by A late, Lưu open`);
}
/** B's reading of a file queued for A, started at the upload. */
const waitingB = new Map<string, Promise<Reading | null>>();
async function machineRead(buf: Buffer, type: string, why: string, id: string) {
  const t0 = Date.now();
  const { reading } = await readByMachine(buf, type);
  console.log(`[contracts] read ${id.slice(0, 8)} by B (${why}) ms=${Date.now() - t0}`);
  return reading;
}
/**
 * A did not put its reading on a queued file (it failed, or 15 seconds passed): B's reading fills it, every field yellow, and
 * nothing more is waited for. A person's own values stay. false: A read it first, or it is gone.
 */
async function takeOver(db: Client, org: string, id: string, why: string) {
  const early = waitingB.get(id);
  waitingB.delete(id);
  const r = (await db.$queryRaw<{ fileKey: string; fileMime: string }[]>`SELECT "fileKey","fileMime" FROM "ContractRecord"
    WHERE "id"=${id} AND "organizationId"=${org} AND ${QUEUED} AND "readState"='READING'`)[0];
  if (!r) return false;
  const t0 = Date.now();
  // a process that restarted since the upload has no early reading: the file is read from storage
  const reading = (await early) ?? (await readByMachine(await downloadPrivateFile(BUCKET, r.fileKey), r.fileMime)).reading;
  const v = { ...reading.values };
  if (v.endDate && v.startDate && v.endDate < v.startDate) v.endDate = "";
  Object.assign(v, { title: v.title.slice(0, 300), number: v.number.slice(0, 100), party: v.party.slice(0, 300), term: v.term.slice(0, 50) });
  const done = await db.$transaction(async (tx) => {
    const row = await one(tx, org, id, true);
    if (!row || row.readState !== "READING" || row.checkState !== "PENDING" || (row.status !== "DRAFT" && row.confirmed)) return false;
    const fixed = ((await tx.$queryRaw<{ f: Field[] }[]>`SELECT COALESCE("reading"->'fixed','[]'::jsonb) AS "f" FROM "ContractRecord" WHERE "id"=${id}`)[0]?.f) ?? [];
    for (const f of fixed) v[f] = valuesOf(row)[f];
    const n = await tx.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},"unsure"=${JSON.stringify(reading.unsure.filter((f) => !fixed.includes(f)))}::jsonb,
      "quotes"=${JSON.stringify(reading.quotes)}::jsonb,"endComputed"=${reading.endComputed},"readState"='READ',"checkState"='DONE',
      "reading"="reading"||${JSON.stringify({ fast: reading, note: MACHINE_NOTE, by: "B", why })}::jsonb,"updatedAt"=NOW()
      WHERE "id"=${id} AND "organizationId"=${org} AND ${QUEUED} AND "readState"='READING'`;
    if (n) await event(tx, { organizationId: org, id: null, name: "Trợ lý" }, id, "CHECK", "Trợ lý đọc bằng máy (dịch vụ đọc chính lỗi hoặc chậm). Mọi ô cần kiểm theo giấy.");
    return n > 0;
  });
  if (done) console.log(`[contracts] read ${id.slice(0, 8)} by B (${why}) ms=${Date.now() - t0}`);
  return done;
}

/**
 * "Đọc lại bằng AI" on a draft B read (owner 02/01/2027 16:43): A reads it as a fresh upload, once per file; B's values stay on the
 * screen until A's are back, and B takes it again if A fails or is slow. false: not a draft B read, or A was asked already.
 */
export async function askA(db: Client, by: By, id: string) {
  const queue = hostReads();
  if (!queue && !readerEnabled()) return false;
  const n = await db.$executeRaw`UPDATE "ContractRecord" SET "readState"=${queue ? "READING" : "READ"},"checkState"='PENDING',
    "reading"=("reading"-'taken'-'late'-'by'-'why'-'review')||jsonb_build_object('note',NULL,'askedA',NOW(),'askedBy',${by.name.slice(0, 120)},'queue',${queue}),"updatedAt"=NOW()
    WHERE "id"=${id} AND "organizationId"=${by.organizationId} AND "status"='DRAFT' AND "reading"->>'by'='B' AND "reading"->'askedA' IS NULL`;
  if (!n) { if (!(await one(db, by.organizationId, id))) throw notFound(); return false; }
  await event(db, by, id, "CHECK", `${by.name} bấm Đọc lại bằng AI.`);
  console.log(`[contracts] ${id.slice(0, 8)}: read again by A, asked by a person`);
  if (queue) {
    setTimeout(() => void takeOver(db, by.organizationId, id, "SLOW").catch(() => console.error("[contracts] machine reading not stored")), A_WAIT_MS()).unref();
    setTimeout(() => void checkLate(db, by.organizationId, id).catch(() => console.error("[contracts] late check not marked")), CHECK_WAIT_MS()).unref();
    fileQueued.emit("file");
  } else {
    const r = (await db.$queryRaw<{ fileKey: string; fileMime: string }[]>`SELECT "fileKey","fileMime" FROM "ContractRecord" WHERE "id"=${id}`)[0];
    void downloadPrivateFile(BUCKET, r.fileKey).then((buf) => applyCheck(db, by.organizationId, id, buf, r.fileMime)).catch(() => storeCheck(db, by.organizationId, id, null));
  }
  return true;
}

/**
 * For the worker on the Host that reads files again (owner 01/01/2027 15:09: within 45 minutes): drafts B read, or whose check
 * failed, not read again yet, with a link to the file. Only drafts and papers nobody has confirmed.
 */
export async function toReview(db: DB, org: string) {
  const rows = await db.$queryRaw<{ id: string; fileKey: string; fileName: string; fileMime: string; by: string | null; at: Date }[]>`SELECT "id","fileKey","fileName","fileMime",
    "reading"->>'by' AS "by","createdAt" AS "at" FROM "ContractRecord" WHERE "organizationId"=${org} AND ("status"='DRAFT' OR NOT "confirmed")
    AND ("reading"->>'by'='B' OR "checkState"='FAILED') AND "reading"->'review' IS NULL AND "createdAt" > NOW() - interval '2 days' ORDER BY "createdAt" LIMIT 20`;
  return Promise.all(rows.map(async (r) => ({
    id: r.id, fileName: r.fileName, mime: r.fileMime, readBy: r.by === "B" ? "B" : "A", due: new Date(+r.at + 45 * 60_000).toISOString(),
    url: await getSignedUrl(BUCKET, r.fileKey, LINK_SECONDS), link: `${ADMIN_URL}/contracts#nhap-${r.id}`,
  })));
}
/**
 * That worker's reading (papers as the Host reader sends them) replaces the draft's values, once. A field is green only when it
 * agrees with the reading already there (two readings, as for A) and the worker was sure; a person's own fields stay; Lưu is a person's.
 */
export async function review(db: Client, org: string, id: string, papers: unknown) {
  const reading = toReading(papersFrom(papers));
  const v = { ...reading.values };
  if (v.endDate && v.startDate && v.endDate < v.startDate) v.endDate = "";
  Object.assign(v, { title: v.title.slice(0, 300), number: v.number.slice(0, 100), party: v.party.slice(0, 300), term: v.term.slice(0, 50) });
  return db.$transaction(async (tx) => {
    const row = await one(tx, org, id, true);
    if (!row || (row.status !== "DRAFT" && row.confirmed)) return false;
    const x = (await tx.$queryRaw<{ f: Field[] | null; b: Record<Field, string> | null; ok: boolean }[]>`SELECT "reading"->'fixed' AS "f","reading"->'fast'->'values' AS "b",
      (("reading"->>'by'='B' OR "checkState"='FAILED') AND "reading"->'review' IS NULL) AS "ok" FROM "ContractRecord" WHERE "id"=${id}`)[0];
    if (!x?.ok) return false;
    const fixed = x.f ?? [];
    for (const f of fixed) v[f] = valuesOf(row)[f];
    const unsure = FIELDS.filter((f) => !fixed.includes(f) && (reading.unsure.includes(f) || !agree(f, v[f], x.b?.[f] ?? "")));
    await tx.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},"unsure"=${JSON.stringify(unsure)}::jsonb,"quotes"=${JSON.stringify(reading.quotes)}::jsonb,
      "endComputed"=${reading.endComputed},"readState"='READ',"checkState"='DONE',"updatedAt"=NOW(),
      "reading"="reading"||${JSON.stringify({ review: { at: new Date().toISOString(), reading }, note: noteOf(reading) ?? "Trợ lý đã đọc lại tệp. Kiểm các ô vàng rồi bấm Lưu." })}::jsonb
      WHERE "id"=${id}`;
    await event(tx, { organizationId: org, id: null, name: "Trợ lý" }, id, "CHECK", `Trợ lý đọc lại tệp và cập nhật bản nháp${unsure.length ? `; cần kiểm: ${unsure.map((f) => LABEL[f].toLowerCase()).join(", ")}` : ""}.`);
    console.log(`[contracts] reviewed ${id.slice(0, 8)} on the Host, ${unsure.length} yellow`);
    return true;
  });
}

// ---- the reader on the Host (owner 31/12/2026 11:30: no Claude key on Render) ----
/** A file just queued here: a claim waiting in this process takes it at once instead of on its next 1-second look (owner 31/12 13:00). */
export const fileQueued = new EventEmitter().setMaxListeners(0);
const QUEUED = Prisma.sql`"checkState"='PENDING' AND "reading"->>'queue'='true'`;
const badPapers = () => new AccountingError("Kết quả đọc sai dạng.", 400);
const papersFrom = (list: unknown) => { try { return fromHost(list); } catch { throw badPapers(); } };
/**
 * The oldest file waiting for the reader on the Host, with its bytes and a PDF's text. Each file is handed out once, so it is never
 * paid for twice; a reader that dies leaves it to the 5-minute give-up (every field yellow, Lưu open).
 */
export async function claim(db: Client, org: string) {
  const r = (await db.$queryRaw<{ id: string; fileKey: string; fileMime: string }[]>`UPDATE "ContractRecord" SET "reading"="reading"||jsonb_build_object('taken',NOW()),"updatedAt"=NOW()
    WHERE "id"=(SELECT "id" FROM "ContractRecord" WHERE "organizationId"=${org} AND ${QUEUED} AND "reading"->>'taken' IS NULL AND COALESCE(("reading"->>'askedA')::timestamptz,"createdAt") > NOW() - ${CHECK_GIVE_UP}
      ORDER BY "createdAt" LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING "id","fileKey","fileMime"`)[0];
  if (!r) return null;
  try {
    const buf = await downloadPrivateFile(BUCKET, r.fileKey);
    const text = r.fileMime === "application/pdf" ? await pdfText(buf) : "";
    // as applyCheck: a PDF with text is read once and its quotes looked for in that text
    return { id: r.id, type: r.fileMime, once: text.replace(/\s/g, "").length > 400, text, file: buf.toString("base64") };
  } catch (error) {
    await storeCheck(db, org, r.id, null);
    throw error;
  }
}
/** The Host's fast reading fills a file nobody has confirmed yet; Lưu still waits for the check. false: not waiting for it (any more). */
export async function hostFast(db: DB, org: string, id: string, papers: unknown) {
  const reading = toReading(papersFrom(papers));
  const v = reading.values;
  if (v.endDate && v.startDate && v.endDate < v.startDate) v.endDate = "";
  Object.assign(v, { title: v.title.slice(0, 300), number: v.number.slice(0, 100), party: v.party.slice(0, 300), term: v.term.slice(0, 50) });
  const n = await db.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},"unsure"=${JSON.stringify(reading.unsure)}::jsonb,"quotes"=${JSON.stringify(reading.quotes)}::jsonb,
    "endComputed"=${reading.endComputed},"readState"='READ',"reading"="reading"||${JSON.stringify({ fast: reading, note: noteOf(reading) })}::jsonb,"updatedAt"=NOW()
    WHERE "id"=${id} AND "organizationId"=${org} AND ${QUEUED} AND "readState"='READING' AND ("status"='DRAFT' OR NOT "confirmed") AND "reading"->'fixed' IS NULL`;
  if (n) { waitingB.delete(id); console.log(`[contracts] read ${id.slice(0, 8)} by A`); }
  return n > 0;
}
/** The Host's two readings (or that it did not read: `failed`, "BUDGET" at the money cap), stored as this process's own check is. */
export async function hostCheck(db: Client, org: string, id: string, body: any) {
  const r = (await db.$queryRaw<{ readState: string }[]>`SELECT "readState" FROM "ContractRecord" WHERE "id"=${id} AND "organizationId"=${org} AND ${CHECK_OPEN}`)[0];
  if (!r) return false;
  if (body?.failed) {
    // A did not read it (the Host's money cap, out of money, refused, down, slow): B takes the file at once, with no fast reading
    // there yet; after a fast reading, a failed check leaves every field yellow as before. `why` is A's answer, in the log.
    const why = body.failed === "BUDGET" ? "BUDGET" : /^[A-Z]{3,10}$/.test(String(body?.why)) ? String(body.why) : "ERROR";
    tripA(why);
    if (r.readState === "READING") await takeOver(db, org, id, why);
    else await storeCheck(db, org, id, null);
    return true;
  }
  const found = checked(papersFrom(body?.main), body?.second == null ? null : papersFrom(body.second), String(body?.text ?? "").slice(0, 200000));
  await storeCheck(db, org, id, found);
  console.log(`[contracts] checked ${id.slice(0, 8)} by A`);
  return true;
}

// ---- reading the records ----
export async function list(db: DB, org: string): Promise<Row[]> {
  return db.$queryRaw<Row[]>`SELECT ${COLS} FROM "ContractRecord" c LEFT JOIN "User" u ON u."id"=c."uploadedBy"
    WHERE c."organizationId"=${org} AND c."status"='SAVED' ORDER BY c."endDate" ASC NULLS LAST, c."code"`;
}
/** The files this person dropped and has not saved yet, and every draft sent on Zalo (anyone may check it): the Chờ kiểm queue. */
export async function drafts(db: DB, org: string, userId: string): Promise<Row[]> {
  return db.$queryRaw<Row[]>`SELECT ${COLS} FROM "ContractRecord" c LEFT JOIN "User" u ON u."id"=c."uploadedBy"
    WHERE c."organizationId"=${org} AND c."status"='DRAFT' AND (c."uploadedBy"=${userId} OR c."source"='ZALO') ORDER BY c."createdAt" LIMIT 50`;
}
/** For the assistant: a paper sent again on Zalo was not kept; its id answers with the saved contract it is a twin of (`sameAs`). */
export async function getOrTwin(db: DB, org: string, id: string): Promise<Contract & { sameAs?: string }> {
  try {
    return await get(db, org, id);
  } catch (error) {
    if (!(error instanceof AccountingError) || error.status !== 404) throw error;
    const t = (await db.$queryRaw<{ c: string }[]>`SELECT "contractId" AS "c" FROM "ContractRecordEvent" WHERE "organizationId"=${org} AND "remindKey"=${"dup:" + id} LIMIT 1`)[0];
    if (!t) throw error;
    return { ...(await get(db, org, t.c)), sameAs: id };
  }
}
export async function get(db: DB, org: string, id: string): Promise<Contract & { proposals: Proposal[] }> {
  const r = await one(db, org, id);
  if (!r) throw notFound();
  const [events, all] = await Promise.all([
    db.$queryRaw<{ t: Date; text: string }[]>`SELECT "at" AS "t","text" FROM "ContractRecordEvent" WHERE "organizationId"=${org} AND "contractId"=${id}`,
    db.$queryRaw<(Ask & { asked: Date; decided: Date | null })[]>`SELECT ${ASK_COLS},p."askedAt" AS "asked",p."decidedAt" AS "decided" FROM "ContractChangeRequest" p
      JOIN "ContractRecord" c ON c."id"=p."contractId" WHERE p."organizationId"=${org} AND p."contractId"=${id}`,
  ]);
  // the history with the requests in it: who asked on Zalo, who pressed Duyệt or Bỏ
  const lines = [
    ...events,
    ...all.map((p) => ({ t: p.asked, text: `${p.askedByName} đề xuất ${askText(p)}${p.note ? ` (${p.note})` : ""}. Chờ duyệt trên admin.` })),
    ...all.filter((p) => p.decided).map((p) => ({ t: p.decided!, text: `${p.decidedByName} ${p.state === "APPROVED" ? "duyệt" : "bỏ"} đề xuất ${askText(p)} của ${p.askedByName}.` })),
  ].sort((a, b) => +a.t - +b.t);
  const history = lines.map((l) => ({ at: new Date(+l.t + 7 * 3600000).toISOString().slice(0, 16).replace("T", " "), text: l.text }));
  return { ...r, history, proposals: all.filter((p) => p.state === "PENDING").map(({ asked, decided, ...p }) => withText(p)) };
}
export async function fileLink(db: DB, org: string, id: string) {
  const r = await db.$queryRaw<{ fileKey: string; fileName: string; fileMime: string; status: string }[]>`SELECT "fileKey","fileName","fileMime","status" FROM "ContractRecord" WHERE "organizationId"=${org} AND "id"=${id}`;
  if (!r[0]) throw notFound();
  return { url: await getSignedUrl(BUCKET, r[0].fileKey, LINK_SECONDS), fileName: r[0].fileName, mime: r[0].fileMime, expiresIn: LINK_SECONDS };
}

// ---- a person's decisions ----
/**
 * Lưu on the admin: the values as the person left them are the contract. A draft gets its record code; a saved contract checked
 * again keeps its code. Pressing twice, or saving the same values again, changes nothing the second time.
 */
export async function save(tx: Tx, by: By, id: string, input: any) {
  const v = cleanAll(input);
  const r = await one(tx, by.organizationId, id, true);
  if (!r) throw notFound();
  if (r.checkState === "PENDING") throw stillChecking();
  const same = FIELDS.every((f) => (valuesOf(r)[f] ?? "") === v[f]);
  if (r.status === "SAVED" && same && r.confirmed && r.unsure.length === 0) return { contract: r, changed: false };
  await lockOrg(tx, by.organizationId);
  const twin = await twinOf(tx, by.organizationId, id, v);
  if (twin) throw new AccountingError(`Hợp đồng này đã có ở ${twin.code}, cùng số, đối tác và ngày ký.`, 409, { code: "DUPLICATE", twin: twin.code });
  const endMoved = v.endDate !== (r.endDate ?? "");
  const before = valuesOf(r);
  const changed = FIELDS.filter((f) => (before[f] ?? "") !== v[f]);
  const edits = addEdits(editsOf(by, before, v, changed, r.status === "DRAFT"));
  const diff = changed.map((f) => `${LABEL[f].toLowerCase()} ${shownValue(f, before[f] ?? "")} thành ${shownValue(f, v[f])}`).join("; ");
  if (r.status === "DRAFT") {
    const code = await nextCode(tx, by.organizationId);
    await tx.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},"status"='SAVED',"code"=${code},"savedAt"=NOW(),"confirmed"=TRUE,"unsure"='[]'::jsonb,
      "endComputed"=("endComputed" AND NOT ${endMoved}),"reading"="reading"||${edits},"updatedAt"=NOW() WHERE "id"=${id}`;
    await event(tx, by, id, "SAVE", `${by.name} kiểm và lưu, mã ${code}. ${changed.length ? `Sửa so với trợ lý đọc: ${diff}.` : "Giữ nguyên các ô trợ lý đọc."}`);
  } else {
    await tx.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},"confirmed"=TRUE,"unsure"='[]'::jsonb,"endComputed"=("endComputed" AND NOT ${endMoved}),
      "reminded"=CASE WHEN ${endMoved} THEN 0 ELSE "reminded" END,"reading"="reading"||${edits},"updatedAt"=NOW() WHERE "id"=${id}`;
    await event(tx, by, id, "SAVE", changed.length ? `${by.name} kiểm lại, sửa ${diff}.` : `${by.name} kiểm lại và xác nhận.`);
  }
  return { contract: (await one(tx, by.organizationId, id))!, changed: true };
}

/** Bỏ tệp này: only a file nobody saved yet, by whoever dropped it, or by anyone on the admin for one sent on Zalo. */
export async function remove(db: Client, by: By, id: string) {
  const r = await one(db, by.organizationId, id);
  if (!r) throw notFound();
  if (r.status !== "DRAFT") throw new AccountingError("Hợp đồng đã lưu thì không bỏ được.", 409);
  if (r.uploadedBy !== by.id && r.source !== "ZALO") throw new AccountingError("Chỉ người tải tệp lên mới bỏ được.", 403);
  const key = (await db.$queryRaw<{ k: string }[]>`SELECT "fileKey" AS "k" FROM "ContractRecord" WHERE "id"=${id} AND "organizationId"=${by.organizationId}`)[0]?.k;
  const n = await db.$executeRaw`DELETE FROM "ContractRecord" WHERE "id"=${id} AND "organizationId"=${by.organizationId} AND "status"='DRAFT'`;
  if (n && key) await deleteStorageObject(BUCKET, key).catch(() => undefined);
  return { removed: n > 0 };
}

/**
 * Đánh dấu đã xử lý: Gia hạn (a new end date, required, after the old one and not past) or Kết thúc. Either way the reminders for
 * the old end date stop. The same answer twice changes nothing the second time.
 */
export async function handle(tx: Tx, by: By, id: string, input: any) {
  const r = await one(tx, by.organizationId, id, true);
  if (!r || r.status !== "SAVED") throw notFound();
  if (input?.action === "END") {
    if (r.ended) return { contract: r, changed: false };
    await tx.$executeRaw`UPDATE "ContractRecord" SET "ended"=TRUE,"updatedAt"=NOW() WHERE "id"=${id}`;
    await event(tx, by, id, "END", `${by.name} ghi kết thúc. Trợ lý thôi nhắc.`);
    return { contract: (await one(tx, by.organizationId, id))!, changed: true };
  }
  if (input?.action !== "RENEW") throw new AccountingError("Chọn Gia hạn hoặc Kết thúc.", 400);
  const end = clean("endDate", input?.endDate);
  if (end === r.endDate && !r.ended) return { contract: r, changed: false };
  renewable(r, end);
  await tx.$executeRaw`UPDATE "ContractRecord" SET "endDate"=${end}::date,"endComputed"=FALSE,"ended"=FALSE,"reminded"=0,
    "unsure"=COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements_text("unsure") x WHERE x<>'endDate'),'[]'::jsonb),"updatedAt"=NOW() WHERE "id"=${id}`;
  await event(tx, by, id, "RENEW", r.endDate ? `${by.name} ghi gia hạn: ngày kết thúc ${dmy(r.endDate)} đổi thành ${dmy(end)}.` : `${by.name} ghi gia hạn đến ${dmy(end)}.`);
  return { contract: (await one(tx, by.organizationId, id))!, changed: true };
}

/** A new end date for a renewal: given, after the old one, not past. */
function renewable(r: Row, end: string) {
  if (!end) throw new AccountingError("Nhập ngày kết thúc mới, ví dụ 15/02/2027.", 400, { field: "endDate" });
  if (r.endDate && end <= r.endDate) throw new AccountingError(`Ngày mới phải sau ngày kết thúc cũ, ${dmy(r.endDate)}.`, 400, { field: "endDate" });
  if (end < vnToday()) throw new AccountingError("Ngày kết thúc mới đã qua.", 400, { field: "endDate" });
}
/** One field corrected: which one, its new value as stored, and the contract's values with it (the dates still in order). */
function fixed(r: Row, input: any) {
  const field = input?.field as Field;
  if (!FIELDS.includes(field)) throw new AccountingError("Không rõ ô cần sửa.", 400);
  const value = clean(field, input?.value);
  if ((field === "title" || field === "party") && !value) throw new AccountingError(`Nhập ${LABEL[field].toLowerCase()}.`, 400, { field });
  const v = { ...valuesOf(r), [field]: value };
  if (v.endDate && v.startDate && v.endDate < v.startDate) throw new AccountingError("Ngày kết thúc phải sau ngày hiệu lực.", 400, { field });
  return { field, value, v };
}

/** One field of a saved contract corrected (a change request approved on the admin): set and confirmed; the others stay. */
async function fix(tx: Tx, by: By, id: string, input: any) {
  const r = await one(tx, by.organizationId, id, true);
  if (!r || r.status !== "SAVED") throw notFound();
  const { field, value, v } = fixed(r, input);
  const endMoved = field === "endDate" && value !== (r.endDate ?? "");
  await tx.$executeRaw`UPDATE "ContractRecord" SET ${setValues(v)},
    "unsure"=COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements_text("unsure") x WHERE x<>${field}),'[]'::jsonb),
    "endComputed"=("endComputed" AND NOT ${endMoved}),"reminded"=CASE WHEN ${endMoved} THEN 0 ELSE "reminded" END,
    "reading"=jsonb_set("reading",'{fixed}',COALESCE("reading"->'fixed','[]'::jsonb)||${JSON.stringify([field])}::jsonb)||${addEdits(editsOf(by, valuesOf(r), v, [field], false))},
    "updatedAt"=NOW() WHERE "id"=${id}`;
  await event(tx, by, id, "FIX", `${by.name} sửa ${LABEL[field].toLowerCase()} ${shownValue(field, valuesOf(r)[field] ?? "")} thành ${shownValue(field, value)}.`);
  return { contract: (await one(tx, by.organizationId, id))!, changed: true };
}

// ---- changes asked for on Zalo (owner 31/12/2026 13:54): a request, made only when a signed-in person presses Duyệt ----
type Ask = { id: string; contractId: string; contractCode: string | null; kind: "RENEW" | "FIX" | "END"; field: Field | null; value: string; note: string;
  state: "PENDING" | "APPROVED" | "DROPPED"; askedByName: string; askedAt: string; decidedByName: string | null; decidedAt: string | null };
export type Proposal = Ask & { text: string };
const ASK_COLS = Prisma.sql`p."id",p."contractId",c."code" AS "contractCode",p."kind",p."field",p."value",p."note",p."state",p."askedByName",
  to_char(p."askedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI') AS "askedAt",p."decidedByName",
  to_char(p."decidedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI') AS "decidedAt"`;
/** What the request asks, in the words the admin line and the history use. */
const askText = (p: Pick<Ask, "kind" | "field" | "value">) =>
  p.kind === "END" ? "ghi kết thúc" : p.kind === "RENEW" ? `gia hạn đến ${dmy(p.value)}` : `sửa ${LABEL[p.field!].toLowerCase()} thành ${shownValue(p.field!, p.value)}`;
const withText = (p: Ask): Proposal => ({ ...p, text: askText(p) });
const asks = async (db: DB, org: string, where: Prisma.Sql) =>
  (await db.$queryRaw<Ask[]>`SELECT ${ASK_COLS} FROM "ContractChangeRequest" p JOIN "ContractRecord" c ON c."id"=p."contractId"
    WHERE p."organizationId"=${org} AND ${where} ORDER BY p."askedAt"`).map(withText);
/** The requests of the organisation: those waiting (state PENDING), or all of them. */
export const proposals = (db: DB, org: string, state: "PENDING" | "ALL" = "PENDING") =>
  asks(db, org, state === "ALL" ? Prisma.sql`TRUE` : Prisma.sql`p."state"='PENDING'`);

/**
 * The assistant asks, for the person on Zalo, to renew, correct a field or end a saved contract. Nothing on the contract changes.
 * Checked as Duyệt will check it, so a wrong date is answered now. The same request sent again, or the same id, is the first one.
 */
export async function propose(db: DB, by: By, contractId: string, input: any): Promise<{ proposal: Proposal; already: boolean }> {
  const r = await one(db, by.organizationId, contractId);
  if (!r || r.status !== "SAVED") throw notFound();
  const kind = input?.kind;
  let field: Field | null = null, value = "";
  if (kind === "RENEW") { value = clean("endDate", input?.endDate); renewable(r, value); }
  else if (kind === "FIX") ({ field, value } = fixed(r, input));
  else if (kind === "END") { if (r.ended) throw new AccountingError("Hợp đồng này đã ghi kết thúc.", 409, { code: "ENDED" }); }
  else throw new AccountingError("Chọn gia hạn, sửa một ô hoặc kết thúc.", 400);
  const id = typeof input?.id === "string" && UUID.test(input.id) ? input.id.toLowerCase() : randomUUID();
  const note = String(input?.note ?? "").trim().slice(0, 300);
  const n = await db.$executeRaw`INSERT INTO "ContractChangeRequest" ("id","organizationId","contractId","kind","field","value","note","askedByName","askedAt")
    VALUES (${id},${by.organizationId},${contractId},${kind},${field},${value},${note},${by.name.slice(0, 120)},clock_timestamp()) ON CONFLICT DO NOTHING`;
  const found = await asks(db, by.organizationId, n ? Prisma.sql`p."id"=${id}`
    : Prisma.sql`(p."id"=${id} OR (p."contractId"=${contractId} AND p."kind"=${kind} AND COALESCE(p."field",'')=${field ?? ""} AND p."value"=${value} AND p."state"='PENDING'))`);
  const p = found.find((x) => x.id === id) ?? found[0];
  // an id already used for another contract's request is not this one
  if (!p || p.contractId !== contractId) throw new AccountingError("Mã đề xuất đã dùng cho việc khác.", 409);
  return { proposal: p, already: !n };
}

/**
 * Duyệt (the change is made, by the person who pressed it, as on the admin) or Bỏ. Pressing the same twice changes nothing the
 * second time; a request already decided the other way is refused. A change that no longer fits (a date passed) is refused and waits.
 */
export async function decide(tx: Tx, by: By, id: string, approve: boolean) {
  const p = (await tx.$queryRaw<{ contractId: string; kind: string; field: string | null; value: string; state: string }[]>`SELECT "contractId","kind","field","value","state"
    FROM "ContractChangeRequest" WHERE "id"=${id} AND "organizationId"=${by.organizationId} FOR UPDATE`)[0];
  if (!p) throw new AccountingError("Không tìm thấy đề xuất.", 404);
  const to = approve ? "APPROVED" : "DROPPED";
  if (p.state === to) return { contractId: p.contractId, changed: false };
  if (p.state !== "PENDING") throw new AccountingError(p.state === "APPROVED" ? "Đề xuất này đã được duyệt." : "Đề xuất này đã bị bỏ.", 409, { code: "DECIDED" });
  if (approve) {
    if (p.kind === "FIX") await fix(tx, by, p.contractId, { field: p.field, value: p.value });
    else await handle(tx, by, p.contractId, p.kind === "END" ? { action: "END" } : { action: "RENEW", endDate: p.value });
  }
  await tx.$executeRaw`UPDATE "ContractChangeRequest" SET "state"=${to},"decidedBy"=${by.id},"decidedByName"=${by.name.slice(0, 120)},"decidedAt"=clock_timestamp()
    WHERE "id"=${id} AND "organizationId"=${by.organizationId}`;
  return { contractId: p.contractId, changed: true };
}

// ---- reminders: 8:00 on the end date and the two mornings after, until someone marks it handled ----
export const remindersOn = () => process.env.CONTRACT_REMINDERS === "on";
/** The reminders due on `day`: n = 1 on the end date, 2 and 3 on the mornings after; one a contract has had already is not listed. */
export async function due(db: DB, org: string, day: string) {
  if (!isDay(day)) throw new AccountingError("Ngày không hợp lệ.", 400);
  const rows = await db.$queryRaw<(Row & { n: number })[]>`SELECT ${COLS},(${day}::date - c."endDate" + 1)::int AS "n"
    FROM "ContractRecord" c LEFT JOIN "User" u ON u."id"=c."uploadedBy"
    WHERE c."organizationId"=${org} AND c."status"='SAVED' AND NOT c."ended" AND c."endDate" IS NOT NULL
      AND ${day}::date BETWEEN c."endDate" AND c."endDate" + 2 AND c."reminded" < (${day}::date - c."endDate" + 1)
    ORDER BY c."endDate", c."code"`;
  return rows;
}
/** The assistant sent reminder n for this end date. Reported twice, it is counted once; for an end date changed since, it is refused. */
export async function reminded(tx: Tx, by: By, id: string, input: any) {
  const n = Number(input?.n);
  const end = clean("endDate", input?.endDate);
  if (![1, 2, 3].includes(n) || !end) throw new AccountingError("Thiếu lần nhắc hoặc ngày kết thúc.", 400);
  const r = await one(tx, by.organizationId, id, true);
  if (!r || r.status !== "SAVED") throw notFound();
  if (r.endDate !== end || r.ended) throw new AccountingError("Hợp đồng đã được xử lý hoặc đổi ngày kết thúc. Không nhắc nữa.", 409, { code: "HANDLED" });
  await tx.$executeRaw`UPDATE "ContractRecord" SET "reminded"=GREATEST("reminded",${n}::int),"updatedAt"=NOW() WHERE "id"=${id}`;
  await event(tx, by, id, "REMIND", `Trợ lý nhắc lần ${n} trên Zalo.`, `${end}:${n}`);
  return { contract: (await one(tx, by.organizationId, id))! };
}
