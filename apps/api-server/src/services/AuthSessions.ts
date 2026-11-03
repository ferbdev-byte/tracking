import { createHash } from 'crypto';
import { prisma } from '../db';

export const sessionsEnabled = () => process.env.AUTH_SESSIONS_ENABLED === 'true';
export const sessionTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function resolveAuthSession(token: string, user: { id: string; organizationId: string }, exp?: number, deviceLabel?: string) {
  if (!sessionsEnabled()) return null;
  if (!Number.isSafeInteger(exp) || exp! * 1000 <= Date.now()) throw new Error('SESSION_INVALID');
  const tokenHash = sessionTokenHash(token);
  let session = await prisma.authSession.findUnique({ where: { tokenHash } });
  if (!session) {
    // Tokens issued before session tracking are registered on their first valid request.
    // Revoked records must remain until token expiry; never delete them to revoke access.
    session = await prisma.authSession.upsert({
      where: { tokenHash }, update: {},
      create: { tokenHash, userId: user.id, organizationId: user.organizationId,
        expiresAt: new Date(exp! * 1000), deviceLabel: deviceLabel?.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 120) || 'Phiên cũ / thiết bị chưa xác định' },
    });
  }
  if (session.userId !== user.id || session.organizationId !== user.organizationId || session.revokedAt || session.expiresAt.getTime() <= Date.now()) throw new Error('SESSION_REVOKED');
  if (Date.now() - session.lastSeenAt.getTime() > 300000) {
    await prisma.authSession.updateMany({ where: { id: session.id, revokedAt: null }, data: { lastSeenAt: new Date() } });
  }
  return session;
}
