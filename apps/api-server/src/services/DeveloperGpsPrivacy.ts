import { prisma } from '../db';
import { isDeveloper } from '../utils/developerAccess';
import { roleCode } from '../utils/roleCode';
import { Prisma } from '@prisma/client';

export const DEV_GPS_RESOURCE = 'DeveloperGpsPrivacy';
export const DEV_GPS_ACTIONS = ['DEV_GPS_PAUSE', 'DEV_GPS_RESUME'];
export type GpsPrivacyEvent = { action: string; timestamp: Date };
const scope = (organizationId: string, userId: string) => ({ organizationId, actorUserId: userId, resourceId: userId,
  resourceType: DEV_GPS_RESOURCE, action: { in: DEV_GPS_ACTIONS } });

export function isPausedAt(events: GpsPrivacyEvent[], at: number): boolean {
  if (!Number.isFinite(at)) return true;
  let paused = false;
  for (const event of events) {
    if (event.timestamp.getTime() > at) break;
    paused = event.action === 'DEV_GPS_PAUSE';
  }
  return paused;
}

export async function readGpsPrivacyEvents(organizationId: string, userId: string) {
  return prisma.auditLog.findMany({ where: scope(organizationId, userId), orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
    select: { action: true, timestamp: true } });
}
export async function gpsCollectionPaused(organizationId: string, userId: string) {
  const events = await readGpsPrivacyEvents(organizationId, userId);
  return events.at(-1)?.action === 'DEV_GPS_PAUSE';
}
export async function rejectGpsPoint(organizationId: string, userId: string, at: number) {
  const events = await readGpsPrivacyEvents(organizationId, userId);
  return events.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(events, at);
}
export async function rejectLiveGpsPoint(organizationId: string, userId: string, at: number) {
  const events = await readGpsPrivacyEvents(organizationId, userId);
  const latest = events.at(-1);
  return latest?.action === 'DEV_GPS_PAUSE' || isPausedAt(events, at) || (latest?.action === 'DEV_GPS_RESUME' && at <= latest.timestamp.getTime());
}
export async function withGpsWrite<T>(organizationId: string, userIds: string[], write: (tx: Prisma.TransactionClient, blocked: (id: string, at: Date) => boolean) => Promise<T>): Promise<T> {
  return prisma.$transaction(async tx => {
    const states = new Map<string, GpsPrivacyEvent[]>();
    // Same lock and ordering as pause commands: a confirmed pause cannot race a GPS insert.
    for (const id of [...new Set(userIds)].sort()) {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`;
      states.set(id, await tx.auditLog.findMany({ where: scope(organizationId, id), orderBy: [{ timestamp: 'asc' }, { id: 'asc' }], select: { action: true, timestamp: true } }));
    }
    return write(tx, (id, at) => {
      const events = states.get(id);
      return !events || events.at(-1)?.action === 'DEV_GPS_PAUSE' || isPausedAt(events, at.getTime());
    });
  });
}
export async function changeGpsPrivacy(organizationId: string, userId: string, paused: boolean, pausedSince?: number) {
  return prisma.$transaction(async tx => {
    const owners = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "User" WHERE "id" = ${userId} AND "organizationId" = ${organizationId} AND "isActive" = true FOR UPDATE`;
    const user = owners.length ? await tx.user.findUnique({ where: { id: userId }, include: { rbacRole: true } }) : null;
    if (!user || user.username !== 'vongoccuong' || !isDeveloper({ id: user.id, role: roleCode(user), username: user.username })) throw new Error('DEV_ACCESS_REVOKED');
    const previous = await tx.auditLog.findFirst({ where: scope(organizationId, userId), orderBy: [{ timestamp: 'desc' }, { id: 'desc' }], select: { action: true, timestamp: true } });
    if ((previous?.action === 'DEV_GPS_PAUSE') === paused) return { userId, paused, changedAt: previous?.timestamp ?? null };
    const timestamp = new Date(Math.max(paused && pausedSince ? Math.min(Date.now(), pausedSince) : Date.now(), (previous?.timestamp.getTime() || 0) + 1));
    const event = await tx.auditLog.create({ data: { ...scope(organizationId, userId), action: paused ? 'DEV_GPS_PAUSE' : 'DEV_GPS_RESUME',
      timestamp, metadata: JSON.stringify({ paused, scope: 'self', version: 1 }) }, select: { timestamp: true } });
    return { userId, paused, changedAt: event.timestamp };
  });
}
