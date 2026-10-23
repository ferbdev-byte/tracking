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
  getMySalarySlipDetail
} from '../controllers/payroll';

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
// SUB-ROUTER CHO ADMIN (SUPER_ADMIN ONLY)
// ==========================================
export const adminPayrollRouter = Router();
adminPayrollRouter.use(requirePayrollAdmin);

adminPayrollRouter.get('/periods', getAdminPeriods);
adminPayrollRouter.post('/periods', createAdminPeriod);
adminPayrollRouter.get('/periods/:id', getAdminPeriodDetail);
adminPayrollRouter.put('/periods/:id', updateAdminPeriod);
adminPayrollRouter.delete('/periods/:id', deleteAdminPeriod);

adminPayrollRouter.post('/periods/:id/slips', upsertAdminSlip);
adminPayrollRouter.post('/periods/:id/publish', publishAdminPeriod);
adminPayrollRouter.post('/periods/:id/publish-salary', publishAdminSalaryPeriod);
adminPayrollRouter.post('/periods/:id/salary-files', salaryFileUpload.array('files', 100), uploadAdminSalaryFiles);
adminPayrollRouter.post('/periods/:id/assign-salary-file', assignAdminSalaryFile);
adminPayrollRouter.post('/periods/:id/salary-slips', saveAdminSalarySlip);
adminPayrollRouter.post('/periods/:id/salary-slips/batch', saveAdminSalarySlipsBatch);
adminPayrollRouter.post('/periods/:id/revoke', revokeAdminPeriod);
adminPayrollRouter.post('/periods/:id/reopen', reopenAdminPeriod);

adminPayrollRouter.get('/slips/:slipId', getAdminSlipDetail);
adminPayrollRouter.post('/slips/:slipId/salary-file', salaryFileUpload.single('file'), replaceAdminSalarySlipFile);
adminPayrollRouter.get('/slips/:slipId/salary-file-url', getAdminSalaryFileUrl);
adminPayrollRouter.delete('/slips/:slipId', deleteAdminSlip);
adminPayrollRouter.post('/import-timesheet', importTimesheet);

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

// Hỗ trợ alias /payroll/admin/...
mainPayrollRouter.use('/admin', adminPayrollRouter);

export default mainPayrollRouter;
