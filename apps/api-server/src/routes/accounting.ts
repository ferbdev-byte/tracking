import { Router, Response, NextFunction } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { AuthorizedRequest } from "../middleware/authorization";
import {
  AccountingError,
  ACCOUNTING_ROLES,
  isAccountingOwner,
  uuid,
  serialize,
  text,
  date,
} from "../services/accounting/rules";
import { requireKeeperOrOwner } from "../services/accounting/keeper";
import * as bank from "../services/accounting/bank";
import * as statements from "../services/accounting/bankStatements";
import * as workflow from "../services/accounting/workflow";
import * as parties from "../services/accounting/parties";
import * as accounts from "../services/accounting/accounts";
import * as bankFeed from "../services/accounting/bankFeed";
import * as posting from "../services/accounting/bankPosting";
import * as sureMatch from "../services/accounting/bankSureMatch";
import * as bankRules from "../services/accounting/bankRules";
import { quickContext } from "../services/accounting/quickContext";
import * as cofounder from "../services/bank/cofounder";
import * as funding from "../services/bank/funding";
import * as rounds from "../services/bank/rounds";
import { maskBankRow, seesPrivateDetail } from "../services/accounting/privacy";
import * as cashbook from "../services/accounting/cashbook";
import { afterAction, afterImport, afterMatch } from "../services/accounting/notify";
import { DEFAULT_SPEND_LIMIT, SPEND_KINDS, bigSpends, okBigSpend, setSpendLimit, spendLimit } from "../services/accounting/spendLimit";
import { scanEnabled, scanReceipt } from "../services/accounting/receiptScan";
import * as receiptMatch from "../services/accounting/receiptMatch";
import { logUnexpected } from "../utils/safeErrorLog";
import * as salaryAdvance from "../services/accounting/salaryAdvance";
import * as advanceRequest from "../services/accounting/salaryAdvanceRequest";
import * as entryImport from "../services/accounting/entryImport";
import * as files from "../services/accounting/files";
import * as fileStore from "../services/storage/fileStore";
import * as contracts from "../services/accounting/contracts";
import * as goods from "../services/accounting/goods";
import * as cash from "../services/accounting/cash";
import { ZipWriter } from "../services/accounting/zip";
import * as transparency from "../services/accounting/transparency";
import { hasSalaryAdvances } from "../services/accounting/salaryAdvanceHook";
import { deliverPushNotification } from "../services/notification";
import * as moneyFlow from "../services/accounting/flow";
import { DEBT_KINDS, requireScrap, scrapOn } from "../services/accounting/features";
export function requireAccounting(
  req: AuthorizedRequest,
  res: Response,
  next: NextFunction,
) {
  // B116 GĐ2: Văn phòng (OFFICE) only drops a paper into the inbox (POST /files); every other accounting route stays closed.
  if (req.authUser?.role === "OFFICE" && req.method === "POST" && req.path === "/files") return next();
  if (!req.authUser || !ACCOUNTING_ROLES.includes(req.authUser.role))
    return res
      .status(403)
      .json({ error: "Chỉ Kế toán và SUPER_ADMIN được truy cập." });
  next();
}
const router = Router();
router.use(requireAccounting);
router.use(
  rateLimit({
    windowMs: 60000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) =>
      `${(req as AuthorizedRequest).authUser?.organizationId}:${(req as AuthorizedRequest).authUser?.id}`,
    message: {
      error: "Đang có quá nhiều thao tác kế toán. Vui lòng đợi một phút.",
    },
  }),
);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
/**
 * B242: with the scrap trade off (services/accounting/features.ts) its routes and the old debts are closed here, before the bank
 * gate, so nobody but the owner learns more than "Phần này đã ngừng" (404); the owner may still look (GET) but not write (403).
 * A refusal is answered the way safe() answers a business error.
 */
const scrapGate = (check: (req: AuthorizedRequest) => unknown) => (req: AuthorizedRequest, res: Response, next: NextFunction) => {
  if (scrapOn()) return next();
  Promise.resolve().then(() => check(req)).then(() => next(), (error) => safe(() => Promise.reject(error))(req, res));
};
router.use(["/goods", "/bank/rules"], scrapGate((req) => requireScrap(req.authUser?.role, req.method === "GET")));
router.use("/entries/:id", scrapGate(async (req) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return; // "/entries/duplicate-check", not a record
  const [e] = await prisma.$queryRaw<any[]>`SELECT "kind" FROM "AccountingEntry" WHERE "id"=${req.params.id} AND "organizationId"=${req.authUser!.organizationId}`;
  if (e && DEBT_KINDS.includes(e.kind)) requireScrap(req.authUser?.role, req.method === "GET");
}));
/**
 * Owner decision 06/11/2026: importing, labelling and matching statements, bank rules, the old ACB cash book (balances) and
 * account setup are SUPER_ADMIN-only. The accountant may only READ the company's statement lines (GET /bank, below).
 */
export function requireAccountingOwner(req: AuthorizedRequest, res: Response, next: NextFunction) {
  if (!isAccountingOwner(req.authUser?.role))
    return res.status(403).json({ error: "Chỉ SUPER_ADMIN nhập, phân loại và ghép sao kê, xem số dư, báo cáo tiền và thiết lập tài khoản. Kế toán ghi và xử lý hồ sơ thu chi, ứng tiền, công nợ, chứng từ và xem sao kê công ty (chỉ đọc).", code: "OWNER_ONLY" });
  next();
}
/**
 * Người giữ tài khoản (07/11/2026): besides reading (GET /bank), an ACCOUNTANT may work the movements of the bank account they
 * keep — the feed, one-press confirm, labelling, a rule, a record from a line. Each service checks the keeper on every line.
 */
// B116 GĐ1: the keeper also imports the ACB file of the account they keep and matches / unmatches its lines (the owner sees it all
// in the audit log). Each handler or service below checks the account of the file or the line against the keeper.
const KEEPER_ROUTES: Array<[string, RegExp]> = [["POST", /^\/classify$/], ["POST", /^\/rules$/], ["POST", /^\/[^/]+\/create-entry$/], ["POST", /^\/[^/]+\/confirm$/],
  ["POST", /^\/import\/preview$/], ["POST", /^\/import$/], ["GET", /^\/imports$/], ["GET", /^\/[^/]+\/candidates$/], ["POST", /^\/[^/]+\/match$/], ["POST", /^\/[^/]+\/unmatch$/]];
type AuthUser = NonNullable<AuthorizedRequest["authUser"]>;
/** Outside the SUPER_ADMIN, only the keeper of the line's account works the line. */
async function requireLineKeeper(db: Pick<Prisma.TransactionClient, "$queryRaw">, user: AuthUser, lineId: unknown) {
  if (isAccountingOwner(user.role)) return;
  const line = (await db.$queryRaw<any[]>`SELECT "accountId" FROM "AccountingBankTransaction" WHERE "id"=${uuid(lineId)} AND "organizationId"=${user.organizationId}`)[0];
  await requireKeeperOrOwner(db, user, line?.accountId);
}
/** A manual match or unmatch goes to the audit log the owner reads (Nhật ký), with who did it. No amount, no content. */
const auditBank = (tx: Prisma.TransactionClient, user: AuthUser, action: "ACCOUNTING_BANK_MATCH" | "ACCOUNTING_BANK_UNMATCH", lineId: string, movementId: unknown) =>
  tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${user.organizationId},${user.id},${action},'AccountingBankTransaction',${lineId},${JSON.stringify({ role: user.role, result: "SUCCESS", movementId: movementId ? String(movementId) : null })})`;
router.use("/bank", (req, res, next) => {
  // the read-only list, and the feed (empty for an accountant who keeps no account)
  if (req.method === "GET" && (req.path === "/" || req.path === "/feed")) return next();
  const user = (req as AuthorizedRequest).authUser;
  if (user?.role !== "ACCOUNTANT" || !KEEPER_ROUTES.some(([m, p]) => m === req.method && p.test(req.path)))
    return requireAccountingOwner(req as AuthorizedRequest, res, next);
  // An accountant who keeps no account is answered exactly as before (OWNER_ONLY); a keeper goes on, and each service then
  // checks that every line is on the account they keep.
  void prisma.$queryRaw<any[]>`SELECT 1 AS kept FROM "AccountingAccount" WHERE "organizationId"=${user.organizationId} AND "keeperUserId"=${user.id} AND "type"='BANK' AND "bookTreatment"='COMPANY' AND "isActive"=TRUE LIMIT 1`
    .then((rows) => (rows.length ? next() : requireAccountingOwner(req as AuthorizedRequest, res, next)), next);
});
router.use("/cashbook", requireAccountingOwner);
export const safe =
  (fn: (req: AuthorizedRequest, res: Response) => Promise<unknown>) =>
  (req: AuthorizedRequest, res: Response) => {
    void fn(req, res).catch((error: any) => {
      const conflict =
        error?.code === "P2002" ||
        (error?.code === "P2010" && error?.meta?.code === "23505");
      // Business errors and duplicate conflicts are answered as-is; only the unexpected (503) ones are logged, without values.
      if (!(error instanceof AccountingError) && !conflict) logUnexpected("accounting", req, error);
      res
        .status(
          error instanceof AccountingError
            ? error.status
            : conflict
              ? 409
              : 503,
        )
        .json({
          ...(error instanceof AccountingError ? error.extra : {}),
          error:
            error instanceof AccountingError
              ? error.message
              : conflict
                ? "Mã giao dịch/yêu cầu hoặc hồ sơ nguồn đã tồn tại. Tải lại, không ghi thêm lần nữa."
                : "Chưa xác nhận xử lý. Tải lại để kiểm tra trước khi thử tiếp.",
        });
    });
  };
const actor = (req: AuthorizedRequest) => req.authUser!;
const month = (value: unknown) => {
  const m = String(value || "");
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m))
    throw new AccountingError("Chọn tháng hợp lệ.", 400);
  return m;
};
const withTotals = (e: any) => ({
  ...e,
  date:
    e.date instanceof Date
      ? e.date.toISOString().slice(0, 10)
      : String(e.date).slice(0, 10),
  dueDate: e.dueDate
    ? e.dueDate instanceof Date
      ? e.dueDate.toISOString().slice(0, 10)
      : String(e.dueDate).slice(0, 10)
    : null,
  amount: String(e.amount),
  paid: String(e.paid || 0),
  returned: String(e.returned || 0),
  expensed: String(e.expensed || 0),
  remaining: String(BigInt(e.amount) - BigInt(e.paid || 0)),
  advanceBalance: String(
    BigInt(e.paid || 0) - BigInt(e.returned || 0) - BigInt(e.expensed || 0),
  ),
});
const overview = (
  org: string,
  hideDebts = false, // B242: with the scrap trade off, the old debts (phải thu / phải trả) leave the lists and counts
) => Prisma.sql`SELECT e.*,u."fullName" AS "creatorName",COALESCE(p.paid,0) AS paid,COALESCE(p.returned,0) AS returned,COALESCE(s.expensed,0) AS expensed,
  (SELECT COUNT(*)::int FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId") AS documents,
  (SELECT COUNT(*)::int FROM "AccountingAdjustment" a WHERE a."entryId"=e."id" AND a."organizationId"=e."organizationId" AND a."status"='SUBMITTED') AS "pendingAdjustments",
  (SELECT COUNT(*)::int FROM "AccountingBankTransaction" bt JOIN "AccountingMovement" bm ON bm."id"=bt."movementId" AND bm."organizationId"=bt."organizationId" WHERE bm."entryId"=e."id" AND bt."organizationId"=e."organizationId") AS "bankMatched"
  FROM "AccountingEntry" e JOIN "User" u ON u."id"=e."createdBy"
  LEFT JOIN (SELECT m."entryId",m."organizationId",SUM(CASE WHEN m."kind"='PAYMENT' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='PAYMENT' THEN -m."amount" ELSE 0 END) AS paid,SUM(CASE WHEN m."kind"='ADVANCE_RETURN' THEN m."amount" WHEN m."kind"='REVERSAL' AND o."kind"='ADVANCE_RETURN' THEN -m."amount" ELSE 0 END) AS returned FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."organizationId"=${org} GROUP BY m."entryId",m."organizationId") p ON p."entryId"=e."id" AND p."organizationId"=e."organizationId"
  LEFT JOIN (SELECT "entryId","organizationId",SUM("amount") AS expensed FROM "AccountingSettlement" WHERE "organizationId"=${org} AND "kind"='EXPENSE' AND "status"='RECORDED' GROUP BY "entryId","organizationId") s ON s."entryId"=e."id" AND s."organizationId"=e."organizationId" WHERE e."organizationId"=${org}${hideDebts ? Prisma.sql` AND e."kind" NOT IN ('RECEIVABLE','PAYABLE')` : Prisma.empty}`;
router.get(
  "/context",
  safe(async (req, res) =>
    res.json({ id: actor(req).id, role: actor(req).role, selfApproval: false, spendLimit: (await spendLimit(prisma, actor(req).organizationId)).toString(), scrap: scrapOn() }),
  ),
);
// B116 GĐ1: the spending limit above which a record needs the owner's approval. Everyone in accounting reads it; only the owner sets it.
router.get("/spend-limit", safe(async (req, res) => res.json({ amount: (await spendLimit(prisma, actor(req).organizationId)).toString(), defaultAmount: DEFAULT_SPEND_LIMIT.toString() })));
// B116 GĐ1 "Đợt nạp": the accountant sees the round now running (read only), the owner every recent round.
router.get("/rounds", safe(async (req, res) => res.json(await rounds.fundingRounds(prisma, actor(req).organizationId, { owner: isAccountingOwner(actor(req).role), role: actor(req).role }))));
router.put("/spend-limit", safe(async (req, res) => res.json({ amount: (await prisma.$transaction((tx) => setSpendLimit(tx, actor(req), req.body))).toString() })));
router.get(
  "/entries",
  safe(async (req, res) => {
    const m = month(req.query.month),
      module = String(req.query.module || "overview"),
      filter = String(req.query.filter || "ALL");
    // B242: with the scrap trade off, the old debts are the owner's to look up only
    const hideDebts = !scrapOn() && !isAccountingOwner(actor(req).role);
    if (module === "debts") requireScrap(actor(req).role, true);
    const page = Number(req.query.page || 0);
    if (!Number.isInteger(page) || page < 0 || page > 10000)
      throw new AccountingError("Trang không hợp lệ.", 400);
    const modules: Record<string, Prisma.Sql> = {
      overview: Prisma.sql`TRUE`,
      cash: Prisma.sql`"kind" IN ('INCOME','EXPENSE','TRANSFER_OUT','TRANSFER_IN')`,
      advances: Prisma.sql`"kind"='ADVANCE'`,
      debts: Prisma.sql`"kind" IN ('RECEIVABLE','PAYABLE')`,
      payroll: Prisma.sql`"kind"='PAYROLL'`,
    };
    const filters: Record<string, Prisma.Sql> = {
      ALL: Prisma.sql`"date">=(${m}||'-01')::date AND "date"<((${m}||'-01')::date+INTERVAL '1 month')`,
      DRAFT: Prisma.sql`"status" IN ('DRAFT','REJECTED')`,
      REVIEW: Prisma.sql`"status"='SUBMITTED' OR "pendingAdjustments">0`,
      PAYMENT: Prisma.sql`"status"='APPROVED' AND "amount">paid`,
      SETTLEMENT: Prisma.sql`"status"='APPROVED' AND "kind"='ADVANCE' AND paid-returned-expensed>0`,
      OVERDUE: Prisma.sql`"status"='APPROVED' AND "kind" IN ('RECEIVABLE','PAYABLE') AND "amount">paid AND "dueDate"<(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,
      DUE_SOON: DEBT_DUE_SOON,
      RECONCILE: Prisma.sql`"status"='APPROVED' AND ("reconciledVersion" IS NULL OR "reconciledVersion"<>"version")`,
    };
    if (
      !Object.prototype.hasOwnProperty.call(modules, module) ||
      !Object.prototype.hasOwnProperty.call(filters, filter)
    )
      throw new AccountingError("Bộ lọc không hợp lệ.", 400);
    // Search as the accountant types it (11/11/2026): without accents and in any case (the document store's folding, no database
    // extension), by the slip or transaction number of one of the record's money lines, or by the exact amount ("350.000").
    const search = text(String(req.query.search || ""), 100, false),
      like = `%${files.normalizeWords(search).replace(/[\\%_]/g, "\\$&")}%`,
      digits = search.replace(/[.,\s]/g, ""),
      amount = /^\d{1,15}$/.test(digits) ? BigInt(digits) : null;
    const found = Prisma.sql`(${files.fold(Prisma.sql`"title"`)} LIKE ${like} OR ${files.fold(Prisma.sql`"party"`)} LIKE ${like} OR ${files.fold(Prisma.sql`"workplace"`)} LIKE ${like}
      OR EXISTS (SELECT 1 FROM "AccountingMovement" sm WHERE sm."entryId"=rows."id" AND sm."organizationId"=rows."organizationId" AND ${files.fold(Prisma.sql`sm."reference"`)} LIKE ${like})${amount === null ? Prisma.empty : Prisma.sql` OR "amount"=${amount}`})`;
    const data = await prisma.$queryRaw<any[]>(
      Prisma.sql`WITH rows AS (${overview(actor(req).organizationId, hideDebts)}) SELECT * FROM rows WHERE (${modules[module]}) AND (${filters[filter]}) AND ${found} ORDER BY "updatedAt" DESC,"id" LIMIT 51 OFFSET ${page * 50}`,
    );
    return res.json(
      serialize({
        data: data.slice(0, 50).map(withTotals),
        hasMore: data.length > 50,
        page,
        scope: filter === "ALL" ? "MONTH" : "ALL_OPEN_PERIODS",
      }),
    );
  }),
);
router.get(
  "/summary",
  safe(async (req, res) => {
    const m = month(req.query.month),
      org = actor(req).organizationId;
    // Two independent reads: sent together so the page waits one database round trip, not two.
    const [cash, open] = await Promise.all([prisma.$queryRaw<
      any[]
    >`SELECT CASE WHEN m."kind"='REVERSAL' THEN o."direction" ELSE m."direction" END AS "direction",m."method",COALESCE(SUM(CASE WHEN m."kind"='REVERSAL' THEN -m."amount" ELSE m."amount" END),0)::text AS amount FROM "AccountingMovement" m LEFT JOIN "AccountingMovement" o ON o."id"=m."originalMovementId" AND o."organizationId"=m."organizationId" WHERE m."organizationId"=${org} AND m."date">=(${m}||'-01')::date AND m."date"<((${m}||'-01')::date+INTERVAL '1 month') AND NOT EXISTS (SELECT 1 FROM "AccountingEntry" te WHERE te."id"=m."entryId" AND te."organizationId"=m."organizationId" AND te."kind" IN ('TRANSFER_OUT','TRANSFER_IN')) GROUP BY CASE WHEN m."kind"='REVERSAL' THEN o."direction" ELSE m."direction" END,m."method"`,
    prisma.$queryRaw<any[]>(
      Prisma.sql`WITH rows AS (${overview(org, !scrapOn() && !isAccountingOwner(actor(req).role))}) SELECT COUNT(*) FILTER (WHERE "status"='SUBMITTED')::int AS review,COALESCE(SUM("pendingAdjustments"),0)::int AS adjustments,COUNT(*) FILTER (WHERE "status"='APPROVED' AND "amount">paid)::int AS payment,COALESCE(SUM(paid-returned-expensed) FILTER (WHERE "kind"='ADVANCE' AND "status"='APPROVED'),0)::text AS "advanceBalance",COUNT(*) FILTER (WHERE "status"='APPROVED' AND "kind" IN ('RECEIVABLE','PAYABLE') AND "amount">paid AND "dueDate"<(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::int AS overdue,COALESCE(SUM("amount"-paid) FILTER (WHERE "status"='APPROVED' AND "kind"='RECEIVABLE'),0)::text AS receivable,COALESCE(SUM("amount"-paid) FILTER (WHERE "status"='APPROVED' AND "kind"='PAYABLE'),0)::text AS payable FROM rows`,
    )]);
    return res.json(serialize({ cash, open: open[0] }));
  }),
);
/* ───────────────────────────────────────────────────────────────────────────
 * "Việc của tôi" (Pha 1, CHỈ ĐỌC). Không ghi dữ liệu, không đổi quy tắc duyệt/chi.
 * Quy tắc hiển thị bám đúng quyền HIỆN HÀNH (mọi người thuộc nhóm kế toán duyệt hồ sơ của
 * người khác). Khi D-01…D-04 được chốt, chỉ cần thay `canApproveNow` / `canRecordNow`.
 * ─────────────────────────────────────────────────────────────────────────── */
const canApproveNow = (_role: string) => true; // hiện trạng: ACCOUNTANT & SUPER_ADMIN (D-02 sẽ thay)
const canReviewPayrollAdjustment = (role: string) => role === "SUPER_ADMIN"; // đã áp dụng ở P0
const TODAY = Prisma.sql`(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
/** Debts due within 7 days or already past due: the "Công nợ đến hạn" task and the list its button opens (filter DUE_SOON). */
const DEBT_DUE_SOON = Prisma.sql`"status"='APPROVED' AND "kind" IN ('RECEIVABLE','PAYABLE') AND "amount">paid AND "dueDate"<=(${TODAY}+7)`;
const TASK_LIMIT = 5;
const isoDay = (value: unknown) =>
  value ? (value instanceof Date ? value.toISOString() : String(value)).slice(0, 10) : null;
const entryTask = (row: any, action: string) => {
  const t = withTotals(row);
  return {
    id: t.id,
    kind: t.kind,
    title: t.title,
    party: t.party,
    amount: t.amount,
    remaining: t.remaining,
    advanceBalance: t.advanceBalance,
    dueDate: t.dueDate,
    overdue: !!t.dueDate && t.dueDate < new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10) && BigInt(t.remaining) > BigInt(0),
    status: t.status,
    creatorName: row.creatorName ?? null,
    documents: Number(row.documents ?? 0),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    action: { label: action, target: { type: "ENTRY", id: t.id } },
  };
};
async function entryGroup(
  org: string,
  cond: Prisma.Sql,
  order: Prisma.Sql,
  action: string,
) {
  const rows = await prisma.$queryRaw<any[]>(
    Prisma.sql`WITH rows AS (${overview(org, !scrapOn())}) SELECT *,COUNT(*) OVER()::int AS "groupTotal" FROM rows WHERE (${cond}) ORDER BY ${order} LIMIT ${TASK_LIMIT}`,
  );
  return { total: rows.length ? Number(rows[0].groupTotal) : 0, items: rows.map((r) => entryTask(r, action)) };
}
/** Nhóm phụ thuộc bảng có thể chưa được tạo ở môi trường cũ: lỗi thiếu bảng không làm hỏng cả hộp việc. */
async function optionalGroup<T>(name: string, run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (error: any) {
    console.error(`[accounting/tasks] nhóm '${name}' bị bỏ qua:`, error?.code || error?.message);
    return null;
  }
}
/**
 * The groups of "Việc của tôi" as one person sees them, every read already started. The hub gate (routes/hubAccounting.ts) runs
 * the same reads for the whole organisation and keeps the totals only, so the two can never count differently.
 */
export async function taskQueue(me: string, org: string, role: string) {
    // Every group is an independent read: start them all, then add them in the fixed order below (one wave of round trips, not ten).
    const pending: Array<[string, string, string, Promise<{ total: number; items: any[] } | null>]> = [];
    const queue = (id: string, title: string, hint: string, g: Promise<{ total: number; items: any[] } | null>) => { pending.push([id, title, hint, g]); };
    // B255: only the groups that compare with the spend limit wait for it (REVIEW, SPEND_ASKED, BIG_SPEND); the rest start now.
    const limitRead = spendLimit(prisma, org);
    // B116 GĐ1: a "Xin chi" above the limit waits for the owner only; the accountant does not see it as theirs to decide.
    const ownerDecides = (limit: bigint) => Prisma.sql`"kind" IN (${Prisma.join(SPEND_KINDS)}) AND "amount">${limit}`;
    if (canApproveNow(role))
      queue("REVIEW", "Chờ duyệt", "Hồ sơ do người khác lập đang chờ quyết định. Duyệt chỉ cho phép chi/thu, không tạo bản ghi tiền.",
        limitRead.then((limit) => entryGroup(org, Prisma.sql`"status"='SUBMITTED' AND "createdBy"<>${me}${isAccountingOwner(role) ? Prisma.empty : Prisma.sql` AND NOT (${ownerDecides(limit)})`}`, Prisma.sql`"updatedAt" ASC,"id"`, "Xem và duyệt")));
    // The accountant's own "Xin chi" still waiting: shown so they know it is with the owner, not lost.
    if (!isAccountingOwner(role))
      queue("SPEND_ASKED", "Xin chi đang chờ duyệt", "Khoản chi trên mức bạn đã gửi. Chủ công ty duyệt hoặc từ chối trên web.",
        limitRead.then((limit) => entryGroup(org, Prisma.sql`"status"='SUBMITTED' AND "createdBy"=${me} AND ${ownerDecides(limit)}`, Prisma.sql`"updatedAt" ASC,"id"`, "Xem")));

    queue("ENTRY_ADJUSTMENT", "Điều chỉnh sổ chờ duyệt", "Yêu cầu sửa một bản ghi tiền đã ghi nhận. Bản gốc được giữ nguyên.",
      (async () => {
        const rows = await prisma.$queryRaw<any[]>`SELECT a."id",a."entryId",a."targetType",a."reason",a."createdAt",e."title",e."party",e."kind",e."amount"::text AS amount,u."fullName" AS "requesterName",COUNT(*) OVER()::int AS "groupTotal" FROM "AccountingAdjustment" a JOIN "AccountingEntry" e ON e."id"=a."entryId" AND e."organizationId"=a."organizationId" JOIN "User" u ON u."id"=a."requestedBy" WHERE a."organizationId"=${org} AND a."status"='SUBMITTED' AND a."requestedBy"<>${me} ORDER BY a."createdAt" ASC LIMIT ${TASK_LIMIT}`;
        return {
          total: rows.length ? Number(rows[0].groupTotal) : 0,
          items: rows.map((r) => ({
            id: r.id, kind: r.kind, title: r.title, party: r.party, amount: String(r.amount),
            reason: r.reason, requesterName: r.requesterName, createdAt: new Date(r.createdAt).toISOString(),
            action: { label: "Xem yêu cầu", target: { type: "ENTRY", id: r.entryId } },
          })),
        };
      })());

    if (canReviewPayrollAdjustment(role))
      queue("PAYROLL_ADJUSTMENT_REVIEW", "Điều chỉnh lương chờ duyệt", "Phiếu lương đã phát hành không sửa trực tiếp; điều chỉnh là chứng từ riêng và chưa tạo thanh toán.",
        optionalGroup("PAYROLL_ADJUSTMENT_REVIEW", async () => {
          const rows = await prisma.$queryRaw<any[]>`SELECT pa."id",pa."slipId",s."periodId",pa."reason",pa."deltaNetSalary"::text AS delta,pa."createdAt",emp."fullName" AS employee,req."fullName" AS "requesterName",COUNT(*) OVER()::int AS "groupTotal" FROM "PayrollAdjustment" pa JOIN "PayrollSlip" s ON s."id"=pa."slipId" JOIN "User" emp ON emp."id"=s."userId" JOIN "User" req ON req."id"=pa."requestedById" WHERE pa."organizationId"=${org} AND pa."status"='PENDING' AND pa."requestedById"<>${me} ORDER BY pa."createdAt" ASC LIMIT ${TASK_LIMIT}`;
          return {
            total: rows.length ? Number(rows[0].groupTotal) : 0,
            items: rows.map((r) => ({
              id: r.id, title: `Điều chỉnh phiếu lương · ${r.employee}`, party: r.employee, amount: String(r.delta),
              reason: r.reason, requesterName: r.requesterName, createdAt: new Date(r.createdAt).toISOString(),
              action: { label: "Xem điều chỉnh", target: { type: "PAYROLL_ADJUSTMENT", id: r.id, slipId: r.slipId, periodId: r.periodId } },
            })),
          };
        }));

    queue("PAYROLL_ADJUSTMENT_WAITING", "Điều chỉnh lương bạn đã gửi", "Đang chờ SUPER_ADMIN quyết định.",
      optionalGroup("PAYROLL_ADJUSTMENT_WAITING", async () => {
        const rows = await prisma.$queryRaw<any[]>`SELECT pa."id",pa."slipId",s."periodId",pa."reason",pa."deltaNetSalary"::text AS delta,pa."createdAt",emp."fullName" AS employee,COUNT(*) OVER()::int AS "groupTotal" FROM "PayrollAdjustment" pa JOIN "PayrollSlip" s ON s."id"=pa."slipId" JOIN "User" emp ON emp."id"=s."userId" WHERE pa."organizationId"=${org} AND pa."status"='PENDING' AND pa."requestedById"=${me} ORDER BY pa."createdAt" ASC LIMIT ${TASK_LIMIT}`;
        return {
          total: rows.length ? Number(rows[0].groupTotal) : 0,
          items: rows.map((r) => ({
            id: r.id, title: `Điều chỉnh phiếu lương · ${r.employee}`, party: r.employee, amount: String(r.delta),
            reason: r.reason, createdAt: new Date(r.createdAt).toISOString(), waitingFor: "SUPER_ADMIN",
            action: { label: "Xem điều chỉnh", target: { type: "PAYROLL_ADJUSTMENT", id: r.id, slipId: r.slipId, periodId: r.periodId } },
          })),
        };
      }));

    queue("RETURNED", "Bị trả lại, cần sửa", "Hồ sơ bạn lập đã bị trả lại kèm lý do.",
      entryGroup(org, Prisma.sql`"status"='REJECTED' AND "createdBy"=${me}`, Prisma.sql`"updatedAt" DESC,"id"`, "Sửa và gửi lại"));

    queue("PAYMENT", "Chờ ghi nhận thu/chi", "Hồ sơ đã duyệt còn số chưa thu/chi. Ghi nhận nghĩa là bạn xác nhận tiền đã chi/thu ngoài hệ thống; hệ thống không chuyển tiền.",
      entryGroup(org, Prisma.sql`"status"='APPROVED' AND "amount">paid AND "kind" NOT IN ('RECEIVABLE','PAYABLE')`, Prisma.sql`"dueDate" ASC NULLS LAST,"updatedAt" ASC,"id"`, "Ghi nhận"));

    queue("DEBT_DUE", "Công nợ đến hạn hoặc quá hạn", "Khoản phải thu/phải trả đã duyệt, còn lại > 0 và hạn trong 7 ngày tới hoặc đã qua.",
      entryGroup(org, DEBT_DUE_SOON, Prisma.sql`"dueDate" ASC,"id"`, "Mở khoản nợ"));

    queue("SETTLEMENT", "Tạm ứng cần giải trình", "Đã chi ứng nhưng chưa quyết toán chi phí hoặc hoàn lại đủ.",
      entryGroup(org, Prisma.sql`"status"='APPROVED' AND "kind"='ADVANCE' AND paid-returned-expensed>0`, Prisma.sql`"updatedAt" ASC,"id"`, "Quyết toán"));

    // Statement work (import, classify, book, funding, missing lines) is the SUPER_ADMIN's (owner decision 06/11/2026): never on the accountant's list.
    const owner = isAccountingOwner(role);
    // Bank lines, split by the step that is missing (spec 34 §4): first classify, then book or match. Private (HELD) and test lines never appear.
    const SHOWN_LINE = Prisma.sql`b."organizationId"=${org} AND b."movementId" IS NULL AND b."visibility"='SHARED' AND b."isSandbox"=FALSE AND b."scope"='REAL' AND b."verification" IN ('VERIFIED','MANUAL')`;
    const lineGroup = (name: string, cond: Prisma.Sql, label: string) => optionalGroup(name, async () => {
      const rows = await prisma.$queryRaw<any[]>(Prisma.sql`SELECT b."id",COALESCE(a."name",b."account") AS account,a."holderType",b."reference",b."date",b."direction",b."amount"::text AS amount,b."description",b."classification",COUNT(*) OVER()::int AS "groupTotal" FROM "AccountingBankTransaction" b LEFT JOIN "AccountingAccount" a ON a."id"=b."accountId" AND a."organizationId"=b."organizationId" WHERE ${SHOWN_LINE} AND ${cond} ORDER BY b."date" ASC,b."id" LIMIT ${TASK_LIMIT}`);
      return {
        total: rows.length ? Number(rows[0].groupTotal) : 0,
        items: rows.map((raw) => maskBankRow(raw, role)).map((r) => ({
          id: r.id, title: r.description, party: r.account, amount: String(r.amount), reference: r.reference, masked: r.masked,
          date: isoDay(r.date), direction: r.direction, classification: r.classification,
          action: { label, target: { type: "BANK", id: r.id } },
        })),
      };
    });
    if (owner) queue("BANK_UNCLASSIFIED", "Phân loại dòng sao kê", "Chưa biết khoản tiền này là gì nên chưa tính vào đâu. Chọn loại đúng với bản chất của khoản tiền.",
      lineGroup("BANK_UNCLASSIFIED", Prisma.sql`b."classification"='UNCLASSIFIED'`, "Phân loại"));
    if (owner) queue("BANK_TO_BOOK", "Ghi sổ dòng đã phân loại", "Đã biết là thu, chi, mua hàng hoặc tạm ứng nhưng chưa có hồ sơ. Tạo hồ sơ từ dòng này hoặc khớp với hồ sơ có sẵn.",
      lineGroup("BANK_TO_BOOK", Prisma.sql`b."classification" IN ('REVENUE','EXPENSE','PURCHASE','ADVANCE','ADVANCE_RETURN')`, "Ghi sổ"));

    // The owner reads the statement once a week (owner 09/11/2026: the accountant works on their own, the funder only sends
    // money, "1 tuần sao kê tiền 1 lần"): asked again 7 days after the last import of an accounting account without a live feed.
    if (owner) queue("IMPORT_STATEMENT", "Nhập sao kê ACB (mỗi tuần)", "Mỗi tuần nhập sao kê của tài khoản kế toán một lần để đối chiếu tuần. Việc này hiện lại 7 ngày sau lần nhập gần nhất.",
      optionalGroup("IMPORT_STATEMENT", async () => {
        const rows = await prisma.$queryRaw<any[]>`SELECT a."id",a."name",a."accountLast4" AS last4,(SELECT MAX(b."date") FROM "AccountingBankTransaction" b WHERE b."accountId"=a."id" AND b."organizationId"=a."organizationId")::text AS "lastDate",
            EXISTS (SELECT 1 FROM "AccountingBankImport" i WHERE i."accountId"=a."id" AND i."organizationId"=a."organizationId" AND (i."createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date>(${TODAY}-7)) AS "importedThisWeek"
          FROM "AccountingAccount" a WHERE a."organizationId"=${org} AND a."type"='BANK' AND a."isActive"=TRUE AND a."bookTreatment"='COMPANY'
            AND NOT EXISTS (SELECT 1 FROM "BankConnection" c WHERE c."accountId"=a."id" AND c."organizationId"=a."organizationId" AND c."status"='ACTIVE') ORDER BY a."name"`;
        const due = rows.filter((r) => !r.importedThisWeek);
        return {
          total: due.length,
          items: due.map((r) => ({ id: r.id, title: r.name, party: r.last4 ? `…${r.last4}` : "", lastDate: r.lastDate, action: { label: "Nhập sao kê", target: { type: "IMPORT", id: r.id } } })),
        };
      }));

    if (owner) queue("FUNDING_CONFIRM", "Xác nhận tiền nhận từ người nạp tiền", "Dòng tiền vào có bằng chứng là tiền nạp. Bạn xem bằng chứng rồi xác nhận; tiền nạp không phải doanh thu.",
      optionalGroup("FUNDING_CONFIRM", async () => {
        const s: any = await funding.suggestions(prisma, org, { includeWeak: false, sandbox: false });
        const pairs: any[] = s.pairs ?? [];
        return {
          total: pairs.length,
          items: pairs.slice(0, TASK_LIMIT).map((p) => ({ id: p.in.id, title: `${p.out.accountName} → ${p.in.accountName}`, amount: String(p.in.amount), date: isoDay(p.in.date), strength: p.strength, action: { label: "Xác nhận", target: { type: "FUNDING", id: p.in.id } } })),
        };
      }));

    // Paid by bank in the books, but the statements imported so far already cover that day (two days of posting delay
    // allowed) and no line confirms it: a missing line or a wrong record. A payment after the last statement waits for the
    // next weekly import instead of being reported.
    if (owner) queue("BANK_NOT_ON_STATEMENT", "Khoản đã ghi chưa thấy trên sao kê", "Hồ sơ ghi là đã chuyển khoản, sao kê đã nhập đã có tới ngày đó, nhưng chưa ghép với dòng sao kê nào.",
      optionalGroup("BANK_NOT_ON_STATEMENT", async () => {
        const rows = await prisma.$queryRaw<any[]>`SELECT m."id",m."entryId",m."amount"::text AS amount,m."direction",m."date",e."title",e."party",COUNT(*) OVER()::int AS "groupTotal" FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e."id"=m."entryId" AND e."organizationId"=m."organizationId"
          WHERE m."organizationId"=${org} AND m."method"='BANK' AND m."kind"<>'REVERSAL' AND e."status"='APPROVED' AND m."date"<(${TODAY}-3)
            AND m."date"+2 <= (SELECT MAX(s."date") FROM "AccountingBankTransaction" s WHERE s."organizationId"=m."organizationId" AND s."isSandbox"=FALSE AND (m."accountId" IS NULL OR s."accountId"=m."accountId"))
            AND NOT EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId") AND NOT EXISTS (SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m."id")
          ORDER BY m."date" ASC,m."id" LIMIT ${TASK_LIMIT}`;
        return { total: rows.length ? Number(rows[0].groupTotal) : 0, items: rows.map((r) => ({ id: r.id, title: r.title, party: r.party, amount: String(r.amount), date: isoDay(r.date), direction: r.direction, action: { label: "Xem", target: { type: "ENTRY", id: r.entryId } } })) };
      }));

    // B116 GĐ1: money out of ACB above the limit that no owner-approved record explains (red: overdue=true on every item).
    if (owner) queue("BIG_SPEND", "Chi lớn chưa được duyệt", "Dòng tiền ra trên ACB lớn hơn mức phải duyệt mà chưa có khoản Xin chi được duyệt cùng số tiền. Xem lại, rồi duyệt hoặc hỏi kế toán.",
      optionalGroup("BIG_SPEND", async () => {
        const g = await bigSpends(prisma, org, await limitRead, TASK_LIMIT);
        return { total: g.total, items: g.items.map((r) => ({ id: r.id, title: r.description || "Không có nội dung", party: r.account, amount: String(r.amount), date: isoDay(r.date), direction: "OUT", overdue: true, action: { label: "Xem", target: { type: "BANK", id: r.id } } })) };
      }));

    // Spending recorded with "no receipt yet" more than 7 days ago (spec 34 §4 row 6; the owner may change the 7).
    queue("MISSING_DOCUMENT", "Bổ sung chứng từ", "Khoản chi đã ghi với lý do chưa có chứng từ, quá 7 ngày. Chụp hoặc tải chứng từ lên hồ sơ.",
      // a salary advance has no invoice by nature (its basis is the confirmed advance list): never asked for one
      entryGroup(org, Prisma.sql`"status"='APPROVED' AND "kind" IN ('EXPENSE','PAYABLE','TRANSFER_OUT') AND "missingDocumentReason"<>'' AND "createdAt"<NOW()-INTERVAL '7 days' AND "documents"=0${(await hasSalaryAdvances(prisma)) ? Prisma.sql` AND NOT EXISTS (SELECT 1 FROM "SalaryAdvance" sa WHERE sa."entryId"=rows."id")` : Prisma.empty}`, Prisma.sql`"createdAt" ASC,"id"`, "Bổ sung"));

    // Bước 5 (DAC-TA-WEB-CAP-CAO.md): papers and contracts whose validity ends within 30 days (papers: or already ended).
    queue("PAPER_EXPIRING", "Giấy tờ sắp hết hạn", "Giấy phép, bảo lãnh… hết hạn trong 30 ngày tới hoặc đã hết hạn. Gia hạn rồi tải bản mới vào kho tài liệu.",
      optionalGroup("PAPER_EXPIRING", async () => {
        const rows = await prisma.$queryRaw<any[]>`SELECT f."id",f."name",to_char(f."expiresAt",'YYYY-MM-DD') AS "date",(f."expiresAt"<${TODAY}) AS "overdue",COUNT(*) OVER()::int AS "groupTotal"
          FROM "AccountingFile" f WHERE f."organizationId"=${org} AND f."expiresAt" IS NOT NULL AND f."expiresAt"<=(${TODAY}+30)
          ORDER BY f."expiresAt" ASC,f."id" LIMIT ${TASK_LIMIT}`;
        return { total: rows.length ? Number(rows[0].groupTotal) : 0, items: rows.map((r) => ({ id: r.id, title: r.name, party: "", amount: "", date: r.date, overdue: r.overdue, action: { label: "Xem", target: { type: "PAPER", id: r.id } } })) };
      }));
    queue("CONTRACT_ENDING", "Hợp đồng sắp hết hạn", "Hợp đồng hết hạn trong 30 ngày tới: nghiệm thu, đòi tiền và thanh lý trước ngày hết hạn.",
      optionalGroup("CONTRACT_ENDING", async () => {
        const rows = await prisma.$queryRaw<any[]>`SELECT c."id",c."code",p."name" AS "party",to_char(c."endDate",'YYYY-MM-DD') AS "date",COUNT(*) OVER()::int AS "groupTotal"
          FROM "AccountingContract" c JOIN "AccountingParty" p ON p."id"=c."partyId" AND p."organizationId"=c."organizationId"
          WHERE c."organizationId"=${org} AND c."endDate" BETWEEN ${TODAY} AND (${TODAY}+30)
          ORDER BY c."endDate" ASC,c."id" LIMIT ${TASK_LIMIT}`;
        return { total: rows.length ? Number(rows[0].groupTotal) : 0, items: rows.map((r) => ({ id: r.id, title: `Hợp đồng ${r.code}`, party: r.party, amount: "", date: r.date, action: { label: "Xem", target: { type: "CONTRACT", id: r.id } } })) };
      }));

    queue("DRAFT", "Bản nháp chưa ghi nhận", "Hồ sơ bạn đã lưu nháp, chưa đưa vào sổ (hồ sơ lương: chưa gửi duyệt).",
      entryGroup(org, Prisma.sql`"status"='DRAFT' AND "createdBy"=${me}`, Prisma.sql`"updatedAt" DESC,"id"`, "Tiếp tục"));

    // B259: the employees' requests on the app, oldest first. Duyệt (an advance waiting for the transfer) or Từ chối with a reason.
    queue("SALARY_ADVANCE_REQUEST", "Đề nghị ứng lương", "Nhân viên gửi đề nghị trên app. Duyệt để ghi khoản ứng chờ chuyển khoản, hoặc Từ chối kèm lý do. Hệ thống không chuyển tiền.",
      optionalGroup("SALARY_ADVANCE_REQUEST", async () => {
        const rows = await advanceRequest.waiting(prisma, org, TASK_LIMIT);
        return {
          total: rows.length ? Number(rows[0].groupTotal) : 0,
          items: rows.map((r) => ({ id: r.id, title: "Đề nghị ứng lương", party: r.employeeName, amount: r.amount, createdAt: new Date(r.createdAt).toISOString(),
            action: { label: "Duyệt", target: { type: "SALARY_ADVANCE_REQUEST", id: r.id, userId: r.userId } } })),
        };
      }));

    return pending;
}
router.get(
  "/tasks",
  safe(async (req, res) => {
    const me = actor(req).id,
      org = actor(req).organizationId,
      role = actor(req).role;
    const groups: Array<{ id: string; title: string; hint: string; owner: string; total: number; items: any[] }> = [];
    // Who is expected to act next, as a ROLE/duty (never a named person we cannot know): taken from the current rules.
    const OWNER: Record<string, string> = {
      REVIEW: "Người duyệt (khác người lập)",
      ENTRY_ADJUSTMENT: "Người duyệt (khác người yêu cầu)",
      PAYROLL_ADJUSTMENT_REVIEW: "SUPER_ADMIN",
      PAYROLL_ADJUSTMENT_WAITING: "SUPER_ADMIN",
      RETURNED: "Người lập (bạn)",
      PAYMENT: "Người ghi nhận thu/chi",
      DEBT_DUE: "Người theo dõi công nợ",
      SETTLEMENT: "Người quyết toán tạm ứng",
      BANK_UNMATCHED: "Người đối soát",
      DRAFT: "Người lập (bạn)",
      IMPORT_STATEMENT: "SUPER_ADMIN",
      FUNDING_CONFIRM: "SUPER_ADMIN",
      BANK_UNCLASSIFIED: "SUPER_ADMIN",
      BANK_TO_BOOK: "SUPER_ADMIN",
      BANK_NOT_ON_STATEMENT: "SUPER_ADMIN",
      BIG_SPEND: "SUPER_ADMIN",
      SPEND_ASKED: "SUPER_ADMIN",
      SALARY_ADVANCE_REQUEST: "Người ghi ứng lương",
      MISSING_DOCUMENT: "Người lập hồ sơ",
      PAPER_EXPIRING: "Người giữ giấy tờ",
      CONTRACT_ENDING: "Người theo dõi hợp đồng",
    };
    const add = (id: string, title: string, hint: string, g: { total: number; items: any[] } | null) => {
      if (g && g.total > 0) groups.push({ id, title, hint, owner: OWNER[id] ?? "", total: g.total, items: g.items });
    };

    const pending = await taskQueue(me, org, role);
    const results = await Promise.all(pending.map((p) => p[3]));
    pending.forEach(([id, title, hint], i) => add(id, title, hint, results[i]));
    // The order a person works in (spec 34 §4): what only the owner decides first, then statement → classify → book → documents → money still to pay.
    const ORDER = ["PAYROLL_ADJUSTMENT_REVIEW", "REVIEW", "BIG_SPEND", "ENTRY_ADJUSTMENT", "IMPORT_STATEMENT", "FUNDING_CONFIRM", "BANK_UNCLASSIFIED", "BANK_TO_BOOK", "BANK_NOT_ON_STATEMENT", "MISSING_DOCUMENT", "PAPER_EXPIRING", "CONTRACT_ENDING", "SALARY_ADVANCE_REQUEST", "PAYMENT", "SETTLEMENT", "DEBT_DUE", "RETURNED", "DRAFT", "PAYROLL_ADJUSTMENT_WAITING", "SPEND_ASKED"];
    groups.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

    res.setHeader("Cache-Control", "no-store");
    return res.json({
      generatedAt: new Date().toISOString(),
      role,
      groups,
      total: groups.reduce((n, g) => n + g.total, 0),
    });
  }),
);
/* ─────────────── M0: catalogue of physical accounts (no money logic) ─────────────── */
router.get(
  "/accounts",
  safe(async (req, res) => {
    const data = await accounts.list(prisma, actor(req).organizationId, req.query.all === "1");
    // The accountant picks accounts in the forms but never sees balances (owner decision 06/11/2026).
    return res.json({ data: isAccountingOwner(actor(req).role) ? data : data.map((a) => ({ ...a, openingBalance: null, companyOpeningBalance: null, openingDate: null })) });
  }),
);
router.post(
  "/accounts",
  requireAccountingOwner,
  safe(async (req, res) => {
    const data = await prisma.$transaction((tx) => accounts.create(tx, actor(req), req.body));
    return res.status(201).json({ data });
  }),
);
router.post(
  "/accounts/:id/keeper",
  requireAccountingOwner,
  safe(async (req, res) => res.json({ data: await prisma.$transaction((tx) => accounts.setKeeper(tx, actor(req), req.params.id, req.body)) })),
);
router.put(
  "/accounts/:id",
  requireAccountingOwner,
  safe(async (req, res) => {
    const data = await prisma.$transaction((tx) => accounts.update(tx, actor(req), req.params.id, req.body));
    return res.json({ data });
  }),
);
/* Làm lại Kế toán, đợt 4: "Ghi nhanh" context — partners with how money last moved with them and their last group (read only). */
router.get("/quick/context", safe(async (req, res) => res.json(await quickContext(prisma, actor(req).organizationId))));
/* Hàng hóa theo cân và tiền mặt (owner 09/11/2026): each item's last selling/buying price, one item's price over time, the cash the books
   say is on hand, the deposits recorded, and "Nộp tiền mặt vào tài khoản" (one deposit = one internal transfer, never income). */
router.get("/goods/recent", safe(async (req, res) => res.json({ data: await goods.recentGoods(prisma, actor(req).organizationId) })));
router.get("/goods/prices", safe(async (req, res) => res.json({ data: await goods.priceHistory(prisma, actor(req).organizationId, req.query.name) })));
router.get("/cash", safe(async (req, res) => res.json({ data: { ...(await cash.cashOnHand(prisma, actor(req).organizationId)), deposits: await cash.deposits(prisma, actor(req).organizationId) } })));
router.post("/cash/deposits", safe(async (req, res) => {
  const data = await prisma.$transaction((tx) => cash.deposit(tx, actor(req), { ...req.body, kind: "DEPOSIT" }));
  return res.status(data.replay ? 200 : 201).json({ data });
}));
router.post("/cash/opening", requireAccountingOwner, safe(async (req, res) =>
  res.json({ data: await prisma.$transaction((tx) => cash.setOpening(tx, actor(req), req.body)) })));
router.post("/cash/withdrawals", safe(async (req, res) => {
  const data = await prisma.$transaction((tx) => cash.deposit(tx, actor(req), { ...req.body, kind: "WITHDRAWAL" }));
  return res.status(data.replay ? 200 : 201).json({ data });
}));
/* ─────────────── Phase 2: partner list (D-16), categories, duplicate warning ─────────────── */
router.get(
  "/parties",
  safe(async (req, res) => {
    const q = text(String(req.query.q || ""), 100, false);
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 50);
    return res.json(await parties.searchParties(prisma, actor(req).organizationId, q, limit));
  }),
);
router.post(
  "/parties",
  safe(async (req, res) => {
    const data = await prisma.$transaction((tx) => parties.createParty(tx, actor(req), req.body));
    return res.status(201).json({ data });
  }),
);
router.put(
  "/parties/:id",
  safe(async (req, res) => {
    const data = await prisma.$transaction((tx) => parties.updateParty(tx, actor(req), req.params.id, req.body));
    return res.json({ data });
  }),
);
router.get(
  "/categories",
  safe(async (req, res) => res.json({ data: await parties.categories(prisma, actor(req).organizationId) })),
);
router.get(
  "/entries/duplicate-check",
  safe(async (req, res) => {
    const amountText = String(req.query.amount || "");
    if (!/^[1-9]\d{0,11}$/.test(amountText)) return res.json({ data: [] }); // nothing to compare yet
    const day = date(String(req.query.date || ""));
    const data = await parties.duplicateCheck(prisma, actor(req).organizationId, {
      party: typeof req.query.party === "string" ? req.query.party.slice(0, 200) : undefined,
      partyId: typeof req.query.partyId === "string" && req.query.partyId ? uuid(req.query.partyId) : undefined,
      amount: BigInt(amountText),
      date: day,
      excludeId: typeof req.query.excludeId === "string" && req.query.excludeId ? uuid(req.query.excludeId) : undefined,
    });
    return res.json({ data });
  }),
);
router.get(
  "/payroll-sources",
  safe(async (req, res) => {
    const m = month(req.query.month),
      org = actor(req).organizationId;
    const data = await prisma.$queryRaw<
      any[]
    >`SELECT s."id",s."netSalary"::text AS amount,u."fullName" AS party,u."employeeCode",p."name",e."id" AS "entryId" FROM "PayrollSlip" s JOIN "PayrollPeriod" p ON p."id"=s."periodId" JOIN "User" u ON u."id"=s."userId" LEFT JOIN "AccountingEntry" e ON e."payrollSlipId"=s."id" AND e."organizationId"=s."organizationId" WHERE s."organizationId"=${org} AND s."salaryStatus"='PUBLISHED' AND p."year"=CAST(SUBSTRING(${m},1,4) AS INTEGER) AND p."month"=CAST(SUBSTRING(${m},6,2) AS INTEGER) AND s."netSalary">0 ORDER BY u."fullName",s."id" LIMIT 500`;
    return res.json({ data });
  }),
);
router.get(
  "/entries/:id",
  safe(async (req, res) => {
    const id = uuid(req.params.id),
      org = actor(req).organizationId;
    const entries = await prisma.$queryRaw<any[]>(
      Prisma.sql`WITH rows AS (${overview(org)}) SELECT * FROM rows WHERE "id"=${id}`,
    );
    if (!entries.length)
      throw new AccountingError("Không tìm thấy hồ sơ.", 404);
    const [movements, settlements, documents, history, adjustments, goodsLines] =
      await Promise.all([
        prisma.$queryRaw<
          any[]
        >`SELECT m."id",m."kind",m."direction",m."amount"::text,m."method",m."reference",m."date"::text,m."note",m."originalMovementId",u."fullName" AS "actorName",EXISTS (SELECT 1 FROM "AccountingMovement" r WHERE r."originalMovementId"=m."id" AND r."organizationId"=m."organizationId") AS reversed FROM "AccountingMovement" m JOIN "User" u ON u."id"=m."createdBy" WHERE m."entryId"=${id} AND m."organizationId"=${org} ORDER BY m."createdAt" DESC LIMIT 200`,
        prisma.$queryRaw<
          any[]
        >`SELECT "id","kind","amount"::text,"date"::text,"note","status" FROM "AccountingSettlement" WHERE "entryId"=${id} AND "organizationId"=${org} ORDER BY "createdAt" DESC LIMIT 200`,
        prisma.$queryRaw<
          any[]
        >`SELECT "id","name","mime","createdAt" FROM "AccountingDocument" WHERE "entryId"=${id} AND "organizationId"=${org} ORDER BY "createdAt"`,
        prisma.$queryRaw<
          any[]
        >`SELECT h."id",h."action",h."detail",h."createdAt",u."fullName" AS "actorName" FROM "AccountingHistory" h JOIN "User" u ON u."id"=h."actorId" WHERE h."entryId"=${id} AND h."organizationId"=${org} ORDER BY h."createdAt" DESC,h."id" DESC LIMIT 201`,
        prisma.$queryRaw<
          any[]
        >`SELECT a.*,u."fullName" AS "requesterName" FROM "AccountingAdjustment" a JOIN "User" u ON u."id"=a."requestedBy" WHERE a."entryId"=${id} AND a."organizationId"=${org} ORDER BY a."createdAt" DESC LIMIT 200`,
        goods.goodsOf(prisma, org, id),
      ]);
    return res.json(
      serialize({
        entry: withTotals(entries[0]),
        goods: goodsLines,
        movements,
        settlements,
        documents,
        history: history.slice(0, 200),
        historyHasMore: history.length > 200,
        adjustments,
        historyLimit: 200,
      }),
    );
  }),
);
router.get(
  "/entries/:id/history",
  safe(async (req, res) => {
    const id = uuid(req.params.id),
      org = actor(req).organizationId,
      offset = Number(req.query.offset || 0);
    if (!Number.isInteger(offset) || offset < 0 || offset > 1000000)
      throw new AccountingError("Trang lịch sử không hợp lệ.", 400);
    const exists = await prisma.$queryRaw<
      any[]
    >`SELECT "id" FROM "AccountingEntry" WHERE "id"=${id} AND "organizationId"=${org}`;
    if (!exists.length) throw new AccountingError("Không tìm thấy hồ sơ.", 404);
    const data = await prisma.$queryRaw<
      any[]
    >`SELECT h."id",h."action",h."detail",h."createdAt",u."fullName" AS "actorName" FROM "AccountingHistory" h JOIN "User" u ON u."id"=h."actorId" WHERE h."entryId"=${id} AND h."organizationId"=${org} ORDER BY h."createdAt" DESC,h."id" DESC LIMIT 101 OFFSET ${offset}`;
    return res.json(
      serialize({
        data: data.slice(0, 100),
        hasMore: data.length > 100,
        nextOffset: offset + 100,
      }),
    );
  }),
);
router.post(
  "/entries",
  safe(async (req, res) => {
    const id = await prisma.$transaction((tx) =>
      workflow.create(tx, actor(req), req.body),
    );
    return res.status(201).json({ id });
  }),
);
router.put(
  "/entries/:id",
  safe(async (req, res) => {
    await prisma.$transaction((tx) =>
      workflow.edit(tx, actor(req), uuid(req.params.id), req.body),
    );
    return res.json({ success: true });
  }),
);
for (const [path, handler] of Object.entries({
  transition: workflow.transition,
  payments: workflow.pay,
  settlements: workflow.settle,
  reconcile: workflow.reconcile,
  adjustments: workflow.adjustment,
  "adjustment-decision": workflow.decideAdjustment,
})) {
  router.post(
    `/entries/:id/${path}`,
    safe(async (req, res) => {
      // database clock before the write: a payment of a salary advance tells its employee once (push only for what this request created)
      const since = path === "payments" ? await dbNow() : null;
      await prisma.$transaction((tx) =>
        handler(tx, actor(req), uuid(req.params.id), req.body),
      );
      // Báo SUPER_ADMIN sau khi đã commit (gửi duyệt, điều chỉnh, biến động số dư); không làm hỏng phản hồi.
      void afterAction(prisma, actor(req), path, req.params.id, req.body);
      if (since) void pushSalaryAdvanceForEntry(actor(req).organizationId, req.params.id, since);
      return res.json({ success: true });
    }),
  );
}

// ── Ứng lương nhân viên: chọn nhiều người, nhập tiền từng người, xác nhận một lần; đánh dấu đã chuyển khoản ──
const dbNow = async () => (await prisma.$queryRaw<{ now: Date }[]>`SELECT NOW() AS now`)[0].now;
/** Push (after commit) only the in-app notifications this request created; a retry creates none, so it pushes none. */
async function pushSalaryAdvance(rows: { userId: string; title: string; body: string; resourceId: string }[]) {
  for (const n of rows) await deliverPushNotification(n.userId, n.title, n.body, { type: "SALARY_ADVANCE", salaryAdvanceId: n.resourceId });
}
async function pushSalaryAdvanceForEntry(org: string, entryId: string, since: Date) {
  try {
    const ids = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SalaryAdvance" WHERE "organizationId"=${org} AND "entryId"=${entryId}`;
    await pushSalaryAdvance(await salaryAdvance.freshNotifications(prisma, org, ids.map((r) => r.id), since));
  } catch { /* no salary-advance table, or push failed: the in-app notification is already saved */ }
}
router.get("/salary-advances/employees", safe(async (req, res) => res.json({ data: serialize(await salaryAdvance.employees(prisma, actor(req))) })));
router.get("/salary-advances", safe(async (req, res) => res.json({ data: serialize(await salaryAdvance.list(prisma, actor(req), typeof req.query.month === "string" ? req.query.month : undefined)) })));
router.post("/salary-advances/batch", safe(async (req, res) => {
  const since = await dbNow();
  const result = await prisma.$transaction((tx) => salaryAdvance.confirmBatch(tx, actor(req), req.body), { timeout: 30000 });
  void salaryAdvance.freshNotifications(prisma, actor(req).organizationId, result.notified, since).then(pushSalaryAdvance).catch(() => undefined);
  return res.status(result.created.length ? 201 : 200).json(result);
}));
router.post("/salary-advances/apply-payroll", safe(async (req, res) => res.json(await prisma.$transaction((tx) => salaryAdvance.applyToPeriod(tx, actor(req), req.body?.periodId), { timeout: 30000 }))));
router.post("/salary-advances/:id/transfer", safe(async (req, res) => {
  const since = await dbNow();
  const result = await prisma.$transaction((tx) => salaryAdvance.markTransferred(tx, actor(req), req.params.id, req.body));
  if (!result.already) void salaryAdvance.freshNotifications(prisma, actor(req).organizationId, [result.id], since).then(pushSalaryAdvance).catch(() => undefined);
  return res.json(result);
}));
// B259: the employees' requests on the app (the owner's rules 27/12 16:05): the waiting list, Duyệt (the usual advance, waiting
// for the transfer, pushed like any confirmed advance) and Từ chối (the reason is required; the employee is told).
router.get("/salary-advances/requests", safe(async (req, res) =>
  res.json({ data: (await advanceRequest.waiting(prisma, actor(req).organizationId)).map(({ groupTotal: _total, ...r }) => ({ ...r, createdAt: new Date(r.createdAt).toISOString() })) })));
router.post("/salary-advances/requests/:id/approve", safe(async (req, res) => {
  const since = await dbNow();
  const result = await prisma.$transaction((tx) => advanceRequest.approve(tx, actor(req), req.params.id), { timeout: 30000 });
  void salaryAdvance.freshNotifications(prisma, actor(req).organizationId, result.notified, since).then(pushSalaryAdvance).catch(() => undefined);
  return res.json(result);
}));
router.post("/salary-advances/requests/:id/refuse", safe(async (req, res) => {
  const { told, ...result } = await prisma.$transaction((tx) => advanceRequest.refuse(tx, actor(req), req.params.id, req.body));
  if (told) void deliverPushNotification(told.userId, told.title, told.body, { type: "SALARY_ADVANCE" }).catch(() => undefined);
  return res.json(result);
}));
// Mobile › Chứng từ còn thiếu: records that need a receipt (the same kinds the server asks a document for) and have none yet,
// newest first, so the accountant can photograph and attach it. Salary advances never need an invoice.
router.get("/documents/missing", safe(async (req, res) => {
  const org = actor(req).organizationId;
  const noAdvance = (await hasSalaryAdvances(prisma)) ? Prisma.sql` AND NOT EXISTS (SELECT 1 FROM "SalaryAdvance" sa WHERE sa."entryId"=e."id" AND sa."organizationId"=e."organizationId")` : Prisma.empty;
  const rows = await prisma.$queryRaw<any[]>`SELECT e."id",e."kind",e."title",e."party",e."amount"::text AS amount,to_char(e."date",'YYYY-MM-DD') AS date,e."status",e."missingDocumentReason"
    FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."status"<>'CANCELLED' AND e."kind" IN ('EXPENSE','PAYABLE','TRANSFER_OUT')
      AND NOT EXISTS (SELECT 1 FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId")${noAdvance}
    ORDER BY e."date" DESC,e."createdAt" DESC,e."id" LIMIT 50`;
  return res.json({ data: serialize(rows) });
}));
// Chứng từ & dữ liệu › nhập thu chi / công nợ từ Excel: xem trước (không ghi gì), nhập (ghi hồ sơ thật), nhật ký nhập.
router.post("/imports/preview", safe(async (req, res) => res.json(serialize(await entryImport.preview(prisma, actor(req), req.body)))));
router.post("/imports", safe(async (req, res) => {
  const result = await prisma.$transaction((tx) => entryImport.commit(tx, actor(req), req.body), { timeout: 120000, maxWait: 15000 });
  return res.status(result.already ? 200 : 201).json(serialize(result));
}));
router.get("/imports", safe(async (req, res) => res.json({ data: serialize(await entryImport.list(prisma, actor(req))) })));
router.get("/imports/:id", safe(async (req, res) => res.json(serialize(await entryImport.detail(prisma, actor(req), req.params.id)))));
router.get("/entries/:id/source", safe(async (req, res) => res.json({ data: serialize(await entryImport.sourceOf(prisma, actor(req), req.params.id)) })));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});
const documentLimiter = rateLimit({
  windowMs: 60000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    `${(req as AuthorizedRequest).authUser?.organizationId}:${(req as AuthorizedRequest).authUser?.id}`,
  message: { error: "Tối đa 10 lần tải chứng từ mỗi phút. Vui lòng đợi." },
});
// Chứng từ › hộp chứng từ chờ gắn (Giai đoạn 4): upload a file without a record, list, open, link it to one or more records.
const fileUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: files.FILE_MAX, files: 1 } });
router.post(
  "/files",
  documentLimiter,
  (req, res, next) =>
    fileUpload.single("file")(req, res, (error) =>
      error ? res.status(400).json({ error: `Một tệp tối đa 5 MB: ${files.FILE_TYPES_TEXT}.` }) : next(),
    ),
  safe(async (req, res) => {
    if (!req.file) throw new AccountingError("Chọn tệp chứng từ.", 400);
    const b = req.body || {};
    const office = actor(req).role === "OFFICE";
    // Văn phòng writes a note only: it may not tie the paper to a partner or contract it cannot see
    const meta = office ? { note: b.note } : { kind: b.kind, partyId: b.partyId, docDate: b.docDate, note: b.note, contractId: b.contractId, expiresAt: b.expiresAt }; // optional description (kho tài liệu)
    // `store` uploads to Google Drive (when connected) first, then writes the row in its own short transaction
    const result = await files.store(prisma, actor(req), req.file!, b.source === "MOBILE" ? "MOBILE" : "WEB", meta);
    // the same bytes sent again answer with the stored row (someone else's description): Văn phòng only learns it was kept
    return res.status(result.already ? 200 : 201).json(office ? { id: result.id, already: result.already } : result);
  }),
);
// Lưu trữ (owner 09/11/2026): the SUPER_ADMIN connects the company's Google Drive once; new documents are then kept there.
router.get("/storage", requireAccountingOwner, safe(async (req, res) => res.json(serialize(await fileStore.status(prisma, actor(req).organizationId)))));
router.post("/storage/google/start", requireAccountingOwner, safe(async (req, res) => res.json(fileStore.start(actor(req)))));
router.post("/storage/google/disconnect", requireAccountingOwner, safe(async (req, res) => res.json(await fileStore.disconnect(prisma, actor(req)))));
router.post("/storage/migrate", requireAccountingOwner, safe(async (req, res) => res.json(await fileStore.migrate(prisma, actor(req)))));
router.get("/files", safe(async (req, res) => res.json({ data: serialize(await files.list(prisma, actor(req), req.query.status === "all" ? "all" : "waiting")) })));
// Kho tài liệu (DAC-TA-WEB-CAP-CAO.md, bước 1): every paper with filters, and the description of one stored file.
router.get("/library", safe(async (req, res) => res.json(serialize(await files.library(prisma, actor(req), req.query)))));
// Tải bộ hồ sơ (bước 3): the filtered papers as one ZIP with a table of contents; checked and audited before the first byte.
router.get("/library/bundle", safe(async (req, res) => {
  const b = await files.bundle(prisma, actor(req), req.query);
  const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10).replace(/-/g, "");
  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", `attachment; filename="bo-ho-so-${day}.zip"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  const zip = new ZipWriter((chunk) => res.write(chunk));
  try {
    zip.add("00-MUC-LUC.csv", b.contents);
    for (let i = 0; i < b.rows.length; i++) zip.add(b.name(i), await b.content(b.rows[i]), new Date(b.rows[i].createdAt));
    zip.finish();
    res.end();
  } catch {
    res.destroy(); // the bundle was already partly sent: cut it so the browser sees a failed download, not a broken file
  }
}));
router.patch("/files/:id", safe(async (req, res) => res.json(await prisma.$transaction((tx) => files.describe(tx, actor(req), req.params.id, req.body)))));
// Hợp đồng (DAC-TA-WEB-CAP-CAO.md, bước 2): contracts per partner, and which contract a money record belongs to (a label).
router.get("/contracts", safe(async (req, res) => res.json({ data: serialize(await contracts.list(prisma, actor(req), req.query)) })));
router.post("/contracts", safe(async (req, res) => {
  const result = await prisma.$transaction((tx) => contracts.create(tx, actor(req), req.body));
  return res.status(result.already ? 200 : 201).json(result);
}));
router.get("/contracts/:id", safe(async (req, res) => res.json(serialize(await contracts.detail(prisma, actor(req), req.params.id)))));
router.put("/contracts/:id", safe(async (req, res) => res.json(await prisma.$transaction((tx) => contracts.update(tx, actor(req), req.params.id, req.body)))));
// Minh bạch thu chi (bước 4): per record of a month, paper / invoice / bank statement — read only, SUPER_ADMIN only.
router.get("/transparency", requireAccountingOwner, safe(async (req, res) => res.json(serialize(await transparency.matching(prisma, actor(req), req.query)))));
router.post("/entries/:id/contract", safe(async (req, res) => res.json(await prisma.$transaction((tx) => contracts.linkEntry(tx, actor(req), req.params.id, req.body)))));
router.get("/files/:id", safe(async (req, res) => {
  const f = await files.read(prisma, actor(req), req.params.id);
  res.setHeader("Content-Type", f.mime);
  res.setHeader("Content-Disposition", 'attachment; filename="chung-tu"');
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.send(f.content);
}));
router.post("/files/:id/link", safe(async (req, res) => res.json(await prisma.$transaction((tx) => files.link(tx, actor(req), req.params.id, req.body)))));
// Chụp hóa đơn (B116 GĐ1): read one inbox photo and find the ACB lines it could pay for; the lines for a typed amount; pair a
// photo with one line ("Đúng, lưu"). Unpaired photos stay in the inbox ("Chờ ghép"). Nothing here records money.
router.post("/files/:id/scan", documentLimiter, safe(async (req, res) => {
  if (!scanEnabled()) throw new AccountingError("Chưa bật đọc ảnh chứng từ.", 503);
  return res.json(serialize(await receiptMatch.scanFile(prisma, actor(req), req.params.id, scanReceipt)));
}));
router.get("/receipt-matches", safe(async (req, res) => res.json({ data: serialize(await receiptMatch.candidates(prisma, actor(req), { amount: req.query.amount, date: req.query.date })) })));
router.post("/files/:id/pair", safe(async (req, res) => res.json(await prisma.$transaction((tx) => receiptMatch.pair(tx, actor(req), req.params.id, req.body)))));
router.post(
  "/entries/:id/documents",
  documentLimiter,
  (req, res, next) =>
    upload.single("file")(req, res, (error) =>
      error
        ? res.status(400).json({ error: "JPG/PNG/PDF, một tệp tối đa 2 MB." })
        : next(),
    ),
  safe(async (req, res) => {
    const f = req.file;
    if (!f) throw new AccountingError("Chọn chứng từ.", 400);
    const b = f.buffer,
      mime =
        b.subarray(0, 5).toString() === "%PDF-"
          ? "application/pdf"
          : b
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            ? "image/png"
            : b[0] === 255 && b[1] === 216 && b[2] === 255
              ? "image/jpeg"
              : null;
    if (!mime) throw new AccountingError("Chỉ nhận nội dung JPG/PNG/PDF.", 400);
    const id = uuid(req.params.id),
      user = actor(req),
      digest = createHash("sha256").update(b).digest("hex");
    const baseName =
      // multer gives the name as latin1: read it back as UTF-8 so Vietnamese names stay readable
      (files.utf8Name(f.originalname).split(/[\\/]/).pop() || "chung-tu")
        .replace(/[^\p{L}\p{N} ._-]/gu, "")
        .replace(/\.[^.]*$/, "")
        .slice(0, 100) || "chung-tu";
    const name =
      baseName +
      (mime === "application/pdf"
        ? ".pdf"
        : mime === "image/png"
          ? ".png"
          : ".jpg");
    /** The record may take this document: "same" when these bytes are already on it (sent again after a lost answer). */
    const check = async (tx: Prisma.TransactionClient) => {
      const e = await workflow.entry(tx, user, id, Number(req.body.version));
      if (e.status === "CANCELLED") throw new AccountingError("Hồ sơ đã hủy.");
      // The same content is already on this record: nothing to add, as when a stored file is linked twice. The unique
      // index ("entryId","sha256") still refuses any second copy.
      const same = await tx.$queryRaw<any[]>`SELECT 1 FROM "AccountingDocument" WHERE "entryId"=${id} AND "organizationId"=${user.organizationId} AND "sha256"=${digest} LIMIT 1`;
      if (same.length) return "same" as const;
      const count = await tx.$queryRaw<
        any[]
      >`SELECT COUNT(*)::int AS count FROM "AccountingDocument" WHERE "entryId"=${id} AND "organizationId"=${user.organizationId}`;
      if (count[0].count >= 5)
        throw new AccountingError("Mỗi hồ sơ tối đa 5 chứng từ.");
      return "ok" as const;
    };
    // checked first (nothing is uploaded for a refused or repeated document), then the bytes go to the company's Google Drive
    // when connected (else, or if Drive fails, into the row) with no record locked, then the short transaction checks again.
    // The web reads the receipt right after saving it: answer with the document id and the record's new version.
    const saved = async () => {
      const row = (await prisma.$queryRaw<any[]>`SELECT d."id",e."version" FROM "AccountingDocument" d JOIN "AccountingEntry" e ON e."id"=d."entryId" AND e."organizationId"=d."organizationId" WHERE d."entryId"=${id} AND d."organizationId"=${user.organizationId} AND d."sha256"=${digest} LIMIT 1`)[0];
      return { id: row ? String(row.id) : null, version: row ? Number(row.version) : null };
    };
    if ((await prisma.$transaction(check)) === "same") return res.status(200).json({ success: true, already: true, ...(await saved()) });
    const at = await fileStore.save(prisma, user.organizationId, { bytes: b, name, mime });
    let already = false;
    try {
      await prisma.$transaction(async (tx) => {
        if ((await check(tx)) === "same") {
          already = true;
          return;
        }
        await tx.$executeRaw`INSERT INTO "AccountingDocument" ("id","entryId","organizationId","name","mime","content","storage","externalId","byteSize","sha256") VALUES (${randomUUID()},${id},${user.organizationId},${name},${mime},${at.content},${at.storage},${at.externalId},${at.byteSize},${digest})`;
        await tx.$executeRaw`UPDATE "AccountingEntry" SET "version"="version"+1,"updatedAt"=NOW() WHERE "id"=${id} AND "organizationId"=${user.organizationId}`;
        await workflow.history(tx, user, id, "DOCUMENT_ADD", {
          name,
          mime,
          bytes: b.length,
          sha256: digest,
          storage: at.storage,
        });
      });
    } catch (error) {
      await fileStore.discard(prisma, user.organizationId, at).catch(() => undefined);
      throw error;
    }
    if (already) await fileStore.discard(prisma, user.organizationId, at).catch(() => undefined);
    return res.status(already ? 200 : 201).json({ success: true, already, ...(await saved()) });
  }),
);
/** A record's document and where its bytes are: on the document itself (uploaded on the record) or on the stored file it links. */
const documentRow = (org: string, id: string) => {
  const own = Prisma.sql`(d."content" IS NOT NULL OR d."storage"='GOOGLE_DRIVE' OR f."id" IS NULL)`;
  return prisma.$queryRaw<any[]>`SELECT d."entryId",d."mime",d."sha256",
      CASE WHEN ${own} THEN d."content" ELSE f."content" END AS content,
      CASE WHEN ${own} THEN d."storage" ELSE f."storage" END AS storage,
      CASE WHEN ${own} THEN d."externalId" ELSE f."externalId" END AS "externalId"
    FROM "AccountingDocument" d LEFT JOIN "AccountingFile" f ON f."id"=d."fileId" AND f."organizationId"=d."organizationId" WHERE d."id"=${id} AND d."organizationId"=${org}`;
};
// Sổ quỹ ACB + đọc ảnh chứng từ (giữ nguyên hành vi bản 02/11).
// Chỉ trả gợi ý để điền form, không ghi tiền. Ảnh được gửi sang Google Gemini nên ghi lịch sử.
router.post(
  "/documents/:id/scan",
  documentLimiter,
  safe(async (req, res) => {
    const id = uuid(req.params.id),
      user = actor(req);
    const rows = await documentRow(user.organizationId, id);
    if (!rows.length)
      throw new AccountingError("Không tìm thấy chứng từ.", 404);
    if (!scanEnabled())
      throw new AccountingError("Chưa bật đọc ảnh chứng từ.", 503);
    const content = await fileStore.load(prisma, user.organizationId, rows[0]);
    await prisma.$transaction((tx) =>
      workflow.history(tx, user, rows[0].entryId, "DOCUMENT_SCAN", {
        documentId: id,
      }),
    );
    return res.json(
      await scanReceipt(
        content,
        rows[0].mime,
        new Date().toLocaleDateString("en-CA", {
          timeZone: "Asia/Ho_Chi_Minh",
        }),
      ),
    );
  }),
);
router.get(
  "/cashbook",
  safe(async (req, res) => {
    const from = date(req.query.from),
      to = date(req.query.to);
    if (from > to || Date.parse(to) - Date.parse(from) > 366 * 86400000)
      throw new AccountingError("Chọn khoảng ngày tối đa 366 ngày.", 400);
    const result = await prisma.$transaction(
      (tx) => cashbook.ledger(tx, actor(req).organizationId, { from, to }),
      { isolationLevel: "RepeatableRead" },
    );
    return res.json(serialize(result));
  }),
);
router.get(
  "/cashbook/balance",
  safe(async (req, res) =>
    res.json({
      balance: await cashbook.currentBalance(prisma, actor(req).organizationId),
    }),
  ),
);
router.put(
  "/cashbook/settings",
  safe(async (req, res) => {
    await prisma.$transaction((tx) =>
      cashbook.saveSettings(tx, actor(req), req.body),
    );
    return res.json({ success: true });
  }),
);
router.get(
  "/documents/:id",
  safe(async (req, res) => {
    const id = uuid(req.params.id),
      user = actor(req);
    const rows = await documentRow(user.organizationId, id);
    if (!rows.length)
      throw new AccountingError("Không tìm thấy chứng từ.", 404);
    const content = await fileStore.load(prisma, user.organizationId, rows[0]);
    await prisma.$transaction((tx) =>
      workflow.history(tx, user, rows[0].entryId, "DOCUMENT_VIEW", {
        documentId: id,
      }),
    );
    res.setHeader("Content-Type", rows[0].mime);
    res.setHeader("Content-Disposition", 'attachment; filename="chung-tu"');
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(content);
  }),
);
router.get("/bank", safe(async(req,res)=>{
 const user=actor(req), selected=month(req.query.month),page=Number(req.query.page||0);
 if(!Number.isSafeInteger(page)||page<0||page>100000)throw new AccountingError("Trang không hợp lệ.",400);
 const from=date(req.query.from||selected+"-01"),to=date(req.query.to||new Date(Date.UTC(Number(selected.slice(0,4)),Number(selected.slice(5,7)),0)).toISOString().slice(0,10));
 if(from>to||(Date.parse(to)-Date.parse(from))>366*86400000)throw new AccountingError("Chọn khoảng ngày tối đa 366 ngày.",400);
 const state=String(req.query.state||"ALL");if(!["ALL","UNMATCHED","MATCHED","REVERSED"].includes(state))throw new AccountingError("Trạng thái không hợp lệ.",400);
 const search=text(req.query.search||"",120,false),account=text(req.query.account||"",80,false);
 const accountId=req.query.accountId?uuid(req.query.accountId):"";
 const direction=String(req.query.direction||"ALL");if(!["ALL","IN","OUT"].includes(direction))throw new AccountingError("Chiều giao dịch không hợp lệ.",400);
 const label=String(req.query.classification||"ALL");if(label!=="ALL"&&!statements.CLASSIFICATIONS.includes(label))throw new AccountingError("Loại giao dịch không hợp lệ.",400);
 const reversed=Prisma.sql`EXISTS(SELECT 1 FROM "AccountingMovement" rev WHERE rev."originalMovementId"=b."movementId" AND rev."organizationId"=b."organizationId")`;
 // Company business = classified as company money (not the holder's own, not still unknown); an unclassified line already matched to a company record counts too.
 const companyLine=Prisma.sql`(b.classification NOT IN ('PERSONAL','UNCLASSIFIED') OR (b.classification='UNCLASSIFIED' AND b."movementId" IS NOT NULL))`;
 const base=Prisma.sql`b."organizationId"=${user.organizationId} AND b.date>=${from}::date AND b.date<=${to}::date AND b."visibility"='SHARED' AND b."isSandbox"=FALSE AND (${account}='' OR b.account=${account}) AND (${accountId}='' OR b."accountId"=${accountId}) AND (${direction}='ALL' OR b.direction=${direction}) AND (${label}='ALL' OR b.classification=${label}) AND (${search}='' OR ((${seesPrivateDetail(user.role)} OR NOT (COALESCE(acc."holderType",'')='PERSONAL' AND b.classification IN ('UNCLASSIFIED','PERSONAL'))) AND STRPOS(LOWER(b.reference||' '||b.description||' '||COALESCE(e.party,'')),LOWER(${search}))>0) OR b.amount::text=${search})`;
 const status=state==='UNMATCHED'?Prisma.sql`b."movementId" IS NULL`:state==='MATCHED'?Prisma.sql`b."movementId" IS NOT NULL AND NOT (${reversed})`:state==='REVERSED'?reversed:Prisma.sql`TRUE`;
 const joins=Prisma.sql`FROM "AccountingBankTransaction" b LEFT JOIN "AccountingMovement" m ON m.id=b."movementId" AND m."organizationId"=b."organizationId" LEFT JOIN "AccountingEntry" e ON e.id=m."entryId" AND e."organizationId"=b."organizationId" LEFT JOIN "AccountingAccount" acc ON acc.id=b."accountId" AND acc."organizationId"=b."organizationId"`;
 // Owner decision 06/11/2026: the accountant READS the company's lines only. A personal transaction (labelled PERSONAL, or still
 // unclassified on a personal account) never reaches the accountant — not as a row, a count or a total — and no bank balance does.
 const owner=isAccountingOwner(user.role);
 const visible=owner?Prisma.sql`TRUE`:Prisma.sql`NOT (b.classification='PERSONAL' OR (COALESCE(acc."holderType",'')='PERSONAL' AND b.classification='UNCLASSIFIED'))`;
 const result=await prisma.$transaction(async tx=>{
 const summary=await tx.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE b."movementId" IS NULL)::int AS unmatched,COUNT(*) FILTER(WHERE b."movementId" IS NOT NULL AND NOT (${reversed}))::int AS matched,COUNT(*) FILTER(WHERE ${reversed})::int AS reversed,COUNT(*) FILTER(WHERE b.classification='UNCLASSIFIED' AND b."movementId" IS NULL)::int AS unclassified,COALESCE(SUM(b.amount) FILTER(WHERE b.direction='IN'),0)::text AS incoming,COALESCE(SUM(b.amount) FILTER(WHERE b.direction='OUT'),0)::text AS outgoing,COALESCE(SUM(b.amount) FILTER(WHERE b.direction='IN' AND ${companyLine}),0)::text AS "companyIn",COALESCE(SUM(b.amount) FILTER(WHERE b.direction='OUT' AND ${companyLine}),0)::text AS "companyOut",COALESCE(SUM(b.amount) FILTER(WHERE b.direction='IN' AND b.classification='PERSONAL'),0)::text AS "personalIn",COALESCE(SUM(b.amount) FILTER(WHERE b.direction='OUT' AND b.classification='PERSONAL'),0)::text AS "personalOut",COALESCE(SUM(b.amount) FILTER(WHERE b.direction='IN' AND b.classification='UNCLASSIFIED' AND b."movementId" IS NULL),0)::text AS "unclassifiedIn",COALESCE(SUM(b.amount) FILTER(WHERE b.direction='OUT' AND b.classification='UNCLASSIFIED' AND b."movementId" IS NULL),0)::text AS "unclassifiedOut" ${joins} WHERE ${base} AND ${visible}`);
 const count=await tx.$queryRaw<any[]>(Prisma.sql`SELECT COUNT(*)::int AS total ${joins} WHERE ${base} AND ${status} AND ${visible}`);
 const exporting=req.query.export==='1';if(exporting&&count[0].total>10000)throw new AccountingError("Xuất tối đa 10.000 giao dịch/lần. Thu hẹp khoảng ngày.",400);
 const rawRows=await tx.$queryRaw<any[]>(Prisma.sql`SELECT b.*,acc.name AS "accountName",acc."holderType",m."entryId",e.title,e.party,${reversed} AS reversed ${joins} WHERE ${base} AND ${status} AND ${visible} ORDER BY b.date DESC,b.id DESC LIMIT ${exporting?10000:50} OFFSET ${exporting?0:page*50}`);
 const rows=rawRows.map(r=>maskBankRow(r,user.role)).map(r=>owner?r:{...r,balanceAfter:null});
 return {rows,summary:summary[0],total:count[0].total,hasMore:!exporting&&(page+1)*50<count[0].total,page};
 },{isolationLevel:'RepeatableRead'});
 const candidatePage=Number(req.query.candidatePage||0);if(!Number.isSafeInteger(candidatePage)||candidatePage<0||candidatePage>100000)throw new AccountingError("Trang khoản chi không hợp lệ.",400);
 const candidates=await prisma.$queryRaw<any[]>`SELECT m.id,m.amount,m.direction,m.reference,m.date,m."entryId",e.title,e.party FROM "AccountingMovement" m JOIN "AccountingEntry" e ON e.id=m."entryId" AND e."organizationId"=m."organizationId" WHERE m."organizationId"=${user.organizationId} AND m.method='BANK' AND m.kind<>'REVERSAL' AND e.status='APPROVED' AND NOT EXISTS(SELECT 1 FROM "AccountingMovement" rev WHERE rev."originalMovementId"=m.id) AND NOT EXISTS(SELECT 1 FROM "AccountingBankTransaction" b WHERE b."movementId"=m.id) ORDER BY m.date DESC,m.id DESC LIMIT 51 OFFSET ${candidatePage*50}`;
 return res.json(serialize({...result,candidates:candidates.slice(0,50),candidatesHasMore:candidates.length>50}));
}));
router.post("/bank/import/preview",safe(async(req,res)=>res.json(await prisma.$transaction(tx=>statements.previewImport(tx,actor(req),req.body),{timeout:30000}))));
router.post("/bank/import",safe(async(req,res)=>{
 const user=actor(req);
 if(req.body?.accountId){
  const done=await prisma.$transaction(tx=>statements.importForAccount(tx,user,req.body),{timeout:60000});
  void afterImport(prisma,user,done.importId); // B116 GĐ1: large spending in the file with no approval is told to the owner
  return res.status(201).json(done);
 }
 // Until the organisation has declared at least one account, the older free-text import keeps working.
 const [{n}]=await prisma.$queryRaw<any[]>`SELECT COUNT(*)::int AS n FROM "AccountingAccount" WHERE "organizationId"=${user.organizationId} AND "isActive" AND "type"='BANK'`;
 if(n>0)throw new AccountingError("Chọn tài khoản ngân hàng đã khai báo để nhập sao kê.",400,{code:"ACCOUNT_REQUIRED"});
 return res.status(201).json(await prisma.$transaction(tx=>bank.importStatement(tx,user,req.body),{timeout:30000}));
}));
router.get("/bank/imports",safe(async(req,res)=>{
 const accountId=typeof req.query.accountId==="string"&&req.query.accountId?req.query.accountId:undefined;
 // the keeper sees the import log of the account they keep only
 if(!isAccountingOwner(actor(req).role))await requireKeeperOrOwner(prisma,actor(req),accountId?uuid(accountId):null);
 return res.json({data:await statements.listImports(prisma,actor(req).organizationId,accountId)});
}));
router.post("/bank/classify",safe(async(req,res)=>res.json(await prisma.$transaction(tx=>statements.classify(tx,actor(req),req.body)))));
router.get("/bank/worklist",safe(async(req,res)=>res.json(await cofounder.worklist(prisma,actor(req).organizationId,{accountId:req.query.accountId?uuid(req.query.accountId):null,role:actor(req).role}))));
/* Làm lại Kế toán, đợt 3: "Ghép chắc chắn" — the sure pairs (read only), and matching only the pairs the person confirms. */
router.get("/bank/sure-matches",safe(async(req,res)=>res.json({data:serialize(await sureMatch.surePairs(prisma,actor(req).organizationId))})));
router.post("/bank/sure-matches",safe(async(req,res)=>res.json(await prisma.$transaction(tx=>sureMatch.matchSurePairs(tx,actor(req),req.body),{timeout:60000}))));
/* Làm lại Kế toán, đợt 5: rules for recurring statement lines — they only classify (undo = /bank/classify back to UNCLASSIFIED). */
router.get("/bank/rules",safe(async(req,res)=>res.json({data:serialize(await bankRules.list(prisma,actor(req)))})));
router.post("/bank/rules",safe(async(req,res)=>{const r=await prisma.$transaction(tx=>bankRules.create(tx,actor(req),req.body),{timeout:30000});return res.status(r.already?200:201).json(serialize(r));}));
router.post("/bank/rules/:id/disable",safe(async(req,res)=>res.json(await prisma.$transaction(tx=>bankRules.disable(tx,actor(req),req.params.id)))));
router.get("/bank/feed",safe(async(req,res)=>res.json(serialize(await bankFeed.feed(prisma,actor(req),{accountId:typeof req.query.accountId==="string"&&req.query.accountId?req.query.accountId:null})))));
router.post("/bank/:id/confirm",safe(async(req,res)=>res.json(await prisma.$transaction(tx=>bankFeed.confirm(tx,actor(req),req.params.id,req.body),{timeout:30000}))));
router.post("/bank/:id/create-entry",safe(async(req,res)=>res.status(201).json(await prisma.$transaction(tx=>posting.createEntryFromLine(tx,actor(req),req.params.id,req.body)))));
router.get("/bank/:id/candidates",safe(async(req,res)=>{await requireLineKeeper(prisma,actor(req),req.params.id);return res.json(serialize(await posting.candidatesFor(prisma,actor(req).organizationId,req.params.id,actor(req).role)));}));
router.post("/bank/:id/match",safe(async(req,res)=>{const user=actor(req);const result=await prisma.$transaction(async tx=>{await requireLineKeeper(tx,user,req.params.id);const r=await bank.matchMovement(tx,user,req.params.id,req.body);await auditBank(tx,user,"ACCOUNTING_BANK_MATCH",String(req.params.id),req.body?.movementId);return r;});void afterMatch(prisma,user,String(req.params.id));return res.json(result);}));
router.post("/bank/:id/unmatch",safe(async(req,res)=>{const user=actor(req);return res.json(await prisma.$transaction(async tx=>{await requireLineKeeper(tx,user,req.params.id);const before=(await tx.$queryRaw<any[]>`SELECT "movementId" FROM "AccountingBankTransaction" WHERE "id"=${uuid(req.params.id)} AND "organizationId"=${user.organizationId}`)[0];const r=await bank.unmatchMovement(tx,user,req.params.id,req.body);await auditBank(tx,user,"ACCOUNTING_BANK_UNMATCH",String(req.params.id),before?.movementId);return r;}));}));
// B116 GĐ1: large outgoing lines with no approval (the "Chi lớn chưa được duyệt" panel on the statement page), and the owner's
// approval of one after the fact.
router.get("/bank/big-spends",safe(async(req,res)=>{const org=actor(req).organizationId,limit=await spendLimit(prisma,org);const g=await bigSpends(prisma,org,limit,50);return res.json(serialize({limit:limit.toString(),total:g.total,items:g.items.map((r)=>({id:r.id,date:r.date,amount:String(r.amount),description:r.description,account:r.account}))}));}));
router.post("/bank/:id/spend-ok",safe(async(req,res)=>{await prisma.$transaction(tx=>okBigSpend(tx,actor(req),uuid(req.params.id),req.body));return res.json({ok:true});}));
// B242 Dòng tiền: money in and out per day (read only) and the hand-picked label of one money-out line.
router.get("/flow",safe(async(req,res)=>res.json(serialize(await moneyFlow.flow(prisma,actor(req),{day:req.query.day,range:req.query.range})))));
router.post("/flow/tag",safe(async(req,res)=>res.json(await prisma.$transaction(tx=>moneyFlow.setTag(tx,actor(req),req.body)))));
export default router;
