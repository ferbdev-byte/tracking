import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, uuid } from "../accounting/rules";
import type { Actor } from "./sites";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

/**
 * Website admin, phase 2: the blog posts of the public site.
 * - The admin side (list, get, create, update) is organisation-scoped; a change needs the version the person saw.
 * - A post is never deleted from the screen: ARCHIVED hides it from the site. A post that was ever published keeps its address.
 * - The public side (published) returns only PUBLISHED posts of the site's own organisation.
 * Nothing the owner writes goes into a log line: the audit row names the fields that changed, never their content.
 */
export const STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type PostStatus = (typeof STATUSES)[number];
const PAGE_SIZE = 50;
// tab, line feed and carriage return stay (an article has lines); every other control character goes
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const oneLine = (value: string) => value.replace(CONTROL, "").replace(/\s+/g, " ").trim();
const multiLine = (value: string) => value.replace(CONTROL, "").replace(/\r\n?/g, "\n").trim();
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const invalid = (fields: string[]) => new AccountingError("Bài viết chưa hợp lệ. Kiểm tra lại các ô đã điền.", 400, { code: "INVALID", fields });

const LIST_COLUMNS = Prisma.sql`p."id",p."slug",p."title",p."description",p."image",p."author",p."tags",p."status",p."publishedAt",p."version",p."createdAt",p."updatedAt"`;

type Fields = { slug: string; title: string; description: string; content: string; image: string | null; author: string; tags: string[]; status: PostStatus };

/** Checks one field the caller sent and returns its clean value; throws naming the field when it is not acceptable. */
function field(name: keyof Fields, value: unknown): Fields[keyof Fields] {
  const fail = () => invalid([name]);
  if (name === "status") {
    if (typeof value !== "string" || !(STATUSES as readonly string[]).includes(value)) throw fail();
    return value as PostStatus;
  }
  if (name === "tags") {
    if (!Array.isArray(value) || value.length > 12) throw fail();
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of value) {
      if (typeof raw !== "string") throw fail();
      const tag = oneLine(raw);
      if (tag.length < 1 || tag.length > 40) throw fail();
      if (!seen.has(tag.toLowerCase())) { seen.add(tag.toLowerCase()); out.push(tag); }
    }
    return out;
  }
  if (typeof value !== "string") {
    if (name === "image" && (value === null || value === undefined)) return null;
    throw fail();
  }
  if (name === "slug") {
    if (value.length < 1 || value.length > 120 || !SLUG.test(value)) throw fail();
    return value;
  }
  if (name === "content") {
    const content = multiLine(value);
    if (content.length < 1 || content.length > 100000) throw fail();
    return content;
  }
  if (name === "image") {
    const image = oneLine(value);
    if (!image) return null;
    // a site path or an https address: never a script address or a protocol-relative one
    if (image.length > 1200 || !(/^\/(?!\/)/.test(image) || /^https:\/\/[^\s]+$/i.test(image))) throw fail();
    return image;
  }
  const clean = oneLine(value);
  const max = name === "title" ? 200 : name === "author" ? 120 : 600;
  if (clean.length > max || (name !== "description" && clean.length < 1)) throw fail();
  return clean;
}

/** The operations hub writing through its own gate (routes/hubWebsite): in the name of the person who connected the site, marked via HUB. */
export type HubActor = Actor & { via: "HUB" };

async function audit(tx: DB, actor: Actor & { via?: string }, action: string, id: string, detail: object) {
  const metadata = JSON.stringify(actor.via ? { ...detail, via: actor.via } : detail);
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'WEBSITE_POST',${id},${metadata})`;
}

export async function counts(db: DB, org: string) {
  const rows = await db.$queryRaw<{ status: string; n: number }[]>`SELECT "status", COUNT(*)::int AS n FROM "WebsitePost" WHERE "organizationId"=${org} GROUP BY "status"`;
  const out: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export async function list(db: DB, actor: Actor, query: { status?: unknown; page?: unknown }) {
  const status = String(query.status ?? "ALL");
  if (status !== "ALL" && !(STATUSES as readonly string[]).includes(status)) throw new AccountingError("Trạng thái không hợp lệ.", 400);
  const page = Number(query.page ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new AccountingError("Trang không hợp lệ.", 400);
  const filter = status === "ALL" ? Prisma.sql`TRUE` : Prisma.sql`p."status"=${status}`;
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${LIST_COLUMNS} FROM "WebsitePost" p WHERE p."organizationId"=${actor.organizationId} AND ${filter} ORDER BY p."createdAt" DESC, p."id" LIMIT ${PAGE_SIZE + 1} OFFSET ${page * PAGE_SIZE}`);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE, counts: await counts(db, actor.organizationId) };
}

export async function get(db: DB, actor: Actor, id: string) {
  const postId = uuid(id);
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${LIST_COLUMNS},p."content" FROM "WebsitePost" p WHERE p."organizationId"=${actor.organizationId} AND p."id"=${postId}`);
  if (!rows[0]) throw new AccountingError("Không tìm thấy bài viết này.", 404);
  return { post: rows[0] };
}

/**
 * Creates a post. The screen makes the id once, so a double press or a resend after a lost answer never makes a second post:
 * the same id again answers { created:false }. Another post already using the address is refused (409 SLUG_TAKEN).
 */
export async function create(tx: DB, actor: Actor, input: any) {
  const id = input?.id === undefined ? randomUUID() : uuid(input.id).toLowerCase();
  const slug = field("slug", input?.slug) as string;
  const title = field("title", input?.title) as string;
  const description = field("description", input?.description ?? "") as string;
  const content = field("content", input?.content) as string;
  const image = field("image", input?.image ?? null) as string | null;
  const author = field("author", input?.author) as string;
  const tags = field("tags", input?.tags ?? []) as string[];
  const status = field("status", input?.status ?? "DRAFT") as PostStatus;
  if (status === "ARCHIVED") throw invalid(["status"]);

  const taken = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "WebsitePost" WHERE "organizationId"=${actor.organizationId} AND "slug"=${slug} AND "id"<>${id}`;
  if (taken.length) throw new AccountingError("Đã có bài viết dùng đường dẫn này. Chọn đường dẫn khác.", 409, { code: "SLUG_TAKEN" });

  // the tags travel as JSON text and the date is made by the database: nothing here depends on how a driver serialises an array or a Date
  const tagsJson = JSON.stringify(tags);
  const count = await tx.$executeRaw`INSERT INTO "WebsitePost" ("id","organizationId","slug","title","description","content","image","author","tags","status","publishedAt","createdBy","updatedBy") VALUES (${id},${actor.organizationId},${slug},${title},${description},${content},${image},${author},ARRAY(SELECT jsonb_array_elements_text(${tagsJson}::jsonb)),${status},CASE WHEN ${status}::text = 'PUBLISHED' THEN NOW() END,${actor.id},${actor.id}) ON CONFLICT ("id") DO NOTHING`;
  if (!count) {
    const rows = await tx.$queryRaw<{ organizationId: string }[]>`SELECT "organizationId" FROM "WebsitePost" WHERE "id"=${id}`;
    if (rows[0] && rows[0].organizationId === actor.organizationId) return { id, created: false as const };
    throw new AccountingError("Mã bài viết này đã được dùng.", 409, { code: "ID_REUSED" });
  }
  await audit(tx, actor, "WEBSITE_POST_CREATE", id, { status });
  return { id, created: true as const };
}

/**
 * Changes any of the fields or the status. The caller sends the version it saw; a stale one is refused and nothing is written.
 * The address of a post that was ever published cannot change (links and search results point at it).
 */
export async function update(tx: DB, actor: Actor, id: string, input: any) {
  const postId = uuid(id);
  const version = Number(input?.version);
  if (!Number.isSafeInteger(version) || version < 1) throw new AccountingError("Thiếu phiên bản hiện tại. Tải lại rồi thử lại.", 400, { code: "VERSION_REQUIRED" });
  const rows = await tx.$queryRaw<any[]>`SELECT "slug","title","description","content","image","author","tags","status","publishedAt","version" FROM "WebsitePost" WHERE "id"=${postId} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  const before = rows[0];
  if (!before) throw new AccountingError("Không tìm thấy bài viết này.", 404);
  if (before.version !== version) throw new AccountingError("Bài viết vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: before.version });

  const next: Fields = { slug: before.slug, title: before.title, description: before.description, content: before.content, image: before.image, author: before.author, tags: before.tags, status: before.status };
  const changed: string[] = [];
  for (const name of ["slug", "title", "description", "content", "image", "author", "tags", "status"] as const) {
    if (input[name] === undefined) continue;
    const value = field(name, input[name]);
    if (JSON.stringify(value) !== JSON.stringify(next[name])) { (next as any)[name] = value; changed.push(name); }
  }
  if (!changed.length) throw new AccountingError("Không có gì thay đổi.", 400, { code: "NO_CHANGE" });
  if (changed.includes("slug") && before.publishedAt) throw new AccountingError("Bài đã từng đăng nên không đổi đường dẫn được (liên kết cũ sẽ hỏng). Tạo bài mới nếu cần.", 409, { code: "SLUG_LOCKED" });
  if (changed.includes("slug")) {
    const taken = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "WebsitePost" WHERE "organizationId"=${actor.organizationId} AND "slug"=${next.slug} AND "id"<>${postId}`;
    if (taken.length) throw new AccountingError("Đã có bài viết dùng đường dẫn này. Chọn đường dẫn khác.", 409, { code: "SLUG_TAKEN" });
  }
  // the first time it goes live fixes the publish date (the database's NOW()); archiving and publishing again keeps the original date
  const tagsJson = JSON.stringify(next.tags);
  const count = await tx.$executeRaw`UPDATE "WebsitePost" SET "slug"=${next.slug},"title"=${next.title},"description"=${next.description},"content"=${next.content},"image"=${next.image},"author"=${next.author},"tags"=ARRAY(SELECT jsonb_array_elements_text(${tagsJson}::jsonb)),"status"=${next.status},"publishedAt"=CASE WHEN ${next.status}::text = 'PUBLISHED' AND "publishedAt" IS NULL THEN NOW() ELSE "publishedAt" END,"version"="version"+1,"updatedBy"=${actor.id},"updatedAt"=NOW() WHERE "id"=${postId} AND "organizationId"=${actor.organizationId} AND "version"=${version}`;
  if (!count) throw new AccountingError("Bài viết vừa được người khác cập nhật. Tải lại rồi thử lại.", 409, { code: "STALE_VERSION" });
  await audit(tx, actor, "WEBSITE_POST_UPDATE", postId, { fields: changed, ...(changed.includes("status") ? { from: before.status, to: next.status } : {}) });
  return { id: postId, version: version + 1 };
}

/** What the public site may read: published posts of one organisation, newest first, and nothing about who edited them. */
export async function published(db: DB, org: string) {
  return db.$queryRaw<any[]>`SELECT "id","slug","title","description","content","image","author","tags","publishedAt","createdAt","updatedAt" FROM "WebsitePost" WHERE "organizationId"=${org} AND "status"='PUBLISHED' ORDER BY "createdAt" DESC, "id"`;
}
