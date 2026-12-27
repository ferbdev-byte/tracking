/**
 * Chụp giấy tờ (B252b): /api/v1/papers. Văn phòng and kế toán send the scanned pages of one paper and press "Đúng, lưu"; only
 * kế toán lists the papers waiting and saves several at once. Refusals and errors are answered like the accounting routes (safe()).
 */
import { Router, Response, NextFunction } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { prisma } from "../db";
import { AuthorizedRequest } from "../middleware/authorization";
import { ACCOUNTING_ROLES } from "../services/accounting/rules";
import { FILE_MAX } from "../services/accounting/files";
import * as papers from "../services/accounting/papers";
import { readPaper } from "../services/accounting/receiptScan";
import { safe } from "./accounting";

const SENDERS = ["OFFICE", ...ACCOUNTING_ROLES];
const perUser = (req: unknown) => `${(req as AuthorizedRequest).authUser?.organizationId}:${(req as AuthorizedRequest).authUser?.id}`;
const actor = (req: AuthorizedRequest) => req.authUser!;
const router = Router();
router.use((req: AuthorizedRequest, res: Response, next: NextFunction) => {
  if (!req.authUser || !SENDERS.includes(req.authUser.role)) return res.status(403).json({ error: "Chỉ văn phòng và kế toán gửi giấy tờ." });
  res.setHeader("Cache-Control", "no-store");
  next();
});
router.use(rateLimit({ windowMs: 60000, limit: 120, standardHeaders: true, legacyHeaders: false, keyGenerator: perUser, message: { error: "Đang có quá nhiều thao tác. Vui lòng đợi một phút." } }));
const sendLimiter = rateLimit({ windowMs: 60000, limit: 10, standardHeaders: true, legacyHeaders: false, keyGenerator: perUser, message: { error: "Tối đa 10 giấy mỗi phút. Vui lòng đợi." } });
const pages = multer({ storage: multer.memoryStorage(), limits: { fileSize: FILE_MAX, files: papers.MAX_PAGES } });
const TOO_BIG = `Mỗi giấy tối đa ${papers.MAX_PAGES} trang, mỗi trang tối đa 5 MB.`;

router.get("/", safe(async (req, res) => res.json({ data: await papers.list(prisma, actor(req)) })));
router.post(
  "/",
  sendLimiter,
  (req, res, next) => {
    // refused before the pages are read into memory
    if (Number(req.headers["content-length"]) > papers.MAX_BYTES + 1024 * 1024) return res.status(400).json({ error: TOO_BIG });
    pages.array("pages", papers.MAX_PAGES)(req, res, (error) => (error ? res.status(400).json({ error: TOO_BIG }) : next()));
  },
  safe(async (req, res) => {
    const sent = req.files; // multer's list for "pages"; anything else counts as no page
    const result = await papers.send(prisma, actor(req), req.body?.id, Array.isArray(sent) ? sent : [], readPaper);
    return res.status(result.already ? 200 : 201).json(result.paper);
  }),
);
router.post("/confirm", safe(async (req, res) => res.json(await prisma.$transaction((tx) => papers.confirmMany(tx, actor(req), req.body)))));
router.post("/:id/confirm", safe(async (req, res) => res.json((await prisma.$transaction((tx) => papers.confirm(tx, actor(req), req.params.id, req.body))).paper)));

export default router;
