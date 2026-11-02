import { Response } from 'express';
import { AuthorizedRequest } from '../middleware/authorization';
import { FundService, FundServiceError } from '../services/FundService';
import { logAuditEvent } from '../utils/auditLogger';
import {
  createFundTransactionSchema,
  voidFundTransactionSchema,
  fundTransactionQuerySchema,
  createFundCategorySchema,
  updateFundCategorySchema
} from '../utils/validation';
import { setPayrollNoCacheHeaders } from './payroll';

const fundService = new FundService();

const handleFundError = (res: Response, error: any, context: string, fallbackMessage: string) => {
  if (error instanceof FundServiceError) {
    return res.status(error.status).json({ error: error.message, ...(error.code ? { code: error.code } : {}) });
  }
  console.error(`[fund] Error ${context}:`, error);
  return res.status(500).json({ error: fallbackMessage });
};

/**
 * GET /api/v1/admin/fund/transactions
 * Danh sách biến động thu chi + số dư, số khoản lệch trong khoảng ngày
 */
export const getFundTransactions = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const parsed = fundTransactionQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const { from, to, type, categoryId, includeVoided } = parsed.data;

    const result = await fundService.listTransactions(req.authUser!.organizationId, {
      from,
      to,
      type,
      categoryId,
      includeVoided: includeVoided === undefined ? undefined : includeVoided === 'true'
    });
    return res.json({ data: result });
  } catch (error: any) {
    return handleFundError(res, error, 'getFundTransactions', 'Lỗi máy chủ khi lấy sổ quỹ');
  }
};

/**
 * POST /api/v1/admin/fund/transactions (multipart: proof + các trường)
 * Ghi 1 khoản THU/CHI kèm ảnh chứng từ
 */
export const createFundTransaction = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const parsed = createFundTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const authUser = req.authUser!;
    const file = req.file;

    const transaction = await fundService.createTransaction(
      authUser.organizationId,
      authUser.id,
      {
        ...parsed.data,
        amount: parsed.data.amount as number,
        bankBalanceAfter: parsed.data.bankBalanceAfter as number | null | undefined,
        recipientUserId: (parsed.data.recipientUserId as string | null | undefined) ?? null,
        recipientName: (parsed.data.recipientName as string | null | undefined) ?? null
      },
      file
    );

    logAuditEvent({
      req,
      action: 'FUND_TRANSACTION_CREATE',
      resourceType: 'FundTransaction',
      resourceId: transaction.id,
      metadata: {
        type: transaction.type,
        category: transaction.categoryLabel,
        amount: transaction.amount,
        recipientName: transaction.recipientName,
        bankBalanceAfter: transaction.bankBalanceAfter,
        isMatched: transaction.isMatched
      }
    });

    return res.status(201).json({ data: transaction, message: 'Đã ghi sổ quỹ' });
  } catch (error: any) {
    return handleFundError(res, error, 'createFundTransaction', 'Lỗi máy chủ khi ghi sổ quỹ');
  }
};

/**
 * POST /api/v1/admin/fund/transactions/:id/void
 * Hủy 1 khoản đã ghi (không xóa, bắt buộc lý do)
 */
export const voidFundTransaction = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const parsed = voidFundTransactionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const authUser = req.authUser!;
    const { id } = req.params;

    const transaction = await fundService.voidTransaction(authUser.organizationId, id, authUser.id, parsed.data.reason);

    logAuditEvent({
      req,
      action: 'FUND_TRANSACTION_VOID',
      resourceType: 'FundTransaction',
      resourceId: id,
      metadata: {
        type: transaction.type,
        category: transaction.categoryLabel,
        amount: transaction.amount,
        reason: parsed.data.reason
      }
    });

    return res.json({ data: transaction, message: 'Đã hủy giao dịch' });
  } catch (error: any) {
    return handleFundError(res, error, 'voidFundTransaction', 'Lỗi máy chủ khi hủy giao dịch');
  }
};

/**
 * GET /api/v1/admin/fund/transactions/:id/proof-url
 * Lấy signed URL xem ảnh chứng từ
 */
export const getFundProofUrl = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const { id } = req.params;
    const result = await fundService.getProofUrl(req.authUser!.organizationId, id);
    return res.json({ data: result });
  } catch (error: any) {
    return handleFundError(res, error, 'getFundProofUrl', 'Không thể lấy ảnh chứng từ');
  }
};

/**
 * GET /api/v1/admin/fund/recipients
 * Danh sách nhân viên đang hoạt động để chọn người nhận tiền
 */
export const getFundRecipients = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const recipients = await fundService.getRecipients(req.authUser!.organizationId);
    return res.json({ data: recipients });
  } catch (error: any) {
    return handleFundError(res, error, 'getFundRecipients', 'Lỗi máy chủ khi lấy danh sách nhân viên');
  }
};

/**
 * GET /api/v1/admin/fund/categories?includeInactive=true
 * Danh sách hạng mục thu/chi (tự tạo hạng mục mặc định lần đầu)
 */
export const getFundCategories = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const categories = await fundService.listCategories(req.authUser!.organizationId, includeInactive);
    return res.json({ data: categories });
  } catch (error: any) {
    return handleFundError(res, error, 'getFundCategories', 'Lỗi máy chủ khi lấy hạng mục');
  }
};

/**
 * POST /api/v1/admin/fund/categories (SUPER_ADMIN)
 * Thêm hạng mục mới
 */
export const createFundCategory = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const parsed = createFundCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const category = await fundService.createCategory(req.authUser!.organizationId, parsed.data);

    logAuditEvent({
      req,
      action: 'FUND_CATEGORY_CREATE',
      resourceType: 'FundCategory',
      resourceId: category.id,
      metadata: { type: category.type, name: category.name }
    });

    return res.status(201).json({ data: category, message: 'Đã thêm hạng mục' });
  } catch (error: any) {
    return handleFundError(res, error, 'createFundCategory', 'Lỗi máy chủ khi thêm hạng mục');
  }
};

/**
 * PATCH /api/v1/admin/fund/categories/:id (SUPER_ADMIN)
 * Đổi tên hoặc ẩn/hiện hạng mục
 */
export const updateFundCategory = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const parsed = updateFundCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }
    const { id } = req.params;
    const category = await fundService.updateCategory(req.authUser!.organizationId, id, parsed.data);

    logAuditEvent({
      req,
      action: 'FUND_CATEGORY_UPDATE',
      resourceType: 'FundCategory',
      resourceId: id,
      metadata: parsed.data
    });

    return res.json({ data: category, message: 'Đã cập nhật hạng mục' });
  } catch (error: any) {
    return handleFundError(res, error, 'updateFundCategory', 'Lỗi máy chủ khi cập nhật hạng mục');
  }
};
