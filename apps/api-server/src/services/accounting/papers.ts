/**
 * Chụp giấy tờ (B252b, the rest of the Chụp giấy tờ the owner approved in the B240f demo): the phone sends the scanned pages of
 * one paper. Every page goes into the document inbox first (files.store), so the paper is with kế toán whatever the machine
 * says, and the old inbox, Kho tài liệu and "Gắn vào hồ sơ" keep working. Then the machine reads all pages at once
 * (receiptScan.readPaper) and the reading waits as an AccountingPaper marked READ ("máy đã đọc").
 *
 * A person confirms it. Văn phòng confirms only a paper it sent, and saves only a paper without money; one with money waits for
 * kế toán, and the fields văn phòng did not change stay yellow for kế toán. Kế toán saves any paper of the company, one at a
 * time, or "Đúng hết" for the ones with no yellow field. Saving describes the page files (kind, date, note) when nobody did yet.
 * Only a single "Đúng, lưu" by kế toán pairs the paper with the ACB line the person saw, the way Chụp hóa đơn does
 * (receiptMatch.pair); "Đúng hết" never pairs a line nobody looked at. Nothing here records money, and văn phòng never gets an
 * ACB line, the cash book or the bank.
 */
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { ACCOUNTING_ROLES, AccountingError, isAccountingOwner, uuid } from "./rules";
import type { Actor } from "./workflow";
import * as files from "./files";
import * as receiptMatch from "./receiptMatch";
import { PAPER_FIELDS, PAPER_KINDS, type PaperField, type PaperKind, type PaperReading } from "./receiptScan";

type Tx = Prisma.TransactionClient;
type DB = Pick<Tx, "$queryRaw" | "$executeRaw">;
type Client = DB & { $transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> };
export type Reader = (pages: { content: Buffer; mime: string }[], today: string) => Promise<PaperReading>;
type Values = Record<PaperField, string | null>;
type Row = { id: string; status: "READ" | "SAVED"; kind: PaperKind; direction: "IN" | "OUT" | null; fields: Values; unsure: PaperField[]; fileIds: string[]; sentBy: string; sentByName: string | null };

export const MAX_PAGES = 10;
/** Every page goes to the reading service in one request, which takes at most 20 MB. */
export const MAX_BYTES = 15 * 1024 * 1024;
const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
const desk = (a: Actor) => ACCOUNTING_ROLES.includes(a.role);
const deskOnly = (a: Actor) => {
  if (!desk(a)) throw new AccountingError("Chỉ kế toán xem và lưu giấy tờ máy đã đọc.", 403);
};
const LABEL: Record<PaperKind, string> = { INVOICE: "Hóa đơn", RECEIPT: "Phiếu thu", PAYMENT: "Phiếu chi", BANK_SLIP: "Ủy nhiệm chi / Giấy nộp tiền", CONTRACT: "Hợp đồng", MINUTES: "Biên bản", OTHER: "Giấy khác" };
/** The inbox kind a saved paper's pages get (that list is fixed by a database CHECK; the paper keeps its exact kind). */
const FILE_KIND: Record<PaperKind, files.Kind> = { INVOICE: "INVOICE", RECEIPT: "OTHER", PAYMENT: "OTHER", BANK_SLIP: "BANK_RECEIPT", CONTRACT: "CONTRACT", MINUTES: "OTHER", OTHER: "OTHER" };
/** Money going out of the company: the papers an ACB line is looked for (the same lines as Chụp hóa đơn). */
const spends = (kind: PaperKind, direction: string | null) => (kind === "INVOICE" || kind === "PAYMENT" || kind === "BANK_SLIP") && direction !== "IN";
const MONEY_KINDS: PaperKind[] = ["INVOICE", "RECEIPT", "PAYMENT", "BANK_SLIP"];
/** A paper that may carry money (a money kind, an amount, or an amount the machine could not read): kế toán always looks at it. */
const money = (kind: PaperKind, v: Values, unsure: PaperField[]) => MONEY_KINDS.includes(kind) || !!v.amount || unsure.includes("amount");
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** What the phone shows: the date as dd/mm/yyyy, the amount with dots and "đ". */
export function show(f: PaperField, v: string | null | undefined) {
  if (!v) return "";
  if (f === "date") return v.split("-").reverse().join("/");
  return f === "amount" ? `${group(v)} đ` : v;
}
/** A field as the person left it (the phone sends back what it showed), checked and kept in the stored form; wrong is a 400. */
export function clean(f: PaperField, raw: unknown): string | null {
  const s = raw == null ? "" : String(raw).trim();
  if (!s) return null;
  if (f === "date") {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    const d = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s;
    const t = Date.parse(`${d}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(t) || !new Date(t).toISOString().startsWith(d) || d < "2000-01-01" || d > "2100-12-31")
      throw new AccountingError("Ngày trên giấy không hợp lệ.", 400, { code: "DATE" });
    return d;
  }
  if (f === "amount") {
    const digits = s.replace(/[.,\s]/g, "").replace(/(vnđ|vnd|đ|₫)$/i, "");
    if (!/^[1-9]\d{0,11}$/.test(digits)) throw new AccountingError("Số tiền không hợp lệ.", 400, { code: "AMOUNT" });
    return digits;
  }
  const max = f === "content" ? 500 : f === "party" ? 200 : 100;
  if (s.length > max) throw new AccountingError(`Mỗi ô tối đa ${max} ký tự.`, 400);
  return s;
}
const lineText = (l: { date: string; amount: string; description?: string | null }) =>
  [l.date.split("-").reverse().join("/"), `${group(String(l.amount))} đ`, l.description ? String(l.description).slice(0, 60) : ""].filter(Boolean).join(" · ");

async function find(db: DB, actor: Actor, id: string, lock = false): Promise<Row | null> {
  const rows = await db.$queryRaw<Row[]>`SELECT p."id",p."status",p."kind",p."direction",p."fields",p."unsure",p."fileIds",p."sentBy",
      COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "sentByName"
    FROM "AccountingPaper" p LEFT JOIN "User" u ON u."id"=p."sentBy"
    WHERE p."id"=${id} AND p."organizationId"=${actor.organizationId}${lock ? Prisma.sql` FOR UPDATE OF p` : Prisma.empty}`;
  return rows[0] ?? null;
}
/** The line the paper's first page is paired with, if any; `visible` is the Biến động ACB rule (owner, or the account's keeper). */
async function paired(db: DB, actor: Actor, fileId: string) {
  const r = await db.$queryRaw<any[]>`SELECT b."id",b."date"::text AS "date",b."amount"::text AS "amount",LEFT(b."description",200) AS "description",
      (${isAccountingOwner(actor.role)} OR a."keeperUserId"=${actor.id}) AS "visible"
    FROM "AccountingFile" f JOIN "AccountingBankTransaction" b ON b."id"=f."bankTransactionId" AND b."organizationId"=f."organizationId"
    LEFT JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId"
    WHERE f."id"=${fileId} AND f."organizationId"=${actor.organizationId}`;
  return r[0] ?? null;
}
/** The ACB line for kế toán to see: the paired one, or for a paper waiting the one line it could be (several are left to Chụp hóa đơn). */
async function match(db: DB, actor: Actor, p: Row) {
  if (!desk(actor)) return null;
  const done = await paired(db, actor, p.fileIds[0]);
  if (done) return done.visible ? { lineId: done.id as string, text: lineText(done) } : null;
  if (p.status !== "READ" || !p.fields.amount || !spends(p.kind, p.direction)) return null;
  const lines = await receiptMatch.candidates(db, actor, { amount: p.fields.amount, date: p.fields.date });
  return lines.length === 1 ? { lineId: lines[0].id as string, text: lineText(lines[0]) } : null;
}
async function view(db: DB, actor: Actor, p: Row) {
  return {
    id: p.id,
    status: p.status,
    kind: p.kind,
    pages: p.fileIds.map((f) => `/api/v1/accounting/files/${f}`),
    fields: Object.fromEntries(PAPER_FIELDS.map((f) => [f, show(f, p.fields[f])])) as Record<PaperField, string>,
    unsure: p.unsure,
    match: await match(db, actor, p),
    sentBy: p.sentByName,
  };
}

/**
 * One scanned paper. The id is made once on the phone, so sending it again (no answer reached the phone, or the queue sends it
 * later) answers the same paper and stores or reads nothing twice.
 */
export async function send(db: Client, actor: Actor, idInput: unknown, uploads: { buffer: Buffer }[], read: Reader) {
  const id = uuid(idInput);
  const known = await find(db, actor, id);
  // văn phòng hears back only about its own paper
  if (known && (desk(actor) || known.sentBy === actor.id)) return { paper: await view(db, actor, known), already: true };
  if (known) throw new AccountingError("Mã giấy này đã được dùng. Chụp lại.", 409, { code: "PAPER_ID" });
  if (!uploads.length) throw new AccountingError("Chưa có trang nào.", 400);
  if (uploads.length > MAX_PAGES) throw new AccountingError(`Mỗi giấy tối đa ${MAX_PAGES} trang.`, 400);
  if (uploads.reduce((n, u) => n + u.buffer.length, 0) > MAX_BYTES) throw new AccountingError("Các trang quá nặng (tối đa 15 MB một giấy).", 400);
  // every page checked before the first one is stored
  const pages = uploads.map((u) => {
    const mime = files.sniff(u.buffer);
    if (mime !== "image/jpeg" && mime !== "image/png") throw new AccountingError("Mỗi trang phải là ảnh JPG hoặc PNG.", 400, { code: "PAGE_TYPE" });
    if (u.buffer.length > files.FILE_MAX) throw new AccountingError("Mỗi trang tối đa 5 MB.", 400);
    return { content: u.buffer, mime };
  });
  const kept: string[] = [];
  for (let i = 0; i < pages.length; i++)
    kept.push((await files.store(db, actor, { buffer: pages[i].content, originalname: `giay-to-trang-${i + 1}` }, "MOBILE", {})).id);
  const stored = [...new Set(kept)]; // the same page scanned twice is one file
  let reading: PaperReading;
  try {
    reading = await read(pages, vnToday());
  } catch (error) {
    // the pages are already in the inbox: say so, so nobody sends the paper again by hand
    if (error instanceof AccountingError) throw new AccountingError(`${error.message} Ảnh đã vào hộp giấy tờ, kế toán sẽ xem.`, error.status, { code: "NOT_READ" });
    throw error;
  }
  const n = await db.$transaction(async (tx) => {
    const added = await tx.$executeRaw`INSERT INTO "AccountingPaper" ("id","organizationId","kind","direction","fields","unsure","fileIds","sentBy")
      VALUES (${id},${actor.organizationId},${reading.kind},${reading.direction},${JSON.stringify(reading.values)}::jsonb,${JSON.stringify(reading.unsure)}::jsonb,${JSON.stringify(stored)}::jsonb,${actor.id})
      ON CONFLICT ("id") DO NOTHING`;
    if (added) await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
      VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_PAPER_READ','AccountingPaper',${id},${JSON.stringify({ pages: stored.length, kind: reading.kind, unsure: reading.unsure.length })},NOW())`;
    return added;
  });
  const paper = await find(db, actor, id);
  // the same id at the same moment is the other request's paper; an id used elsewhere is refused without saying whose
  if (!paper || (!desk(actor) && paper.sentBy !== actor.id)) throw new AccountingError("Mã giấy này đã được dùng. Chụp lại.", 409, { code: "PAPER_ID" });
  return { paper: await view(db, actor, paper), already: !n };
}

/** Kế toán's "Cần làm": the papers the machine read that nobody saved yet, oldest first. */
export async function list(db: DB, actor: Actor) {
  deskOnly(actor);
  const rows = await db.$queryRaw<Row[]>`SELECT p."id",p."status",p."kind",p."direction",p."fields",p."unsure",p."fileIds",p."sentBy",
      COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "sentByName"
    FROM "AccountingPaper" p LEFT JOIN "User" u ON u."id"=p."sentBy"
    WHERE p."organizationId"=${actor.organizationId} AND p."status"='READ' ORDER BY p."createdAt",p."id" LIMIT 100`;
  const out = [];
  for (const r of rows) out.push(await view(db, actor, r)); // one paper at a time: no burst on the connection pool
  return out;
}

/** Describe the page files from the saved paper; a file somebody already described (an old photo sent again) keeps its words. */
async function describe(tx: Tx, actor: Actor, fileIds: string[], kind: PaperKind, v: Values) {
  const note = [LABEL[kind], v.number ? `số ${v.number}` : "", v.party ?? "", v.amount ? show("amount", v.amount) : "", v.content ?? ""].filter(Boolean).join(" · ").slice(0, 500);
  for (const id of fileIds) {
    const blank = await tx.$queryRaw<any[]>`SELECT 1 FROM "AccountingFile" WHERE "id"=${id} AND "organizationId"=${actor.organizationId}
      AND "kind"='OTHER' AND "note"='' AND "docDate" IS NULL AND "partyId" IS NULL AND "contractId" IS NULL`;
    if (blank.length) await files.describe(tx, actor, id, { kind: FILE_KIND[kind], docDate: v.date ?? "", note });
  }
}

/**
 * "Đúng, lưu" on one paper, with the kind and fields as the person left them. The paper row is locked, so two people saving at
 * once wait for each other and the second gets the saved paper; a saved paper never changes again here.
 */
export async function confirm(tx: Tx, actor: Actor, idInput: unknown, input: any) {
  const p = await find(tx, actor, uuid(idInput), true);
  // văn phòng confirms only what it sent; another company's paper does not exist here
  if (!p || (!desk(actor) && p.sentBy !== actor.id)) throw new AccountingError("Không tìm thấy giấy.", 404);
  if (p.status === "SAVED") return { paper: await view(tx, actor, p), already: true };
  const kind = input?.kind === undefined ? p.kind : PAPER_KINDS.find((k) => k === input.kind);
  if (!kind) throw new AccountingError("Loại giấy không hợp lệ.", 400);
  const given = input?.fields && typeof input.fields === "object" ? input.fields : {};
  const fields: Values = { ...p.fields };
  for (const f of PAPER_FIELDS) if (f in given) fields[f] = clean(f, given[f]);
  const changed = PAPER_FIELDS.filter((f) => (fields[f] ?? null) !== (p.fields[f] ?? null));
  // văn phòng saves only a paper that carries no money as the machine read it and as it leaves it
  const saving = desk(actor) || !(money(p.kind, p.fields, p.unsure) || money(kind, fields, []));
  // văn phòng pressing again with nothing changed: the paper already waits for kế toán
  if (!saving && kind === p.kind && !changed.length) return { paper: await view(tx, actor, p), already: true };
  // văn phòng's look clears the yellow of the words it fixed, never of the money: an amount it typed or a kind it changed stays
  // yellow, so the paper cannot go through "Đúng hết" unseen; kế toán's "Đúng, lưu" is the look every yellow field waits for
  const unsure = saving ? [] : PAPER_FIELDS.filter((f) => (f === "amount" ? p.unsure.includes(f) || changed.includes(f) || kind !== p.kind : p.unsure.includes(f) && !changed.includes(f)));
  await tx.$executeRaw`UPDATE "AccountingPaper" SET "kind"=${kind},"fields"=${JSON.stringify(fields)}::jsonb,"unsure"=${JSON.stringify(unsure)}::jsonb,
      "status"=${saving ? "SAVED" : "READ"},"confirmedBy"=${saving ? actor.id : null},"confirmedAt"=${saving ? Prisma.sql`NOW()` : Prisma.sql`NULL`}
    WHERE "id"=${p.id} AND "organizationId"=${actor.organizationId}`;
  let pairedLine: string | null = null;
  if (saving) {
    await describe(tx, actor, p.fileIds, kind, fields);
    // the line the person saw, if it is still the paper's line for the amount and date as saved (they may have fixed them)
    const lineId = typeof input?.lineId === "string" ? input.lineId : "";
    if (desk(actor) && lineId && fields.amount && spends(kind, kind === p.kind ? p.direction : null) && !(await paired(tx, actor, p.fileIds[0]))) {
      const line = (await receiptMatch.candidates(tx, actor, { amount: fields.amount, date: fields.date })).find((l) => l.id === lineId);
      if (line) pairedLine = (await receiptMatch.pair(tx, actor, p.fileIds[0], { lineId: line.id })).lineId;
    }
  }
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${actor.organizationId},${actor.id},'ACCOUNTING_PAPER_CONFIRM','AccountingPaper',${p.id},${JSON.stringify({ role: actor.role, kind, changed, saved: saving, paired: pairedLine })},NOW())`;
  return { paper: await view(tx, actor, { ...p, kind, fields, unsure, status: saving ? "SAVED" : "READ" }), already: false };
}

/** "Đúng hết": kế toán saves the papers the machine read with no doubt; a paper with a yellow field always gets a look first. */
export async function confirmMany(tx: Tx, actor: Actor, input: any) {
  deskOnly(actor);
  const ids = Array.isArray(input?.ids) ? [...new Set<string>(input.ids.map(uuid))].sort() : []; // sorted: two batches lock in one order
  if (!ids.length || ids.length > 100) throw new AccountingError("Chọn từ 1 đến 100 giấy.", 400);
  let saved = 0;
  for (const id of ids) {
    const p = await find(tx, actor, id, true);
    if (!p || p.status !== "READ" || p.unsure.length) continue;
    await confirm(tx, actor, id, {});
    saved++;
  }
  return { saved };
}
