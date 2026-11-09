/**
 * Hàng hóa theo cân (owner 09/11/2026: "bán 1 tấn sắt giá 15k, mai 14 hay 16k?"; "chi 20tr mua hàng gì?"): the pure rules of
 * the goods lines on a sale or a purchase. Same arithmetic as the server (apps/api-server/src/services/accounting/goods.ts):
 * quantity in thousandths, amount = quantity × unit price rounded half up to the đồng, record amount = sum of the lines.
 * Weight is always in kg ("1 tấn" = 1.000 kg), so a price per kg can never be read as a price per tonne.
 */
export const GOODS_KINDS = ["INCOME", "EXPENSE", "RECEIVABLE", "PAYABLE"];
export const GOODS_UNITS = ["kg", "cái", "lít", "bộ", "chuyến"] as const;
export const MAX_GOODS_LINES = 20;
export type GoodsRow = { name: string; unit: string; quantity: string; unitPrice: string };
export type RecentGoods = { name: string; unit: string; sell: { price: string; date: string } | null; buy: { price: string; date: string } | null; last: string };

export const emptyRow = (unit = "kg"): GoodsRow => ({ name: "", unit, quantity: "", unitPrice: "" });
export const sideOf = (kind: string): "sell" | "buy" => (["INCOME", "RECEIVABLE"].includes(kind) ? "sell" : "buy");

/** What people type ("1.234,5", "1234.5", "1 234,5") → "1234.5"; "" when it is not a number with at most 3 decimals. */
export function normalizeQuantity(text: string): string {
  const t = text.trim().replace(/\s/g, "");
  if (!t) return "";
  // Vietnamese: "." groups thousands, "," is the decimal mark. A lone "." followed by 1–3 digits at the end is a decimal too.
  let s = t;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d{1,11}(\.\d{1,3})?$/.test(s) && Number(s) > 0 ? s.replace(/^0+(?=\d)/, "") : "";
}
const thousandths = (q: string) => {
  const [w, f = ""] = q.split(".");
  return BigInt(w) * BigInt(1000) + BigInt((f + "000").slice(0, 3));
};
/** The line's money in đồng, or null when quantity or price is not valid yet. */
export function lineAmount(row: GoodsRow): string | null {
  const q = normalizeQuantity(row.quantity);
  if (!q || !/^\d{1,12}$/.test(row.unitPrice)) return null;
  return ((thousandths(q) * BigInt(row.unitPrice) + BigInt(500)) / BigInt(1000)).toString();
}
/** Sum of the lines, or null while one of them is incomplete. */
export function goodsTotal(rows: GoodsRow[]): string | null {
  let sum = BigInt(0);
  for (const r of rows) {
    const a = lineAmount(r);
    if (a === null) return null;
    sum += BigInt(a);
  }
  return sum.toString();
}
/** Problems per line (index → message). Empty = ready. */
export function goodsProblems(rows: GoodsRow[]): Record<number, string> {
  const e: Record<number, string> = {};
  rows.forEach((r, i) => {
    if (!r.name.trim()) e[i] = "Ghi tên hàng, ví dụ “Sắt phế liệu”.";
    else if (!normalizeQuantity(r.quantity)) e[i] = r.unit === "kg" ? "Ghi số kg (1 tấn = 1.000 kg), tối đa 3 số lẻ." : "Ghi số lượng lớn hơn 0.";
    else if (!/^\d{1,12}$/.test(r.unitPrice)) e[i] = `Ghi đơn giá (đồng / ${r.unit}).`;
  });
  if (rows.length > MAX_GOODS_LINES) e[MAX_GOODS_LINES] = `Tối đa ${MAX_GOODS_LINES} dòng hàng.`;
  return e;
}
/** "1000" kg → "= 1 tấn"; "1234.5" → "= 1,2345 tấn". Only for kg. */
export function tonnes(row: GoodsRow): string {
  const q = normalizeQuantity(row.quantity);
  if (row.unit !== "kg" || !q || Number(q) < 100) return "";
  return `= ${(Number(q) / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 6 })} tấn`;
}
/** The last price of this item on the same side (selling or buying), to offer as the default. */
export function lastPrice(recent: RecentGoods[], name: string, kind: string): { price: string; date: string; unit: string } | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  const item = recent.find((g) => g.name.toLowerCase() === n);
  const side = item?.[sideOf(kind)];
  return item && side ? { ...side, unit: item.unit } : null;
}
/**
 * The server's "1000.000" / "1234.500" / "1.234" → "1000" / "1234,5" / "1,234" for editing: the decimal mark becomes a comma, so
 * normalizeQuantity never reads "1.234" kg (three decimals) as 1.234 thousand. Whole numbers stay as they are.
 */
export const trimQuantity = (q: string) => (q.includes(".") ? q.replace(/0+$/, "").replace(/\.$/, "").replace(".", ",") : q);

/** What the server receives: names trimmed, quantities normalised, prices as plain digits. */
export const goodsBody = (rows: GoodsRow[]) =>
  rows.map((r) => ({ name: r.name.trim().replace(/\s+/g, " "), unit: r.unit, quantity: normalizeQuantity(r.quantity), unitPrice: r.unitPrice }));

/**
 * R1 (acct-tax-rules; docs/accounting-research/.../dac-thu-phe-lieu.md §1–2): a purchase with an invoice of 5.000.000 đ or more
 * (or several from the same seller on one day adding up to that) paid in cash loses the input VAT deduction and the CIT
 * expense. Warn only: the person may have a reason; the system never blocks recording what really happened.
 */
export const CASH_LIMIT = 5_000_000;
export function cashPaymentWarning(kind: string, method: string, amount: string): string | null {
  if (method !== "CASH" || !["EXPENSE", "PAYABLE"].includes(kind) || !/^\d+$/.test(amount) || Number(amount) < CASH_LIMIT) return null;
  return "Khoản mua từ 5 triệu trả tiền mặt: theo quy định thuế, hóa đơn từ 5 triệu phải chuyển khoản mới được khấu trừ thuế GTGT và tính chi phí. Nên chuyển khoản; nếu đã trả tiền mặt thì vẫn ghi đúng như đã làm.";
}
