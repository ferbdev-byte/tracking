import { Response } from 'express';
import { AuthorizedRequest } from '../middleware/authorization';
import { PayrollService } from '../services/PayrollService';
import { logAuditEvent } from '../utils/auditLogger';
import { prisma } from '../db';

const payrollService = new PayrollService();

async function recordPayrollActivity(user: { id: string; organizationId: string }, kind: string, periodId: string, title: string, body: string) {
  // Operator notices are best effort; employee publication notifications remain transactional in PayrollService.
  try {
    await prisma.notification.create({ data: { userId: user.id, organizationId: user.organizationId, type: `WEB_PAYROLL_${kind}:${periodId}`, title, body } });
  } catch { console.error('[payroll] Could not record operator notification'); }
}


/**
 * Gắn header cấm tuyệt đối bộ nhớ đệm (Cache-Control: no-store)
 * Đảm bảo dữ liệu lương nhạy cảm không bị lưu trên browser, proxy hoặc shared cache
 */
export const setPayrollNoCacheHeaders = (res: Response) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
};

// ==========================================
// CÁC HANDLER CHO ADMIN (SUPER_ADMIN ONLY)
// ==========================================

/**
 * GET /api/v1/admin/payroll/periods
 * Lấy danh sách kỳ lương trong tổ chức
 */
export const getAdminPeriods = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const year = req.query.year ? parseInt(req.query.year as string, 10) : undefined;
    const status = req.query.status as any;

    const periods = await payrollService.getPeriods(authUser.organizationId, { year, status });
    return res.json({ data: periods });
  } catch (error: any) {
    console.error('[payroll] Error getAdminPeriods:', error);
    return res.status(500).json({ error: error.message || 'Lỗi máy chủ khi lấy danh sách kỳ lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods
 * Tạo mới 1 kỳ lương (DRAFT)
 */
export const createAdminPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { month, year, name, note } = req.body;

    const period = await payrollService.createPeriod(authUser.organizationId, authUser.id, {
      month: parseInt(month, 10),
      year: parseInt(year, 10),
      name,
      note
    });

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_CREATE',
      resourceType: 'PayrollPeriod',
      resourceId: period.id,
      metadata: {
        periodId: period.id,
        month: period.month,
        year: period.year,
        name: period.name
      }
    });

    return res.status(201).json({ data: period, message: 'Tạo kỳ lương thành công' });
  } catch (error: any) {
    console.error('[payroll] Error createAdminPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể tạo kỳ lương' });
  }
};

/**
 * GET /api/v1/admin/payroll/periods/:id
 * Xem chi tiết kỳ lương & danh sách phiếu lương trong kỳ
 */
export const getAdminPeriodDetail = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const period = await payrollService.getPeriodById(authUser.organizationId, id);
    if (!period) {
      return res.status(404).json({ error: 'Không tìm thấy kỳ lương' });
    }

    return res.json({ data: period });
  } catch (error: any) {
    console.error('[payroll] Error getAdminPeriodDetail:', error);
    return res.status(500).json({ error: error.message || 'Lỗi máy chủ khi lấy chi tiết kỳ lương' });
  }
};

/**
 * PUT /api/v1/admin/payroll/periods/:id
 * Sửa thông tin kỳ lương (chỉ khi DRAFT)
 */
export const updateAdminPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { name, note } = req.body;

    const period = await payrollService.updatePeriod(authUser.organizationId, id, { name, note });

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_UPDATE',
      resourceType: 'PayrollPeriod',
      resourceId: period.id,
      metadata: { periodId: period.id, name: period.name }
    });

    return res.json({ data: period, message: 'Cập nhật kỳ lương thành công' });
  } catch (error: any) {
    console.error('[payroll] Error updateAdminPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể cập nhật kỳ lương' });
  }
};

/**
 * DELETE /api/v1/admin/payroll/periods/:id
 * Xóa kỳ lương (chỉ khi DRAFT)
 */
export const deleteAdminPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const result = await payrollService.deletePeriod(authUser.organizationId, id);

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_DELETE',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: { deletedPeriodId: id }
    });

    return res.json({ message: 'Xóa kỳ lương thành công', data: result });
  } catch (error: any) {
    console.error('[payroll] Error deleteAdminPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể xóa kỳ lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/slips
 * Thêm hoặc cập nhật phiếu lương cho một nhân viên trong kỳ (DRAFT)
 */
export const upsertAdminSlip = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id: periodId } = req.params;
    const { userId, standardWorkDays, actualWorkDays, overtimeHours, remainingAdvance, note, items } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'Mã người dùng (userId) không được để trống' });
    }

    const slip = await payrollService.upsertSlip(authUser.organizationId, periodId, {
      userId,
      standardWorkDays,
      actualWorkDays,
      overtimeHours,
      remainingAdvance,
      note,
      items: items || []
    });

    logAuditEvent({
      req,
      action: 'PAYROLL_SLIP_UPSERT',
      resourceType: 'PayrollSlip',
      resourceId: slip.id,
      metadata: {
        slipId: slip.id,
        periodId,
        targetUserId: userId,
        itemCount: Array.isArray(items) ? items.length : 0
      }
    });

    return res.json({ data: slip, message: 'Lưu phiếu lương nhân viên thành công' });
  } catch (error: any) {
    console.error('[payroll] Error upsertAdminSlip:', error);
    return res.status(400).json({ error: error.message || 'Không thể lưu phiếu lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/import-timesheet
 * Nhập bảng chấm công từ file Excel (DRAFT)
 * - Tự tạo kỳ DRAFT nếu chưa có
 * - Ghi đè 3 trường standardWorkDays, actualWorkDays, overtimeHours cho nhân viên khớp
 * - Không đụng các khoản tiền
 */
export const importTimesheet = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { month, year, rows } = req.body;

    const result = await payrollService.importTimesheet(authUser.organizationId, authUser.id, {
      month: parseInt(month, 10),
      year: parseInt(year, 10),
      rows: rows || []
    });

    logAuditEvent({
      req,
      action: 'PAYROLL_TIMESHEET_IMPORT',
      resourceType: 'PayrollPeriod',
      resourceId: result.periodId,
      metadata: {
        periodId: result.periodId,
        month: result.month,
        year: result.year,
        isNewPeriod: result.isNewPeriod,
        totalRows: result.totalRows,
        matchedCount: result.matchedCount,
        unmatchedCount: result.unmatchedCount
      }
    });

    await recordPayrollActivity(authUser, 'IMPORT', result.periodId, 'Đã nhập Excel chấm công', `Đã cập nhật ${result.matchedCount}/${result.totalRows} nhân viên; ${result.unmatchedCount} dòng chưa khớp. Kiểm tra kỳ trước khi phát hành.`);

    return res.json({
      data: result,
      message: `Nhập chấm công thành công: ${result.matchedCount}/${result.totalRows} nhân viên được cập nhật`
    });
  } catch (error: any) {
    console.error('[payroll] Error importTimesheet:', error);
    return res.status(400).json({ error: error.message || 'Không thể nhập bảng chấm công' });
  }
};

/**
 * GET /api/v1/admin/payroll/slips/:slipId
 * Xem chi tiết phiếu lương (kèm ghi log PAYROLL_SLIP_VIEW)
 */
export const getAdminSlipDetail = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { slipId } = req.params;

    const slip = await payrollService.getSlipById(authUser.organizationId, slipId);
    if (!slip) {
      return res.status(404).json({ error: 'Không tìm thấy phiếu lương' });
    }

    // Ghi audit log khi Admin xem chi tiết phiếu lương
    logAuditEvent({
      req,
      action: 'PAYROLL_SLIP_VIEW',
      resourceType: 'PayrollSlip',
      resourceId: slip.id,
      metadata: {
        slipId: slip.id,
        periodId: slip.periodId,
        targetUserId: slip.userId
      }
    });

    return res.json({ data: slip });
  } catch (error: any) {
    console.error('[payroll] Error getAdminSlipDetail:', error);
    return res.status(500).json({ error: error.message || 'Lỗi máy chủ khi lấy chi tiết phiếu lương' });
  }
};

/**
 * DELETE /api/v1/admin/payroll/slips/:slipId
 * Xóa 1 phiếu lương khỏi kỳ (chỉ khi DRAFT)
 */
export const deleteAdminSlip = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { slipId } = req.params;

    const result = await payrollService.deleteSlip(authUser.organizationId, slipId);

    logAuditEvent({
      req,
      action: 'PAYROLL_SLIP_DELETE',
      resourceType: 'PayrollSlip',
      resourceId: slipId,
      metadata: { deletedSlipId: slipId }
    });

    return res.json({ message: 'Xóa phiếu lương thành công', data: result });
  } catch (error: any) {
    console.error('[payroll] Error deleteAdminSlip:', error);
    return res.status(400).json({ error: error.message || 'Không thể xóa phiếu lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/publish
 * Phát hành kỳ lương (DRAFT -> PUBLISHED)
 * Chặn nếu rỗng hoặc có phiếu có netSalary < 0
 */
export const publishAdminPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const result = await payrollService.publishPeriod(authUser.organizationId, id, authUser.id);

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_PUBLISH',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: {
        periodId: id,
        publishedSlipCount: result.publishedSlipCount
      }
    });

    if (!(result as any).alreadyPublished) await recordPayrollActivity(authUser, 'TIMESHEET', id, 'Đã phát hành bảng công', `Đã phát hành cho ${result.publishedSlipCount} nhân viên. Phát hành phiếu lương là bước riêng.`);

    return res.json({
      data: result,
      message: `Đã phát hành bảng công thành công (${result.publishedSlipCount} nhân viên)`
    });
  } catch (error: any) {
    console.error('[payroll] Error publishAdminPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể phát hành bảng công' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/revoke
 * Thu hồi kỳ lương (PUBLISHED -> REVOKED)
 * Bắt buộc truyền `reason`
 */
export const revokeAdminPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
      return res.status(400).json({ error: 'Lý do thu hồi là bắt buộc (tối thiểu 3 ký tự)' });
    }

    const result = await payrollService.revokePeriod(authUser.organizationId, id, authUser.id, reason);

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_REVOKE',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: {
        periodId: id,
        reason: result.reason
      }
    });

    await recordPayrollActivity(authUser, 'REVOKE', id, 'Đã thu hồi kỳ công', 'Mở kỳ để kiểm tra trạng thái và xử lý tiếp theo.');
    return res.json({ data: result, message: 'Thu hồi kỳ lương thành công' });
  } catch (error: any) {
    console.error('[payroll] Error revokeAdminPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể thu hồi kỳ lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/reopen
 * Mở lại kỳ lương thành bản nháp (REVOKED -> DRAFT)
 */
export const reopenAdminPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { reason } = req.body;

    const result = await payrollService.reopenPeriod(authUser.organizationId, id, authUser.id, reason);

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_REOPEN',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: { periodId: id }
    });

    return res.json({ data: result, message: 'Đã mở lại kỳ lương thành bản nháp để chỉnh sửa' });
  } catch (error: any) {
    console.error('[payroll] Error reopenAdminPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể mở lại kỳ lương' });
  }
};

// ==========================================
// CÁC HANDLER CHO NHÂN VIÊN (MOBILE APP)
// ==========================================

/**
 * GET /api/v1/payroll/my-slips
 * Nhân viên xem danh sách phiếu lương của CHÍNH MÌNH (chỉ khi PUBLISHED)
 */
export const getMyPayrollSlips = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const slips = await payrollService.getMySlips(authUser.organizationId, authUser.id);

    logAuditEvent({
      req,
      action: 'PAYROLL_MY_SLIPS_VIEW',
      resourceType: 'PayrollSlip',
      resourceId: null,
      metadata: { slipCount: slips.length }
    });

    return res.json({ data: slips });
  } catch (error: any) {
    console.error('[payroll] Error getMyPayrollSlips:', error);
    return res.status(500).json({ error: 'Lỗi máy chủ khi lấy danh sách phiếu lương' });
  }
};

/**
 * GET /api/v1/payroll/my-slips/:id
 * Nhân viên xem chi tiết 1 phiếu lương của CHÍNH MÌNH (chỉ khi PUBLISHED)
 * Nếu không tìm thấy hoặc chưa PUBLISHED: trả về đúng 404 Not Found
 */
export const getMyPayrollSlipDetail = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const slip = await payrollService.getMySlipDetail(authUser.organizationId, authUser.id, id);

    if (!slip) {
      // 404 Not Found để không để lộ sự tồn tại của phiếu người khác hoặc phiếu nháp
      return res.status(404).json({ error: 'Không tìm thấy phiếu lương' });
    }

    logAuditEvent({
      req,
      action: 'PAYROLL_MY_SLIP_DETAIL_VIEW',
      resourceType: 'PayrollSlip',
      resourceId: slip.id,
      metadata: { slipId: slip.id, periodId: slip.periodId }
    });

    return res.json({ data: slip });
  } catch (error: any) {
    console.error('[payroll] Error getMyPayrollSlipDetail:', error);
    return res.status(500).json({ error: 'Lỗi máy chủ khi lấy chi tiết phiếu lương' });
  }
};

// ==========================================
// CÁC HANDLER CHO PHIẾU LƯƠNG KẾ TOÁN (SALARY SLIPS)
// ==========================================

/**
 * POST /api/v1/admin/payroll/periods/:id/publish-salary
 * Phát hành phiếu lương độc lập với phát hành bảng công (SUPER_ADMIN only)
 * Idempotent, không gửi push lặp
 */
export const publishAdminSalaryPeriod = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const ids = req.body?.slipIds;
    if (ids !== undefined && (!Array.isArray(ids) || !ids.length || ids.length > 500 || ids.some((value: unknown) => typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) || new Set(ids).size !== ids.length)) return res.status(400).json({ error: 'Danh sách phiếu không hợp lệ.' });
    const result = await payrollService.publishSalaryPeriod(authUser.organizationId, id, authUser.id, ids);

    logAuditEvent({
      req,
      action: 'PAYROLL_PERIOD_PUBLISH_SALARY',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: {
        periodId: id,
        salaryStatus: result.salaryStatus,
        publishedSlipCount: result.publishedSlipCount,
        alreadyPublished: (result as any).alreadyPublished || false
      }
    });

    if (!(result as any).alreadyPublished) await recordPayrollActivity(authUser, 'SALARY', id, 'Đã phát hành phiếu lương', `Đã phát hành cho ${result.publishedSlipCount} nhân viên. Thao tác này không chuyển tiền ngân hàng.`);

    return res.json({
      data: result,
      message: (result as any).alreadyPublished
        ? 'Phiếu lương của kỳ này đã được phát hành trước đó'
        : 'Phát hành phiếu lương thành công cho nhân viên'
    });
  } catch (error: any) {
    console.error('[payroll] Error publishAdminSalaryPeriod:', error);
    return res.status(400).json({ error: error.message || 'Không thể phát hành phiếu lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/salary-files
 * Upload 1 hoặc nhiều file phiếu lương (JPG/PNG/PDF, <=5MB) và ghép theo mã NV
 */
export const uploadAdminSalaryFiles = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);

    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 file phiếu lương để tải lên' });
    }

    const result = await payrollService.uploadSalaryFiles(authUser.organizationId, id, authUser.id, files);

    logAuditEvent({
      req,
      action: 'PAYROLL_SALARY_FILES_UPLOAD',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: {
        periodId: id,
        totalFiles: result.totalFiles,
        matchedCount: result.matchedCount,
        unmatchedCount: result.unmatchedCount
      }
    });

    return res.json({
      data: result,
      message: `Đã xử lý ${result.totalFiles} file: ghép thành công ${result.matchedCount}, chưa ghép ${result.unmatchedCount}`
    });
  } catch (error: any) {
    console.error('[payroll] Error uploadAdminSalaryFiles:', error);
    return res.status(400).json({ error: error.message || 'Không thể tải lên file phiếu lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/assign-salary-file
 * Gán thủ công một file chưa ghép cho nhân viên
 */
export const assignAdminSalaryFile = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const result = await payrollService.assignSalaryFile(authUser.organizationId, id, authUser.id, req.body);

    logAuditEvent({
      req,
      action: 'PAYROLL_SALARY_FILE_ASSIGN',
      resourceType: 'PayrollSlip',
      resourceId: result.id,
      metadata: {
        periodId: id,
        slipId: result.id,
        userId: result.userId,
        fileKey: req.body.fileKey
      }
    });

    return res.json({
      data: result,
      message: 'Gán file phiếu lương cho nhân viên thành công'
    });
  } catch (error: any) {
    console.error('[payroll] Error assignAdminSalaryFile:', error);
    return res.status(400).json({ error: error.message || 'Không thể gán file phiếu lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/slips/:slipId/salary-file
 * Thay thế file phiếu lương cho 1 slip cụ thể
 */
export const replaceAdminSalarySlipFile = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { slipId } = req.params;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ error: 'Vui lòng chọn 1 file phiếu lương mới' });
    }

    const result = await payrollService.replaceSalarySlipFile(authUser.organizationId, slipId, authUser.id, file);

    logAuditEvent({
      req,
      action: 'PAYROLL_SALARY_FILE_REPLACE',
      resourceType: 'PayrollSlip',
      resourceId: slipId,
      metadata: {
        slipId,
        filename: file.originalname,
        size: file.size
      }
    });

    return res.json({
      data: result,
      message: 'Thay file phiếu lương thành công'
    });
  } catch (error: any) {
    console.error('[payroll] Error replaceAdminSalarySlipFile:', error);
    return res.status(400).json({ error: error.message || 'Không thể thay file phiếu lương' });
  }
};

/**
 * GET /api/v1/admin/payroll/slips/:slipId/salary-file-url
 * Lấy signed URL xem trước file phiếu lương cho admin
 */
export const getAdminSalaryFileUrl = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { slipId } = req.params;

    const result = await payrollService.getSalaryFilePreviewUrl(authUser.organizationId, slipId);

    logAuditEvent({
      req,
      action: 'PAYROLL_SALARY_FILE_PREVIEW',
      resourceType: 'PayrollSlip',
      resourceId: slipId,
      metadata: { slipId }
    });

    return res.json({ data: result });
  } catch (error: any) {
    console.error('[payroll] Error getAdminSalaryFileUrl:', error);
    return res.status(400).json({ error: error.message || 'Không thể lấy URL xem trước file' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/salary-slips
 * Lưu 1 phiếu lương từ kế toán theo kỳ + mã nhân viên
 */
export const saveAdminSalarySlip = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const result = await payrollService.saveSalarySlip(authUser.organizationId, id, authUser.id, req.body);

    logAuditEvent({
      req,
      action: 'PAYROLL_SALARY_SLIP_SAVE',
      resourceType: 'PayrollSlip',
      resourceId: result.slip.id,
      metadata: {
        periodId: id,
        employeeCode: req.body.employeeCode,
        warningsCount: result.warnings.length
      }
    });

    return res.json({
      data: result.slip,
      warnings: result.warnings,
      message: 'Lưu phiếu lương thành công'
    });
  } catch (error: any) {
    console.error('[payroll] Error saveAdminSalarySlip:', error);
    return res.status(400).json({ error: error.message || 'Không thể lưu phiếu lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/periods/:id/salary-slips/batch
 * Lưu hàng loạt phiếu lương theo mảng dữ liệu kế toán
 */
export const saveAdminSalarySlipsBatch = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const slips = Array.isArray(req.body) ? req.body : req.body.slips;

    if (!Array.isArray(slips)) {
      return res.status(400).json({ error: 'Dữ liệu slips phải là mảng các phiếu lương' });
    }

    const result = await payrollService.saveSalarySlipsBatch(authUser.organizationId, id, authUser.id, slips);

    logAuditEvent({
      req,
      action: 'PAYROLL_SALARY_SLIPS_BATCH_SAVE',
      resourceType: 'PayrollPeriod',
      resourceId: id,
      metadata: {
        periodId: id,
        total: result.total,
        successCount: result.successCount,
        failedCount: result.failedCount
      }
    });

    return res.json({
      data: result,
      message: `Đã xử lý ${result.successCount}/${result.total} phiếu lương`
    });
  } catch (error: any) {
    console.error('[payroll] Error saveAdminSalarySlipsBatch:', error);
    return res.status(400).json({ error: error.message || 'Không thể lưu danh sách phiếu lương' });
  }
};

/**
 * GET /api/v1/payroll/my-salary-slips
 * Nhân viên xem danh sách PHIẾU LƯƠNG của CHÍNH MÌNH (chỉ khi salaryStatus = PUBLISHED)
 */
export const getMySalarySlips = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const slips = await payrollService.getMySalarySlips(authUser.organizationId, authUser.id);

    logAuditEvent({
      req,
      action: 'PAYROLL_MY_SALARY_SLIPS_VIEW',
      resourceType: 'PayrollSlip',
      resourceId: null,
      metadata: { slipCount: slips.length }
    });

    return res.json({ data: slips });
  } catch (error: any) {
    console.error('[payroll] Error getMySalarySlips:', error);
    return res.status(500).json({ error: 'Lỗi máy chủ khi lấy danh sách phiếu lương' });
  }
};

/**
 * GET /api/v1/payroll/my-salary-slips/:id
 * Nhân viên xem chi tiết 1 PHIẾU LƯƠNG của CHÍNH MÌNH (chỉ khi salaryStatus = PUBLISHED)
 * Nếu không tìm thấy hoặc chưa PUBLISHED: trả về đúng 404 Not Found
 */
export const getMySalarySlipDetail = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    const slip = await payrollService.getMySalarySlipDetail(authUser.organizationId, authUser.id, id);

    if (!slip) {
      return res.status(404).json({ error: 'Không tìm thấy phiếu lương' });
    }

    logAuditEvent({
      req,
      action: 'PAYROLL_MY_SALARY_SLIP_DETAIL_VIEW',
      resourceType: 'PayrollSlip',
      resourceId: slip.id,
      metadata: { slipId: slip.id, periodId: slip.periodId }
    });

    return res.json({ data: slip });
  } catch (error: any) {
    console.error('[payroll] Error getMySalarySlipDetail:', error);
    return res.status(500).json({ error: 'Lỗi máy chủ khi lấy chi tiết phiếu lương' });
  }
};

// ==========================================
// HỒ SƠ LƯƠNG NHÂN VIÊN (ACCOUNTANT / SUPER_ADMIN)
// ==========================================

/**
 * GET /api/v1/admin/payroll/salary-profiles
 * Lấy danh sách nhân viên kèm hồ sơ lương (ACCOUNTANT + SUPER_ADMIN)
 * Query: ?search=...&missingOnly=true&department=...
 */
export const getAdminSalaryProfiles = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const search = req.query.search as string | undefined;
    const missingOnly = req.query.missingOnly === 'true' || req.query.missingOnly === '1';
    const department = req.query.department as string | undefined;

    const profiles = await payrollService.getSalaryProfiles(authUser.organizationId, {
      search,
      missingOnly,
      department
    });
    return res.json({ data: profiles, total: profiles.length });
  } catch (error: any) {
    console.error('[payroll] Error getAdminSalaryProfiles:', error);
    return res.status(500).json({ error: error.message || 'Lỗi máy chủ khi lấy hồ sơ lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/salary-profiles/import
 * POST /api/v1/admin/payroll/salary-profiles/bulk-upsert
 * Bulk upsert hồ sơ lương từ bảng chỉnh trực tiếp hoặc import file (ACCOUNTANT + SUPER_ADMIN)
 * Body: { rows: [{ userId, employeeCode, baseSalary, positionBonus, responsibilityBonus, note }] }
 */
export const importAdminSalaryProfiles = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const rows = Array.isArray(req.body) ? req.body : req.body.rows;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Danh sách hồ sơ lương không được để trống' });
    }
    const result = await payrollService.upsertSalaryProfiles(authUser.organizationId, { rows });

    logAuditEvent({
      req,
      action: 'SALARY_PROFILES_IMPORT',
      resourceType: 'EmployeeSalaryProfile',
      metadata: { matchedCount: result.matchedCount, created: result.created, updated: result.updated, skipped: result.skipped }
    });

    return res.json({ data: result });
  } catch (error: any) {
    console.error('[payroll] Error importAdminSalaryProfiles:', error);
    return res.status(400).json({ error: error.message || 'Lỗi khi lưu hồ sơ lương' });
  }
};

/**
 * POST /api/v1/admin/payroll/salary-profiles/preview
 * Preview và validate danh sách dòng import trước khi lưu DB (không ghi DB)
 * Body: { rows: [{ employeeCode, baseSalary, positionBonus, responsibilityBonus, note }] }
 */
export const previewAdminSalaryProfiles = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const rows = Array.isArray(req.body) ? req.body : req.body.rows;
    if (!Array.isArray(rows)) {
      return res.status(400).json({ error: 'Trường rows phải là mảng' });
    }
    const result = await payrollService.previewSalaryProfiles(authUser.organizationId, rows);
    return res.json({ data: result });
  } catch (error: any) {
    console.error('[payroll] Error previewAdminSalaryProfiles:', error);
    return res.status(400).json({ error: error.message || 'Lỗi khi kiểm tra dữ liệu import' });
  }
};

/**
 * DELETE /api/v1/payroll/admin/salary-profiles/:userId
 * Xóa hồ sơ lương của 1 nhân viên
 */
export const deleteAdminSalaryProfile = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { userId } = req.params;
    const result = await payrollService.deleteSalaryProfile(authUser.organizationId, userId);
    return res.json({ data: result });
  } catch (error: any) {
    console.error('[payroll] Error deleteAdminSalaryProfile:', error);
    return res.status(404).json({ error: error.message || 'Không tìm thấy hồ sơ lương' });
  }
};

/**
 * PATCH /api/v1/payroll/admin/slips/:slipId/items/:itemId/override
 * Kế toán chỉnh tay 1 khoản (đánh dấu isManualOverride)
 * Body: { amount: number, overrideNote?: string }
 */
export const overrideAdminPayrollItem = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { slipId, itemId } = req.params;
    const { amount, overrideNote } = req.body;

    if (amount == null || isNaN(Number(amount))) {
      return res.status(400).json({ error: 'Trường amount (số tiền) là bắt buộc' });
    }

    const slip = await payrollService.overridePayrollItem(authUser.organizationId, slipId, {
      itemId,
      amount: Number(amount),
      overrideNote
    });

    logAuditEvent({
      req,
      action: 'PAYROLL_ITEM_MANUAL_OVERRIDE',
      resourceType: 'PayrollItem',
      resourceId: itemId,
      metadata: { slipId, itemId, amount, overrideNote }
    });

    return res.json({ data: slip });
  } catch (error: any) {
    console.error('[payroll] Error overrideAdminPayrollItem:', error);
    return res.status(400).json({ error: error.message || 'Lỗi khi chỉnh tay khoản mục' });
  }
};

/**
 * DELETE /api/v1/payroll/admin/slips/:slipId/items/:itemId/override
 * Reset khoản đã chỉnh tay về giá trị tự động
 */
export const resetAdminPayrollItemOverride = async (req: AuthorizedRequest, res: Response) => {
  setPayrollNoCacheHeaders(res);
  try {
    const authUser = req.authUser!;
    const { slipId, itemId } = req.params;

    const slip = await payrollService.resetPayrollItemOverride(authUser.organizationId, slipId, itemId);

    logAuditEvent({
      req,
      action: 'PAYROLL_ITEM_OVERRIDE_RESET',
      resourceType: 'PayrollItem',
      resourceId: itemId,
      metadata: { slipId, itemId }
    });

    return res.json({ data: slip });
  } catch (error: any) {
    console.error('[payroll] Error resetAdminPayrollItemOverride:', error);
    return res.status(400).json({ error: error.message || 'Lỗi khi reset khoản mục' });
  }
};
