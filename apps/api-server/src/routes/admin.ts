import { requireDeveloper } from '../middleware/requireDeveloper';
import { requireWebAdmin } from '../middleware/auth';
import { Router } from 'express';
import { getAccounts, createAccount, updateAccountStatus, resetPassword, deleteAccount, updateProfile, uploadAvatarController, getRoles, updateTrackingWithoutShift } from '../controllers/admin/accounts.controller';
import { cleanOldData } from '../controllers/admin/maintenance.controller';
import { getDashboard, getDailyReconciliation, getTimesheetRange, getPeriodReportSummary } from '../controllers/admin/timesheet-reports.controller';
import { getEmployees, getEmployeeHistory, getEmployeeRoute, getEmployeeLocationsPaginated } from '../controllers/admin/tracking-history.controller';
import { requirePermission } from '../middleware/authorization';
import { getOrganization, updateOrganization } from '../controllers/organization';
import { getDepartments, getDepartment, createDepartment, updateDepartment, deleteDepartment } from '../controllers/departments';
import { getTeams, getTeam, createTeam, updateTeam, deleteTeam } from '../controllers/teams';
import { getManagerAssignments, createManagerAssignment, deleteManagerAssignment } from '../controllers/managers';
import { getGeofences, createGeofence, updateGeofence, deleteGeofence } from '../controllers/geofences';
import { listCompanyWifi, saveCompanyWifi, removeCompanyWifi } from '../controllers/companyWifi';

import multer from 'multer';
import path from 'path';
import { fileTypeError } from '../middleware/uploadErrors';

const router = Router();

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const destPath = path.join(__dirname, '../../../uploads/avatars');
    // Ensure the directory exists
    if (!require('fs').existsSync(destPath)) {
      require('fs').mkdirSync(destPath, { recursive: true });
    }
    cb(null, destPath);
  },
  filename: function (req, file, cb) {
    // Prevent path traversal by stripping invalid chars
    const userId = (req.params.id || '').replace(/[^a-zA-Z0-9-]/g, '');
    
    // Use the original extension but sanitize it
    let ext = path.extname(file.originalname).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      ext = '.jpg'; // Fallback or could be rejected by filter
    }
    
    // Use fixed filename per user to allow Supabase upsert to replace old files
    cb(null, userId + '-avatar' + ext);
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Only allow specific image MIME types
    if (file.mimetype.startsWith('image/') && 
       ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(fileTypeError('Ảnh đại diện phải là JPG, PNG hoặc WEBP.'));
    }
  }
});

// Shared with the mobile app (a MANAGER's Đội tab, Hôm nay, giao việc): the RBAC permission alone decides.
router.get('/dashboard', requirePermission('reports.view'), getDashboard);
router.get('/employees', requirePermission('users.view'), getEmployees);
router.get('/employees/:id/history', requirePermission('tracking.history'), getEmployeeHistory);
router.get('/timesheet-range', requirePermission('reports.view'), getTimesheetRange);

// Every route below is used by the web admin only: the server, not only the browser, keeps other roles out (B116).
// A new route the app needs goes above this line.
router.use(requireWebAdmin);

router.get('/employees/:id/route', requirePermission('tracking.history'), getEmployeeRoute);
router.get('/employees/:id/locations', requirePermission('tracking.history'), getEmployeeLocationsPaginated);
router.get('/reconciliation', requirePermission('reports.view'), getDailyReconciliation);
router.get('/reports/summary', requirePermission('reports.view'), getPeriodReportSummary);

// Account Management
router.get('/accounts', requirePermission('users.manage'), getAccounts);
router.post('/accounts', requirePermission('users.manage'), createAccount);
router.put('/accounts/:id/status', requirePermission('users.manage'), updateAccountStatus);
router.put('/accounts/:id/reset-password', requirePermission('users.manage'), resetPassword);
router.delete('/accounts/:id', requirePermission('users.manage'), deleteAccount);
router.put('/accounts/:id/profile', requirePermission('users.manage'), updateProfile);
router.put('/accounts/:id/tracking-without-shift', requirePermission('users.manage'), updateTrackingWithoutShift);
router.post('/accounts/:id/avatar', requirePermission('users.manage'), upload.single('avatar'), uploadAvatarController);

// Exempt Days Off (Admin view/edit for exempt users)
import { getAdminUserExemptDays, createAdminUserExemptDay, deleteAdminUserExemptDay } from '../controllers/exemptDays';
router.get('/users/:userId/exempt-days', requirePermission('users.manage'), getAdminUserExemptDays);
router.post('/users/:userId/exempt-days', requirePermission('users.manage'), createAdminUserExemptDay);
router.delete('/users/:userId/exempt-days/:date', requirePermission('users.manage'), deleteAdminUserExemptDay);

// Data Retention (No explicit permission yet, mapped to users.manage as placeholder)
router.delete('/data/retention', requirePermission('users.manage'), cleanOldData);

// Organization Structure
router.get('/organization', requirePermission('system.manage'), getOrganization);
router.put('/organization', requirePermission('system.manage'), updateOrganization);

router.get('/roles', requirePermission('system.manage'), getRoles);

router.get('/departments', requirePermission('system.manage'), getDepartments);
router.get('/departments/:id', requirePermission('system.manage'), getDepartment);
router.post('/departments', requirePermission('system.manage'), createDepartment);
router.put('/departments/:id', requirePermission('system.manage'), updateDepartment);
router.delete('/departments/:id', requirePermission('system.manage'), deleteDepartment);

router.get('/teams', requirePermission('system.manage'), getTeams);
router.get('/teams/:id', requirePermission('system.manage'), getTeam);
router.post('/teams', requirePermission('system.manage'), createTeam);
router.put('/teams/:id', requirePermission('system.manage'), updateTeam);
router.delete('/teams/:id', requirePermission('system.manage'), deleteTeam);

router.get('/manager-assignments', requirePermission('system.manage'), getManagerAssignments);
router.post('/manager-assignments', requirePermission('system.manage'), createManagerAssignment);
router.delete('/manager-assignments/:id', requirePermission('system.manage'), deleteManagerAssignment);

router.get('/geofences', requirePermission('system.manage'), getGeofences);
router.post('/geofences', requirePermission('system.manage'), createGeofence);
router.put('/geofences/:id', requirePermission('system.manage'), updateGeofence);
router.delete('/geofences/:id', requirePermission('system.manage'), deleteGeofence);

import { getSettings, updateSettings, getSystemHealth } from '../controllers/settings';
import { getAuditLogs } from '../controllers/audit';
import { getSystemOverview } from '../controllers/systemOverview';

router.get('/settings', requirePermission('system.manage'), getSettings);
router.put('/settings', requirePermission('system.manage'), updateSettings);
router.get('/system/health', requireDeveloper, getSystemHealth);

// System Overview (Exclusive to IT role, role check handled in controller)
router.get('/system/overview', requireDeveloper, getSystemOverview);

// Architecture diagram (Exclusive to IT role, role check handled in controller)
import { getArchitectureDiagram } from '../controllers/architecture';
router.get('/system/architecture', getArchitectureDiagram);

// Audit Logs (Role check handled in controller for 3-tier access: IT > SUPER_ADMIN > ADMIN)
router.get('/audit-logs', getAuditLogs);

// Session Management (Exclusive to IT role, role check handled in controller)
import { getActiveSessions, revokeSession } from '../controllers/sessions';
router.get('/sessions/active', requireDeveloper, getActiveSessions);
router.post('/sessions/:userId/revoke', revokeSession);

// Schedule & Shifts (109 & 110)
import { getWeeklyAvailability, updateWeeklyAvailability, getWorkShifts, rescheduleWorkShift } from '../controllers/schedule';
router.get('/schedule/availability', requirePermission('schedule.manage'), getWeeklyAvailability);
router.put('/schedule/availability', requirePermission('schedule.manage'), updateWeeklyAvailability);
router.get('/schedule/shifts', requirePermission('schedule.manage'), getWorkShifts);
router.put('/schedule/shifts/:id/reschedule', requirePermission('schedule.manage'), rescheduleWorkShift);

// Shift plans (B116 GĐ2): hours, break, days; assigned to a person, team or department
import { listShiftPlans, createShiftPlan, updateShiftPlan, assignShiftPlan } from '../controllers/shiftPlans';
router.get('/shift-plans', requirePermission('schedule.manage'), listShiftPlans);
router.post('/shift-plans', requirePermission('schedule.manage'), createShiftPlan);
router.put('/shift-plans/assign', requirePermission('schedule.manage'), assignShiftPlan);
router.put('/shift-plans/:id', requirePermission('schedule.manage'), updateShiftPlan);

// Work-site check-in (B116 GĐ2): who works at which site; shifts started outside it, for review
import { listSiteChecks, reviewSiteCheck, listSiteAssignments, assignSite } from '../controllers/siteChecks';
router.get('/site-checks', requirePermission('schedule.manage'), listSiteChecks);
router.put('/site-checks/:attendanceId/review', requirePermission('schedule.manage'), reviewSiteCheck);
router.get('/site-assignments', requirePermission('schedule.manage'), listSiteAssignments);
router.put('/site-assignments', requirePermission('schedule.manage'), assignSite);

// B254: company Wi-Fi. Below the web-only line: SUPER_ADMIN, IT and ADMIN pass it from the phone too (the web gate lets them in);
// the service then allows exactly those three roles, read from the token like the gate does.
router.get('/company-wifi', listCompanyWifi);
router.post('/company-wifi', saveCompanyWifi);
router.delete('/company-wifi/:id', removeCompanyWifi);

export default router;

