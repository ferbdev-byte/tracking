/**
 * Google Drive, plain REST (no SDK): the company's Drive keeps the accounting documents (owner 09/11/2026).
 *
 * Access is the narrow `drive.file` scope: Tracking sees and changes ONLY the files and folders it created itself, never the
 * rest of the company's Drive. The SUPER_ADMIN grants it once with a Google sign-in (OAuth "offline" access); the refresh token
 * is kept encrypted by the caller. Needs GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET and GOOGLE_OAUTH_REDIRECT_URI.
 *
 * GOOGLE_API_TEST_BASE (ignored when NODE_ENV=production) points every call at a local fake Google for the HTTP tests.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

const testBase = () => (process.env.NODE_ENV !== "production" ? process.env.GOOGLE_API_TEST_BASE || "" : "");
const at = (real: string, fake: string) => (testBase() ? testBase() + fake : real);
const URLS = {
  auth: () => at("https://accounts.google.com/o/oauth2/v2/auth", "/auth"),
  token: () => at("https://oauth2.googleapis.com/token", "/token"),
  revoke: () => at("https://oauth2.googleapis.com/revoke", "/revoke"),
  userinfo: () => at("https://openidconnect.googleapis.com/v1/userinfo", "/userinfo"),
  files: () => at("https://www.googleapis.com/drive/v3/files", "/drive/v3/files"),
  upload: () => at("https://www.googleapis.com/upload/drive/v3/files", "/upload/drive/v3/files"),
};
export const SCOPES = "https://www.googleapis.com/auth/drive.file openid email";
const FOLDER = "application/vnd.google-apps.folder";

export function googleConfig() {
  const id = process.env.GOOGLE_OAUTH_CLIENT_ID, secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET, redirect = process.env.GOOGLE_OAUTH_REDIRECT_URI;
  return id && secret && redirect ? { id, secret, redirect } : null;
}

export class DriveError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

// ── The OAuth "state": who asked, for which organisation, until when; signed so the public callback can trust it.
const stateKey = () => createHmac("sha256", process.env.JWT_SECRET || "").update("google-drive-oauth-state").digest();
export function signState(organizationId: string, userId: string, ttlMs = 10 * 60 * 1000) {
  const body = Buffer.from(JSON.stringify({ o: organizationId, u: userId, n: randomBytes(8).toString("hex"), e: Date.now() + ttlMs })).toString("base64url");
  return `${body}.${createHmac("sha256", stateKey()).update(body).digest("base64url")}`;
}
export function readState(state: unknown): { organizationId: string; userId: string; nonce: string; expires: number } | null {
  if (typeof state !== "string" || state.length > 1000) return null;
  const [body, mac] = state.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", stateKey()).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof s.o !== "string" || typeof s.u !== "string" || typeof s.n !== "string" || typeof s.e !== "number" || s.e < Date.now()) return null;
    return { organizationId: s.o, userId: s.u, nonce: s.n, expires: s.e };
  } catch { return null; }
}

export function authUrl(state: string) {
  const cfg = googleConfig();
  if (!cfg) throw new DriveError("Google chưa được cấu hình.");
  const q = new URLSearchParams({ client_id: cfg.id, redirect_uri: cfg.redirect, response_type: "code", scope: SCOPES, access_type: "offline", prompt: "consent", state });
  return `${URLS.auth()}?${q}`;
}

async function call(url: string, init: RequestInit, what: string) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25000) }).catch((e) => { throw new DriveError(`${what}: không kết nối được Google (${String(e?.message || e).slice(0, 80)})`); });
  if (!r.ok) {
    const body = await r.text().catch(() => "");
    const reason = /invalid_grant/.test(body) ? "quyền truy cập đã bị thu hồi hoặc hết hạn" : `mã ${r.status}`;
    throw new DriveError(`${what}: Google trả lỗi (${reason})`, r.status);
  }
  return r;
}
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** The sign-in's one-time code → the long-lived refresh token (and a first access token). */
export async function exchangeCode(code: string) {
  const cfg = googleConfig();
  if (!cfg) throw new DriveError("Google chưa được cấu hình.");
  const j: any = await (await call(URLS.token(), form({ code, client_id: cfg.id, client_secret: cfg.secret, redirect_uri: cfg.redirect, grant_type: "authorization_code" }), "Đổi mã đăng nhập")).json();
  if (!j.refresh_token) throw new DriveError("Google không trả quyền lưu lâu dài. Thử kết nối lại và bấm Cho phép.");
  return { refreshToken: String(j.refresh_token), accessToken: String(j.access_token), expiresIn: Number(j.expires_in) || 3600 };
}
export async function refreshAccess(refreshToken: string) {
  const cfg = googleConfig();
  if (!cfg) throw new DriveError("Google chưa được cấu hình.");
  const j: any = await (await call(URLS.token(), form({ refresh_token: refreshToken, client_id: cfg.id, client_secret: cfg.secret, grant_type: "refresh_token" }), "Lấy quyền Google Drive")).json();
  return { accessToken: String(j.access_token), expiresIn: Number(j.expires_in) || 3600 };
}
export async function userEmail(accessToken: string): Promise<string | null> {
  const j: any = await (await call(URLS.userinfo(), { headers: bearer(accessToken) }, "Đọc tài khoản Google")).json();
  return typeof j.email === "string" ? j.email : null;
}
export async function revoke(token: string) {
  await call(URLS.revoke(), form({ token }), "Thu hồi quyền Google").catch(() => undefined); // best effort: our copy is deleted anyway
}

export async function createFolder(accessToken: string, name: string, parentId?: string): Promise<string> {
  const r = await call(`${URLS.files()}?fields=id`, { method: "POST", headers: { ...bearer(accessToken), "content-type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER, ...(parentId ? { parents: [parentId] } : {}) }) }, "Tạo thư mục");
  return String(((await r.json()) as any).id);
}
export async function findFolder(accessToken: string, name: string, parentId: string): Promise<string | null> {
  const q = `mimeType='${FOLDER}' and name='${name.replace(/['\\]/g, "\\$&")}' and '${parentId}' in parents and trashed=false`;
  const r = await call(`${URLS.files()}?${new URLSearchParams({ q, fields: "files(id)", pageSize: "1" })}`, { headers: bearer(accessToken) }, "Tìm thư mục");
  const id = ((await r.json()) as any).files?.[0]?.id;
  return id ? String(id) : null;
}
/**
 * One file into a folder (multipart: metadata + bytes in one request). Returns the Drive file id only when Google's own MD5
 * and size of what it stored match the bytes sent; otherwise the copy is deleted and this throws (nothing relies on it).
 */
export async function upload(accessToken: string, f: { name: string; mime: string; bytes: Buffer; parentId: string }): Promise<string> {
  const boundary = `fp${randomBytes(12).toString("hex")}`;
  const head = `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: f.name, parents: [f.parentId] })}\r\n--${boundary}\r\ncontent-type: ${f.mime}\r\n\r\n`;
  const body = Buffer.concat([Buffer.from(head, "utf8"), f.bytes, Buffer.from(`\r\n--${boundary}--`, "utf8")]);
  const r = await call(`${URLS.upload()}?uploadType=multipart&fields=id,md5Checksum,size`, { method: "POST", headers: { ...bearer(accessToken), "content-type": `multipart/related; boundary=${boundary}` }, body }, "Tải tệp lên Google Drive");
  const j: any = await r.json();
  const id = String(j.id);
  if (j.md5Checksum !== createHash("md5").update(f.bytes).digest("hex") || Number(j.size) !== f.bytes.length) {
    await remove(accessToken, id);
    throw new DriveError("Tải tệp lên Google Drive: bản trên Drive không khớp tệp gốc");
  }
  return id;
}
export async function download(accessToken: string, fileId: string): Promise<Buffer> {
  const r = await call(`${URLS.files()}/${encodeURIComponent(fileId)}?alt=media`, { headers: bearer(accessToken) }, "Mở tệp từ Google Drive");
  return Buffer.from(await r.arrayBuffer());
}
export async function remove(accessToken: string, fileId: string) {
  await call(`${URLS.files()}/${encodeURIComponent(fileId)}`, { method: "DELETE", headers: bearer(accessToken) }, "Xóa tệp thừa").catch(() => undefined);
}
