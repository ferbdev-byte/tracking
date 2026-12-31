/**
 * B266 phase 2: the gate the Zalo assistant on the Host uses for Hồ sơ và hợp đồng, /api/v1/assistant/contracts.
 * The caller is the assistant's server holding CONTRACTS_ASSISTANT_KEY (header x-assistant-key), not a signed-in person; off
 * (404 for every call) until the key is set to at least 32 characters. The organisation is the hub's (HUB_ORG_ID, else the only one).
 * Who may send papers or get a file is the assistant's own rule (it knows the Zalo people); every write here names the person in
 * the history. Reminders are listed always, but `on` stays false and nothing is recorded as sent until CONTRACT_REMINDERS=on.
 */
import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { createHash, timingSafeEqual } from "crypto";
import { prisma } from "../db";
import * as records from "../services/contracts/records";
import { utf8Name } from "../services/accounting/files";
import { AccountingError } from "../services/accounting/rules";
import { hubOrg } from "./hubAccounting";
import { logUnexpected } from "../utils/safeErrorLog";

const router = Router();
const sha = (v: string) => createHash("sha256").update(v).digest();
export const assistantKey = (env: NodeJS.ProcessEnv = process.env) => ((env.CONTRACTS_ASSISTANT_KEY ?? "").length >= 32 ? env.CONTRACTS_ASSISTANT_KEY! : "");
type Req = Request & { org?: string };

router.use(rateLimit({ windowMs: 60000, limit: 240, standardHeaders: true, legacyHeaders: false, message: { error: "Đang có quá nhiều thao tác." } }));
router.use(async (req: Req, res: Response, next: NextFunction) => {
  const key = assistantKey();
  const given = String(req.headers["x-assistant-key"] ?? "");
  if (!key || !given || !timingSafeEqual(sha(key), sha(given))) return res.status(404).json({ error: "Không tìm thấy." });
  const org = await hubOrg().catch(() => null);
  if (!org) return res.status(404).json({ error: "Không tìm thấy." });
  req.org = org;
  res.setHeader("Cache-Control", "no-store");
  next();
});
const run = (fn: (req: Req, res: Response) => Promise<unknown>) => (req: Req, res: Response) => {
  void fn(req, res).catch((error: any) => {
    if (!(error instanceof AccountingError)) logUnexpected("contracts-assistant", req as any, error);
    res.status(error instanceof AccountingError ? error.status : 503).json({ error: error instanceof AccountingError ? error.message : "Máy chủ đang bận. Thử lại.", ...(error instanceof AccountingError ? error.extra : {}) });
  });
};
/** The person on Zalo the assistant writes for, as the history shows them. */
const by = (req: Req): records.By => ({ organizationId: req.org!, id: null, name: `${String(req.body?.senderName ?? "").trim().slice(0, 80) || "Trợ lý"} (Zalo)` });
const withLink = (c: records.Contract) => ({ ...c, link: c.code ? `${records.ADMIN_URL}/contracts#${encodeURIComponent(c.code)}` : null });
const one = multer({ storage: multer.memoryStorage(), limits: { fileSize: records.FILE_MAX, files: 1 } });

/** Every saved contract: what tra_hop_dong searches. A field in `unsure` (or any field while `confirmed` is false) is not confirmed. */
router.get("/", run(async (req, res) => res.json({ data: (await records.list(prisma, req.org!)).map(withLink) })));
/** The reminders due this morning (day=YYYY-MM-DD, default today in Vietnam). */
router.get("/reminders", run(async (req, res) => {
  const day = typeof req.query.day === "string" ? req.query.day : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  res.json({ on: records.remindersOn(), day, data: (await records.due(prisma, req.org!, day)).map(withLink) });
}));
/** One contract; a paper sent again was not kept, and its id answers with the saved twin (`sameAs` set). */
router.get("/:id", run(async (req, res) => res.json({ data: withLink(await records.getOrTwin(prisma, req.org!, req.params.id)) })));
/** A link to the file, good for one hour, for the assistant to fetch and send in the private chat. */
router.get("/:id/file", run(async (req, res) => res.json({ data: await records.fileLink(prisma, req.org!, req.params.id) })));
/** A paper sent on Zalo: read and saved at once, not confirmed. Answers the saved contract (the assistant writes the summary). */
router.post(
  "/",
  (req, res, next) => one.single("file")(req, res, (error) => (error ? res.status(400).json({ error: "Mỗi tệp tối đa 15 MB." }) : next())),
  run(async (req, res) => {
    const file = (req as unknown as { file?: Express.Multer.File }).file;
    if (!file) return res.status(400).json({ error: "Chưa có tệp." });
    const out = await records.upload(prisma, by(req), { id: req.body?.id, buffer: file.buffer, originalname: utf8Name(file.originalname) }, "ZALO");
    res.status(out.already ? 200 : 201).json({ data: withLink(out.contract), already: out.already });
  }),
);
router.post("/:id/confirm", run(async (req, res) => res.json({ data: withLink((await prisma.$transaction((tx) => records.confirm(tx, by(req), req.params.id))).contract) })));
router.post("/:id/fix", run(async (req, res) => res.json({ data: withLink((await prisma.$transaction((tx) => records.fix(tx, by(req), req.params.id, req.body))).contract) })));
router.post("/:id/handle", run(async (req, res) => res.json({ data: withLink((await prisma.$transaction((tx) => records.handle(tx, by(req), req.params.id, req.body))).contract) })));
router.post("/:id/reminded", run(async (req, res) => {
  if (!records.remindersOn()) return res.status(409).json({ error: "Nhắc hợp đồng đang tắt.", code: "REMINDERS_OFF" });
  res.json({ data: withLink((await prisma.$transaction((tx) => records.reminded(tx, { ...by(req), name: "Trợ lý" }, req.params.id, req.body))).contract) });
}));

export default router;
