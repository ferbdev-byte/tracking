import { randomUUID } from 'crypto';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { prisma } from '../db';
import { sendPushNotification } from './notification';
import { getIO } from './SocketService';
import { getDayBoundsGMT7 } from '../utils/timezone';
import { uploadFundProofBuffer, deleteFundProofObject, getFundProofSignedUrl } from '../utils/storage';

export type FundTransactionTypeValue = 'IN' | 'OUT';

// Hạng mục mặc định tạo cho mỗi tổ chức ở lần đầu mở sổ quỹ
export const DEFAULT_FUND_CATEGORIES: Array<{ type: FundTransactionTypeValue; name: string; code: string; sortOrder: number }> = [
  { type: 'IN', name: 'Nạp quỹ', code: 'TOP_UP', sortOrder: 0 },
  { type: 'IN', name: 'Số dư đầu kỳ', code: 'OPENING_BALANCE', sortOrder: 1 },
  { type: 'IN', name: 'Thu khác', code: 'OTHER', sortOrder: 99 },
  { type: 'OUT', name: 'Chi vận hành', code: 'OPERATIONS', sortOrder: 0 },
  { type: 'OUT', name: 'Chi lương', code: 'SALARY', sortOrder: 1 },
  { type: 'OUT', name: 'Chi ứng', code: 'ADVANCE', sortOrder: 2 },
  { type: 'OUT', name: 'Chi khác', code: 'OTHER', sortOrder: 99 }
];

const ALLOWED_PROOF_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_PROOF_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export interface CreateFundTransactionInput {
  type: FundTransactionTypeValue;
  categoryId: string;
  amount: number;
  transactionDate: string;
  description: string;
  recipientUserId?: string | null;
  recipientName?: string | null;
  bankBalanceAfter?: number | null;
}

export interface FundProofFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface FundListFilter {
  from?: string; // YYYY-MM-DD (GMT+7)
  to?: string;   // YYYY-MM-DD (GMT+7)
  type?: FundTransactionTypeValue;
  categoryId?: string;
  includeVoided?: boolean;
}

export interface LedgerRowInput {
  id: string;
  type: FundTransactionTypeValue;
  amount: bigint | number;
  transactionDate: Date;
  createdAt: Date;
  bankBalanceAfter: bigint | number | null;
  voidedAt: Date | null;
}

export interface LedgerRowResult {
  id: string;
  balanceAfter: number;
  isMatched: boolean | null; // null: không nhập số dư ngân hàng hoặc dòng đã hủy
  mismatchAmount: number;    // bankBalanceAfter - balanceAfter
}

export class FundServiceError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'FundServiceError';
    this.status = status;
    this.code = code;
  }
}

const userSummarySelect = { id: true, fullName: true, username: true, employeeCode: true };
const categorySummarySelect = { id: true, name: true, code: true, type: true };

export class FundService {
  private db: PrismaClient;

  constructor(dbClient?: PrismaClient) {
    this.db = dbClient || prisma;
  }

  /**
   * Tính số dư lũy kế theo thứ tự (transactionDate, createdAt, id).
   * Dòng đã hủy không làm thay đổi số dư và không tham gia đối chiếu khớp.
   */
  public static computeLedger(rows: LedgerRowInput[]): Map<string, LedgerRowResult> {
    const sorted = [...rows].sort(FundService.compareLedgerOrder);

    const result = new Map<string, LedgerRowResult>();
    let balance = 0;
    for (const row of sorted) {
      if (!row.voidedAt) {
        const amount = Number(row.amount);
        balance += row.type === 'IN' ? amount : -amount;
      }

      const hasBankBalance = row.bankBalanceAfter !== null && row.bankBalanceAfter !== undefined;
      const bankBalance = hasBankBalance ? Number(row.bankBalanceAfter) : null;
      const isMatched = row.voidedAt || bankBalance === null ? null : bankBalance === balance;

      result.set(row.id, {
        id: row.id,
        balanceAfter: balance,
        isMatched,
        mismatchAmount: isMatched === false && bankBalance !== null ? bankBalance - balance : 0
      });
    }
    return result;
  }

  private static serialize(tx: any, ledger?: LedgerRowResult) {
    return {
      id: tx.id,
      type: tx.type as FundTransactionTypeValue,
      categoryId: tx.categoryId,
      category: tx.category || null,
      categoryLabel: tx.category?.name || '',
      amount: Number(tx.amount),
      transactionDate: tx.transactionDate,
      description: tx.description,
      recipientUserId: tx.recipientUserId,
      recipientName: tx.recipientName,
      recipient: tx.recipient || null,
      bankBalanceAfter: tx.bankBalanceAfter !== null && tx.bankBalanceAfter !== undefined ? Number(tx.bankBalanceAfter) : null,
      balanceAfter: ledger ? ledger.balanceAfter : null,
      isMatched: ledger ? ledger.isMatched : null,
      mismatchAmount: ledger ? ledger.mismatchAmount : 0,
      hasProof: Boolean(tx.proofObjectKey),
      creator: tx.creator || null,
      createdAt: tx.createdAt,
      voidedAt: tx.voidedAt,
      voidReason: tx.voidReason,
      voider: tx.voider || null
    };
  }

  private async loadLedger(organizationId: string) {
    const rows = await this.db.fundTransaction.findMany({
      where: { organizationId },
      select: {
        id: true,
        type: true,
        categoryId: true,
        amount: true,
        transactionDate: true,
        createdAt: true,
        bankBalanceAfter: true,
        voidedAt: true
      }
    });
    return { rows, ledger: FundService.computeLedger(rows as LedgerRowInput[]) };
  }

  /** Thứ tự sổ quỹ: transactionDate, createdAt, id (giống computeLedger) */
  private static compareLedgerOrder(
    a: { id: string; transactionDate: Date; createdAt: Date },
    b: { id: string; transactionDate: Date; createdAt: Date }
  ): number {
    const byDate = a.transactionDate.getTime() - b.transactionDate.getTime();
    if (byDate !== 0) return byDate;
    const byCreated = a.createdAt.getTime() - b.createdAt.getTime();
    if (byCreated !== 0) return byCreated;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  // ==========================================
  // HẠNG MỤC
  // ==========================================

  /**
   * Tạo hạng mục mặc định nếu tổ chức chưa có hạng mục nào (idempotent).
   */
  public async ensureDefaultCategories(organizationId: string) {
    const count = await this.db.fundCategory.count({ where: { organizationId } });
    if (count > 0) return;
    await this.db.fundCategory.createMany({
      data: DEFAULT_FUND_CATEGORIES.map((c) => ({ ...c, organizationId })),
      skipDuplicates: true
    });
  }

  public async listCategories(organizationId: string, includeInactive = false) {
    await this.ensureDefaultCategories(organizationId);
    return this.db.fundCategory.findMany({
      where: { organizationId, ...(includeInactive ? {} : { isActive: true }) },
      select: { ...categorySummarySelect, isActive: true, sortOrder: true },
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }]
    });
  }

  public async createCategory(organizationId: string, input: { type: FundTransactionTypeValue; name: string }) {
    const name = input.name.trim();
    const existing = await this.db.fundCategory.findFirst({
      where: { organizationId, type: input.type, name: { equals: name, mode: 'insensitive' } },
      select: { id: true }
    });
    if (existing) {
      throw new FundServiceError(409, 'Hạng mục này đã tồn tại', 'FUND_CATEGORY_EXISTS');
    }
    try {
      return await this.db.fundCategory.create({
        data: { organizationId, type: input.type, name, sortOrder: 50 },
        select: { ...categorySummarySelect, isActive: true, sortOrder: true }
      });
    } catch (err: any) {
      // 2 người thêm cùng tên đồng thời: unique index chặn, trả 409 thay vì 500
      if (err?.code === 'P2002') {
        throw new FundServiceError(409, 'Hạng mục này đã tồn tại', 'FUND_CATEGORY_EXISTS');
      }
      throw err;
    }
  }

  public async updateCategory(organizationId: string, categoryId: string, input: { name?: string; isActive?: boolean }) {
    const category = await this.db.fundCategory.findFirst({
      where: { id: categoryId, organizationId },
      select: { id: true, type: true }
    });
    if (!category) {
      throw new FundServiceError(404, 'Không tìm thấy hạng mục');
    }
    if (input.name !== undefined) {
      const name = input.name.trim();
      const duplicate = await this.db.fundCategory.findFirst({
        where: { organizationId, type: category.type, name: { equals: name, mode: 'insensitive' }, NOT: { id: categoryId } },
        select: { id: true }
      });
      if (duplicate) {
        throw new FundServiceError(409, 'Hạng mục này đã tồn tại', 'FUND_CATEGORY_EXISTS');
      }
    }
    return this.db.fundCategory.update({
      where: { id: categoryId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {})
      },
      select: { ...categorySummarySelect, isActive: true, sortOrder: true }
    });
  }

  // ==========================================
  // SỔ QUỸ
  // ==========================================

  /**
   * Danh sách biến động trong khoảng ngày + tổng hợp số dư/khớp.
   */
  public async listTransactions(organizationId: string, filter: FundListFilter = {}) {
    let fromDate: Date | undefined;
    let toDate: Date | undefined;
    if (filter.from) {
      fromDate = getDayBoundsGMT7(filter.from).start;
      if (isNaN(fromDate.getTime())) throw new FundServiceError(400, 'Ngày bắt đầu không hợp lệ');
    }
    if (filter.to) {
      toDate = getDayBoundsGMT7(filter.to).end;
      if (isNaN(toDate.getTime())) throw new FundServiceError(400, 'Ngày kết thúc không hợp lệ');
    }
    if (fromDate && toDate && fromDate > toDate) {
      throw new FundServiceError(400, 'Ngày bắt đầu phải trước ngày kết thúc');
    }

    const [{ rows, ledger }, categories] = await Promise.all([
      this.loadLedger(organizationId),
      this.db.fundCategory.findMany({ where: { organizationId }, select: { id: true, name: true } })
    ]);
    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    const ordered = [...rows].sort(FundService.compareLedgerOrder);

    // Số liệu tổng hợp tính trên toàn bộ sổ (bỏ dòng đã hủy), KHÔNG phụ thuộc bộ lọc loại/hạng mục
    let openingBalance = 0;
    let closingBalance = 0;
    let currentBalance = 0;
    let mismatchCount = 0;
    let rangeMismatchCount = 0;
    let totalIn = 0;
    let totalOut = 0;
    // Dòng mới nhất có nhập số dư ngân hàng: so với số dư hệ thống TẠI dòng đó
    let lastBankBalance: number | null = null;
    let lastBankBalanceAt: Date | null = null;
    let lastBankSystemBalance: number | null = null;
    let lastBankDiff: number | null = null;
    const totalsMap = new Map<string, { categoryId: string; name: string; type: FundTransactionTypeValue; total: number }>();

    for (const row of ordered) {
      if (row.voidedAt) continue;
      const amount = Number(row.amount);
      const signed = row.type === 'IN' ? amount : -amount;
      const entry = ledger.get(row.id);
      const inRange = (!fromDate || row.transactionDate >= fromDate) && (!toDate || row.transactionDate <= toDate);

      currentBalance += signed;
      if (fromDate && row.transactionDate < fromDate) openingBalance += signed;
      if (!toDate || row.transactionDate <= toDate) closingBalance += signed;
      if (entry?.isMatched === false) {
        mismatchCount++;
        if (inRange) rangeMismatchCount++;
      }
      if (row.bankBalanceAfter !== null && entry) {
        lastBankBalance = Number(row.bankBalanceAfter);
        lastBankBalanceAt = row.transactionDate;
        lastBankSystemBalance = entry.balanceAfter;
        lastBankDiff = lastBankBalance - entry.balanceAfter;
      }

      if (inRange) {
        if (row.type === 'IN') totalIn += amount;
        else totalOut += amount;
        const total = totalsMap.get(row.categoryId) || {
          categoryId: row.categoryId,
          name: categoryNames.get(row.categoryId) || '',
          type: row.type as FundTransactionTypeValue,
          total: 0
        };
        total.total += amount;
        totalsMap.set(row.categoryId, total);
      }
    }

    const items = await this.db.fundTransaction.findMany({
      where: {
        organizationId,
        ...(fromDate || toDate
          ? { transactionDate: { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) } }
          : {}),
        ...(filter.type ? { type: filter.type } : {}),
        ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
        ...(filter.includeVoided === false ? { voidedAt: null } : {})
      },
      include: {
        category: { select: categorySummarySelect },
        creator: { select: userSummarySelect },
        voider: { select: userSummarySelect },
        recipient: { select: userSummarySelect }
      },
      orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }]
    });

    return {
      items: items.map((tx) => FundService.serialize(tx, ledger.get(tx.id))),
      summary: {
        from: filter.from || null,
        to: filter.to || null,
        currentBalance,
        openingBalance,
        closingBalance,
        lastBankBalance,
        lastBankBalanceAt,
        lastBankSystemBalance,
        lastBankDiff,
        totalIn,
        totalOut,
        totalsByCategory: [...totalsMap.values()].sort((a, b) => b.total - a.total),
        mismatchCount,
        rangeMismatchCount
      }
    };
  }

  public async createTransaction(
    organizationId: string,
    actorId: string,
    input: CreateFundTransactionInput,
    file: FundProofFile | undefined
  ) {
    if (!file) {
      throw new FundServiceError(400, 'Vui lòng đính kèm ảnh chứng từ');
    }
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_PROOF_MIME_TYPES.includes(file.mimetype) || !ALLOWED_PROOF_EXTENSIONS.includes(ext)) {
      throw new FundServiceError(400, 'Ảnh chứng từ chỉ chấp nhận JPG, PNG hoặc WEBP');
    }

    const category = await this.db.fundCategory.findFirst({
      where: { id: input.categoryId, organizationId },
      select: { id: true, type: true, isActive: true }
    });
    if (!category) {
      throw new FundServiceError(400, 'Hạng mục không tồn tại');
    }
    if (!category.isActive) {
      throw new FundServiceError(400, 'Hạng mục đã bị ẩn, vui lòng chọn hạng mục khác');
    }
    if (category.type !== input.type) {
      throw new FundServiceError(400, input.type === 'IN' ? 'Hạng mục không dùng cho khoản THU' : 'Hạng mục không dùng cho khoản CHI');
    }

    let recipientName = input.recipientName?.trim() || null;
    if (input.recipientUserId) {
      const recipient = await this.db.user.findFirst({
        where: { id: input.recipientUserId, organizationId },
        select: { id: true, fullName: true, username: true }
      });
      if (!recipient) {
        throw new FundServiceError(400, 'Người nhận không thuộc tổ chức');
      }
      recipientName = recipientName || recipient.fullName || recipient.username;
    }

    const transactionDate = new Date(input.transactionDate);
    const monthKey = transactionDate.toISOString().slice(0, 7);
    const objectKey = `${organizationId}/${monthKey}/${randomUUID()}${ext}`;

    await uploadFundProofBuffer(file.buffer, objectKey, file.mimetype);

    let created;
    try {
      created = await this.db.fundTransaction.create({
        data: {
          organizationId,
          type: input.type,
          categoryId: category.id,
          amount: BigInt(input.amount),
          transactionDate,
          description: input.description.trim(),
          recipientUserId: input.recipientUserId || null,
          recipientName,
          bankBalanceAfter:
            input.bankBalanceAfter !== null && input.bankBalanceAfter !== undefined
              ? BigInt(input.bankBalanceAfter)
              : null,
          proofObjectKey: objectKey,
          proofMimeType: file.mimetype,
          createdById: actorId
        },
        include: {
          category: { select: categorySummarySelect },
          creator: { select: userSummarySelect },
          recipient: { select: userSummarySelect }
        }
      });
    } catch (err) {
      // Không để lại file mồ côi khi ghi DB thất bại
      deleteFundProofObject(objectKey).catch((cleanupErr) => {
        console.error('[fund] Không thể xóa ảnh chứng từ mồ côi:', cleanupErr);
      });
      throw err;
    }

    // Khoản đã lưu: lỗi khi tính lại số dư không được biến thành 500 (client sẽ ghi trùng khi thử lại)
    let result;
    try {
      const { ledger } = await this.loadLedger(organizationId);
      result = FundService.serialize(created, ledger.get(created.id));
    } catch (ledgerErr) {
      console.error('[fund] Không thể tính số dư sau khi ghi sổ:', ledgerErr);
      result = FundService.serialize(created);
    }

    this.notifyNewTransaction(organizationId, actorId, result);

    return result;
  }

  public async voidTransaction(organizationId: string, transactionId: string, actorId: string, reason: string) {
    const existing = await this.db.fundTransaction.findFirst({
      where: { id: transactionId, organizationId },
      select: { id: true, voidedAt: true }
    });
    if (!existing) {
      throw new FundServiceError(404, 'Không tìm thấy giao dịch');
    }
    if (existing.voidedAt) {
      throw new FundServiceError(409, 'Giao dịch đã được hủy trước đó', 'FUND_ALREADY_VOIDED');
    }

    // updateMany có điều kiện voidedAt = null để chống 2 người hủy cùng lúc
    const updated = await this.db.fundTransaction.updateMany({
      where: { id: transactionId, organizationId, voidedAt: null },
      data: { voidedAt: new Date(), voidedById: actorId, voidReason: reason.trim() }
    });
    if (updated.count === 0) {
      throw new FundServiceError(409, 'Giao dịch đã được hủy trước đó', 'FUND_ALREADY_VOIDED');
    }

    const tx = await this.db.fundTransaction.findFirstOrThrow({
      where: { id: transactionId, organizationId },
      include: {
        category: { select: categorySummarySelect },
        creator: { select: userSummarySelect },
        voider: { select: userSummarySelect },
        recipient: { select: userSummarySelect }
      }
    });
    const { ledger } = await this.loadLedger(organizationId);
    const result = FundService.serialize(tx, ledger.get(tx.id));

    this.emitToFundViewers(organizationId, { action: 'VOIDED', transaction: result });

    return result;
  }

  public async getProofUrl(organizationId: string, transactionId: string) {
    const tx = await this.db.fundTransaction.findFirst({
      where: { id: transactionId, organizationId },
      select: { proofObjectKey: true, proofMimeType: true }
    });
    if (!tx) {
      throw new FundServiceError(404, 'Không tìm thấy giao dịch');
    }
    const url = await getFundProofSignedUrl(tx.proofObjectKey, 600);
    return { url, mimeType: tx.proofMimeType, expiresIn: 600 };
  }

  public async getRecipients(organizationId: string) {
    return this.db.user.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, fullName: true, username: true, employeeCode: true },
      orderBy: [{ fullName: 'asc' }, { username: 'asc' }]
    });
  }

  // ==========================================
  // THÔNG BÁO
  // ==========================================

  private async getFundViewerIds(organizationId: string) {
    return this.db.user.findMany({
      where: {
        organizationId,
        isActive: true,
        OR: [{ role: 'SUPER_ADMIN' }, { rbacRole: { name: 'ACCOUNTANT' } }]
      },
      select: { id: true, role: true }
    });
  }

  private emitToFundViewers(organizationId: string, payload: any) {
    (async () => {
      const viewers = await this.getFundViewerIds(organizationId);
      if (viewers.length === 0) return;
      const rooms = viewers.map((v) => `org:${organizationId}:user:${v.id}`);
      getIO().to(rooms).emit('fund_transaction', payload);
    })().catch((err) => {
      // Socket chưa khởi tạo (test/script) hoặc lỗi DB: không ảnh hưởng nghiệp vụ
      console.warn('[fund] Không thể phát sự kiện realtime:', err?.message || err);
    });
  }

  /**
   * Thông báo ngay cho Super Admin (push + lưu Notification) và realtime cho người xem sổ quỹ.
   * Chạy nền, lỗi thông báo không ảnh hưởng kết quả ghi sổ.
   */
  private notifyNewTransaction(organizationId: string, actorId: string, tx: ReturnType<typeof FundService.serialize>) {
    this.emitToFundViewers(organizationId, { action: 'CREATED', transaction: tx });

    (async () => {
      const viewers = await this.getFundViewerIds(organizationId);
      const superAdmins = viewers.filter((v) => v.role === 'SUPER_ADMIN' && v.id !== actorId);
      if (superAdmins.length === 0) return;

      const sign = tx.type === 'IN' ? '+' : '−';
      const title = `Biến động số dư: ${sign}${formatVndPlain(tx.amount)}đ`;
      const parts = [tx.categoryLabel, tx.recipientName, tx.description].filter(Boolean);
      let body = `${parts.join(' · ')}. Số dư còn ${formatVndPlain(tx.balanceAfter ?? 0)}đ`;
      if (tx.isMatched === false) {
        body += ` (LỆCH ngân hàng ${formatVndPlain(tx.mismatchAmount)}đ)`;
      }

      for (const admin of superAdmins) {
        try {
          await sendPushNotification(admin.id, title, body, {
            type: 'FUND_TRANSACTION',
            transactionId: tx.id
          });
        } catch (pushErr) {
          console.error(`[fund] Không thể gửi thông báo tới user ${admin.id}:`, pushErr);
        }
      }
    })().catch((err) => {
      console.error('[fund] Lỗi trong tiến trình gửi thông báo thu chi:', err);
    });
  }
}

function formatVndPlain(amount: number): string {
  return Math.round(amount).toLocaleString('vi-VN').replace(/,/g, '.');
}
