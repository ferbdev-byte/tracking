import { Router, Response, NextFunction } from "express";
import multer from "multer";
import { randomUUID } from "crypto";
import { prisma } from "../db";
import { AuthorizedRequest } from "../middleware/authorization";
import { logAuditEvent } from "../utils/auditLogger";

export function requireAccounting(
  req: AuthorizedRequest,
  res: Response,
  next: NextFunction,
) {
  if (
    !req.authUser ||
    !["ACCOUNTANT", "SUPER_ADMIN", "IT"].includes(req.authUser.role)
  )
    return res
      .status(403)
      .json({ error: "Chỉ kế toán, SUPER_ADMIN và IT được truy cập." });
  next();
}
export function accountingAmount(value: unknown): bigint {
  if (typeof value !== "string" || !/^[1-9]\d{0,11}$/.test(value))
    throw Error("Số tiền phải là số nguyên VND dương, tối đa 999.999.999.999.");
  return BigInt(value);
}
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function text(value: unknown, max: number, required = true): string {
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    throw Error("Thông tin chưa đầy đủ hoặc quá dài.");
  return value.trim();
}
const router = Router();
router.use(requireAccounting);
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
const safe =
  (fn: (req: AuthorizedRequest, res: Response) => Promise<unknown>) =>
  (req: AuthorizedRequest, res: Response) => {
    void fn(req, res).catch(() =>
      res.status(503).json({
        error:
          "Chưa xử lý được. Tải lại để kiểm tra trước khi gửi lại; không tạo phiếu mới trùng nội dung.",
      }),
    );
  };

router.get(
  "/entries",
  safe(async (req, res) => {
    const month = String(req.query.month || "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
      return res.status(400).json({ error: "Chọn tháng hợp lệ." });
    const org = req.authUser!.organizationId;
    const data = await prisma.$queryRaw<
      any[]
    >`SELECT e."id",e."kind",e."title",e."party",e."category",e."workplace",e."amount"::text,e."method",e."date"::text,e."status",e."note",e."createdAt",
    COALESCE((SELECT SUM(s."amount") FROM "AccountingSettlement" s WHERE s."entryId"=e."id" AND s."organizationId"=e."organizationId"),0)::text AS "settled",
    (SELECT COUNT(*)::int FROM "AccountingDocument" d WHERE d."entryId"=e."id" AND d."organizationId"=e."organizationId") AS "documents"
    FROM "AccountingEntry" e WHERE e."organizationId"=${org} AND e."date">=(${month}||'-01')::date AND e."date"<((${month}||'-01')::date + INTERVAL '1 month') ORDER BY e."date" DESC,e."createdAt" DESC LIMIT 501`;
    return res.json({ data: data.slice(0, 500), truncated: data.length > 500 });
  }),
);
router.post(
  "/entries",
  safe(async (req, res) => {
    let input: any;
    try {
      const b = req.body;
      if (
        !uuid(b.id) ||
        (b.status !== undefined && !["DRAFT", "RECORDED"].includes(b.status)) ||
        !["INCOME", "EXPENSE", "ADVANCE"].includes(b.kind) ||
        !["CASH", "BANK"].includes(b.method) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(b.date) ||
        new Date(b.date).toISOString().slice(0, 10) !== b.date
      )
        throw Error("Loại phiếu, ngày hoặc mã phiếu không hợp lệ.");
      input = {
        id: b.id,
        status: b.status || "DRAFT",
        kind: b.kind,
        method: b.method,
        date: b.date,
        title: text(b.title, 200),
        party: text(b.party, 200),
        category: text(b.category, 100),
        workplace: text(b.workplace || "", 200, false),
        note: text(b.note || "", 2000, false),
        amount: accountingAmount(b.amount),
      };
    } catch (error) {
      return res.status(400).json({
        error: error instanceof Error ? error.message : "Dữ liệu không hợp lệ.",
      });
    }
    const a = input,
      user = req.authUser!;
    const inserted =
      await prisma.$executeRaw`INSERT INTO "AccountingEntry" ("id","organizationId","createdBy","kind","title","party","category","workplace","amount","method","date","note","status") VALUES (${a.id},${user.organizationId},${user.id},${a.kind},${a.title},${a.party},${a.category},${a.workplace},${a.amount},${a.method},${a.date}::date,${a.note},${a.status}) ON CONFLICT ("id") DO NOTHING`;
    if (!inserted)
      return res
        .status(409)
        .json({ error: "Mã phiếu đã tồn tại. Tải lại danh sách để kiểm tra." });
    logAuditEvent({
      req,
      action: "ACCOUNTING_CREATE",
      resourceType: "AccountingEntry",
      resourceId: a.id,
    });
    return res.status(201).json({ id: a.id });
  }),
);
router.post(
  "/entries/:id/status",
  safe(async (req, res) => {
    const { status } = req.body,
      org = req.authUser!.organizationId;
    if (!uuid(req.params.id) || !["RECORDED", "CANCELLED"].includes(status))
      return res.status(400).json({ error: "Trạng thái không hợp lệ." });
    // A confirmed payment cannot be silently edited/cancelled.
    const count =
      await prisma.$executeRaw`UPDATE "AccountingEntry" SET "status"=${status},"updatedAt"=NOW() WHERE "id"=${req.params.id} AND "organizationId"=${org} AND "status"='DRAFT'`;
    if (!count)
      return res.status(409).json({
        error: "Phiếu đã xử lý hoặc không còn khả dụng. Tải lại danh sách.",
      });
    logAuditEvent({
      req,
      action: "ACCOUNTING_" + status,
      resourceType: "AccountingEntry",
      resourceId: req.params.id,
    });
    return res.json({ success: true });
  }),
);
router.post(
  "/entries/:id/settlements",
  safe(async (req, res) => {
    let amount: bigint, note: string;
    try {
      amount = accountingAmount(req.body.amount);
      note = text(req.body.note, 500);
      if (!uuid(req.body.id) || !uuid(req.params.id))
        throw Error("Mã không hợp lệ.");
    } catch {
      return res
        .status(400)
        .json({ error: "Nhập số tiền hoàn ứng và nội dung hợp lệ." });
    }
    const user = req.authUser!;
    const result = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        any[]
      >`SELECT "amount" FROM "AccountingEntry" WHERE "id"=${req.params.id} AND "organizationId"=${user.organizationId} AND "kind"='ADVANCE' AND "status"='RECORDED' FOR UPDATE`;
      if (!rows.length) return false;
      const previous = await tx.$queryRaw<
        any[]
      >`SELECT COALESCE(SUM("amount"),0)::text AS total FROM "AccountingSettlement" WHERE "entryId"=${req.params.id} AND "organizationId"=${user.organizationId}`;
      if (BigInt(previous[0].total) + amount > BigInt(rows[0].amount))
        return false;
      return (
        (await tx.$executeRaw`INSERT INTO "AccountingSettlement" ("id","entryId","organizationId","createdBy","amount","note") VALUES (${req.body.id},${req.params.id},${user.organizationId},${user.id},${amount},${note}) ON CONFLICT ("id") DO NOTHING`) ===
        1
      );
    });
    if (!result)
      return res.status(409).json({
        error:
          "Khoản ứng đã thay đổi, mã hoàn bị trùng hoặc số hoàn vượt số còn lại. Tải lại để kiểm tra.",
      });
    logAuditEvent({
      req,
      action: "ACCOUNTING_RETURN",
      resourceType: "AccountingEntry",
      resourceId: req.params.id,
    });
    return res.json({ success: true });
  }),
);
router.get(
  "/entries/:id/documents",
  safe(async (req, res) => {
    const org = req.authUser!.organizationId;
    const data = await prisma.$queryRaw<
      any[]
    >`SELECT "id","name","mime","createdAt" FROM "AccountingDocument" WHERE "entryId"=${req.params.id} AND "organizationId"=${org} ORDER BY "createdAt"`;
    return res.json({ data });
  }),
);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});
router.post(
  "/entries/:id/documents",
  (req, res, next) =>
    upload.single("file")(req, res, (error) =>
      error
        ? res
            .status(400)
            .json({ error: "Chỉ tải một ảnh JPG/PNG hoặc PDF, tối đa 2 MB." })
        : next(),
    ),
  safe(async (req, res) => {
    const file = req.file,
      org = req.authUser!.organizationId;
    if (!file || !uuid(req.params.id))
      return res.status(400).json({ error: "Chọn chứng từ hợp lệ." });
    const b = file.buffer,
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
    if (!mime)
      return res
        .status(400)
        .json({ error: "Chứng từ phải là ảnh JPG/PNG hoặc PDF." });
    const id = randomUUID();
    const result = await prisma.$transaction(async (tx) => {
      const entries = await tx.$queryRaw<
        any[]
      >`SELECT "id" FROM "AccountingEntry" WHERE "id"=${req.params.id} AND "organizationId"=${org} AND "status"!='CANCELLED' FOR UPDATE`;
      if (!entries.length) return false;
      const count = await tx.$queryRaw<
        any[]
      >`SELECT COUNT(*)::int AS count FROM "AccountingDocument" WHERE "entryId"=${req.params.id} AND "organizationId"=${org}`;
      if (count[0].count >= 5) return false;
      await tx.$executeRaw`INSERT INTO "AccountingDocument" ("id","entryId","organizationId","name","mime","content") VALUES (${id},${req.params.id},${org},${file.originalname.replace(/[\r\n\x00-\x1f]/g, "").slice(0, 150)},${mime},${b})`;
      return true;
    });
    if (!result)
      return res
        .status(409)
        .json({ error: "Phiếu không khả dụng hoặc đã đủ 5 chứng từ." });
    logAuditEvent({
      req,
      action: "ACCOUNTING_DOCUMENT_ADD",
      resourceType: "AccountingEntry",
      resourceId: req.params.id,
    });
    return res.status(201).json({ id });
  }),
);
router.get(
  "/documents/:id",
  safe(async (req, res) => {
    const org = req.authUser!.organizationId;
    const rows = await prisma.$queryRaw<
      any[]
    >`SELECT "content","mime" FROM "AccountingDocument" WHERE "id"=${req.params.id} AND "organizationId"=${org}`;
    if (!rows.length)
      return res.status(404).json({ error: "Không tìm thấy chứng từ." });
    logAuditEvent({
      req,
      action: "ACCOUNTING_DOCUMENT_VIEW",
      resourceType: "AccountingDocument",
      resourceId: req.params.id,
    });
    res.setHeader("Content-Type", rows[0].mime);
    res.setHeader("Content-Disposition", 'attachment; filename="chung-tu"');
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(rows[0].content);
  }),
);
export default router;
