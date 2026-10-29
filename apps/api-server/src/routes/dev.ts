import { requireAuthSession } from '../middleware/authSession';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth';
import { devToolsEnabled, requireDeveloper } from '../middleware/requireDeveloper';
import { createSnapshot, getDevices, getSnapshots } from '../controllers/dev';
import { getSystemOverview } from '../controllers/systemOverview';
import { developerGpsPrivacy, developerGpsAudit } from '../controllers/developerGpsPrivacy';
const router = Router();
router.use(devToolsEnabled, authenticate, requireDeveloper, requireAuthSession);
// shortcut: process-local limiters; use a shared store before running multiple API instances.
router.use(rateLimit({ windowMs: 60000, max: 120, standardHeaders: true, legacyHeaders: false }));
router.get('/overview', getSystemOverview);
router.get('/gps-privacy', developerGpsPrivacy);
router.get('/gps-privacy/audit', developerGpsAudit);
router.post('/gps-privacy', developerGpsPrivacy);
// Snapshot storage is optional; keep it off when its table has not been migrated.
router.use((_req, res, next) => process.env.DEV_SNAPSHOTS_ENABLED === 'true' ? next() : res.status(404).json({ error: 'Snapshot storage disabled' }));
router.get('/devices', getDevices);
router.get('/devices/:deviceId/snapshots', getSnapshots);
router.post('/snapshots', rateLimit({ windowMs: 60000, max: 2,
  keyGenerator: req => (req as import('../middleware/authorization').AuthorizedRequest).authUser!.id,
  standardHeaders: true, legacyHeaders: false, message: { error: 'Snapshot rate limit exceeded' } }), createSnapshot);
export default router;
