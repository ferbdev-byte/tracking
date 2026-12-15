import { ACCOUNTING_ROLES } from '../services/accounting/rules';
import { Router, Response, NextFunction } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { AuthorizedRequest } from '../middleware/authorization';
import {
  getAdminPeriods,
  createAdminPeriod,
  getAdminPeriodDetail,
  updateAdminPeriod,
  deleteAdminPeriod,
  upsertAdminSlip,
  getAdminSlipDetail,
  deleteAdminSlip,
  publishAdminPeriod,
  revokeAdminPeriod,
  reopenAdminPeriod,
  getMyPayrollSlips,
  getMyPayrollSlipDetail,
  importTimesheet,
  publishAdminSalaryPeriod,
  uploadAdminSalaryFiles,
  assignAdminSalaryFile,
  replaceAdminSalarySlipFile,
  getAdminSalaryFileUrl,
  saveAdminSalarySlip,
  saveAdminSalarySlipsBatch,
  getMySalarySlips,
  getMySalarySlipDetail,
  getAdminSalaryProfiles,
  importAdminSalaryProfiles,
  previewAdminSalaryProfiles,
  deleteAdminSalaryProfile,
  overrideAdminPayrollItem,
  resetAdminPayrollItemOverride,
  createAdminAdjustment,
  listAdminAdjustments,
  approveAdminAdjustment,
  rejectAdminAdjustment,
  cancelAdminAdjustment
} from '../controllers/payroll';
import { payrollRun } from '../controllers/payrollRun';

const salaryFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

/**
 * Middleware phân quyền Quản trị Bảng lương (Deny-by-default)
 * Yêu cầu: CHỈ SUPER_ADMIN mới được truy cập.
 * Mọi role khác (kể cả IT, ADMIN, MANAGER, EMPLOYEE) đều bị chặn 403 Forbidden.
 */
export const requirePayrollAdmin = (req: AuthorizedRequest, res: Response, next: NextFunction) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized: Thiếu thông tin xác thực' });
  }

  // Deny-by-default: Chỉ chấp nhận SUPER_ADMIN
  if (authUser.role !== 'SUPER_ADMIN') {
    return res.status(403).json({
      error: 'Forbidden: Chỉ tài khoản SUPER_ADMIN mới có quyền quản lý bảng lương',
      code: 'PAYROLL_ACCESS_DENIED'
    });
  }

  next();
};

/**
 * Middleware phân quyền ACCOUNTANT + SUPER_ADMIN
 * Dùng cho các routes xập hồ sơ lương và chỉnh tay khoản
 */
export const requirePayrollOrAccountant = (req: AuthorizedRequest, res: Response, next: NextFunction) => {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized: Thiếu thông tin xác thực' });
  }
  if (!ACCOUNTING_ROLES.includes(authUser.role)) {
    return res.status(403).json({
      error: 'Forbidden: Chỉ Kế toán (ACCOUNTANT) hoặc SUPER_ADMIN mới có quyền truy cập',
      code: 'PAYROLL_ACCOUNTANT_REQUIRED'
    });
  }
  next();
};

/**
 * Rate limit cho endpoint nhân viên xem phiếu lương
 * Khóa theo User ID (keyGenerator), không chỉ dựa vào địa chỉ IP
 */
const employeePayrollLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 60, // 60 requests / 15 phút / user
  keyGenerator: (req: any) => req.authUser?.id || req.ip || 'anonymous',
  validate: { keyGeneratorIpFallback: false },
  message: { error: 'Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút.' },
  standardHeaders: true,
  legacyHeaders: false
});

// ==========================================
// SUB-ROUTER CHO ADMIN & ACCOUNTANT
// ==========================================
export const adminPayrollRouter = Router();

// Deny-by-default: Chỉ ACCOUNTANT hoặc SUPER_ADMIN mới được vào khu vực quản trị bảng lương/công
adminPayrollRouter.use(requirePayrollOrAccountant);

// --- Các route cho cả ACCOUNTANT và SUPER_ADMIN ---
adminPayrollRouter.get('/periods', getAdminPeriods);
adminPayrollRouter.get('/periods/:id', getAdminPeriodDetail);
adminPayrollRouter.get('/slips/:slipId', getAdminSlipDetail);
adminPayrollRouter.get('/slips/:slipId/salary-file-url', getAdminSalaryFileUrl);

// Phát hành phiếu lương cho nhân viên = duyệt cuối: chỉ SUPER_ADMIN (owner 2026-11-05). Kế toán lập phiếu, không tự phát hành.
adminPayrollRouter.post('/periods/:id/publish-salary', requirePayrollAdmin, publishAdminSalaryPeriod);

// Hồ sơ lương nhân viên (ACCOUNTANT + SUPER_ADMIN)
adminPayrollRouter.get('/salary-profiles', getAdminSalaryProfiles);
adminPayrollRouter.post('/salary-profiles/import', importAdminSalaryProfiles);
adminPayrollRouter.post('/salary-profiles/bulk-upsert', importAdminSalaryProfiles);
adminPayrollRouter.post('/salary-profiles/preview', previewAdminSalaryProfiles);
adminPayrollRouter.delete('/salary-profiles/:userId', deleteAdminSalaryProfile);

// Chỉnh tay khoản mục trong phiếu lương (ACCOUNTANT + SUPER_ADMIN)
adminPayrollRouter.patch('/slips/:slipId/items/:itemId/override', overrideAdminPayrollItem);
adminPayrollRouter.delete('/slips/:slipId/items/:itemId/override', resetAdminPayrollItemOverride);

// Import/lập phiếu: ba role kế toán phía trên. Tạo kỳ thủ công, xóa, thu hồi và mở lại vẫn yêu cầu SUPER_ADMIN.
adminPayrollRouter.post('/periods', requirePayrollAdmin, createAdminPeriod);
adminPayrollRouter.put('/periods/:id', requirePayrollAdmin, updateAdminPeriod);
adminPayrollRouter.delete('/periods/:id', requirePayrollAdmin, deleteAdminPeriod);
adminPayrollRouter.post('/periods/:id/slips',  upsertAdminSlip);
adminPayrollRouter.post('/periods/:id/publish', requirePayrollAdmin, publishAdminPeriod);
adminPayrollRouter.post('/periods/:id/revoke', requirePayrollAdmin, revokeAdminPeriod);
adminPayrollRouter.post('/periods/:id/reopen', requirePayrollAdmin, reopenAdminPeriod);
adminPayrollRouter.delete('/slips/:slipId', requirePayrollAdmin, deleteAdminSlip);
// Điều chỉnh phiếu lương đã phát hành: lập/hủy (kế toán + SUPER_ADMIN), duyệt/từ chối chỉ SUPER_ADMIN và không phải người lập.
adminPayrollRouter.post('/slips/:slipId/adjustments', createAdminAdjustment);
adminPayrollRouter.get('/slips/:slipId/adjustments', listAdminAdjustments);
adminPayrollRouter.get('/adjustments', listAdminAdjustments);
adminPayrollRouter.post('/adjustments/:id/approve', requirePayrollAdmin, approveAdminAdjustment);
adminPayrollRouter.post('/adjustments/:id/reject', requirePayrollAdmin, rejectAdminAdjustment);
adminPayrollRouter.post('/adjustments/:id/cancel', cancelAdminAdjustment);
adminPayrollRouter.post('/import-timesheet',  importTimesheet);
adminPayrollRouter.post('/periods/:id/salary-files',  salaryFileUpload.array('files', 100), uploadAdminSalaryFiles);
adminPayrollRouter.post('/periods/:id/assign-salary-file',  assignAdminSalaryFile);
// Tính phiếu lương nháp từ hồ sơ lương: xem trước rồi lưu đúng bản đã xem (chỉ kỳ còn nháp).
adminPayrollRouter.post('/periods/:id/prepare-salary', payrollRun);
adminPayrollRouter.post('/periods/:id/salary-slips',  saveAdminSalarySlip);
adminPayrollRouter.post('/periods/:id/salary-slips/batch',  saveAdminSalarySlipsBatch);
adminPayrollRouter.post('/slips/:slipId/salary-file',  salaryFileUpload.single('file'), replaceAdminSalarySlipFile);

// ==========================================
// MAIN ROUTER (CHO CẢ MOBILE VÀ ALIAS ADMIN)
// ==========================================
const mainPayrollRouter = Router();

// Endpoints bảng công cho nhân viên (Mobile)
mainPayrollRouter.get('/my-slips', employeePayrollLimiter, getMyPayrollSlips);
mainPayrollRouter.get('/my-slips/:id', employeePayrollLimiter, getMyPayrollSlipDetail);

// Endpoints phiếu lương kế toán cho nhân viên (Mobile)
mainPayrollRouter.get('/my-salary-slips', employeePayrollLimiter, getMySalarySlips);
mainPayrollRouter.get('/my-salary-slips/:id', employeePayrollLimiter, getMySalarySlipDetail);

// Hỗ trợ alias /payroll/admin/... và /admin/payroll/...
mainPayrollRouter.use('/admin', adminPayrollRouter);

export default mainPayrollRouter;

