import { getTwoFactor, setupTwoFactor, enableTwoFactor, disableTwoFactor, renewRecoveryCodes, resetTwoFactor } from '../controllers/twoFactor';
import accountingRouter from './accounting';
import papersRouter from './papers';
import contractsRouter from './contracts';
import contractAssistantRouter from './contractAssistant';
import bankIntegrationRouter from './bankIntegration';
import websiteRouter from './website';
import { requireAuthSession } from '../middleware/authSession';
import { getMySessions, revokeMySession } from '../controllers/mySessions';
import { exchangeMobileIdentity } from '../controllers/mobileIdentity';
import { getTerms, acceptTerms } from '../controllers/terms';
import { createSupportReport } from '../controllers/support';
import { listItGuides, itGuideFile } from '../controllers/itGuides';
import { googleDriveCallback } from '../controllers/storageCallback';
import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { login, getMe, updateProfile, uploadMyAvatar, savePushToken, removePushToken, changePassword } from '../controllers/auth';
import { getTasks, updateTaskStatus, updateTaskPointStatus, createTasks, getAssignedTasks, completeTask, getTaskPhotos, TASK_PHOTO_MAX } from '../controllers/tasks';
import { getMyTimesheet } from '../controllers/admin/timesheet-reports.controller';
import { getPlaces } from '../controllers/geofences';
import { processLocationBatch } from '../controllers/locations';
import { processCheckin, processCheckinBatch, getCheckinUrl, serveLocalFile } from '../controllers/checkins';
import { startShift, endShift, getCurrentShift, getMyShiftPlan, startBreak, endBreak, startOvertime } from '../controllers/attendance';
import { processHeartbeat } from '../controllers/tracking';
import { createLeave, getLeaves, updateLeaveStatus, cancelLeave, bulkUpdateLeaveStatus } from '../controllers/leave';
import { createDailyReport, getDailyReports } from '../controllers/report';
import adminRouter from './admin';
import path from 'path';
import { authenticate } from '../middleware/auth';
import { loadAuthContext, requirePermission } from '../middleware/authorization';
import { checkinUploadLimiter } from '../middleware/apiSecurity';
import { uploadErrors, fileTypeError } from '../middleware/uploadErrors';

import devRouter from './dev';
import { devToolsEnabled } from '../middleware/requireDeveloper';

const router = Router();
router.use(['/admin/system/health', '/admin/system/overview', '/admin/sessions/active'], devToolsEnabled);
router.use('/dev', devRouter);

const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

const avatarStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const destPath = path.join(__dirname, '../../../uploads/avatars');
    if (!require('fs').existsSync(destPath)) {
      require('fs').mkdirSync(destPath, { recursive: true });
    }
    cb(null, destPath);
  },
  filename: function (req: any, file, cb) {
    const userId = (req.authUser?.id || 'temp').replace(/[^a-zA-Z0-9-]/g, '');
    let ext = path.extname(file.originalname).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) ext = '.jpg';
    cb(null, userId + '-avatar' + ext);
  }
});
const avatarUpload = multer({ 
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(fileTypeError('Ảnh đại diện phải là tệp ảnh.'));
  }
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_LOGIN || '10', 10),
  message: { error: 'Too many login attempts, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/auth/login', loginLimiter, login);
router.post('/auth/mobile-identity', loginLimiter, exchangeMobileIdentity);

// Open route for serving local files (no auth required because the URL itself acts as a capability, just like signed URLs)
router.get('/files/local/:bucket/*', serveLocalFile);

// Google Drive of the company (Kế toán › Thiết lập › Lưu trữ): Google's return after the SUPER_ADMIN's sign-in; the signed state is the check.
router.get('/storage/google/callback', rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false }), googleDriveCallback);

// B266: the Host's gate to Hồ sơ và hợp đồng (the Zalo assistant and the contract reader), the Host's key (CONTRACTS_ASSISTANT_KEY, else HUB_WRITE_TOKEN); off until a key is set
router.use('/assistant/contracts', contractAssistantRouter);

// Apply authentication middleware to all routes below this line
router.use(authenticate);
router.use(loadAuthContext);
router.use(requireAuthSession);
router.use('/accounting', accountingRouter);
router.use('/papers', papersRouter);
router.use('/contracts', contractsRouter);
router.use('/bank-integration', bankIntegrationRouter);
router.use('/website', websiteRouter);
router.get('/auth/me/sessions', getMySessions);
router.delete('/auth/me/sessions/:id', revokeMySession);
router.post('/auth/logout', revokeMySession);

// Cổng điều khoản mobile (RB-299): chỉ tài khoản đã đăng nhập, biên nhận theo tài khoản.
router.get('/auth/terms', getTerms);
router.post('/auth/terms/accept', acceptTerms);

router.get('/auth/me', getMe);
router.put('/auth/me', updateProfile);
router.post('/auth/me/avatar', avatarUpload.single('avatar'), uploadMyAvatar);
router.post('/auth/me/push-token', savePushToken);
router.delete('/auth/me/push-token', removePushToken);
router.post('/auth/password/change', changePassword);
// B116 GĐ3: mã hai lớp. Mỗi người tự bật; giới hạn lượt thử như đăng nhập.
const twoFactorLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Thử quá nhiều lần. Đợi 15 phút rồi thử lại.' } });
router.get('/auth/2fa', getTwoFactor);
router.post('/auth/2fa/setup', twoFactorLimiter, setupTwoFactor);
router.post('/auth/2fa/enable', twoFactorLimiter, enableTwoFactor);
router.post('/auth/2fa/disable', twoFactorLimiter, disableTwoFactor);
router.post('/auth/2fa/recovery', twoFactorLimiter, renewRecoveryCodes);
router.post('/auth/2fa/reset/:userId', twoFactorLimiter, resetTwoFactor);

router.get('/files/checkins/:checkinId/url', getCheckinUrl);

// Bảng công của tôi: the caller's own day-by-day công (same rules as /admin/timesheet-range).
router.get('/me/timesheet', getMyTimesheet);
// Điểm làm việc: active geofences (names and shapes) for the check-in hint on the phone.
router.get('/places', getPlaces);

// Giao việc: /tasks/assigned must stay above /tasks/:userId.
router.post('/tasks', createTasks);
router.get('/tasks/assigned', getAssignedTasks);
router.post('/tasks/:taskId/complete', checkinUploadLimiter, upload.array('photos', TASK_PHOTO_MAX), completeTask);
router.get('/tasks/:taskId/photos', getTaskPhotos);
router.get('/tasks/:userId', getTasks);
router.put('/tasks/:taskId/status', updateTaskStatus);
router.put('/tasks/points/:pointId/status', updateTaskPointStatus);

router.post('/location/batch', processLocationBatch);
router.post('/checkins', checkinUploadLimiter, upload.single('photo'), requirePermission('checkin.create'), processCheckin);
router.post('/checkins/batch', requirePermission('checkin.create'), processCheckinBatch);
router.get('/attendance/current', getCurrentShift);
router.get('/attendance/my-shift-plan', getMyShiftPlan);
router.post('/attendance/start', startShift);
router.post('/attendance/end', endShift);
router.post('/attendance/break/start', startBreak);
router.post('/attendance/break/end', endBreak);
router.post('/attendance/overtime/start', startOvertime);
router.post('/tracking/heartbeat', processHeartbeat);

// Leave Requests
router.post('/leaves', requirePermission('leave.create'), createLeave);
router.get('/leaves', requirePermission('leave.view'), getLeaves);
router.post('/leaves/bulk-decision', requirePermission('leave.approve'), bulkUpdateLeaveStatus);
router.put('/leaves/:id/status', requirePermission('leave.approve'), updateLeaveStatus);
router.post('/leaves/:id/cancel', requirePermission('leave.create'), cancelLeave);

// Daily Reports
router.post('/reports', requirePermission('report.create'), createDailyReport);
router.get('/reports', requirePermission('report.view'), getDailyReports);

// Exempt Days Off (User self-manage for attendanceMode === 'EXEMPT')
import { getMyExemptDays, createMyExemptDay, deleteMyExemptDay } from '../controllers/exemptDays';
router.get('/exempt-days/my', getMyExemptDays);
router.post('/exempt-days/my', createMyExemptDay);
router.delete('/exempt-days/my/:date', deleteMyExemptDay);

// In-App Notifications
import { getMyNotifications, markNotificationAsRead, markAllNotificationsAsRead, getWebNotificationReadState, markWebNotificationsRead } from '../controllers/notifications';
router.get('/notifications/my', getMyNotifications);
router.post('/notifications/web/read-state', getWebNotificationReadState);
const webReadLimiter = rateLimit({ windowMs: 60000, limit: 30, standardHeaders: true, legacyHeaders: false, keyGenerator: req => `${(req as any).authUser?.organizationId}:${(req as any).authUser?.id}` });
router.post('/notifications/web/read', webReadLimiter, markWebNotificationsRead);
router.put('/notifications/:id/read', markNotificationAsRead);
router.post('/notifications/read-all', markAllNotificationsAsRead);

// Ứng lương: an employee reads only their own salary advances (the app opens these from the notification)
import { mine as mySalaryAdvances } from '../services/accounting/salaryAdvance';
import { prisma as salaryDb } from '../db';
// B259: the employee's salary advance requests on the app (the app's calls in apps/mobile/src/api/salaryAdvance.ts): send one
// with the amount typed and a note, read one's own, cancel one still waiting. Only the signed-in person's own; a request records
// no money (services/accounting/salaryAdvanceRequest.ts); the accountant answers it in Kế toán.
import * as advanceRequest from '../services/accounting/salaryAdvanceRequest';
import { safe as answerSafely } from './accounting';
router.get('/salary-advances/mine/requests', answerSafely(async (req, res) => {
  const user = (req as any).authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  res.setHeader('Cache-Control', 'private, no-store');
  const rows = await advanceRequest.mine(salaryDb, user);
  return res.json({ data: rows.map((r) => ({ ...r, createdAt: new Date(r.createdAt).toISOString(), decidedAt: r.decidedAt ? new Date(r.decidedAt).toISOString() : null })) });
}));
router.post('/salary-advances/mine/requests', answerSafely(async (req, res) => {
  const user = (req as any).authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const kept = await salaryDb.$transaction((tx) => advanceRequest.ask(tx, user, req.body));
  return res.status(kept.created ? 201 : 200).json({ id: kept.id, amount: kept.amount, status: kept.status });
}));
router.post('/salary-advances/mine/requests/:id/cancel', answerSafely(async (req, res) => {
  const user = (req as any).authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  return res.json(await salaryDb.$transaction((tx) => advanceRequest.cancel(tx, user, req.params.id)));
}));
router.get('/salary-advances/mine', async (req, res) => {
  const user = (req as any).authUser;
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const rows = await mySalaryAdvances(salaryDb, user);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ data: rows.map((r) => ({ ...r, transferredAt: r.transferredAt ? new Date(r.transferredAt).toISOString() : null })) });
  } catch {
    return res.status(500).json({ error: 'Chưa tải được ứng lương. Thử lại sau.' });
  }
});

// Hỗ trợ & báo lỗi từ mobile: không thêm bảng — ghi AuditLog + thông báo SUPER_ADMIN/IT.
const supportReportLimiter = rateLimit({ windowMs: 10 * 60000, limit: 5, standardHeaders: true, legacyHeaders: false, keyGenerator: req => `${(req as any).authUser?.organizationId}:${(req as any).authUser?.id}`, message: { error: 'Bạn đã gửi quá nhiều báo cáo. Vui lòng thử lại sau ít phút.', code: 'SUPPORT_RATE_LIMITED' } });
router.post('/support/report', supportReportLimiter, createSupportReport);
// Hướng dẫn kỹ thuật (video nối SePay…): IT role only, checked in the controller.
router.get('/it-guides', listItGuides);
router.get('/it-guides/:id/:kind', itGuideFile);

// Payroll System (Giai đoạn 1: Backend API & Database)
import payrollRouter, { adminPayrollRouter } from './payroll';
router.use('/admin/payroll', adminPayrollRouter);
router.use('/payroll', payrollRouter);

router.use('/admin', adminRouter);

// Last: a refused upload on any route above (here, /admin, /admin/payroll) is a 400 with its reason, not a 500.
router.use(uploadErrors);

export default router;
