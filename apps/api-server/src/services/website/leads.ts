import { createHmac, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AccountingError, text, uuid } from "../accounting/rules";
import { sha256, type Actor } from "./sites";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

/**
 * Website admin, phase 1: requests for advice from the public site.
 * - The public side (submit) is write-only and idempotent: the site makes the id once, a resend changes nothing.
 * - The admin side (list, get, update) is organisation-scoped; a change needs the version the person saw, and leaves a history row.
 * Personal data (name, phone, e-mail, message) is never put in a log line or a push notification.
 */
export const STATUSES = ["NEW", "CONTACTED", "QUOTED", "WON", "LOST", "SPAM"] as const;
export const SOURCES = ["FORM", "ZALO", "OTHER"] as const;
const PAGE_SIZE = 50;
const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
// tab, line feed and carriage return stay (a message has lines); every other control character goes
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const oneLine = (value: string) => value.replace(CONTROL, "").replace(/\s+/g, " ").trim();
const multiLine = (value: string) => value.replace(CONTROL, "").replace(/\r\n?/g, "\n").trim();

const Shape = z
  .object({
    id: z.string(),
    name: z.string().max(400),
    phone: z.string().max(60).optional(),
    email: z.string().max(400).optional(),
    company: z.string().max(400).optional(),
    service: z.string().max(200).optional(),
    message: z.string().max(4000).optional(),
    consent: z.literal(true),
    source: z.enum(SOURCES).optional(),
    clientIp: z.string().max(64).optional(),
    /** honeypot: a person never sees this field, so any value means a script filled the form */
    hp: z.string().max(400).optional(),
    /** milliseconds between the form being shown and sent; a script is faster than a person */
    elapsedMs: z.number().int().min(0).max(86_400_000).optional(),
  })
  .strict();

const invalid = (fields: string[]) => new AccountingError("Dữ liệu chưa hợp lệ. Kiểm tra lại các ô đã điền.", 400, { code: "INVALID", fields });

function hmac(value: string) {
  // keyed with a secret the server already has, so a leaked row cannot be matched back to an address
  return createHmac("sha256", process.env.JWT_SECRET || "website-leads").update("website-ip:" + value).digest("hex");
}

export type Site = { id: string; organizationId: string };

/**
 * Stores one request. Returns { id, created } (created=false: the very same request was already stored) or
 * { accepted: true, stored: false } for something that looks like a script (nothing is stored or announced).
 */
export async function submit(tx: DB, site: Site, raw: unknown) {
  const parsed = Shape.safeParse(raw);
  if (!parsed.success) throw invalid(Array.from(new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "body")))));
  const body = parsed.data;
  if ((body.hp ?? "") !== "" || (body.elapsedMs !== undefined && body.elapsedMs < 1500)) return { accepted: true as const, stored: false as const };

  if (!UUID.test(body.id)) throw invalid(["id"]);
  const id = body.id.toLowerCase();
  const name = oneLine(body.name);
  if (name.length < 1 || name.length > 120) throw invalid(["name"]);
  const phoneRaw = (body.phone ?? "").replace(/[\s.\-()]/g, "");
  if (phoneRaw && !/^\+?\d{9,14}$/.test(phoneRaw)) throw invalid(["phone"]);
  const phone = phoneRaw || null;
  const emailRaw = oneLine(body.email ?? "").toLowerCase();
  if (emailRaw && (emailRaw.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw))) throw invalid(["email"]);
  // the visitor must be reachable: a phone number or an e-mail, one of the two is enough
  if (!phone && !emailRaw) throw invalid(["phone", "email"]);
  const company = oneLine(body.company ?? "");
  if (company.length > 160) throw invalid(["company"]);
  const service = oneLine(body.service ?? "");
  if (service.length > 80) throw invalid(["service"]);
  const message = multiLine(body.message ?? "");
  if (message.length > 1000) throw invalid(["message"]);
  const source = body.source ?? "FORM";
  const email = emailRaw || null;
  const ipHash = body.clientIp ? hmac(body.clientIp) : null;
  const requestHash = sha256(JSON.stringify([name, phone, email, company, service, message, source]));

  // abuse brakes in the database (not in memory), so they hold across restarts and several instances
  if (phone) {
    const [perPhone] = await tx.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "WebsiteLead" WHERE "organizationId"=${site.organizationId} AND "phone"=${phone} AND "createdAt" > NOW() - INTERVAL '24 hours' AND "id"<>${id}`;
    if (perPhone.n >= 5) throw new AccountingError("Số điện thoại này đã gửi nhiều yêu cầu. Vui lòng đợi hoặc gọi hotline.", 429, { code: "TOO_MANY" });
  }
  if (ipHash) {
    const [perClient] = await tx.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "WebsiteLead" WHERE "organizationId"=${site.organizationId} AND "ipHash"=${ipHash} AND "createdAt" > NOW() - INTERVAL '1 hour' AND "id"<>${id}`;
    if (perClient.n >= 10) throw new AccountingError("Đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.", 429, { code: "TOO_MANY" });
  }

  const count = await tx.$executeRaw`INSERT INTO "WebsiteLead" ("id","organizationId","siteId","name","phone","email","company","service","message","source","requestHash","ipHash","consentAt") VALUES (${id},${site.organizationId},${site.id},${name},${phone},${email},${company || null},${service || null},${message},${source},${requestHash},${ipHash},NOW()) ON CONFLICT ("id") DO NOTHING`;
  if (!count) {
    // the same id again: the same content is a resend (answer as before), different content or another site is a clash
    const rows = await tx.$queryRaw<{ requestHash: string; organizationId: string }[]>`SELECT "requestHash","organizationId" FROM "WebsiteLead" WHERE "id"=${id}`;
    if (rows[0] && rows[0].organizationId === site.organizationId && rows[0].requestHash === requestHash) return { id, created: false as const };
    throw new AccountingError("Mã yêu cầu này đã được dùng cho nội dung khác.", 409, { code: "ID_REUSED" });
  }
  await tx.$executeRaw`INSERT INTO "WebsiteLeadHistory" ("id","leadId","organizationId","actorId","action","detail") VALUES (${randomUUID()},${id},${site.organizationId},NULL,'CREATED',${JSON.stringify({ source })}::jsonb)`;
  return { id, created: true as const };
}

const LIST_COLUMNS = Prisma.sql`l."id",l."name",l."phone",l."email",l."company",l."service",l."message",l."source",l."status",l."assignedTo",u."fullName" AS "assignedName",l."note",l."version",l."createdAt",l."updatedAt"`;

export async function counts(db: DB, org: string) {
  const rows = await db.$queryRaw<{ status: string; n: number }[]>`SELECT "status", COUNT(*)::int AS n FROM "WebsiteLead" WHERE "organizationId"=${org} GROUP BY "status"`;
  const out: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export async function list(db: DB, actor: Actor, query: { status?: unknown; page?: unknown }) {
  const status = String(query.status ?? "ALL");
  if (status !== "ALL" && !(STATUSES as readonly string[]).includes(status)) throw new AccountingError("Trạng thái không hợp lệ.", 400);
  const page = Number(query.page ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new AccountingError("Trang không hợp lệ.", 400);
  const filter = status === "ALL" ? Prisma.sql`TRUE` : Prisma.sql`l."status"=${status}`;
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${LIST_COLUMNS} FROM "WebsiteLead" l LEFT JOIN "User" u ON u."id"=l."assignedTo" AND u."organizationId"=l."organizationId" WHERE l."organizationId"=${actor.organizationId} AND ${filter} ORDER BY l."createdAt" DESC, l."id" LIMIT ${PAGE_SIZE + 1} OFFSET ${page * PAGE_SIZE}`);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE, counts: await counts(db, actor.organizationId) };
}

export async function get(db: DB, actor: Actor, id: string) {
  const leadId = uuid(id);
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${LIST_COLUMNS} FROM "WebsiteLead" l LEFT JOIN "User" u ON u."id"=l."assignedTo" AND u."organizationId"=l."organizationId" WHERE l."organizationId"=${actor.organizationId} AND l."id"=${leadId}`);
  if (!rows[0]) throw new AccountingError("Không tìm thấy yêu cầu này.", 404);
  const history = await db.$queryRaw<any[]>`SELECT h."id",h."action",h."detail",h."createdAt",h."actorId",u."fullName" AS "actorName" FROM "WebsiteLeadHistory" h LEFT JOIN "User" u ON u."id"=h."actorId" WHERE h."leadId"=${leadId} AND h."organizationId"=${actor.organizationId} ORDER BY h."createdAt", h."id"`;
  return { lead: rows[0], history };
}

async function audit(tx: DB, actor: Actor, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},'WEBSITE_LEAD_UPDATE','WEBSITE_LEAD',${id},${JSON.stringify(detail)})`;
}

/** Changes status, owner or note. The caller sends the version it saw; a stale one is refused and nothing is written. */
export async function update(tx: DB, actor: Actor, id: string, input: any) {
  const leadId = uuid(id);
  const version = Number(input?.version);
  if (!Number.isSafeInteger(version) || version < 1) throw new AccountingError("Thiếu phiên bản hiện tại. Tải lại rồi thử lại.", 400, { code: "VERSION_REQUIRED" });
  const rows = await tx.$queryRaw<any[]>`SELECT "status","assignedTo","note","version" FROM "WebsiteLead" WHERE "id"=${leadId} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  const before = rows[0];
  if (!before) throw new AccountingError("Không tìm thấy yêu cầu này.", 404);
  if (before.version !== version) throw new AccountingError("Yêu cầu vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: before.version });

  let status = before.status;
  let assignedTo: string | null = before.assignedTo;
  let note: string = before.note;
  const changes: Array<[string, unknown]> = [];
  if (input.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(input.status)) throw new AccountingError("Trạng thái không hợp lệ.", 400);
    if (input.status !== status) { changes.push(["STATUS", { from: status, to: input.status }]); status = input.status; }
  }
  if (input.assignedTo !== undefined) {
    // "me" means the person pressing the button, so the screen never needs to know its own user id
    const requested = input.assignedTo === "me" ? actor.id : input.assignedTo;
    const next = requested === null || requested === "" ? null : requested;
    if (next !== null && (typeof next !== "string" || next.length > 64)) throw new AccountingError("Người phụ trách không hợp lệ.", 400);
    if (next) {
      const ok = await tx.$queryRaw<any[]>`SELECT 1 FROM "User" WHERE "id"=${next} AND "organizationId"=${actor.organizationId} AND "isActive"=TRUE`;
      if (!ok.length) throw new AccountingError("Người phụ trách không hợp lệ.", 400);
    }
    if (next !== assignedTo) { changes.push(["ASSIGN", { from: assignedTo, to: next }]); assignedTo = next; }
  }
  if (input.note !== undefined) {
    const next = text(input.note, 2000, false);
    if (next !== note) { changes.push(["NOTE", { length: next.length }]); note = next; }
  }
  if (!changes.length) throw new AccountingError("Không có gì thay đổi.", 400, { code: "NO_CHANGE" });

  const count = await tx.$executeRaw`UPDATE "WebsiteLead" SET "status"=${status},"assignedTo"=${assignedTo},"note"=${note},"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${leadId} AND "organizationId"=${actor.organizationId} AND "version"=${version}`;
  if (!count) throw new AccountingError("Yêu cầu vừa được người khác cập nhật. Tải lại rồi thử lại.", 409, { code: "STALE_VERSION" });
  for (const [action, detail] of changes) {
    await tx.$executeRaw`INSERT INTO "WebsiteLeadHistory" ("id","leadId","organizationId","actorId","action","detail") VALUES (${randomUUID()},${leadId},${actor.organizationId},${actor.id},${action},${JSON.stringify(detail)}::jsonb)`;
  }
  await audit(tx, actor, leadId, { actions: changes.map(([a]) => a) });
  return { id: leadId, version: version + 1 };
}
