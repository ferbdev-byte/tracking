import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { distanceMeters, isPointInGeofence } from '../utils/geo';

type DB = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;
type Actor = { id: string; organizationId: string };

/**
 * B116 GĐ2: chấm công gắn công trình. A site is an existing Geofence; each person has at most one assigned site.
 * At shift start the server records INSIDE / OUTSIDE / UNKNOWN. Nothing here can stop a shift from starting:
 * OUTSIDE only puts the shift on the admin's review list.
 */
export class SiteCheckError extends Error {
  constructor(message: string, public status = 400, public code = 'INVALID') { super(message); }
}

export type SiteStatus = 'INSIDE' | 'OUTSIDE' | 'UNKNOWN';

/** Pure rule: a 0/0 point is "no usable position" (hidden by the privacy window, or no fix). */
export function siteStatus(latitude: number, longitude: number, fence: { polygon?: unknown; centerLat?: number | null; centerLng?: number | null; radius?: number | null }): { status: SiteStatus; distanceMeters: number | null } {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || (latitude === 0 && longitude === 0)) return { status: 'UNKNOWN', distanceMeters: null };
  const hasCentre = fence.centerLat != null && fence.centerLng != null;
  const distance = hasCentre ? Math.round(distanceMeters(latitude, longitude, Number(fence.centerLat), Number(fence.centerLng))) : null;
  return { status: isPointInGeofence(latitude, longitude, fence) ? 'INSIDE' : 'OUTSIDE', distanceMeters: distance };
}

/** Called right after a shift row is created. Returns what the app shows, or null when the person has no site. */
export async function recordStartSite(db: DB, p: { organizationId: string; userId: string; attendanceId: string; latitude: number; longitude: number; viaWifi?: boolean }) {
  const fences = await db.$queryRaw<any[]>`SELECT g."id",g."name",g."polygon",g."centerLat",g."centerLng",g."radius" FROM "SiteAssignment" a JOIN "Geofence" g ON g."id"=a."geofenceId" AND g."organizationId"=a."organizationId" WHERE a."organizationId"=${p.organizationId} AND a."userId"=${p.userId} AND g."isActive"`;
  const fence = fences[0];
  if (!fence) return null;
  const gps = siteStatus(p.latitude, p.longitude, fence);
  // B254: a start on the company Wi-Fi counts as inside, even when the GPS is weak or points elsewhere. The GPS distance is still kept.
  const status: SiteStatus = p.viaWifi ? 'INSIDE' : gps.status;
  const distance = gps.distanceMeters;
  await db.$executeRaw`INSERT INTO "AttendanceSiteCheck" ("attendanceId","organizationId","userId","geofenceId","status","distanceMeters") VALUES (${p.attendanceId},${p.organizationId},${p.userId},${fence.id},${status},${distance}) ON CONFLICT ("attendanceId") DO NOTHING`;
  return { siteId: fence.id as string, name: fence.name as string, status, distanceMeters: distance, radius: fence.radius == null ? null : Number(fence.radius) };
}

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'SITE_CHECKIN',${id},${JSON.stringify(detail)})`;
}

/** Shifts started outside the person's site; waiting ones first. */
export async function listChecks(db: DB, actor: Actor, opts: { waitingOnly?: boolean } = {}) {
  const waiting = opts.waitingOnly ? Prisma.sql`AND c."reviewedAt" IS NULL` : Prisma.empty;
  const rows = await db.$queryRaw<any[]>`SELECT c."attendanceId",c."userId",c."geofenceId",c."status",c."distanceMeters",c."reviewedAt",c."reviewNote",c."createdAt",
      u."fullName",u."username",g."name" AS "siteName",att."startTime"
    FROM "AttendanceSiteCheck" c
    LEFT JOIN "User" u ON u."id"=c."userId" AND u."organizationId"=c."organizationId"
    LEFT JOIN "Geofence" g ON g."id"=c."geofenceId" AND g."organizationId"=c."organizationId"
    LEFT JOIN "Attendance" att ON att."id"=c."attendanceId" AND att."organizationId"=c."organizationId"
    WHERE c."organizationId"=${actor.organizationId} AND c."status"='OUTSIDE' ${waiting}
    ORDER BY (c."reviewedAt" IS NULL) DESC, c."createdAt" DESC LIMIT 200`;
  return { rows };
}

/** The admin has looked at an outside check-in. A note is optional; a second review changes nothing. */
export async function review(tx: DB, actor: Actor, attendanceId: string, input: any) {
  const note = input?.note == null ? null : String(input.note).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 300) || null;
  const count = await tx.$executeRaw`UPDATE "AttendanceSiteCheck" SET "reviewedAt"=CURRENT_TIMESTAMP,"reviewedById"=${actor.id},"reviewNote"=${note} WHERE "attendanceId"=${String(attendanceId)} AND "organizationId"=${actor.organizationId} AND "reviewedAt" IS NULL`;
  if (!count) {
    const found = await tx.$queryRaw<any[]>`SELECT 1 FROM "AttendanceSiteCheck" WHERE "attendanceId"=${String(attendanceId)} AND "organizationId"=${actor.organizationId}`;
    if (!found[0]) throw new SiteCheckError('Không tìm thấy lần vào ca này.', 404, 'NOT_FOUND');
    return { reviewed: false as const };
  }
  await audit(tx, actor, 'SITE_CHECKIN_REVIEW', String(attendanceId), { note: !!note });
  return { reviewed: true as const };
}

export async function listAssignments(db: DB, actor: Actor) {
  const rows = await db.$queryRaw<any[]>`SELECT "userId","geofenceId" FROM "SiteAssignment" WHERE "organizationId"=${actor.organizationId} LIMIT 5000`;
  return { rows };
}

/** { userId, geofenceId } sets the person's site; geofenceId null removes it (no more site checks for that person). */
export async function assign(tx: DB, actor: Actor, input: any) {
  if (typeof input?.userId !== 'string') throw new SiteCheckError('Chọn một người để gán công trình.', 400, 'INVALID_USER');
  const user = await tx.$queryRaw<any[]>`SELECT "id" FROM "User" WHERE "id"=${input.userId} AND "organizationId"=${actor.organizationId}`;
  if (!user[0]) throw new SiteCheckError('Không tìm thấy người này.', 404, 'USER_NOT_FOUND');
  const geofenceId = input.geofenceId == null ? null : String(input.geofenceId);
  if (geofenceId) {
    const fence = await tx.$queryRaw<any[]>`SELECT "id" FROM "Geofence" WHERE "id"=${geofenceId} AND "organizationId"=${actor.organizationId} AND "isActive"`;
    if (!fence[0]) throw new SiteCheckError('Công trình này không còn dùng hoặc không có.', 404, 'SITE_NOT_FOUND');
  }
  await tx.$executeRaw`DELETE FROM "SiteAssignment" WHERE "organizationId"=${actor.organizationId} AND "userId"=${input.userId}`;
  if (geofenceId) await tx.$executeRaw`INSERT INTO "SiteAssignment" ("id","organizationId","userId","geofenceId","createdBy") VALUES (${randomUUID()},${actor.organizationId},${input.userId},${geofenceId},${actor.id})`;
  await audit(tx, actor, geofenceId ? 'SITE_ASSIGN' : 'SITE_UNASSIGN', input.userId, { geofenceId });
  return { ok: true };
}
