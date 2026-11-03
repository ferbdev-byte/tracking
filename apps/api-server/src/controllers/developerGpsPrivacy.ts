import { Response } from 'express';
import { z } from 'zod';
import { AuthorizedRequest } from '../middleware/authorization';
import { changeGpsPrivacy, readGpsPrivacyEvents, DEV_GPS_RESOURCE, DEV_GPS_ACTIONS } from '../services/DeveloperGpsPrivacy';
import { prisma } from '../db';
import { socketService } from '../services/SocketService';

const command = z.object({ paused: z.boolean(), pausedSince: z.string().datetime().optional() }).strict();
export async function developerGpsPrivacy(req: AuthorizedRequest, res: Response) {
  const user = req.authUser!;
  if (user.username !== 'vongoccuong') return res.status(403).json({ error: 'Forbidden' });
  const parsed = req.method === 'POST' ? command.safeParse(req.body) : null;
  if (parsed && !parsed.success) return res.status(400).json({ error: 'Expected {paused: boolean}' });
  try {
    if (parsed?.success) {
      const since = parsed.data.pausedSince ? Date.parse(parsed.data.pausedSince) : undefined;
      if (since !== undefined && (since > Date.now() + 5000 || since < Date.now() - 37 * 3600000)) return res.status(400).json({ error: 'Pause time out of range' });
      const state = await changeGpsPrivacy(user.organizationId, user.id, parsed.data.paused, since);
      await socketService.emitToAuthorizedScope('user_tracking_privacy', state, user.organizationId, user.id, user.departmentId, user.teamId);
      return res.json(state);
    }
    const events = await readGpsPrivacyEvents(user.organizationId, user.id);
    const last = events.at(-1);
    return res.json({ userId: user.id, paused: last?.action === 'DEV_GPS_PAUSE', changedAt: last?.timestamp ?? null });
  } catch (error) {
    return res.status(error instanceof Error && error.message === 'DEV_ACCESS_REVOKED' ? 403 : 503).json({ error: 'GPS privacy state unavailable' });
  }
}
export async function developerGpsAudit(req: AuthorizedRequest, res: Response) {
  const user = req.authUser!;
  if (user.username !== 'vongoccuong') return res.status(403).json({ error: 'Forbidden' });
  try {
    return res.json(await prisma.auditLog.findMany({ where: { organizationId: user.organizationId, actorUserId: user.id, resourceId: user.id,
      resourceType: DEV_GPS_RESOURCE, action: { in: DEV_GPS_ACTIONS } }, orderBy: [{ timestamp: 'desc' }, { id: 'desc' }], take: 20,
      select: { id: true, action: true, timestamp: true } }));
  } catch { return res.status(503).json({ error: 'GPS audit unavailable' }); }
}
