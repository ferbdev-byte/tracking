import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { login, getMe, updateProfile } from '../controllers/auth';
import { getTasks, updateTaskStatus, updateTaskPointStatus } from '../controllers/tasks';
import { processLocationBatch } from '../controllers/locations';
import { processCheckin, processCheckinBatch, getCheckinUrl, serveLocalFile } from '../controllers/checkins';
import { startShift, endShift } from '../controllers/attendance';
import { processHeartbeat } from '../controllers/tracking';
import adminRouter from './admin';
import path from 'path';
import { authenticate } from '../middleware/auth';
import { loadAuthContext, requirePermission } from '../middleware/authorization';

const router = Router();

const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_LOGIN || '10', 10),
  message: { error: 'Too many login attempts, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/auth/login', loginLimiter, login);

// Open route for serving local files (no auth required because the URL itself acts as a capability, just like signed URLs)
router.get('/files/local/:bucket/*', serveLocalFile);

// Apply authentication middleware to all routes below this line
router.use(authenticate);
router.use(loadAuthContext);

router.get('/auth/me', getMe);
router.put('/auth/me', updateProfile);

router.get('/files/checkins/:checkinId/url', getCheckinUrl);

router.get('/tasks/:userId', getTasks);
router.put('/tasks/:taskId/status', updateTaskStatus);
router.put('/tasks/points/:pointId/status', updateTaskPointStatus);
router.post('/location/batch', processLocationBatch);
router.post('/checkins', upload.single('photo'), requirePermission('checkin.create'), processCheckin);
router.post('/checkins/batch', requirePermission('checkin.create'), processCheckinBatch);
router.post('/attendance/start', startShift);
router.post('/attendance/end', endShift);
router.post('/tracking/heartbeat', processHeartbeat);

router.use('/admin', adminRouter);

export default router;
