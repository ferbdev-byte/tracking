import { NextFunction, Response } from 'express';
import { AuthorizedRequest } from './authorization';
import { resolveAuthSession } from '../services/AuthSessions';

export interface SessionRequest extends AuthorizedRequest { authSessionId?: string }
export async function requireAuthSession(req: SessionRequest, res: Response, next: NextFunction) {
  try {
    if (!req.authUser || !req.user) return res.status(401).json({ error: 'Unauthorized' });
    const session = await resolveAuthSession(req.headers.authorization!.slice(7), req.authUser, req.user.exp, req.get('X-Device-Label'));
    req.authSessionId = session?.id;
    next();
  } catch (error) {
    if (error instanceof Error && ['SESSION_REVOKED', 'SESSION_INVALID'].includes(error.message)) {
      return res.status(401).json({ error: 'Phiên đăng nhập đã bị thu hồi', code: 'SESSION_REVOKED' });
    }
    return res.status(503).json({ error: 'Chưa xác minh được phiên đăng nhập' });
  }
}
