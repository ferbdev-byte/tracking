import express, { Router, type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../db";
import { AccountingError } from "../services/accounting/rules";
import * as sites from "../services/website/sites";
import * as leads from "../services/website/leads";
import * as posts from "../services/website/posts";
import * as prices from "../services/website/prices";
import * as destruction from "../services/website/destruction";
import { notifyNewLead } from "../services/website/notify";
import { logUnexpected, requestLine } from "../utils/safeErrorLog";

/**
 * The public face of the website admin (phase 1). Mounted BEFORE the global JSON parser, like the bank webhooks: it has its own
 * small body limit, and the site key is checked before anything else is read. It only ever WRITES a request for advice or
 * answers "is my key valid"; it returns nothing that belongs to anyone else. Called from the site's server, not from browsers.
 */
type SiteRequest = Request & { site?: leads.Site };
const router = Router();

router.use((req, res, next) => {
  const start = Date.now();
  res.setHeader("Cache-Control", "no-store");
  // route pattern only: never the query string or the body
  res.on("finish", () => console.log(requestLine(req, res.statusCode, Date.now() - start)));
  next();
});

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

router.use(async (req: SiteRequest, res: Response, next: NextFunction) => {
  try {
    const site = await sites.authenticate(prisma, req.header("x-site-key"));
    if (!site) return res.status(401).json({ error: "Khóa web không hợp lệ.", code: "SITE_KEY_INVALID" });
    req.site = site;
    next();
  } catch (error) {
    logUnexpected("website", req, error);
    res.status(503).json({ error: "Chưa xác nhận xử lý. Vui lòng thử lại." });
  }
});

// A leaked key cannot flood the inbox: one site gets a fixed volume per window.
router.use(
  rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `site:${(req as SiteRequest).site?.id ?? "none"}`,
    message: { error: "Web này đang gửi quá nhiều. Vui lòng thử lại sau.", code: "RATE_LIMIT" },
  }),
);

router.use(express.json({ limit: "8kb" }));

router.get("/ping", (_req, res) => res.json({ ok: true }));

/**
 * Phase 2: what the site shows. Published posts and the market list (without its numbers) of the site's own organisation, in one
 * answer with an ETag, so the site's cache can ask "changed?" and get a short 304. Read-only; nothing here is personal data.
 */
router.get("/content", async (req: SiteRequest, res: Response) => {
  const site = req.site!;
  try {
    const [postRows, priceRows] = await Promise.all([posts.published(prisma, site.organizationId), prices.publicList(prisma, site.organizationId)]);
    const body = JSON.stringify({ posts: postRows, prices: priceRows });
    const etag = `"${sites.sha256(body).slice(0, 32)}"`;
    res.setHeader("ETag", etag);
    // the site's own server may keep it and revalidate; nobody else is meant to cache an answer that needs a key
    res.setHeader("Cache-Control", "private, max-age=0, must-revalidate");
    if (req.header("if-none-match") === etag) return res.status(304).end();
    return res.type("application/json").send(body);
  } catch (error) {
    logUnexpected("website", req, error);
    return res.status(503).json({ error: "Chưa xác nhận xử lý. Vui lòng thử lại." });
  }
});

/**
 * Phase 3: a customer looks up a document-destruction job by its code. Every code that is not a live job of this site's organisation
 * (malformed, unknown, another organisation's) gets the same 200 { found:false }: a guess is not a "failed request", so guessing
 * cannot use up the failed-attempt allowance that the site's real traffic shares. Guessing is held back by the size of the code
 * (about 50 bits) and by a small allowance of its own, so it cannot crowd out the site's requests for advice.
 */
router.get(
  "/destruction/:code",
  rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `lookup:${(req as SiteRequest).site?.id ?? "none"}`,
    message: { error: "Đang tra cứu quá nhiều. Vui lòng thử lại sau.", code: "RATE_LIMIT" },
  }),
  async (req: SiteRequest, res: Response) => {
    try {
      const code = destruction.normalizeCode(req.params.code);
      const job = code ? await destruction.publicLookup(prisma, req.site!.organizationId, code) : null;
      return res.json(job ? { found: true, job } : { found: false });
    } catch (error) {
      logUnexpected("website", req, error);
      return res.status(503).json({ error: "Chưa xác nhận xử lý. Vui lòng thử lại." });
    }
  },
);

router.post("/leads", async (req: SiteRequest, res: Response) => {
  const site = req.site!;
  try {
    const result = await prisma.$transaction((tx) => leads.submit(tx, site, req.body));
    if ("accepted" in result) return res.status(202).json({ accepted: true });
    // after the commit, outside it, and never able to fail the request
    if (result.created) void notifyNewLead(prisma, site.organizationId).catch(() => undefined);
    return res.status(result.created ? 201 : 200).json(result.created ? { id: result.id } : { id: result.id, duplicate: true });
  } catch (error: any) {
    const conflict = error?.code === "P2002" || (error?.code === "P2010" && error?.meta?.code === "23505");
    if (!(error instanceof AccountingError) && !conflict) logUnexpected("website", req, error);
    res.status(error instanceof AccountingError ? error.status : conflict ? 409 : 503).json({
      ...(error instanceof AccountingError ? error.extra : {}),
      error: error instanceof AccountingError ? error.message : conflict ? "Yêu cầu này đã được ghi." : "Chưa xác nhận xử lý. Vui lòng thử lại.",
    });
  }
});

// a body that is not JSON, or too large, is the caller's mistake: say so plainly
router.use((error: any, _req: Request, res: Response, next: NextFunction) => {
  if (error?.type === "entity.too.large") return res.status(413).json({ error: "Nội dung gửi lên quá lớn.", code: "BAD_BODY" });
  if (error?.type === "entity.parse.failed") return res.status(400).json({ error: "Nội dung gửi lên không hợp lệ.", code: "BAD_BODY" });
  next(error);
});

export default router;
