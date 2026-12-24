/**
 * Where accounting documents live (owner 09/11/2026): in the company's Google Drive once the SUPER_ADMIN connected it,
 * otherwise in the database as before. Every upload and every read of a document goes through `save` / `load`:
 *  - `save` (called BEFORE the short database transaction, never inside one: no record or pooled connection waits on Google):
 *    with an active Drive connection the bytes go to Drive (folder <gốc>/<năm>/<tháng> by the Vietnam upload day) and the row
 *    keeps only the Drive file id — once Google's MD5 of the stored copy matches; if Drive fails, the bytes are kept in the
 *    database instead (a document is never lost because Google is down) and the connection shows the error to the SUPER_ADMIN;
 *  - `load`: from the database, or from Drive with the connection's token, and the bytes must still have the SHA-256 recorded
 *    at upload (a file changed on Drive is refused, never served as the original). Files are never made public.
 * `migrate` moves documents still in the database to Drive, a few at a time, each only after its Drive copy is verified.
 * One active connection per organisation, always the same Google account while documents are on Drive (with the narrow
 * drive.file permission another account could not open them).
 */
import { createHash, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError } from "../accounting/rules";
import { decryptSecret, encryptSecret, secretsConfigured } from "../bank/secrets";
import * as drive from "./googleDrive";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
type Tx = DB & { $transaction: <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T> };
export type Stored = { storage: "DB" | "GOOGLE_DRIVE"; content: Buffer | null; externalId: string | null; byteSize: number };
type Conn = { id: string; rootFolderId: string; secret: string; accountEmail: string | null };
export const ROOT_FOLDER = "FieldPulse - Chứng từ kế toán";
const MIGRATE_BATCH = 20;

const vnDay = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
/** The names (never the values) of the server settings still missing for Google Drive. */
export const missingConfig = () => [
  ...["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REDIRECT_URI"].filter((k) => !process.env[k]),
  ...(secretsConfigured() ? [] : ["BANK_SECRETS_KEY"]),
];
export const configured = () => !!drive.googleConfig() && secretsConfigured();
const secretContext = (connectionId: string) => `storage:${connectionId}`;
const audit = (db: DB, org: string, actorId: string, action: string, resourceId: string, meta: object) =>
  db.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata","timestamp")
    VALUES (${randomUUID()},${org},${actorId},${action},'StorageConnection',${resourceId},${JSON.stringify(meta)},NOW())`;

async function hasTable(db: Pick<DB, "$queryRaw">) {
  const r = await db.$queryRaw<{ ok: boolean }[]>`SELECT to_regclass('public."StorageConnection"') IS NOT NULL AS ok`;
  return !!r[0]?.ok;
}
async function active(db: Pick<DB, "$queryRaw">, org: string): Promise<Conn | null> {
  if (!(await hasTable(db))) return null;
  const r = await db.$queryRaw<Conn[]>`SELECT "id","rootFolderId","secret","accountEmail" FROM "StorageConnection" WHERE "organizationId"=${org} AND "status"='ACTIVE' LIMIT 1`;
  return r[0] ?? null;
}
async function driveFiles(db: Pick<DB, "$queryRaw">, org: string) {
  const n = await db.$queryRaw<any[]>`SELECT
      (SELECT COUNT(*) FROM "AccountingFile" WHERE "organizationId"=${org} AND "storage"='GOOGLE_DRIVE')
     +(SELECT COUNT(*) FROM "AccountingDocument" WHERE "organizationId"=${org} AND "storage"='GOOGLE_DRIVE') AS drive,
      (SELECT COUNT(*) FROM "AccountingFile" WHERE "organizationId"=${org} AND "storage"='DB')
     +(SELECT COUNT(*) FROM "AccountingDocument" WHERE "organizationId"=${org} AND "storage"='DB' AND "content" IS NOT NULL) AS database`;
  return { drive: Number(n[0].drive), database: Number(n[0].database) };
}

// Access tokens live one hour: kept in memory per connection; month folders found once per connection.
const tokens = new Map<string, { token: string; until: number }>();
const folders = new Map<string, string>();
async function accessToken(conn: Conn) {
  const hit = tokens.get(conn.id);
  if (hit && hit.until > Date.now()) return hit.token;
  const t = await drive.refreshAccess(decryptSecret(conn.secret, secretContext(conn.id)));
  tokens.set(conn.id, { token: t.accessToken, until: Date.now() + (t.expiresIn - 120) * 1000 });
  return t.accessToken;
}
async function folderFor(conn: Conn, token: string, day: string) {
  const [y, m] = [day.slice(0, 4), day.slice(5, 7)];
  const key = `${conn.id}:${y}/${m}`;
  const known = folders.get(key);
  if (known) return known;
  const child = async (name: string, parent: string) => (await drive.findFolder(token, name, parent)) ?? (await drive.createFolder(token, name, parent));
  const year = folders.get(`${conn.id}:${y}`) ?? (await child(y, conn.rootFolderId));
  folders.set(`${conn.id}:${y}`, year);
  const month = await child(m, year);
  folders.set(key, month);
  return month;
}
async function noteError(db: DB, org: string, connectionId: string, message: string) {
  await db.$executeRaw`UPDATE "StorageConnection" SET "lastError"=${message.slice(0, 300)},"lastErrorAt"=NOW() WHERE "id"=${connectionId} AND "organizationId"=${org}`;
}
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/**
 * Bytes to keep for a new document: on Drive when connected (folder of the Vietnam day), else (or if Drive fails) in the row.
 * Call it outside any transaction; if the row is then not written, hand the result to `discard`.
 */
export async function save(db: DB, org: string, f: { bytes: Buffer; name: string; mime: string }): Promise<Stored> {
  const inDb: Stored = { storage: "DB", content: f.bytes, externalId: null, byteSize: f.bytes.length };
  const conn = await active(db, org);
  if (!conn) return inDb;
  try {
    const token = await accessToken(conn);
    const externalId = await drive.upload(token, { name: f.name, mime: f.mime, bytes: f.bytes, parentId: await folderFor(conn, token, vnDay()) });
    await db.$executeRaw`UPDATE "StorageConnection" SET "lastError"=NULL,"lastErrorAt"=NULL WHERE "id"=${conn.id} AND "organizationId"=${org} AND "lastError" IS NOT NULL`;
    return { storage: "GOOGLE_DRIVE", content: null, externalId, byteSize: f.bytes.length };
  } catch (e) {
    await noteError(db, org, conn.id, `Lưu lên Google Drive lỗi, tệp đã giữ trong database: ${(e as Error).message}`).catch(() => undefined);
    return inDb;
  }
}

/** A Drive copy whose row was not written (refused, or the same file saved by someone else at that moment): best-effort delete. */
export async function discard(db: DB, org: string, s: Stored) {
  if (s.storage !== "GOOGLE_DRIVE" || !s.externalId) return;
  const conn = await active(db, org);
  if (conn) await drive.remove(await accessToken(conn).catch(() => ""), s.externalId);
}

/** The bytes of one stored document, wherever they live; from Drive only if they still have the recorded SHA-256. */
export async function load(db: Pick<DB, "$queryRaw">, org: string, row: { storage?: string | null; content?: Buffer | Uint8Array | null; externalId?: string | null; sha256?: string | null }): Promise<Buffer> {
  if (row.storage !== "GOOGLE_DRIVE") return Buffer.from(row.content ?? []);
  const conn = await active(db, org);
  if (!conn)
    throw new AccountingError("Tệp này nằm trên Google Drive của công ty nhưng kết nối Drive đang ngắt. SUPER_ADMIN kết nối lại đúng tài khoản Google cũ ở Kế toán › Thiết lập › Lưu trữ chứng từ để mở tệp.", 409, { code: "DRIVE_DISCONNECTED" });
  let bytes: Buffer;
  try {
    bytes = await drive.download(await accessToken(conn), String(row.externalId));
  } catch (e) {
    if ((e as drive.DriveError).status === 404)
      throw new AccountingError("Tệp này không còn trên Google Drive (có thể đã bị xóa trong thư mục chứng từ trên Drive). Khôi phục tệp từ Thùng rác của Drive trong 30 ngày.", 410, { code: "DRIVE_FILE_MISSING" });
    throw new AccountingError(`Chưa mở được tệp từ Google Drive (${(e as Error).message}). Thử lại sau ít phút.`, 502, { code: "DRIVE_UNAVAILABLE" });
  }
  if (row.sha256 && sha(bytes) !== row.sha256)
    throw new AccountingError("Tệp trên Google Drive đã bị thay đổi so với lúc tải lên, nên không mở như chứng từ gốc. Khôi phục phiên bản cũ của tệp trên Drive (Quản lý phiên bản) hoặc tải lại chứng từ.", 409, { code: "DRIVE_FILE_CHANGED" });
  return bytes;
}

/** For the SUPER_ADMIN's Thiết lập › Lưu trữ: is Google set up on the server, the connection, and where the documents are. */
export async function status(db: Pick<DB, "$queryRaw">, org: string) {
  const out = { configured: configured(), missing: missingConfig(), connection: null as any, counts: { drive: 0, database: 0 } };
  if (!(await hasTable(db))) return out;
  const c = await db.$queryRaw<any[]>`SELECT s."status",s."accountEmail",s."connectedAt",s."lastError",s."lastErrorAt",COALESCE(NULLIF(TRIM(u."fullName"),''),u."username") AS "connectedByName"
    FROM "StorageConnection" s JOIN "User" u ON u."id"=s."connectedBy" WHERE s."organizationId"=${org} ORDER BY (s."status"='ACTIVE') DESC,s."connectedAt" DESC LIMIT 1`;
  out.connection = c[0] ?? null;
  out.counts = await driveFiles(db, org);
  return out;
}

/** "Kết nối Google Drive": the Google sign-in address for this SUPER_ADMIN (the signed state says who and for which company). */
export function start(actor: { id: string; organizationId: string }) {
  if (!configured())
    throw new AccountingError(`Máy chủ chưa bật kết nối Google Drive: cần thêm ${missingConfig().join(", ")} trên Render.`, 503, { code: "DRIVE_NOT_CONFIGURED" });
  return { url: drive.authUrl(drive.signState(actor.organizationId, actor.id)) };
}

// A state is used once (this API runs as one instance; a state lives 10 minutes).
const usedStates = new Map<string, number>();
function useState(nonce: string, expires: number) {
  const now = Date.now();
  for (const [k, until] of usedStates) if (until < now) usedStates.delete(k);
  if (usedStates.has(nonce)) return false;
  usedStates.set(nonce, expires);
  return true;
}

/**
 * Google sends the browser back with a one-time code. The state must be ours, fresh, unused, and its user still an active
 * SUPER_ADMIN of that organisation. While documents are on Drive, only the Google account that holds them may be connected.
 * The root folder is found again (same account) or created; an earlier connection is ended and its permission revoked.
 */
export async function finish(db: Tx, query: any) {
  const state = drive.readState(query?.state);
  if (!state) throw new AccountingError("Phiên kết nối không hợp lệ hoặc đã quá 10 phút. Bấm Kết nối Google Drive lại.", 400, { code: "DRIVE_STATE" });
  if (query?.error) throw new AccountingError("Bạn chưa cho phép truy cập Google Drive.", 400, { code: "DRIVE_DENIED" });
  if (typeof query?.code !== "string" || !query.code) throw new AccountingError("Google không trả mã đăng nhập.", 400, { code: "DRIVE_STATE" });
  const org = state.organizationId;
  const who = await db.$queryRaw<any[]>`SELECT u."id" FROM "User" u LEFT JOIN "Role" r ON r."id"=u."roleId"
    WHERE u."id"=${state.userId} AND u."organizationId"=${org} AND u."isActive"=TRUE AND COALESCE(r."name",u."role")='SUPER_ADMIN'`;
  if (!who.length) throw new AccountingError("Chỉ SUPER_ADMIN đang hoạt động mới kết nối được Google Drive.", 403, { code: "OWNER_ONLY" });
  if (!useState(state.nonce, state.expires)) throw new AccountingError("Phiên kết nối này đã dùng rồi. Bấm Kết nối Google Drive lại.", 400, { code: "DRIVE_STATE" });
  const granted = await drive.exchangeCode(query.code);
  const email = await drive.userEmail(granted.accessToken).catch(() => null);
  const refuse = async (message: string, code: string) => { await drive.revoke(granted.refreshToken); throw new AccountingError(message, 409, { code }); };
  if (!email) await refuse("Chưa đọc được tài khoản Google vừa chọn. Thử kết nối lại.", "DRIVE_UNAVAILABLE");
  const last = await db.$queryRaw<any[]>`SELECT "accountEmail" FROM "StorageConnection" WHERE "organizationId"=${org} AND "accountEmail" IS NOT NULL ORDER BY "connectedAt" DESC LIMIT 1`;
  if (last.length && String(last[0].accountEmail).toLowerCase() !== String(email).toLowerCase() && (await driveFiles(db, org)).drive > 0)
    await refuse(`Chứng từ cũ đang nằm trên Google Drive của ${last[0].accountEmail}. Kết nối lại đúng tài khoản đó.`, "DRIVE_OTHER_ACCOUNT");
  // the same Google account connected again: the folder Tracking made before is still visible to it (drive.file) — reuse it
  const rootFolderId = (await drive.findFolder(granted.accessToken, ROOT_FOLDER, "root").catch(() => null)) ?? (await drive.createFolder(granted.accessToken, ROOT_FOLDER));
  const id = randomUUID();
  const secret = encryptSecret(granted.refreshToken, secretContext(id));
  const ended = await db.$transaction(async (tx) => {
    const old = await tx.$queryRaw<any[]>`SELECT "id","secret" FROM "StorageConnection" WHERE "organizationId"=${org} AND "status"='ACTIVE' FOR UPDATE`;
    // Only the rows locked above (READ COMMITTED: this UPDATE takes a new snapshot). One committed since then by a return at the
    // same moment makes the INSERT fail instead, rather than being ended here without its permission revoked at Google.
    await tx.$executeRaw`UPDATE "StorageConnection" SET "status"='REVOKED',"secret"=NULL,"revokedBy"=${state.userId},"revokedAt"=NOW() WHERE "organizationId"=${org} AND "id" = ANY(${old.map((o) => o.id)}::text[])`;
    await tx.$executeRaw`INSERT INTO "StorageConnection" ("id","organizationId","provider","status","accountEmail","rootFolderId","secret","connectedBy")
      VALUES (${id},${org},'GOOGLE_DRIVE','ACTIVE',${email},${rootFolderId},${secret},${state.userId})`;
    await audit(tx, org, state.userId, "STORAGE_CONNECTED", id, { provider: "GOOGLE_DRIVE", accountEmail: email, replaced: old.map((o) => o.id) });
    return old as { id: string; secret: string | null }[];
  }).catch(async (e) => { await drive.revoke(granted.refreshToken); throw e; });
  for (const o of ended) {
    tokens.delete(o.id);
    for (const k of [...folders.keys()]) if (k.startsWith(`${o.id}:`)) folders.delete(k);
    if (o.secret) await drive.revoke(decryptSecret(o.secret, secretContext(o.id))); // the replaced permission is dropped at Google too
  }
  tokens.set(id, { token: granted.accessToken, until: Date.now() + (granted.expiresIn - 120) * 1000 });
  return { organizationId: org, accountEmail: email };
}

/** "Ngắt kết nối": Google is asked to drop the permission, our encrypted copy is deleted. Files already on Drive stay there. */
export async function disconnect(db: DB, actor: { id: string; organizationId: string }) {
  const conn = await active(db, actor.organizationId);
  if (!conn) return { already: true };
  await drive.revoke(decryptSecret(conn.secret, secretContext(conn.id)));
  const n = await db.$executeRaw`UPDATE "StorageConnection" SET "status"='REVOKED',"secret"=NULL,"revokedBy"=${actor.id},"revokedAt"=NOW() WHERE "id"=${conn.id} AND "organizationId"=${actor.organizationId} AND "status"='ACTIVE'`;
  if (n) await audit(db, actor.organizationId, actor.id, "STORAGE_DISCONNECTED", conn.id, { provider: "GOOGLE_DRIVE", accountEmail: conn.accountEmail });
  tokens.delete(conn.id);
  return { already: !n };
}

/**
 * Move up to 20 documents still in the database to Drive, read one at a time. The database copy is emptied only after the
 * Drive copy is verified (Google's MD5 and size) and only if the row is still in the database (two clicks at once never move
 * a row twice; the loser's Drive copy is deleted). Returns how many moved and how many are left.
 */
export async function migrate(db: DB, actor: { id: string; organizationId: string }) {
  const org = actor.organizationId;
  const conn = await active(db, org);
  if (!conn) throw new AccountingError("Chưa kết nối Google Drive.", 409, { code: "DRIVE_NOT_CONNECTED" });
  const rows = await db.$queryRaw<any[]>`(SELECT 'FILE'::text AS t,"id","name","mime","sha256","createdAt" FROM "AccountingFile" WHERE "organizationId"=${org} AND "storage"='DB' ORDER BY "createdAt" LIMIT ${MIGRATE_BATCH})
    UNION ALL (SELECT 'DOC'::text,"id","name","mime","sha256","createdAt" FROM "AccountingDocument" WHERE "organizationId"=${org} AND "storage"='DB' AND "content" IS NOT NULL ORDER BY "createdAt" LIMIT ${MIGRATE_BATCH})
    ORDER BY "createdAt" LIMIT ${MIGRATE_BATCH}`;
  let moved = 0, failed = false;
  const token = await accessToken(conn).catch((e) => { throw new AccountingError(`Chưa vào được Google Drive (${(e as Error).message}).`, 502, { code: "DRIVE_UNAVAILABLE" }); });
  for (const r of rows) {
    const got = r.t === "FILE"
      ? await db.$queryRaw<any[]>`SELECT "content" FROM "AccountingFile" WHERE "id"=${r.id} AND "organizationId"=${org} AND "storage"='DB'`
      : await db.$queryRaw<any[]>`SELECT "content" FROM "AccountingDocument" WHERE "id"=${r.id} AND "organizationId"=${org} AND "storage"='DB'`;
    if (!got[0]?.content) continue; // moved by a click at the same moment
    const bytes = Buffer.from(got[0].content);
    if (r.sha256 && sha(bytes) !== r.sha256) continue; // never replace a copy that does not match its record
    let externalId: string;
    try {
      externalId = await drive.upload(token, { name: r.name, mime: r.mime, bytes, parentId: await folderFor(conn, token, vnDay()) });
    } catch (e) {
      await noteError(db, org, conn.id, `Chuyển tệp cũ lên Google Drive lỗi: ${(e as Error).message}`);
      failed = true;
      break;
    }
    const n = r.t === "FILE"
      ? await db.$executeRaw`UPDATE "AccountingFile" SET "storage"='GOOGLE_DRIVE',"externalId"=${externalId},"byteSize"=${bytes.length},"content"=NULL WHERE "id"=${r.id} AND "organizationId"=${org} AND "storage"='DB'`
      : await db.$executeRaw`UPDATE "AccountingDocument" SET "storage"='GOOGLE_DRIVE',"externalId"=${externalId},"byteSize"=${bytes.length},"content"=NULL WHERE "id"=${r.id} AND "organizationId"=${org} AND "storage"='DB'`;
    if (n) moved++; else await drive.remove(token, externalId);
  }
  if (moved) await audit(db, org, actor.id, "STORAGE_MIGRATED", conn.id, { moved });
  if (moved && !failed) await db.$executeRaw`UPDATE "StorageConnection" SET "lastError"=NULL,"lastErrorAt"=NULL WHERE "id"=${conn.id} AND "organizationId"=${org} AND "lastError" IS NOT NULL`;
  return { moved, left: (await driveFiles(db, org)).database };
}

/** Test helper only: forget cached tokens, folders and used states. */
export function resetCaches() { tokens.clear(); folders.clear(); usedStates.clear(); }
