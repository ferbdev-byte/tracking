import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, uuid } from "../accounting/rules";
import type { Actor } from "./sites";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

/**
 * Website admin, phase 2: the market-price list on the public site's home page.
 * The owner's screen sees the numbers; the public side gets category, material, unit and trend only (the numbers stay internal).
 * This is a display list, not a ledger: no money moves. Every change leaves a history row (who, when, from what to what).
 */
export const TRENDS = ["up", "down", "stable"] as const;
const MAX_PRICE = 2_000_000_000;
const CONTROL = /[\u0000-\u001F\u007F]/g;
const oneLine = (value: string) => value.replace(CONTROL, " ").replace(/\s+/g, " ").trim();

const invalid = (fields: string[]) => new AccountingError("Dòng giá chưa hợp lệ. Kiểm tra lại các ô đã điền.", 400, { code: "INVALID", fields });

function word(name: string, value: unknown, max: number): string {
  if (typeof value !== "string") throw invalid([name]);
  const clean = oneLine(value);
  if (clean.length < 1 || clean.length > max) throw invalid([name]);
  return clean;
}
/** A whole number of VND, as a number or a string of digits (the screen may send either). */
function money(name: string, value: unknown): number {
  const n = typeof value === "string" && /^\d{1,10}$/.test(value) ? Number(value) : value;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0 || n > MAX_PRICE) throw invalid([name]);
  return n;
}

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'WEBSITE_PRICE',${id},${JSON.stringify(detail)})`;
}
async function history(tx: DB, actor: Actor, priceId: string, action: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "WebsitePriceHistory" ("id","priceId","organizationId","actorId","action","detail") VALUES (${randomUUID()},${priceId},${actor.organizationId},${actor.id},${action},${JSON.stringify(detail)}::jsonb)`;
}

const COLUMNS = Prisma.sql`"id","category","material","priceMin","priceMax","unit","trend","isActive","version","createdAt","updatedAt"`;

export async function list(db: DB, actor: Actor) {
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${COLUMNS} FROM "WebsitePrice" WHERE "organizationId"=${actor.organizationId} ORDER BY "category","material" LIMIT 500`);
  return { rows };
}

export async function get(db: DB, actor: Actor, id: string) {
  const priceId = uuid(id);
  const rows = await db.$queryRaw<any[]>(Prisma.sql`SELECT ${COLUMNS} FROM "WebsitePrice" WHERE "organizationId"=${actor.organizationId} AND "id"=${priceId}`);
  if (!rows[0]) throw new AccountingError("Không tìm thấy dòng giá này.", 404);
  const past = await db.$queryRaw<any[]>`SELECT h."id",h."action",h."detail",h."createdAt",h."actorId",u."fullName" AS "actorName" FROM "WebsitePriceHistory" h LEFT JOIN "User" u ON u."id"=h."actorId" WHERE h."priceId"=${priceId} AND h."organizationId"=${actor.organizationId} ORDER BY h."createdAt", h."id"`;
  return { price: rows[0], history: past };
}

/** Creates a line. The screen makes the id once, so a double press changes nothing; the same category and material twice is refused. */
export async function create(tx: DB, actor: Actor, input: any) {
  const id = input?.id === undefined ? randomUUID() : uuid(input.id).toLowerCase();
  const category = word("category", input?.category, 80);
  const material = word("material", input?.material, 120);
  const priceMin = money("priceMin", input?.priceMin);
  const priceMax = money("priceMax", input?.priceMax);
  if (priceMax < priceMin) throw invalid(["priceMax"]);
  const unit = input?.unit === undefined ? "vnđ/kg" : word("unit", input.unit, 20);
  const trend = input?.trend === undefined ? "stable" : input.trend;
  if (!(TRENDS as readonly string[]).includes(trend)) throw invalid(["trend"]);
  const isActive = input?.isActive === undefined ? true : input.isActive;
  if (typeof isActive !== "boolean") throw invalid(["isActive"]);

  const count = await tx.$executeRaw`INSERT INTO "WebsitePrice" ("id","organizationId","category","material","priceMin","priceMax","unit","trend","isActive","createdBy","updatedBy") VALUES (${id},${actor.organizationId},${category},${material},${priceMin},${priceMax},${unit},${trend},${isActive},${actor.id},${actor.id}) ON CONFLICT DO NOTHING`;
  if (!count) {
    const rows = await tx.$queryRaw<{ organizationId: string }[]>`SELECT "organizationId" FROM "WebsitePrice" WHERE "id"=${id}`;
    if (rows[0] && rows[0].organizationId === actor.organizationId) return { id, created: false as const };
    throw new AccountingError("Đã có dòng giá cho loại phế liệu này.", 409, { code: "PRICE_EXISTS" });
  }
  await history(tx, actor, id, "CREATED", { priceMin, priceMax, unit, trend, isActive });
  await audit(tx, actor, "WEBSITE_PRICE_CREATE", id, {});
  return { id, created: true as const };
}

/** Changes the numbers, the trend, the on/off switch or the names. A stale version is refused and nothing is written. */
export async function update(tx: DB, actor: Actor, id: string, input: any) {
  const priceId = uuid(id);
  const version = Number(input?.version);
  if (!Number.isSafeInteger(version) || version < 1) throw new AccountingError("Thiếu phiên bản hiện tại. Tải lại rồi thử lại.", 400, { code: "VERSION_REQUIRED" });
  const rows = await tx.$queryRaw<any[]>`SELECT "category","material","priceMin","priceMax","unit","trend","isActive","version" FROM "WebsitePrice" WHERE "id"=${priceId} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  const before = rows[0];
  if (!before) throw new AccountingError("Không tìm thấy dòng giá này.", 404);
  if (before.version !== version) throw new AccountingError("Dòng giá vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: before.version });

  const next = { ...before };
  const log: Array<[string, unknown]> = [];
  if (input.category !== undefined || input.material !== undefined || input.unit !== undefined) {
    const category = input.category === undefined ? before.category : word("category", input.category, 80);
    const material = input.material === undefined ? before.material : word("material", input.material, 120);
    const unit = input.unit === undefined ? before.unit : word("unit", input.unit, 20);
    if (category !== before.category || material !== before.material || unit !== before.unit) {
      log.push(["TEXT", { from: { category: before.category, material: before.material, unit: before.unit }, to: { category, material, unit } }]);
      Object.assign(next, { category, material, unit });
    }
  }
  if (input.priceMin !== undefined || input.priceMax !== undefined) {
    const priceMin = input.priceMin === undefined ? before.priceMin : money("priceMin", input.priceMin);
    const priceMax = input.priceMax === undefined ? before.priceMax : money("priceMax", input.priceMax);
    if (priceMax < priceMin) throw invalid(["priceMax"]);
    if (priceMin !== before.priceMin || priceMax !== before.priceMax) {
      log.push(["PRICE", { from: { priceMin: before.priceMin, priceMax: before.priceMax }, to: { priceMin, priceMax } }]);
      Object.assign(next, { priceMin, priceMax });
    }
  }
  if (input.trend !== undefined) {
    if (!(TRENDS as readonly string[]).includes(input.trend)) throw invalid(["trend"]);
    if (input.trend !== before.trend) { log.push(["TREND", { from: before.trend, to: input.trend }]); next.trend = input.trend; }
  }
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== "boolean") throw invalid(["isActive"]);
    if (input.isActive !== before.isActive) { log.push(["ACTIVE", { from: before.isActive, to: input.isActive }]); next.isActive = input.isActive; }
  }
  if (!log.length) throw new AccountingError("Không có gì thay đổi.", 400, { code: "NO_CHANGE" });

  const count = await tx.$executeRaw`UPDATE "WebsitePrice" SET "category"=${next.category},"material"=${next.material},"unit"=${next.unit},"priceMin"=${next.priceMin},"priceMax"=${next.priceMax},"trend"=${next.trend},"isActive"=${next.isActive},"version"="version"+1,"updatedBy"=${actor.id},"updatedAt"=NOW() WHERE "id"=${priceId} AND "organizationId"=${actor.organizationId} AND "version"=${version}`;
  if (!count) throw new AccountingError("Dòng giá vừa được người khác cập nhật. Tải lại rồi thử lại.", 409, { code: "STALE_VERSION" });
  for (const [action, detail] of log) await history(tx, actor, priceId, action, detail);
  await audit(tx, actor, "WEBSITE_PRICE_UPDATE", priceId, { actions: log.map(([a]) => a) });
  return { id: priceId, version: version + 1 };
}

/** What the public site may read: active lines of one organisation, WITHOUT the numbers. */
export async function publicList(db: DB, org: string) {
  return db.$queryRaw<any[]>`SELECT "id","category","material","unit","trend" FROM "WebsitePrice" WHERE "organizationId"=${org} AND "isActive"=TRUE ORDER BY "category","material"`;
}
