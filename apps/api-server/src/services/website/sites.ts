import { createHash, randomBytes, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, text, uuid } from "../accounting/rules";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export type Actor = { id: string; organizationId: string; role: string };

/**
 * Website admin, phase 1: the sites that may post requests for advice. A site proves itself with one secret key. The key is
 * shown ONCE when it is created or rotated; only its SHA-256 is stored, so nobody (not even the database) can read it back.
 */
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const newKey = () => "bls_" + randomBytes(24).toString("hex");
const KEY_FORMAT = /^bls_[0-9a-f]{48}$/;

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'WEBSITE_SITE',${id},${JSON.stringify(detail)})`;
}

export async function list(db: DB, org: string) {
  return db.$queryRaw<any[]>`SELECT "id","name","keyPrefix","isActive","createdAt","rotatedAt","lastUsedAt" FROM "WebsiteSite" WHERE "organizationId"=${org} ORDER BY "createdAt"`;
}

/** Creates a site and returns its key once. The same name twice is refused, so a double press never makes a second key. */
export async function create(tx: DB, actor: Actor, input: any) {
  const name = text(input?.name, 80);
  const id = randomUUID();
  const key = newKey();
  const count = await tx.$executeRaw`INSERT INTO "WebsiteSite" ("id","organizationId","name","keyHash","keyPrefix","createdBy") VALUES (${id},${actor.organizationId},${name},${sha256(key)},${key.slice(0, 12)},${actor.id}) ON CONFLICT ("organizationId","name") DO NOTHING`;
  if (!count) throw new AccountingError("Đã có một web tên này. Dùng “Tạo khóa mới” trên web đó nếu cần khóa khác.", 409, { code: "SITE_EXISTS" });
  await audit(tx, actor, "WEBSITE_SITE_CREATE", id, { name });
  return { id, name, keyPrefix: key.slice(0, 12), key };
}

/** Replaces the key: the old one stops working at once. Returns the new key once. */
export async function rotate(tx: DB, actor: Actor, id: string) {
  const siteId = uuid(id);
  const key = newKey();
  const count = await tx.$executeRaw`UPDATE "WebsiteSite" SET "keyHash"=${sha256(key)},"keyPrefix"=${key.slice(0, 12)},"rotatedAt"=NOW(),"isActive"=TRUE WHERE "id"=${siteId} AND "organizationId"=${actor.organizationId}`;
  if (!count) throw new AccountingError("Không tìm thấy web này.", 404);
  await audit(tx, actor, "WEBSITE_SITE_ROTATE", siteId, {});
  return { id: siteId, keyPrefix: key.slice(0, 12), key };
}

export async function setActive(tx: DB, actor: Actor, id: string, active: boolean) {
  const siteId = uuid(id);
  const count = await tx.$executeRaw`UPDATE "WebsiteSite" SET "isActive"=${active} WHERE "id"=${siteId} AND "organizationId"=${actor.organizationId}`;
  if (!count) throw new AccountingError("Không tìm thấy web này.", 404);
  await audit(tx, actor, active ? "WEBSITE_SITE_ENABLE" : "WEBSITE_SITE_DISABLE", siteId, {});
  return { id: siteId, isActive: active };
}

/** The site a key belongs to, or null. A wrong, malformed or switched-off key all look the same to the caller. */
export async function authenticate(db: DB, key: unknown): Promise<{ id: string; organizationId: string } | null> {
  if (typeof key !== "string" || !KEY_FORMAT.test(key)) return null;
  const rows = await db.$queryRaw<{ id: string; organizationId: string }[]>`SELECT "id","organizationId" FROM "WebsiteSite" WHERE "keyHash"=${sha256(key)} AND "isActive"=TRUE`;
  const site = rows[0];
  if (!site) return null;
  // "last used" is a convenience for the owner: write it at most once a minute, and never let it fail the request
  void Promise.resolve(db.$executeRaw`UPDATE "WebsiteSite" SET "lastUsedAt"=NOW() WHERE "id"=${site.id} AND ("lastUsedAt" IS NULL OR "lastUsedAt" < NOW() - INTERVAL '1 minute')`).catch(() => undefined);
  return site;
}
