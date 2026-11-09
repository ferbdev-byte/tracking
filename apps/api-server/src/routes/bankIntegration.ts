import { NextFunction, Response, Router } from "express";
import { prisma } from "../db";
import { AuthorizedRequest } from "../middleware/authorization";
import { AccountingError, isAccountingOwner, date, serialize, uuid } from "../services/accounting/rules";
import * as connections from "../services/bank/connections";
import * as funding from "../services/bank/funding";
import { processInbox, syncConnection } from "../services/bank/ingest";
import { pollConnection, pollSeconds } from "../services/bank/poller";
import * as cofounder from "../services/bank/cofounder";
import * as metrics from "../services/bank/metrics";
import { logUnexpected } from "../utils/safeErrorLog";

/**
 * Authenticated management API for provider connections, funding and the cash-flow view.
 *  - SUPER_ADMIN only (owner decision 06/11/2026): bank feeds, balances, the money reports and funding are not the
 *    accountant's — the accountant records the company's thu chi, ứng tiền, công nợ and chứng từ in /accounting.
 *  - ACCOUNTANT / IT / EMPLOYEE: no access.
 */
const router = Router();
const actor = (req: AuthorizedRequest) => req.authUser!;
router.use((req: AuthorizedRequest, res: Response, next: NextFunction) => {
  if (!req.authUser || !isAccountingOwner(req.authUser.role))
    return res.status(403).json({ error: "Chỉ SUPER_ADMIN xem kết nối ngân hàng, số dư, tiền cấp và báo cáo tiền.", code: "OWNER_ONLY" });
  res.setHeader("Cache-Control", "no-store");
  next();
});
const adminOnly = (req: AuthorizedRequest, res: Response, next: NextFunction) =>
  req.authUser?.role === "SUPER_ADMIN" ? next() : res.status(403).json({ error: "Chỉ SUPER_ADMIN được thực hiện thao tác này." });

const safe = (fn: (req: AuthorizedRequest, res: Response) => Promise<unknown>) => (req: AuthorizedRequest, res: Response) => {
  void fn(req, res).catch((error: any) => {
    const conflict = error?.code === "P2002" || (error?.code === "P2010" && error?.meta?.code === "23505");
    // Business errors and duplicate conflicts are answered as-is; only the unexpected (503) ones are logged, without values.
    if (!(error instanceof AccountingError) && !conflict) logUnexpected("bank", req, error);
    res.status(error instanceof AccountingError ? error.status : conflict ? 409 : 503).json({
      ...(error instanceof AccountingError ? error.extra : {}),
      error: error instanceof AccountingError ? error.message : conflict ? "Dữ liệu đã tồn tại. Tải lại, không ghi thêm lần nữa." : "Chưa xác nhận xử lý. Tải lại để kiểm tra trước khi thử tiếp.",
    });
  });
};
const month = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);

router.get("/connections", safe(async (req, res) => res.json({ data: serialize(await connections.listConnections(prisma, actor(req).organizationId)), liveEnabled: connections.liveEnabled(), webhooksEnabled: process.env.BANK_WEBHOOKS_ENABLED === "true", pollSeconds: pollSeconds() })));
router.post("/connections", adminOnly, safe(async (req, res) => res.status(201).json(await prisma.$transaction((tx) => connections.createConnection(tx, actor(req), req.body)))));
router.post("/connections/:id/activate", adminOnly, safe(async (req, res) => res.json(await prisma.$transaction((tx) => connections.activate(tx, actor(req), req.params.id, req.body)))));
router.post("/connections/:id/status", adminOnly, safe(async (req, res) => res.json(await prisma.$transaction((tx) => connections.setStatus(tx, actor(req), req.params.id, req.body)))));
router.post("/connections/:id/share-scope", adminOnly, safe(async (req, res) => res.json(await prisma.$transaction((tx) => connections.setShareScope(tx, actor(req), req.params.id, req.body)))));
router.post("/connections/:id/sync", safe(async (req, res) => {
  const id = uuid(req.params.id);
  const owned = await prisma.$queryRaw<any[]>`SELECT "id","ingestMode" FROM "BankConnection" WHERE "id"=${id} AND "organizationId"=${actor(req).organizationId}`;
  if (!owned.length) throw new AccountingError("Không tìm thấy kết nối.", 404);
  if (owned[0].ingestMode === "POLLING") {
    // "Sync now" for a polling connection is one extra poll pass: same lease (so it cannot overlap the scheduled one), same dedupe.
    const r = await pollConnection(prisma, id, { force: true });
    if (r.status === "SKIPPED") throw new AccountingError(r.reason === "LEASED" ? "Đang có một lần đồng bộ chạy. Thử lại sau vài giây." : "Kết nối không ở trạng thái đồng bộ định kỳ.", 409);
    if (r.status === "FAILED") throw new AccountingError(`Đồng bộ không thành công: ${r.message}`, 502);
    return res.json({ found: r.found, backfilled: r.fresh });
  }
  try {
    const result = await syncConnection(prisma, id, { fetchImpl: fetch });
    await processInbox(prisma, { limit: 200 });
    res.json(result);
  } catch (e: any) {
    throw new AccountingError(`Đồng bộ bù không thành công: ${e?.message ?? e}`, 502);
  }
}));
router.post("/inbox/process", adminOnly, safe(async (_req, res) => res.json(await processInbox(prisma, { limit: 200 }))));

router.get("/flow/summary", safe(async (req, res) => {
  const m = month();
  const from = req.query.from ? date(req.query.from) : `${m}-01`;
  const to = req.query.to ? date(req.query.to) : new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
  if (from > to || Date.parse(to) - Date.parse(from) > 366 * 86400000) throw new AccountingError("Chọn khoảng ngày tối đa 366 ngày.", 400);
  res.json(serialize(await funding.flowSummary(prisma, actor(req).organizationId, { from, to, sandbox: req.query.sandbox === "1" })));
}));
router.get("/cofounder/summary", safe(async (req, res) => {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const from = req.query.from ? date(req.query.from) : "2020-01-01";
  const to = req.query.to ? date(req.query.to) : today;
  if (from > to) throw new AccountingError("Ngày bắt đầu phải trước ngày kết thúc.", 400);
  res.json(await cofounder.cofounderSummary(prisma, actor(req).organizationId, { from, to }));
}));
// The one source of the money figures S1–S11 (spec 34 §2). Read-only.
router.get("/metrics", safe(async (req, res) => {
  const from = req.query.from ? date(req.query.from) : null;
  const to = req.query.to ? date(req.query.to) : null;
  if (from && to && from > to) throw new AccountingError("Ngày bắt đầu phải trước ngày kết thúc.", 400);
  res.json(await metrics.moneyMetrics(prisma, actor(req).organizationId, { from, to, role: actor(req).role }));
}));
router.get("/funding/suggestions", safe(async (req, res) => res.json(serialize(await funding.suggestions(prisma, actor(req).organizationId, { role: actor(req).role, includeWeak: req.query.includeWeak === "1", sandbox: req.query.sandbox === "1" })))));
router.get("/funding/transfers", safe(async (req, res) => res.json({ data: serialize(await funding.listTransfers(prisma, actor(req).organizationId, req.query.sandbox === "1")) })));
router.post("/funding/confirm", safe(async (req, res) => res.status(201).json(await prisma.$transaction((tx) => funding.confirm(tx, actor(req), req.body)))));
router.post("/funding/:id/complete", safe(async (req, res) => res.json(await prisma.$transaction((tx) => funding.complete(tx, actor(req), req.params.id, req.body)))));
router.post("/funding/:id/dissolve", safe(async (req, res) => res.json(await prisma.$transaction((tx) => funding.dissolve(tx, actor(req), req.params.id, req.body)))));
export default router;
