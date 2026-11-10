import { Router, type NextFunction, type Response } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../db";
import type { AuthorizedRequest } from "../middleware/authorization";
import { AccountingError } from "../services/accounting/rules";
import * as sites from "../services/website/sites";
import * as leads from "../services/website/leads";
import * as posts from "../services/website/posts";
import * as prices from "../services/website/prices";
import * as destruction from "../services/website/destruction";
import { logUnexpected } from "../utils/safeErrorLog";

/**
 * Website admin (phase 1): the owner reads and works the requests for advice the public site sends, and creates the key the
 * site uses. SUPER_ADMIN only for now (who else may handle requests is an open decision); every query is scoped to the
 * caller's organisation. The site key is returned once, by the response that creates or rotates it.
 */
export function requireWebsiteOwner(req: AuthorizedRequest, res: Response, next: NextFunction) {
  if (req.authUser?.role !== "SUPER_ADMIN") return res.status(403).json({ error: "Chỉ SUPER_ADMIN quản lý web.", code: "OWNER_ONLY" });
  next();
}

const router = Router();
router.use(requireWebsiteOwner);
router.use(
  rateLimit({
    windowMs: 60000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `${(req as AuthorizedRequest).authUser?.organizationId}:${(req as AuthorizedRequest).authUser?.id}`,
    message: { error: "Đang có quá nhiều thao tác. Vui lòng đợi một phút." },
  }),
);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

const safe = (fn: (req: AuthorizedRequest, res: Response) => Promise<unknown>) => (req: AuthorizedRequest, res: Response) => {
  void fn(req, res).catch((error: any) => {
    const conflict = error?.code === "P2002" || (error?.code === "P2010" && error?.meta?.code === "23505");
    if (!(error instanceof AccountingError) && !conflict) logUnexpected("website", req, error);
    res.status(error instanceof AccountingError ? error.status : conflict ? 409 : 503).json({
      ...(error instanceof AccountingError ? error.extra : {}),
      error: error instanceof AccountingError ? error.message : conflict ? "Dữ liệu này đã tồn tại. Tải lại, không ghi thêm lần nữa." : "Chưa xác nhận xử lý. Tải lại để kiểm tra trước khi thử tiếp.",
    });
  });
};
const actor = (req: AuthorizedRequest) => req.authUser!;

router.get("/leads", safe(async (req, res) => res.json(await leads.list(prisma, actor(req), req.query))));
router.get("/leads/:id", safe(async (req, res) => res.json(await leads.get(prisma, actor(req), req.params.id))));
router.patch("/leads/:id", safe(async (req, res) => res.json(await prisma.$transaction((tx) => leads.update(tx, actor(req), req.params.id, req.body)))));

// content the public site reads (phase 2): blog posts and the market-price list
router.get("/posts", safe(async (req, res) => res.json(await posts.list(prisma, actor(req), req.query))));
router.get("/posts/:id", safe(async (req, res) => res.json(await posts.get(prisma, actor(req), req.params.id))));
router.post("/posts", safe(async (req, res) => {
  const result = await prisma.$transaction((tx) => posts.create(tx, actor(req), req.body));
  res.status(result.created ? 201 : 200).json(result.created ? { id: result.id } : { id: result.id, duplicate: true });
}));
router.patch("/posts/:id", safe(async (req, res) => res.json(await prisma.$transaction((tx) => posts.update(tx, actor(req), req.params.id, req.body)))));

router.get("/prices", safe(async (req, res) => res.json(await prices.list(prisma, actor(req)))));
router.get("/prices/:id", safe(async (req, res) => res.json(await prices.get(prisma, actor(req), req.params.id))));
router.post("/prices", safe(async (req, res) => {
  const result = await prisma.$transaction((tx) => prices.create(tx, actor(req), req.body));
  res.status(result.created ? 201 : 200).json(result.created ? { id: result.id } : { id: result.id, duplicate: true });
}));
router.patch("/prices/:id", safe(async (req, res) => res.json(await prisma.$transaction((tx) => prices.update(tx, actor(req), req.params.id, req.body)))));

// document-destruction jobs a customer looks up on the public site by code (phase 3)
router.get("/destruction", safe(async (req, res) => res.json(await destruction.list(prisma, actor(req), req.query))));
router.get("/destruction/:id", safe(async (req, res) => res.json(await destruction.get(prisma, actor(req), req.params.id))));
router.post("/destruction", safe(async (req, res) => {
  const result = await prisma.$transaction((tx) => destruction.create(tx, actor(req), req.body));
  res.status(result.created ? 201 : 200).json(result.created ? { id: result.id, code: result.code } : { id: result.id, code: result.code, duplicate: true });
}));
router.patch("/destruction/:id", safe(async (req, res) => res.json(await prisma.$transaction((tx) => destruction.update(tx, actor(req), req.params.id, req.body)))));

router.get("/sites", safe(async (req, res) => res.json({ data: await sites.list(prisma, actor(req).organizationId) })));
router.post("/sites", safe(async (req, res) => res.status(201).json(await prisma.$transaction((tx) => sites.create(tx, actor(req), req.body)))));
router.post("/sites/:id/rotate", safe(async (req, res) => res.json(await prisma.$transaction((tx) => sites.rotate(tx, actor(req), req.params.id)))));
router.post("/sites/:id/active", safe(async (req, res) => {
  if (typeof req.body?.active !== "boolean") throw new AccountingError("Thiếu trạng thái bật/tắt.", 400);
  res.json(await prisma.$transaction((tx) => sites.setActive(tx, actor(req), req.params.id, req.body.active)));
}));

export default router;
