import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError } from "./rules";

/**
 * Hàng hóa theo cân (owner 09/11/2026: "bán 1 tấn sắt giá 15k, mai 14 hay 16k thì sao?"): a sale or a purchase can say what
 * it was — goods, quantity, unit, unit price. Each sale keeps the price of its own day, so tomorrow's 14k or 16k never rewrites
 * today's 15k; the last price of each item is offered as the default next time.
 *
 * Money stays exact: quantities have at most 3 decimals and are handled as thousandths in BigInt, the line amount is
 * quantity × unit price rounded to the đồng (half up, same as the database CHECK), and the record's amount must equal the
 * sum of its lines. Weight is always in kg (1 tấn = 1.000 kg) so a price per kg can never be read as a price per tonne.
 */
type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

export const GOODS_KINDS = ["INCOME", "EXPENSE", "RECEIVABLE", "PAYABLE"];
export const GOODS_UNITS = ["kg", "cái", "lít", "bộ", "chuyến"];
export const MAX_GOODS_LINES = 20;

// lower() in a database with the C locale leaves "Ắ" and "Đ" as they are; translate() lowers them too. Constants, so the same text twice is the same expression for DISTINCT ON / ORDER BY.
const VN_LOWER = "àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ";
const lowerName = Prisma.raw(`translate(lower(i."name"),'${VN_LOWER.toUpperCase()}','${VN_LOWER}')`);

export type GoodsLine = { name: string; unit: string; quantity: string; unitPrice: bigint; amount: bigint };

/** "1234.5" → 1234500 thousandths; refuses anything but a positive number with up to 3 decimals. */
function thousandths(value: unknown): bigint {
  const s = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof s !== "string" || !/^\d{1,11}(\.\d{1,3})?$/.test(s.trim()))
    throw new AccountingError("Số lượng phải là số dương, tối đa 3 chữ số sau dấu phẩy.", 400, { code: "GOODS_QUANTITY" });
  const [whole, frac = ""] = s.trim().split(".");
  const value3 = BigInt(whole) * BigInt(1000) + BigInt((frac + "000").slice(0, 3));
  if (value3 <= BigInt(0)) throw new AccountingError("Số lượng phải lớn hơn 0.", 400, { code: "GOODS_QUANTITY" });
  return value3;
}
const asDecimal = (milli: bigint) => {
  const whole = milli / BigInt(1000), frac = (milli % BigInt(1000)).toString().padStart(3, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
};

/** Validate the lines sent with a record. `undefined` = the client did not send lines (leave them as they are). */
export function parseGoods(kind: string, raw: unknown): GoodsLine[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new AccountingError("Danh sách hàng hóa không hợp lệ.", 400, { code: "GOODS_INVALID" });
  if (!raw.length) return [];
  if (!GOODS_KINDS.includes(kind))
    throw new AccountingError("Chỉ khoản thu, chi, phải thu, phải trả mới ghi hàng hóa.", 400, { code: "GOODS_KIND" });
  if (raw.length > MAX_GOODS_LINES) throw new AccountingError(`Tối đa ${MAX_GOODS_LINES} dòng hàng hóa cho một hồ sơ.`, 400, { code: "GOODS_TOO_MANY" });
  return raw.map((line: any, i: number) => {
    const name = typeof line?.name === "string" ? line.name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 100) throw new AccountingError(`Dòng ${i + 1}: ghi tên hàng (tối đa 100 ký tự).`, 400, { code: "GOODS_NAME" });
    const unit = typeof line?.unit === "string" ? line.unit.trim() : "";
    if (!GOODS_UNITS.includes(unit)) throw new AccountingError(`Dòng ${i + 1}: đơn vị phải là ${GOODS_UNITS.join(", ")}.`, 400, { code: "GOODS_UNIT" });
    const milli = thousandths(line?.quantity);
    const price = typeof line?.unitPrice === "string" && /^\d{1,12}$/.test(line.unitPrice) ? BigInt(line.unitPrice) : null;
    if (price === null) throw new AccountingError(`Dòng ${i + 1}: đơn giá là số đồng nguyên, không âm.`, 400, { code: "GOODS_PRICE" });
    const amount = (milli * price + BigInt(500)) / BigInt(1000);
    return { name, unit, quantity: asDecimal(milli), unitPrice: price, amount };
  });
}

/** The record's amount must be the sum of its goods lines (when it has any). */
export function requireGoodsTotal(lines: GoodsLine[] | undefined, total: bigint) {
  if (!lines || !lines.length) return;
  const sum = lines.reduce((s, l) => s + l.amount, BigInt(0));
  if (sum !== total)
    throw new AccountingError(`Tổng tiền ${total.toString()} đ không khớp tổng các dòng hàng ${sum.toString()} đ. Tải lại và kiểm tra.`, 400, { code: "GOODS_TOTAL_MISMATCH", sum: sum.toString() });
}

const lineId = (org: string, entryId: string, position: number) => {
  const h = createHash("sha256").update(`goods:${org}:${entryId}:${position}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/** Replace the goods lines of a record (called only where the record itself may be written: create, or edit of a draft). */
export async function saveGoods(tx: DB, org: string, entryId: string, lines: GoodsLine[]) {
  await tx.$executeRaw`DELETE FROM "AccountingEntryItem" WHERE "entryId"=${entryId} AND "organizationId"=${org}`;
  for (const [position, l] of lines.entries())
    await tx.$executeRaw`INSERT INTO "AccountingEntryItem" ("id","organizationId","entryId","position","name","unit","quantity","unitPrice","amount") VALUES (${lineId(org, entryId, position)},${org},${entryId},${position},${l.name},${l.unit},${l.quantity}::numeric,${l.unitPrice},${l.amount})`;
}

export async function goodsOf(db: DB, org: string, entryId: string) {
  return db.$queryRaw<any[]>`SELECT "name","unit","quantity"::text AS quantity,"unitPrice"::text AS "unitPrice","amount"::text AS amount FROM "AccountingEntryItem" WHERE "entryId"=${entryId} AND "organizationId"=${org} ORDER BY "position"`;
}

/**
 * Each item's last selling and buying price (from recorded, not cancelled, records), newest item first: the default price
 * the next time it is sold or bought, and the price history people look at when "hôm nay 15k, mai 14 hay 16k".
 */
export async function recentGoods(db: DB, org: string) {
  const rows = await db.$queryRaw<any[]>`
    SELECT DISTINCT ON (${lowerName}, CASE WHEN e."kind" IN ('INCOME','RECEIVABLE') THEN 'SELL' ELSE 'BUY' END)
      i."name", i."unit", i."unitPrice"::text AS "unitPrice", e."date"::text AS date,
      CASE WHEN e."kind" IN ('INCOME','RECEIVABLE') THEN 'SELL' ELSE 'BUY' END AS side
    FROM "AccountingEntryItem" i JOIN "AccountingEntry" e ON e."id"=i."entryId" AND e."organizationId"=i."organizationId"
    WHERE i."organizationId"=${org} AND e."status"<>'CANCELLED'
    ORDER BY ${lowerName}, side, e."date" DESC, e."createdAt" DESC, i."position"
    LIMIT 400`;
  const byName = new Map<string, { name: string; unit: string; sell: { price: string; date: string } | null; buy: { price: string; date: string } | null; last: string }>();
  for (const r of rows) {
    const key = String(r.name).toLowerCase();
    const item = byName.get(key) ?? { name: r.name, unit: r.unit, sell: null, buy: null, last: r.date };
    item[r.side === "SELL" ? "sell" : "buy"] = { price: r.unitPrice, date: r.date };
    if (r.date > item.last) { item.last = r.date; item.unit = r.unit; item.name = r.name; }
    byName.set(key, item);
  }
  return [...byName.values()].sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.name.localeCompare(b.name, "vi"))).slice(0, 100);
}

/** One item's price over time (sales and purchases), newest first — "giá sắt mấy hôm nay". */
export async function priceHistory(db: DB, org: string, name: unknown) {
  const n = typeof name === "string" ? name.trim() : "";
  if (!n || n.length > 100) throw new AccountingError("Ghi tên hàng cần xem giá.", 400);
  return db.$queryRaw<any[]>`
    SELECT e."id" AS "entryId", e."date"::text AS date, CASE WHEN e."kind" IN ('INCOME','RECEIVABLE') THEN 'SELL' ELSE 'BUY' END AS side,
      i."quantity"::text AS quantity, i."unit", i."unitPrice"::text AS "unitPrice", i."amount"::text AS amount, e."party"
    FROM "AccountingEntryItem" i JOIN "AccountingEntry" e ON e."id"=i."entryId" AND e."organizationId"=i."organizationId"
    WHERE i."organizationId"=${org} AND ${lowerName}=${n.toLowerCase()} AND e."status"<>'CANCELLED'
    ORDER BY e."date" DESC, e."createdAt" DESC LIMIT 60`;
}
