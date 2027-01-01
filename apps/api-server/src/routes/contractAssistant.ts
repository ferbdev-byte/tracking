/**
 * B266 phase 2: the gate the Zalo assistant on the Host uses for Hồ sơ và hợp đồng, /api/v1/assistant/contracts.
 * The caller is a server on the Host, not a signed-in person, with the key the Host already holds for its hub gates (owner 31/12/2026
 * 11:30: no new variable on Render): CONTRACTS_ASSISTANT_KEY when set, else HUB_WRITE_TOKEN, in x-assistant-key or Authorization:
 * Bearer. Off (404 for every call) until one is 32+ characters. The organisation is the hub's (HUB_ORG_ID, else the only one).
 * /reader/*: the contract reader on the Host takes the files waiting to be read and sends back what it read (records.claim).
 * Who may send papers or get a file is the assistant's own rule (it knows the Zalo people); every write here names the person in
 * the history. Reminders are listed always, but `on` stays false and nothing is recorded as sent until CONTRACT_REMINDERS=on.
 * Owner 31/12/2026 13:54: the assistant reads, finds and sends saved contracts, turns a paper into a DRAFT, and turns "renew / correct
 * / end" into a request; it never saves, confirms, changes or deletes a contract (no such call here). Each answer has the direct link.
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
import { gateKey } from "../services/contracts/reader";
import { logUnexpected } from "../utils/safeErrorLog";

const router = Router();
const sha = (v: string) => createHash("sha256").update(v).digest();
type Req = Request & { org?: string };

router.use(rateLimit({ windowMs: 60000, limit: 240, standardHeaders: true, legacyHeaders: false, message: { error: "Đang có quá nhiều thao tác." } }));
router.use(async (req: Req, res: Response, next: NextFunction) => {
  const key = gateKey();
  const given = String(req.headers["x-assistant-key"] ?? "") || (/^Bearer (\S+)$/.exec(String(req.headers.authorization ?? ""))?.[1] ?? "");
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
// the direct link on the admin: a saved contract by its code, a draft to check, a request to approve (one tap opens it)
const withLink = <T extends records.Contract>(c: T) => ({ ...c, link: `${records.ADMIN_URL}/contracts#${c.code ? encodeURIComponent(c.code) : `nhap-${c.id}`}` });
const askLink = (p: records.Proposal) => ({ ...p, link: `${records.ADMIN_URL}/contracts#de-xuat-${p.id}` });
const one = multer({ storage: multer.memoryStorage(), limits: { fileSize: records.FILE_MAX, files: 1 } });

/** Every saved contract: what tra_hop_dong searches. A field in `unsure` is not confirmed; `proposals`: its requests still waiting. */
router.get("/", run(async (req, res) => {
  const [saved, waiting] = await Promise.all([records.list(prisma, req.org!), records.proposals(prisma, req.org!)]);
  res.json({ data: saved.map((c) => withLink({ ...c, proposals: waiting.filter((p) => p.contractId === c.id).map(askLink) })) });
}));
/** The change requests: waiting (default), or ALL with the ones approved or dropped. */
router.get("/proposals", run(async (req, res) => res.json({ data: (await records.proposals(prisma, req.org!, req.query.state === "ALL" ? "ALL" : "PENDING")).map(askLink) })));
/** The reminders due this morning (day=YYYY-MM-DD, default today in Vietnam). */
router.get("/reminders", run(async (req, res) => {
  const day = typeof req.query.day === "string" ? req.query.day : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  res.json({ on: records.remindersOn(), day, data: (await records.due(prisma, req.org!, day)).map(withLink) });
}));
/** The next file for the Host's reader (204: none waiting), then its fast reading and its check; 404 once nobody waits for them. */
// ?wait=N (up to 25 s): the answer waits for a file, so the Host asks a few times a minute, well under the API's rate limit
router.post("/reader/claim", run(async (req, res) => {
  const until = Date.now() + Math.min(Math.max(Number(req.query.wait) || 0, 0), 25) * 1000;
  let job = await records.claim(prisma, req.org!);
  while (!job && Date.now() < until && !req.socket.destroyed) {
    // woken by an upload in this process, else a look every second (another process may have queued it)
    await new Promise<void>((r) => { const done = () => { clearTimeout(t); records.fileQueued.off("file", done); r(); }; const t = setTimeout(done, 1000); records.fileQueued.once("file", done); });
    job = await records.claim(prisma, req.org!);
  }
  return job ? res.json({ data: job }) : res.status(204).end();
}));
router.post("/reader/:id/fast", run(async (req, res) => ((await records.hostFast(prisma, req.org!, req.params.id, req.body?.papers)) ? res.json({ ok: true }) : res.status(404).json({ error: "Không tìm thấy." }))));
router.post("/reader/:id/check", run(async (req, res) => ((await records.hostCheck(prisma, req.org!, req.params.id, req.body)) ? res.json({ ok: true }) : res.status(404).json({ error: "Không tìm thấy." }))));
/** Drafts read by machine (B) or whose check failed, for the worker on the Host to read again; its reading fills the draft once. */
router.get("/reader/review", run(async (req, res) => res.json({ data: await records.toReview(prisma, req.org!) })));
router.post("/reader/:id/review", run(async (req, res) => ((await records.review(prisma, req.org!, req.params.id, req.body?.papers)) ? res.json({ ok: true }) : res.status(404).json({ error: "Không tìm thấy." }))));
/** One contract; a paper sent again was not kept, and its id answers with the saved twin (`sameAs` set). */
router.get("/:id", run(async (req, res) => {
  const c = await records.getOrTwin(prisma, req.org!, req.params.id);
  res.json({ data: withLink({ ...c, proposals: (c as { proposals?: records.Proposal[] }).proposals?.map(askLink) ?? [] }) });
}));
/** A link to the file, good for one hour, for the assistant to fetch and send in the private chat. */
router.get("/:id/file", run(async (req, res) => res.json({ data: await records.fileLink(prisma, req.org!, req.params.id) })));
/** A paper sent on Zalo: read, and kept as a draft for a person to check and save on the admin. Answers the draft and its link. */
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
/** "Gia hạn / sửa / kết thúc" on Zalo: a request waiting on the admin (Duyệt / Bỏ); the contract stays as it is. */
router.post("/:id/proposals", run(async (req, res) => {
  const out = await records.propose(prisma, by(req), req.params.id, req.body);
  res.status(out.already ? 200 : 201).json({ data: askLink(out.proposal), already: out.already });
}));
router.post("/:id/reminded", run(async (req, res) => {
  if (!records.remindersOn()) return res.status(409).json({ error: "Nhắc hợp đồng đang tắt.", code: "REMINDERS_OFF" });
  res.json({ data: withLink((await prisma.$transaction((tx) => records.reminded(tx, { ...by(req), name: "Trợ lý" }, req.params.id, req.body))).contract) });
}));
// nothing else behind this key: an unknown call (save, confirm, delete...) ends here, never in another router
router.use((_req: Req, res: Response) => res.status(404).json({ error: "Không tìm thấy." }));

export default router;
