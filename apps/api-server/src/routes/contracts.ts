/**
 * B266 phase 2, Hồ sơ và hợp đồng on the admin: /api/v1/contracts. Quản trị cấp cao, Quản trị viên, IT and Quản lý use it;
 * every other role (Kế toán included) is refused. Errors are answered like the accounting routes (safe()).
 */
import { Router, type Response, type NextFunction } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { prisma } from "../db";
import type { AuthorizedRequest } from "../middleware/authorization";
import * as records from "../services/contracts/records";
import { utf8Name } from "../services/accounting/files";
import { safe } from "./accounting";

/** Same list as CONTRACT_ROLES in apps/web-admin/src/components/calm/contracts/contractsLogic.ts. */
export const CONTRACT_ROLES = ["SUPER_ADMIN", "ADMIN", "IT", "MANAGER"];
const perUser = (req: unknown) => `${(req as AuthorizedRequest).authUser?.organizationId}:${(req as AuthorizedRequest).authUser?.id}`;
const router = Router();
router.use((req: AuthorizedRequest, res: Response, next: NextFunction) => {
  if (!req.authUser || !CONTRACT_ROLES.includes(req.authUser.role)) return res.status(403).json({ error: "Vai này không xem mục Hồ sơ và hợp đồng." });
  res.setHeader("Cache-Control", "no-store");
  next();
});
router.use(rateLimit({ windowMs: 60000, limit: 300, standardHeaders: true, legacyHeaders: false, keyGenerator: perUser, message: { error: "Đang có quá nhiều thao tác. Vui lòng đợi một phút." } }));
// each file is one call to the reading service: a cap per person keeps a slip of the mouse from costing much
const uploadLimiter = rateLimit({ windowMs: 60000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: perUser, message: { error: "Tối đa 30 tệp mỗi phút. Vui lòng đợi." } });
const one = multer({ storage: multer.memoryStorage(), limits: { fileSize: records.FILE_MAX, files: 1 } });

const by = async (req: AuthorizedRequest): Promise<records.By> => ({
  organizationId: req.authUser!.organizationId, id: req.authUser!.id, name: (await records.nameOf(prisma, req.authUser!.organizationId, req.authUser!.id)) || "Người dùng",
});
const org = (req: AuthorizedRequest) => req.authUser!.organizationId;

router.get("/", safe(async (req, res) => {
  const [saved, waiting, asks] = await Promise.all([records.list(prisma, org(req)), records.drafts(prisma, org(req), req.authUser!.id), records.proposals(prisma, org(req))]);
  res.json({ data: saved, drafts: waiting, proposals: asks, reminders: records.remindersOn() });
}));
// a change asked for on Zalo: Duyệt makes it, by this person; Bỏ leaves the contract as it is (owner 31/12/2026 13:54)
for (const [path, approve] of [["approve", true], ["drop", false]] as const) {
  router.post(`/proposals/:pid/${path}`, safe(async (req, res) => {
    const who = await by(req);
    const out = await prisma.$transaction((tx) => records.decide(tx, who, req.params.pid, approve));
    res.json({ data: await records.get(prisma, org(req), out.contractId), changed: out.changed });
  }));
}
router.post(
  "/files",
  uploadLimiter,
  (req, res, next) => one.single("file")(req, res, (error) => (error ? res.status(400).json({ error: "Mỗi tệp tối đa 15 MB." }) : next())),
  safe(async (req, res) => {
    const file = (req as unknown as { file?: Express.Multer.File }).file;
    if (!file) return res.status(400).json({ error: "Chưa có tệp." });
    const out = await records.upload(prisma, await by(req), { id: req.body?.id, buffer: file.buffer, originalname: utf8Name(file.originalname) }, "ADMIN");
    res.status(out.already ? 200 : 201).json({ data: out.contract, already: out.already });
  }),
);
router.get("/:id", safe(async (req, res) => res.json({ data: await records.get(prisma, org(req), req.params.id) })));
router.get("/:id/file", safe(async (req, res) => res.json({ data: await records.fileLink(prisma, org(req), req.params.id) })));
router.post("/:id/save", safe(async (req, res) => {
  const who = await by(req);
  res.json({ data: (await prisma.$transaction((tx) => records.save(tx, who, req.params.id, req.body?.values))).contract });
}));
// "Đọc lại bằng AI" on a draft B read: once per file; a second press, or a file that is not such a draft, is 409
router.post("/:id/ask-a", safe(async (req, res) => {
  if (!(await records.askA(prisma, await by(req), req.params.id))) return res.status(409).json({ error: "Tệp này đã đọc lại bằng AI hoặc không còn là bản nháp." });
  res.json({ data: await records.get(prisma, org(req), req.params.id) });
}));
router.post("/:id/handle", safe(async (req, res) => {
  const who = await by(req);
  await prisma.$transaction((tx) => records.handle(tx, who, req.params.id, req.body));
  // with its history, so the open drawer shows the new line at once
  res.json({ data: await records.get(prisma, org(req), req.params.id) });
}));
router.delete("/:id", safe(async (req, res) => res.json(await records.remove(prisma, await by(req), req.params.id))));

export default router;
