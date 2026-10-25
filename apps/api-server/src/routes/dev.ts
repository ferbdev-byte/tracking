import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth';
import { devToolsEnabled, requireDeveloper } from '../middleware/requireDeveloper';
import { createSnapshot, getDevices, getSnapshots } from '../controllers/dev';
import { getSystemOverview } from '../controllers/systemOverview';
const router = Router();
router.use(devToolsEnabled, authenticate, requireDeveloper);
// shortcut: process-local limiters; use a shared store before running multiple API instances.
router.use(rateLimit({ windowMs: 60000, max: 120, standardHeaders: true, legacyHeaders: false }));
router.get('/overview', getSystemOverview);
// Snapshot storage is optional; keep it off when its table has not been migrated.
router.use((_req, res, next) => process.env.DEV_SNAPSHOTS_ENABLED === 'true' ? next() : res.status(404).json({ error: 'Snapshot storage disabled' }));
router.get('/devices', getDevices);
router.get('/devices/:deviceId/snapshots', getSnapshots);
router.post('/snapshots', rateLimit({ windowMs: 60000, max: 2,
  keyGenerator: req => (req as import('../middleware/authorization').AuthorizedRequest).authUser!.id,
  standardHeaders: true, legacyHeaders: false, message: { error: 'Snapshot rate limit exceeded' } }), createSnapshot);
export default router;
