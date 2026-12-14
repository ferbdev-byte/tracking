import express, { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import { createHash, timingSafeEqual } from "crypto";
import { prisma } from "../db";
import { AccountingError, uuid } from "../services/accounting/rules";
import * as posts from "../services/website/posts";
import { logUnexpected, requestLine } from "../utils/safeErrorLog";

/**
 * Write gate for the operations hub: the hub server publishes the blog posts it writes, without a person logged in.
 * Its own key (HUB_WRITE_TOKEN, never the read key); off (404 for every call) until the key is at least 32 characters.
 * It may only: list the posts (no content), create a post, edit a post the hub itself created, and hide or show a post.
 * B100: it may also list the requests for advice the site's form sent (newest first, at most 100, never spam), so the hub can show
 * the owner a new customer. Read only: the hub never changes a request here.
 * Nothing is ever deleted. Every write goes through services/website/posts (same checks as the admin screen) and leaves an
 * AuditLog row marked via HUB, made in the name of the person who connected the site (the hub has no user of its own).
 */
const router = Router();
const sha = (value: string) => createHash("sha256").update(value).digest();
const notFound = (res: Response) => res.status(404).json({ error: "Không tìm thấy." });
const EDITABLE = ["slug", "title", "description", "content", "image", "author", "tags", "version"];
const HUB_MARK = '%"via":"HUB"%';

router.use((req, res, next) => {
  const start = Date.now();
  res.setHeader("Cache-Control", "no-store");
  // route pattern only: never the query string, never a header, never the article
  res.on("finish", () => console.log(requestLine(req, res.statusCode, Date.now() - start)));
  next();
});

router.use((_req, res, next) => ((process.env.HUB_WRITE_TOKEN ?? "").length < 32 ? notFound(res) : next()));

// Trying wrong keys is cheap, so a client that keeps failing is slowed down. Successful calls do not count.
router.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Quá nhiều yêu cầu. Vui lòng thử lại sau.", code: "RATE_LIMIT" },
  }),
);

router.use((req, res, next) => {
  const given = /^Bearer (.+)$/.exec(req.header("authorization") ?? "")?.[1] ?? "";
  // hashed first: timingSafeEqual needs equal lengths, and the length of the key must not leak either
  if (!timingSafeEqual(sha(given), sha(process.env.HUB_WRITE_TOKEN!))) return res.status(401).json({ error: "Khóa không hợp lệ.", code: "HUB_KEY_INVALID" });
  next();
});

// read only after the key: a stranger never gets a body parsed. An article is at most 100 000 characters.
router.use(express.json({ limit: "512kb" }));

/** The organisation of the one active site connection (HUB_ORG_ID picks it when there are several), acting as the person who made it. */
async function actor(): Promise<posts.HubActor | null> {
  const wanted = process.env.HUB_ORG_ID || null;
  const rows = await prisma.$queryRaw<{ organizationId: string; createdBy: string | null }[]>`SELECT DISTINCT ON ("organizationId") "organizationId","createdBy" FROM "WebsiteSite" WHERE "isActive"=TRUE AND (${wanted}::text IS NULL OR "organizationId"=${wanted}) ORDER BY "organizationId","createdAt" LIMIT 2`;
  if (rows.length !== 1 || !rows[0].createdBy) return null;
  return { id: rows[0].createdBy, organizationId: rows[0].organizationId, role: "HUB", via: "HUB" };
}

const safe = (fn: (req: express.Request, res: Response, who: posts.HubActor) => Promise<unknown>) => (req: express.Request, res: Response) => {
  void (async () => {
    const who = await actor();
    if (!who) return notFound(res);
    await fn(req, res, who);
  })().catch((error: any) => {
    const conflict = error?.code === "P2002" || (error?.code === "P2010" && error?.meta?.code === "23505");
    if (!(error instanceof AccountingError) && !conflict) logUnexpected("hub-website", req, error);
    res.status(error instanceof AccountingError ? error.status : conflict ? 409 : 503).json({
      ...(error instanceof AccountingError ? error.extra : {}),
      error: error instanceof AccountingError ? error.message : conflict ? "Dữ liệu này đã tồn tại." : "Chưa xác nhận xử lý. Đọc lại danh sách bài trước khi thử tiếp.",
    });
  });
};

const createdByHub = async (org: string, id: string) =>
  (await prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM "AuditLog" WHERE "organizationId"=${org} AND "resourceType"='WEBSITE_POST' AND "resourceId"=${id} AND "action"='WEBSITE_POST_CREATE' AND "metadata" LIKE ${HUB_MARK}`)[0].n > 0;

router.get("/posts", safe(async (_req, res, who) => {
  const rows = await prisma.$queryRaw<any[]>`SELECT p."id",p."slug",p."title",p."status",p."version",p."publishedAt",EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."organizationId"=p."organizationId" AND a."resourceType"='WEBSITE_POST' AND a."resourceId"=p."id" AND a."action"='WEBSITE_POST_CREATE' AND a."metadata" LIKE ${HUB_MARK}) AS "hub" FROM "WebsitePost" p WHERE p."organizationId"=${who.organizationId} ORDER BY p."createdAt" DESC, p."id" LIMIT 500`;
  res.json({ v: 1, posts: rows });
}));

router.post("/posts", safe(async (req, res, who) => {
  const result = await prisma.$transaction((tx) => posts.create(tx, who, req.body));
  res.status(result.created ? 201 : 200).json(result);
}));

// requests for advice newer than ?since= (an ISO time; none means all), only what the visitor typed and the status
router.get("/leads", safe(async (req, res, who) => {
  const raw = typeof req.query.since === "string" ? req.query.since : "";
  const since = raw && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : new Date(0);
  const rows = await prisma.$queryRaw<any[]>`SELECT "id","name","phone","email","company","service","message","source","status","createdAt" FROM "WebsiteLead" WHERE "organizationId"=${who.organizationId} AND "createdAt">${since} AND "status"<>'SPAM' ORDER BY "createdAt" DESC, "id" LIMIT 100`;
  res.json({ v: 1, leads: rows });
}));

// the text of a post the hub made; the status has its own route below
router.patch("/posts/:id", safe(async (req, res, who) => {
  const id = uuid(req.params.id).toLowerCase();
  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (Object.keys(body).some((k) => !EDITABLE.includes(k))) throw new AccountingError("Chỉ sửa được chữ, ảnh và thẻ của bài.", 400, { code: "FIELD_NOT_ALLOWED" });
  if (!(await createdByHub(who.organizationId, id))) throw new AccountingError("Bài này không do máy chủ điều hành tạo nên không sửa được ở đây.", 403, { code: "NOT_HUB_POST" });
  res.json(await prisma.$transaction((tx) => posts.update(tx, who, id, body)));
}));

// hide (ARCHIVED) or show again (PUBLISHED). A post the owner never published is not put on the site from here.
router.post("/posts/:id/status", safe(async (req, res, who) => {
  const id = uuid(req.params.id).toLowerCase();
  const status = req.body?.status;
  if (status !== "PUBLISHED" && status !== "ARCHIVED") throw new AccountingError("Trạng thái chỉ là PUBLISHED hoặc ARCHIVED.", 400, { code: "INVALID", fields: ["status"] });
  if (status === "PUBLISHED" && !(await createdByHub(who.organizationId, id))) {
    const rows = await prisma.$queryRaw<{ publishedAt: Date | null }[]>`SELECT "publishedAt" FROM "WebsitePost" WHERE "id"=${id} AND "organizationId"=${who.organizationId}`;
    if (rows[0] && !rows[0].publishedAt) throw new AccountingError("Bài này chưa từng đăng. Chủ đăng nó trong trang quản trị.", 403, { code: "NOT_HUB_POST" });
  }
  res.json(await prisma.$transaction((tx) => posts.update(tx, who, id, { version: req.body?.version, status })));
}));

// nothing else, and nothing falls through to the logged-in API behind this gate
router.use((_req, res) => notFound(res));

export default router;
