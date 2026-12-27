import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';

type DB = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;
type Actor = { id: string; organizationId: string; role?: string | null };

/**
 * B254: the company's Wi-Fi. A shift started on one of these access points counts as "at the company" even when the GPS
 * inside the building is weak. The match is by BSSID (hardware address of the router), never by name alone.
 * Nothing here can stop a shift from starting. No Wi-Fi password and no IP address is read or stored.
 */
export class WifiError extends Error {
  constructor(message: string, public status = 400, public code = 'INVALID') { super(message); }
}

/** Only these roles may save or remove a company Wi-Fi. */
export const WIFI_MANAGER_ROLES = ['SUPER_ADMIN', 'IT', 'ADMIN'];
export const WIFI_FOR = ['ALL', 'OFFICE', 'ACCOUNTANT'];
export const WIFI_SOURCE = 'wifi_cong_ty';
const MAX_WIFI = 50;
// Android shows these when it hides the real address (no location permission or location service off).
const HIDDEN_BSSID = new Set(['00:00:00:00:00:00', '02:00:00:00:00:00']);

export function normalizeBssid(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim().toLowerCase().replace(/-/g, ':');
  return /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(s) && !HIDDEN_BSSID.has(s) ? s : null;
}

export function cleanSsid(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const s = value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().replace(/^"(.*)"$/, '$1').trim();
  return !s || ['<unknown ssid>', 'unknown', '0x'].includes(s.toLowerCase()) ? null : s.slice(0, 64);
}

/** The account's role code (SUPER_ADMIN, IT, ADMIN, OFFICE...): from the token, as the web-admin gate reads it; authUser.role may be a display name. */
export function roleCode(req: { user?: { role?: string }; authUser?: { role?: string | null } }): string {
  return String(req.user?.role || req.authUser?.role || '').toUpperCase();
}

function mustManage(actor: Actor) {
  if (!WIFI_MANAGER_ROLES.includes(String(actor.role || ''))) throw new WifiError('Chỉ quản trị mới lưu được Wi-Fi công ty.', 403, 'FORBIDDEN');
}

async function audit(db: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'COMPANY_WIFI',${id},${JSON.stringify(detail)})`;
}

export async function listWifi(db: DB, actor: Actor) {
  mustManage(actor);
  const rows = await db.$queryRaw<any[]>`SELECT "id","ssid","bssid","name","forRole","createdAt" FROM "CompanyWifi" WHERE "organizationId"=${actor.organizationId} ORDER BY "createdAt" LIMIT 200`;
  return { rows };
}

/** { ssid, bssid, name?, forRole? }. Saving the same access point again updates it, so a double tap leaves one row. */
export async function saveWifi(tx: DB, actor: Actor, input: any) {
  mustManage(actor);
  const bssid = normalizeBssid(input?.bssid);
  const ssid = cleanSsid(input?.ssid);
  if (!bssid || !ssid) throw new WifiError('Chưa đọc được Wi-Fi này. Bật vị trí, nối Wi-Fi công ty rồi thử lại.', 400, 'WIFI_UNREADABLE');
  const forRole = input?.forRole == null ? 'ALL' : String(input.forRole);
  if (!WIFI_FOR.includes(forRole)) throw new WifiError('Chọn dùng cho: tất cả, văn phòng hoặc kế toán.', 400, 'INVALID_ROLE');
  const name = String(input?.name ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 80) || ssid;
  const [{ count }] = await tx.$queryRaw<any[]>`SELECT count(*)::int AS count FROM "CompanyWifi" WHERE "organizationId"=${actor.organizationId} AND "bssid"<>${bssid}`;
  if (count >= MAX_WIFI) throw new WifiError('Đã đủ ' + MAX_WIFI + ' Wi-Fi. Xóa bớt một cái cũ.', 400, 'TOO_MANY');
  const rows = await tx.$queryRaw<any[]>`INSERT INTO "CompanyWifi" ("id","organizationId","ssid","bssid","name","forRole","createdBy") VALUES (${randomUUID()},${actor.organizationId},${ssid},${bssid},${name},${forRole},${actor.id})
    ON CONFLICT ("organizationId","bssid") DO UPDATE SET "ssid"=EXCLUDED."ssid","name"=EXCLUDED."name","forRole"=EXCLUDED."forRole" RETURNING "id","ssid","bssid","name","forRole"`;
  await audit(tx, actor, 'COMPANY_WIFI_SAVE', rows[0].id, { name, forRole });
  return { ok: true, wifi: rows[0] };
}

export async function removeWifi(tx: DB, actor: Actor, id: string) {
  mustManage(actor);
  const rows = await tx.$queryRaw<any[]>`DELETE FROM "CompanyWifi" WHERE "id"=${id} AND "organizationId"=${actor.organizationId} RETURNING "name"`;
  if (!rows[0]) throw new WifiError('Không tìm thấy Wi-Fi này.', 404, 'NOT_FOUND');
  await audit(tx, actor, 'COMPANY_WIFI_REMOVE', id, { name: rows[0].name });
  return { ok: true };
}

/** At shift start: the saved company Wi-Fi this phone is on (same organisation, role allowed), or null. */
export async function matchWifi(db: DB, p: { organizationId: string; role?: string | null; bssid: unknown }) {
  const bssid = normalizeBssid(p.bssid);
  if (!bssid) return null;
  const rows = await db.$queryRaw<any[]>`SELECT "id","name" FROM "CompanyWifi" WHERE "organizationId"=${p.organizationId} AND "bssid"=${bssid} AND ("forRole"='ALL' OR "forRole"=${String(p.role || '')}) LIMIT 1`;
  return rows[0] ? { id: rows[0].id as string, name: rows[0].name as string } : null;
}

/** The log line the admin reads: this shift started on the company Wi-Fi. */
export async function recordWifiStart(db: DB, p: { organizationId: string; userId: string; attendanceId: string; wifi: { id: string; name: string } }) {
  await db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${p.organizationId},${p.userId},'WIFI_CHECKIN','ATTENDANCE',${p.attendanceId},${JSON.stringify({ source: WIFI_SOURCE, wifiId: p.wifi.id, name: p.wifi.name })})`;
}
