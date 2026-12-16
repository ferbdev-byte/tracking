import { json, NextFunction, Request, Response } from 'express';
import { AuthorizedRequest } from './authorization';
import { prisma } from '../db';
import { isDeveloper } from '../utils/developerAccess';
import { roleCode } from '../utils/roleCode';

const snapshotParser = json({ limit: '16kb' });
export function devBodyParser(req: Request, res: Response, next: NextFunction) {
  snapshotParser(req, res, error => {
    if (error) return res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid or oversized diagnostic body' });
    next();
  });
}

export function devToolsEnabled(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.DEV_TOOLS_ENABLED !== 'true') return res.status(404).json({ error: 'Not found' });
  next();
}

// Read fresh authority: the normal auth cache must not extend developer access.
export async function requireDeveloper(req: AuthorizedRequest, res: Response, next: NextFunction) {
  if (process.env.DEV_TOOLS_ENABLED !== 'true') return res.status(404).json({ error: 'Not found' });
  if (!req.user?.userId) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.userId }, include: { rbacRole: true } });
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if (!user.isActive) return res.status(403).json({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' });
    const role = roleCode(user);
    if (user.sessionsRevokedAt && (req.user.iat === undefined || Math.floor(user.sessionsRevokedAt.getTime() / 1000) > req.user.iat)) {
      return res.status(401).json({ error: 'Session revoked', code: 'SESSION_REVOKED' });
    }
    if (!user.organizationId || !user.roleId || !user.rbacRole || !isDeveloper({ id: user.id, role, username: user.username })) {
      return res.status(403).json({ error: 'Developer access required' });
    }
    req.authUser = { id: user.id, username: user.username, organizationId: user.organizationId, roleId: user.roleId, role,
      departmentId: user.departmentId, teamId: user.teamId, sessionsRevokedAt: user.sessionsRevokedAt,
      allowTrackingWithoutShift: user.allowTrackingWithoutShift };
    next();
  } catch {
    return res.status(500).json({ error: 'Unable to verify developer access' });
  }
}
