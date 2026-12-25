import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { figure, checkView, groupRows, dayView, rangeFrom, signed, type Metrics } from "../src/components/accounting/moneyLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const base = (over: Partial<Metrics> = {}): Metrics => ({
  generatedAt: "", range: { from: "2026-11-01", to: "2026-11-05" }, hasCompanyAccount: true, funders: [],
  s1: { amount: "50000000", lines: 1, pending: { count: 0, amount: "0" } },
  s2: { amount: "14850000", lines: 4, groups: [{ key: "PURCHASE", label: "Mua hàng", out: "3000000", back: "0", lines: 1 }, { key: "ADVANCE", label: "Tạm ứng", out: "4000000", back: "1000000", lines: 1 }] },
  s3: { amount: "1000000" }, s4: { amount: "56150000", blockers: [], certainThrough: null, certainAmount: null },
  s5: { amount: "59000000", at: "2026-11-04", reason: null }, s6: { amount: "2850000" }, s7: { amount: "0", reason: null, balanceGaps: 0 },
  s8: { amount: "7850000", settledAdvances: "3000000", note: "" }, s9: { amount: "0", notBooked: "0", people: [] },
  s10: { count: 0, in: "0", out: "0", withoutAccount: 0, items: [] }, s11: { amount: "56150000" }, accounts: [], ...over,
});

test("a figure is a number OR the reason it is missing — never a guessed number", () => {
  assert.deepEqual(figure("56150000", []), { value: "56.150.000 đ", reason: null });
  const f = figure(null, [{ code: "LINES_UNEXPLAINED", message: "4 dòng sao kê chưa phân loại." }]);
  assert.equal(f.value, null); assert.match(f.reason!, /chưa phân loại/);
  assert.equal(figure(null, []).reason, "Chưa tính được");
});
test("bank = company + personal: 0 is 'Khớp', anything else is 'Lệch', unknown is 'Chưa so được'", () => {
  assert.equal(checkView(base()).tone, "ok");
  const bad = checkView(base({ s7: { amount: "-11000", reason: null, balanceGaps: 1 } }));
  assert.equal(bad.tone, "bad"); assert.match(bad.text, /Lệch −11\.000 đ/); assert.match(bad.detail, /thiếu giao dịch/);
  assert.equal(checkView(base({ s7: { amount: null, reason: "Chưa so được: …", balanceGaps: 0 } })).tone, "wait");
});
test("paid-out groups show money that came back separately (advance 4tr out, 1tr back)", () => {
  const rows = groupRows(base());
  assert.equal(rows[1].out, "4.000.000 đ"); assert.equal(rows[1].back, "1.000.000 đ"); assert.equal(rows[0].back, null);
});
test("a day row: chips for classified / matched, and the difference only when it can be computed", () => {
  const d = dayView({ date: "2026-11-04", lines: 5, classified: 5, toMatch: 3, matched: 3, bankBalance: "59000000", company: "56150000", personal: "2850000", difference: "0", balanceGap: false, items: [] });
  assert.equal(d.date, "04/11/2026"); assert.equal(d.classified.tone, "ok"); assert.equal(d.difference.text, "0");
  const open = dayView({ date: "2026-11-04", lines: 5, classified: 1, toMatch: 3, matched: 0, bankBalance: "59000000", company: null, personal: null, difference: null, balanceGap: false, items: [] });
  assert.equal(open.company, "chưa tính"); assert.equal(open.difference.text, "chưa so"); assert.equal(open.classified.tone, "warn");
});
test("periods and signs", () => {
  assert.equal(rangeFrom("MONTH", "2026-11-05", "2026-11-01"), "2026-11-01");
  assert.equal(rangeFrom("LAST30", "2026-11-30", null), "2026-11-01");
  assert.equal(rangeFrom("D", "2026-11-05", "2026-10-15"), "2026-10-15");
  assert.equal(signed("-11000"), "−11.000 đ"); assert.equal(signed("500"), "+500 đ");
});

const ui = readFileSync(join(__dirname, "../src/components/accounting/MoneyOverview.tsx"), "utf8");
const page = readFileSync(join(__dirname, "../src/components/accounting/CashflowLive.tsx"), "utf8");
const shell = readFileSync(join(__dirname, "../src/components/accounting/AccountingShell.tsx"), "utf8");
const tabs = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
test("the money screen reads ONLY the shared metrics source and writes nothing", () => {
  assert.ok(ui.includes("/api/v1/bank-integration/metrics"));
  assert.ok(!/method:\s*"POST"/.test(ui), "no write from the overview");
  assert.ok(ui.includes("tiền riêng") && ui.includes("Chưa tính được"));
});
test("'Dòng tiền' is renamed, not hidden: same URL, and the old funding / sync / per-account blocks are still on the page", () => {
  // the colour-coded menu (07/11/2026): the area is "Tiền công ty"; this page is its "Chi tiết tiền & đợt nạp" sub-tab and hub card
  assert.ok(tabs.includes('{ id: "money", label: "Tiền công ty", href: "/accounting/money"') && tabs.includes('{ id: "cashflow", label: "Chi tiết tiền & đợt nạp", href: "/accounting/cashflow", ownerOnly: true }'));
  assert.ok(shell.includes("pagesFor(tab, owner, scrap)"));
  for (const s of ["<MoneyOverview />", "Đề xuất ghép tiền nạp", "Các lần nạp tiền", "Trạng thái đồng bộ ngân hàng", "Tiền vào, tiền ra theo tài khoản"]) assert.ok(page.includes(s), s);
  assert.ok(!page.includes("Còn chưa quyết toán"), "the old conflicting 'unsettled' tile is gone");
});
console.log(`\n${passed} passed`);
