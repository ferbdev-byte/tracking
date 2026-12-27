import { Response } from 'express';
import { prisma } from '../db';
import { SessionRequest } from '../middleware/authSession';
import { forgetAuthSessions, sessionsEnabled } from '../services/AuthSessions';
import { getIO } from '../services/SocketService';
import { logAuditEvent } from '../utils/auditLogger';

export async function getMySessions(req: SessionRequest, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sessionsEnabled()) return res.status(503).json({ code: 'SESSION_FEATURE_DISABLED', error: 'Quản lý phiên chưa được bật' });
  const user = req.authUser!;
  try {
    const rows = await prisma.authSession.findMany({ where: { userId: user.id, organizationId: user.organizationId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' }, take: 50,
      select: { id: true, deviceLabel: true, createdAt: true, lastSeenAt: true, expiresAt: true } });
    return res.json({ data: rows.map(row => ({ ...row, isCurrent: row.id === req.authSessionId })) });
  } catch { return res.status(503).json({ error: 'Không tải được phiên đăng nhập' }); }
}

export async function revokeMySession(req: SessionRequest, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sessionsEnabled()) return res.status(503).json({ code: 'SESSION_FEATURE_DISABLED', error: 'Quản lý phiên chưa được bật' });
  const user = req.authUser!;
  const id = req.params.id || req.authSessionId;
  if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({ error: 'Mã phiên không hợp lệ' });
  try {
    const result = await prisma.authSession.updateMany({ where: { id, userId: user.id, organizationId: user.organizationId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!result.count) return res.status(404).json({ error: 'Không tìm thấy phiên' });
    forgetAuthSessions(); // the revoked token is refused on its very next request, not after the 30 s session cache
    try {
      const sockets = getIO().in(`auth-session:${id}`);
      sockets.emit('force_logout', { userId: user.id });
      sockets.disconnectSockets(true);
    } catch { /* DB revocation is authoritative; sockets also revalidate periodically. */ }
    logAuditEvent({ req, action: 'AUTH_SESSION_REVOKE', resourceType: 'AuthSession', resourceId: id, metadata: { current: id === req.authSessionId } });
    return res.json({ success: true });
  } catch { return res.status(503).json({ error: 'Chưa xác nhận thu hồi phiên. Vui lòng tải lại.' }); }
}
