import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Connection, connectionLabel, anyLive, ago } from "../src/components/accounting/cashflowLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const conn = (over: Omit<Partial<Connection>, "health"> & { health?: Partial<Connection["health"]> } = {}): Connection => ({
  id: "1", accountName: "ACB", provider: "SEPAY", environment: "LIVE", status: "ACTIVE", shareScope: "ALL", lastEventAt: null, lastSyncAt: null,
  ...over,
  health: { state: "HEALTHY", live: true, sandbox: false, verified: true, alerts: [], ...(over.health ?? {}) },
});

test("'Đồng bộ trực tiếp' is claimed ONLY for a verified, granted, active, error-free LIVE connection", () => {
  assert.equal(connectionLabel(conn()).text, "Đồng bộ trực tiếp");
  assert.notEqual(connectionLabel(conn({ health: { verified: false, live: false } })).text, "Đồng bộ trực tiếp");
  assert.notEqual(connectionLabel(conn({ environment: "SANDBOX", health: { sandbox: true, verified: false, live: false } })).text, "Đồng bộ trực tiếp");
  assert.notEqual(connectionLabel(conn({ status: "PENDING_OWNER_GRANT", health: { live: false, verified: false } })).text, "Đồng bộ trực tiếp");
  assert.notEqual(connectionLabel(conn({ status: "PAUSED", health: { live: false } })).text, "Đồng bộ trực tiếp");
  assert.notEqual(connectionLabel(conn({ health: { state: "DEGRADED", live: false } })).text, "Đồng bộ trực tiếp");
});

test("every non-live state says what it is in plain words (not connected / sandbox / unverified / paused / revoked / degraded)", () => {
  assert.match(connectionLabel(conn({ status: "PENDING_OWNER_GRANT" })).text, /chờ chủ tài khoản cấp quyền/);
  assert.match(connectionLabel(conn({ environment: "SANDBOX" })).text, /Thử nghiệm/);
  assert.match(connectionLabel(conn({ health: { verified: false, live: false } })).text, /Chưa xác minh/);
  assert.match(connectionLabel(conn({ status: "PAUSED" })).text, /tạm dừng/);
  assert.match(connectionLabel(conn({ status: "REVOKED" })).text, /thu hồi/);
  assert.match(connectionLabel(conn({ health: { state: "DEGRADED", live: false } })).text, /sự cố/);
  assert.equal(connectionLabel(conn({ health: { state: "DEGRADED", live: false } })).tone, "error");
});

test("the page headline claims a live feed only when at least one connection is truly live", () => {
  assert.equal(anyLive([]), false);
  assert.equal(anyLive([conn({ health: { verified: false, live: false } })]), false);
  assert.equal(anyLive([conn(), conn({ id: "2", status: "PAUSED", health: { live: false } })]), true);
});

test("relative time", () => {
  const now = Date.parse("2026-11-03T10:00:00Z");
  assert.equal(ago(null, now), "chưa có");
  assert.equal(ago("2026-11-03T09:59:40Z", now), "vừa xong");
  assert.equal(ago("2026-11-03T09:30:00Z", now), "30 phút trước");
  assert.equal(ago("2026-11-03T04:00:00Z", now), "6 giờ trước");
  assert.equal(ago("2026-10-30T10:00:00Z", now), "4 ngày trước");
});

const src = readFileSync(join(__dirname, "../src/components/accounting/CashflowLive.tsx"), "utf8");
test("screen: separates bank balance from book balance, never presents a guess, hides nothing behind 'live' wording, and no automatic linking", () => {
  // bank balance vs company money now lives in MoneyOverview (spec 34): a missing figure shows its reason, never a guess
  assert.match(src, /<MoneyOverview \/>/);
  assert.match(readFileSync(join(__dirname, "../src/components/accounting/MoneyOverview.tsx"), "utf8"), /Chưa tính được/);
  assert.match(src, /Ngân hàng chưa báo số dư/);
  assert.doesNotMatch(src, /Đồng bộ trực tiếp["'`]\s*[:,]/, "the string is produced only by connectionLabel");
  assert.match(src, /Hệ thống không tự ghép/);
  assert.match(src, /không phải doanh thu hay chi phí/);
  assert.match(src, /không lưu mật khẩu Internet Banking hay OTP/);
  assert.match(src, /Chưa có kết nối ngân hàng nào được xác minh/);
});
test("screen: confirming needs a note and an explicit tick (and an extra acknowledgement for weak evidence); success is shown only after the server answered", () => {
  assert.match(src, /disabled=\{busy \|\| !sure \|\| !note\.trim\(\) \|\| \(picked\.strength === "WEAK" && !ack\)\}/);
  const fn = src.match(/async function confirmPair\(\)[\s\S]*?finally/)![0];
  assert.ok(fn.indexOf('await call("/funding/confirm"') < fn.indexOf("setNotice("));
  assert.match(src, /Xem dữ liệu thử nghiệm/);
});

console.log(`\n${passed} tests passed (cashflow live)`);
