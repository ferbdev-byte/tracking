import { createHash } from 'crypto';
import type { AuthSession as Session } from '@prisma/client';
import { prisma } from '../db';

export const sessionsEnabled = () => process.env.AUTH_SESSIONS_ENABLED === 'true';
export const sessionTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

// B255: every request checked its session in the database (~95 ms from Render to Supabase). The row is kept 30 s per token, like
// authUserCache, and requests sent together share one read. Revoking (mySessions.ts) clears it, so logout holds on the next request.
// shortcut: per process; with more than one API instance a revoke made on one instance waits up to 30 s on the others (Render runs one).
const SESSION_TTL_MS = 30000;
const sessionCache = new Map<string, { at: number; session: Promise<Session> }>();
export function forgetAuthSessions() { sessionCache.clear(); }

async function readSession(tokenHash: string, user: { id: string; organizationId: string }, exp: number, deviceLabel?: string): Promise<Session> {
  const session = await prisma.authSession.findUnique({ where: { tokenHash } });
  if (session) return session;
  // Tokens issued before session tracking are registered on their first valid request.
  // Revoked records must remain until token expiry; never delete them to revoke access.
  return prisma.authSession.upsert({
    where: { tokenHash }, update: {},
    create: { tokenHash, userId: user.id, organizationId: user.organizationId,
      expiresAt: new Date(exp * 1000), deviceLabel: deviceLabel?.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 120) || 'Phiên cũ / thiết bị chưa xác định' },
  });
}

export async function resolveAuthSession(token: string, user: { id: string; organizationId: string }, exp?: number, deviceLabel?: string) {
  if (!sessionsEnabled()) return null;
  if (!Number.isSafeInteger(exp) || exp! * 1000 <= Date.now()) throw new Error('SESSION_INVALID');
  const tokenHash = sessionTokenHash(token);
  let entry = sessionCache.get(tokenHash);
  if (!entry || Date.now() - entry.at > SESSION_TTL_MS) {
    if (sessionCache.size >= 1000) sessionCache.clear();
    const fresh = { at: Date.now(), session: readSession(tokenHash, user, exp!, deviceLabel) };
    sessionCache.set(tokenHash, fresh);
    // a failed read is not kept: the next request reads again
    fresh.session.catch(() => { if (sessionCache.get(tokenHash) === fresh) sessionCache.delete(tokenHash); });
    entry = fresh;
  }
  const session = await entry.session;
  if (session.userId !== user.id || session.organizationId !== user.organizationId || session.revokedAt || session.expiresAt.getTime() <= Date.now()) throw new Error('SESSION_REVOKED');
  if (Date.now() - session.lastSeenAt.getTime() > 300000) {
    // set on the shared row first, so the other requests of this session skip the write for 5 minutes
    session.lastSeenAt = new Date();
    await prisma.authSession.updateMany({ where: { id: session.id, revokedAt: null }, data: { lastSeenAt: session.lastSeenAt } });
  }
  return session;
}
