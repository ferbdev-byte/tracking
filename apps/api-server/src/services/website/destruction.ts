import { randomBytes, randomUUID } from "crypto";
import { URL } from "url";
import { Prisma } from "@prisma/client";
import { AccountingError, uuid } from "../accounting/rules";
import type { Actor } from "./sites";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

/**
 * Website admin, phase 3: document-destruction jobs. The owner records a job and moves it along (received → processing → destroyed
 * → completed, with the video and the certificate links); the customer looks it up on the public site with the job's code.
 * - The code is made by the server and is unguessable (10 characters from a 32-letter alphabet, about 50 bits).
 * - The public answer carries the service, the status, the two links and the dates. The client's name never leaves tracking.
 * - A wrong, malformed or other-organisation code all give the same answer: not found.
 * - Nothing is deleted from the screen. A change needs the version the person saw, and leaves an audit row naming the fields only.
 */
export const STATUSES = ["RECEIVED", "PROCESSING", "DESTROYED", "COMPLETED"] as const;
export type JobStatus = (typeof STATUSES)[number];
const PAGE_SIZE = 50;
// no I, O, 0 or 1: a code read out over the phone cannot be mixed up
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE = /^BL-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/;
const CONTROL = /[\u0000-\u001F\u007F]/g;
const oneLine = (value: string) => value.replace(CONTROL, " ").replace(/\s+/g, " ").trim();

const invalid = (fields: string[]) => new AccountingError("Hồ sơ tiêu hủy chưa hợp lệ. Kiểm tra lại các ô đã điền.", 400, { code: "INVALID", fields });

/** 256 is a multiple of 32, so taking each byte modulo 32 is not biased. */
export function newCode(): string {
  const chars = Array.from(randomBytes(10), (b) => ALPHABET[b % 32]);
  return `BL-${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

/** What a person typed or pasted → the canonical code, or null when it cannot be one. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.replace(/\s+/g, "").toUpperCase();
  return CODE.test(code) ? code : null;
}

function link(name: string, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") throw invalid([name]);
  const text = value.trim();
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || /\s/.test(text) || text.length > 600) throw new Error("bad");
  } catch {
    throw invalid([name]);
  }
  return text;
}
function word(name: string, value: unknown, max: number): string {
  if (typeof value !== "string") throw invalid([name]);
  const clean = oneLine(value);
  if (clean.length < 1 || clean.length > max) throw invalid([name]);
  return clean;
}
const statusOf = (value: unknown): JobStatus => {
  if (typeof value !== "string" || !(STATUSES as readonly string[]).includes(value)) throw invalid(["status"]);
  return value as JobStatus;
};

const COLUMNS = Prisma.sql`"id","code","clientName","serviceType","status","videoUrl","certificateUrl","version","createdAt","updatedAt"`;

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'DESTRUCTION_JOB',${id},${JSON.stringify(detail)})`;
}

export async function counts(db: DB, org: string) {
  const rows = await db.$queryRaw<{ status: string; n: number }[]>`SELECT "status", COUNT(*)::int AS n FROM "DestructionJob" WHERE "organizationId"=${org} GROUP BY "status"`;
  const out: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export async function list(db: DB, actor: Actor, query: { status?: unknown; page?: unknown; q?: unknown }) {
  const status = String(query.status ?? "ALL");
  if (status !== "ALL" && !(STATUSES as readonly string[]).includes(status)) throw new AccountingError("Trạng thái không hợp lệ.", 400);
  const page = Number(query.page ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new AccountingError("Trang không hợp lệ.", 400);
  const q = typeof query.q === "string" ? oneLine(query.q).slice(0, 60) : "";
  const statusFilter = status === "ALL" ? Prisma.sql`TRUE` : Prisma.sql`"status"=${status}`;
  // % and _ typed by the person are letters, not wildcards
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const searchFilter = q ? Prisma.sql`("code" ILIKE ${like} OR "clientName" ILIKE ${like})` : Prisma.sql`TRUE`;
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${COLUMNS} FROM "DestructionJob" WHERE "organizationId"=${actor.organizationId} AND ${statusFilter} AND ${searchFilter} ORDER BY "createdAt" DESC, "id" LIMIT ${PAGE_SIZE + 1} OFFSET ${page * PAGE_SIZE}`);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE, counts: await counts(db, actor.organizationId) };
}

export async function get(db: DB, actor: Actor, id: string) {
  const jobId = uuid(id);
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${COLUMNS} FROM "DestructionJob" WHERE "organizationId"=${actor.organizationId} AND "id"=${jobId}`);
  if (!rows[0]) throw new AccountingError("Không tìm thấy hồ sơ này.", 404);
  return { job: rows[0] };
}

/**
 * Records a job and gives it a code. The screen makes the id once, so a double press or a resend after a lost answer never makes a
 * second job: the same id again answers { created:false } with the code it already has.
 */
export async function create(tx: DB, actor: Actor, input: any) {
  const id = input?.id === undefined ? randomUUID() : uuid(input.id).toLowerCase();
  const clientName = word("clientName", input?.clientName, 160);
  const serviceType = word("serviceType", input?.serviceType ?? "Tiêu hủy giấy", 80);
  if (input?.status !== undefined && statusOf(input.status) !== "RECEIVED") throw invalid(["status"]);

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    const count = await tx.$executeRaw`INSERT INTO "DestructionJob" ("id","organizationId","code","clientName","serviceType","createdBy","updatedBy") VALUES (${id},${actor.organizationId},${code},${clientName},${serviceType},${actor.id},${actor.id}) ON CONFLICT DO NOTHING`;
    if (count) {
      await audit(tx, actor, "DESTRUCTION_JOB_CREATE", id, {});
      return { id, code, created: true as const };
    }
    // nothing inserted: either this id exists (a resend) or the code collided with another job (try a new code)
    const rows = await tx.$queryRaw<{ organizationId: string; code: string }[]>`SELECT "organizationId","code" FROM "DestructionJob" WHERE "id"=${id}`;
    if (rows[0]) {
      if (rows[0].organizationId === actor.organizationId) return { id, code: rows[0].code, created: false as const };
      throw new AccountingError("Mã hồ sơ này đã được dùng.", 409, { code: "ID_REUSED" });
    }
  }
  throw new AccountingError("Chưa tạo được mã tra cứu. Thử lại.", 503);
}

/** Changes the names, the status or the two links. A stale version is refused and nothing is written. */
export async function update(tx: DB, actor: Actor, id: string, input: any) {
  const jobId = uuid(id);
  const version = Number(input?.version);
  if (!Number.isSafeInteger(version) || version < 1) throw new AccountingError("Thiếu phiên bản hiện tại. Tải lại rồi thử lại.", 400, { code: "VERSION_REQUIRED" });
  const rows = await tx.$queryRaw<any[]>`SELECT "clientName","serviceType","status","videoUrl","certificateUrl","version" FROM "DestructionJob" WHERE "id"=${jobId} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  const before = rows[0];
  if (!before) throw new AccountingError("Không tìm thấy hồ sơ này.", 404);
  if (before.version !== version) throw new AccountingError("Hồ sơ vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: before.version });

  const next = { ...before };
  const changed: string[] = [];
  const set = (name: string, value: unknown) => { if (value !== (next as any)[name]) { (next as any)[name] = value; changed.push(name); } };
  if (input.clientName !== undefined) set("clientName", word("clientName", input.clientName, 160));
  if (input.serviceType !== undefined) set("serviceType", word("serviceType", input.serviceType, 80));
  if (input.status !== undefined) set("status", statusOf(input.status));
  if (input.videoUrl !== undefined) set("videoUrl", link("videoUrl", input.videoUrl));
  if (input.certificateUrl !== undefined) set("certificateUrl", link("certificateUrl", input.certificateUrl));
  if (!changed.length) throw new AccountingError("Không có gì thay đổi.", 400, { code: "NO_CHANGE" });
  // the customer is told "completed" only when the certificate link is there
  if (next.status === "COMPLETED" && !next.certificateUrl) throw new AccountingError("Hồ sơ hoàn tất cần đường dẫn Giấy chứng nhận.", 400, { code: "INVALID", fields: ["certificateUrl"] });

  const count = await tx.$executeRaw`UPDATE "DestructionJob" SET "clientName"=${next.clientName},"serviceType"=${next.serviceType},"status"=${next.status},"videoUrl"=${next.videoUrl},"certificateUrl"=${next.certificateUrl},"version"="version"+1,"updatedBy"=${actor.id},"updatedAt"=NOW() WHERE "id"=${jobId} AND "organizationId"=${actor.organizationId} AND "version"=${version}`;
  if (!count) throw new AccountingError("Hồ sơ vừa được người khác cập nhật. Tải lại rồi thử lại.", 409, { code: "STALE_VERSION" });
  await audit(tx, actor, "DESTRUCTION_JOB_UPDATE", jobId, { fields: changed, ...(changed.includes("status") ? { from: before.status, to: next.status } : {}) });
  return { id: jobId, version: version + 1 };
}

/** What the customer may see for one code of one organisation, or null. The client's name and the internal id stay out. */
export async function publicLookup(db: DB, org: string, code: string) {
  const rows = await db.$queryRaw<any[]>`SELECT "code","serviceType","status","videoUrl","certificateUrl","createdAt","updatedAt" FROM "DestructionJob" WHERE "organizationId"=${org} AND "code"=${code}`;
  return rows[0] ?? null;
}
