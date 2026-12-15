import assert from "assert";
import { parseScan } from "./receiptScan";

const today = "2026-11-02";
const alert = {
  kind: "BALANCE_ALERT",
  direction: "OUT",
  amount: "-1500000",
  date: "2026-11-01",
  reference: "FT26305ABC123",
  note: "CHI TAM UNG DOT 1",
  bankBalanceAfter: "25300000",
};

// Tin nhắn biến động: giữ đủ, bỏ dấu trừ của khoản chi
assert.deepStrictEqual(parseScan(alert, today), {
  ...alert,
  amount: "1500000",
  seller: null,
});

// Biên lai chuyển khoản: luôn bỏ số dư
assert.strictEqual(
  parseScan({ ...alert, kind: "TRANSFER_RECEIPT" }, today).bankBalanceAfter,
  null,
);

// Sai dạng thì để trống, không sửa hộ
const bad = parseScan(
  {
    ...alert,
    amount: "1.500.000",
    date: "2026-02-30",
    reference: "x".repeat(101),
    bankBalanceAfter: "25,300,000",
  },
  today,
);
assert.deepStrictEqual(
  [bad.amount, bad.date, bad.reference, bad.bankBalanceAfter],
  [null, null, null, null],
);
assert.strictEqual(parseScan({ ...alert, amount: "0" }, today).amount, null);
assert.strictEqual(parseScan({ ...alert, date: "2026-11-03" }, today).date, null);
assert.strictEqual(parseScan({ ...alert, amount: null }, today).amount, null);
assert.strictEqual(parseScan({ ...alert, bankBalanceAfter: "-200000" }, today).bankBalanceAfter, "-200000");

// Ảnh không phải chứng từ / dữ liệu rác: trống hết
assert.deepStrictEqual(parseScan({ ...alert, kind: "OTHER" }, today), {
  kind: "OTHER",
  direction: null,
  amount: null,
  date: null,
  reference: null,
  note: null,
  bankBalanceAfter: null,
  seller: null,
});
assert.strictEqual(parseScan("garbage", today).kind, "OTHER");

// B116 GĐ1: hóa đơn mua hàng — tổng tiền, ngày, người bán; không có số dư. Người bán chỉ nhận ở hóa đơn.
const invoice = parseScan({ kind: "INVOICE", direction: null, amount: "8500000", date: "2026-11-01", reference: "0001234", note: null, bankBalanceAfter: "99", seller: " Cửa hàng vật tư (mẫu) " }, today);
assert.deepStrictEqual([invoice.kind, invoice.amount, invoice.date, invoice.seller, invoice.bankBalanceAfter], ["INVOICE", "8500000", "2026-11-01", "Cửa hàng vật tư (mẫu)", null]);
assert.strictEqual(parseScan({ ...alert, seller: "Ai đó" }, today).seller, null);
assert.strictEqual(parseScan({ ...alert, kind: "HACK" }, today).amount, null);

console.log("receiptScan parseScan: OK");

// Hướng tiền: chỉ nhận IN / OUT, còn lại để trống
assert.strictEqual(parseScan({ ...alert, direction: "IN" }, today).direction, "IN");
assert.strictEqual(parseScan({ ...alert, direction: "+" }, today).direction, null);
assert.strictEqual(parseScan({ ...alert, direction: undefined }, today).direction, null);
console.log("receiptScan direction: OK");
