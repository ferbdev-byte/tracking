import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { goFor, detailFor, dayChecks, monthChecks, todayCards, ACTION, WANTS, type Tasks, type TaskGroup } from "../src/components/accounting/myWorkLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const item = (over: any = {}) => ({ id: "i1", title: "Tiền điện", amount: "1850000", action: { label: "x", target: { type: "ENTRY", id: "e1" } }, ...over });
const g = (id: string, total = 1, items = [item()]): TaskGroup => ({ id, title: id, hint: "h", total, items });
const tasks = (groups: TaskGroup[]): Tasks => ({ generatedAt: "", groups, total: groups.reduce((n, x) => n + x.total, 0) });
const metrics: any = { hasCompanyAccount: true, s5: { amount: "59000000" }, s7: { amount: "0", reason: null, balanceGaps: 0 }, s9: { amount: "0" } };

test("every row opens the place where that work is done", () => {
  assert.deepEqual(goFor(g("IMPORT_STATEMENT")), { kind: "href", href: "/accounting/bank#nhap-sao-ke" });
  assert.deepEqual(goFor(g("FUNDING_CONFIRM")), { kind: "href", href: "/accounting/cashflow#tien-cap" });
  assert.deepEqual(goFor(g("BANK_UNCLASSIFIED")), { kind: "href", href: "/accounting/worklist" });
  assert.deepEqual(goFor(g("BANK_TO_BOOK")), { kind: "href", href: "/accounting/worklist" });
  assert.deepEqual(goFor(g("PAYMENT", 1)), { kind: "entry", id: "e1" }, "one record: open it");
  assert.deepEqual(goFor(g("PAYMENT", 4, [item(), item({ id: "i2" })])), { kind: "filter", filter: "PAYMENT" }, "several: the filtered list");
  assert.deepEqual(goFor(g("PAYROLL_ADJUSTMENT_REVIEW", 1, [item({ action: { label: "", target: { type: "PAYROLL_ADJUSTMENT", id: "a", periodId: "p1" } } })])), { kind: "href", href: "/payroll/p1" });
  // B259 (the owner, 27/12 16:05): employees' requests on the app open Ứng tiền › Ứng lương, where each is approved or refused.
  // Web check 30/12: router.push of an /accounting?muc=… address left the screen on Hôm nay (AccountingWorkspace reads ?muc on
  // mount and on Back/Forward only), so this row opens the screen in place, and no row may lead to such an address.
  assert.deepEqual(goFor(g("SALARY_ADVANCE_REQUEST", 2, [item({ action: { label: "Duyệt", target: { type: "SALARY_ADVANCE_REQUEST", id: "r1" } } })])), { kind: "salaryAdvance" });
  assert.equal(ACTION.SALARY_ADVANCE_REQUEST, "Duyệt");
  for (const id of ["IMPORT_STATEMENT", "FUNDING_CONFIRM", "BANK_UNCLASSIFIED", "BANK_TO_BOOK", "MISSING_DOCUMENT", "PAYMENT", "SETTLEMENT", "DEBT_DUE", "SALARY_ADVANCE_REQUEST"]) assert.ok(ACTION[id], id);
  for (const id of Object.keys(ACTION)) {
    const to = goFor(g(id, 1, [item({ action: { label: "x", target: { type: "X", id: "x", periodId: "p1" } } })]));
    assert.ok(to.kind !== "href" || !to.href.startsWith("/accounting?"), `${id} → ${to.kind === "href" ? to.href : to.kind}: a screen of /accounting opens in place`);
  }
});
test("row details come from the server's items, never invented", () => {
  assert.match(detailFor(g("BANK_UNCLASSIFIED", 3, [item({ direction: "IN", amount: "2000000" }), item({ direction: "OUT", amount: "350000" })])), /^3 dòng · \+2\.000\.000 đ · −350\.000 đ/);
  assert.match(detailFor(g("DEBT_DUE", 1, [item({ party: "NCC A", remaining: "12000000", dueDate: "2026-11-08" })])), /NCC A · còn 12\.000\.000 đ · hạn 08\/11\/2026/);
  assert.equal(detailFor({ id: "X", title: "", hint: "gợi ý", total: 0, items: [] }), "gợi ý");
});
test("end-of-day checks are computed: red while work is left, green when done, 'cannot tell' when figures are missing", () => {
  const busy = dayChecks(tasks([g("IMPORT_STATEMENT"), g("BANK_UNCLASSIFIED", 3), g("BANK_TO_BOOK")]), { ...metrics, s7: { amount: null, reason: "Chưa so được: …", balanceGaps: 0 } });
  assert.deepEqual(busy.map((c) => c.ok), [false, false, false, null, true]);
  assert.ok(busy[1].href && busy[1].text.includes("3 dòng"));
  const done = dayChecks(tasks([]), metrics);
  assert.deepEqual(done.map((c) => c.ok), [true, true, true, true, true]);
  assert.equal(dayChecks(tasks([]), { ...metrics, s7: { amount: "-11000", reason: null, balanceGaps: 1 } })[3].ok, false);
});
test("end-of-month checks include outstanding advances and debts; there is no 'close the month' action", () => {
  const m = monthChecks(tasks([g("DEBT_DUE")]), { ...metrics, s9: { amount: "1000000" } });
  assert.equal(m[2].ok, false); assert.match(m[2].text, /1\.000\.000/);
  assert.equal(m[3].ok, false);
  const ui = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
  assert.ok(!/Chốt tháng|khoá sổ"|onClick=\{[^}]*close/i.test(ui) && ui.includes("Chưa có nút khóa sổ"));
});
test("the six 'Tôi muốn…' buttons, purchase asks 'pay now or on credit' first", () => {
  assert.deepEqual(WANTS.map((w) => w.title), ["Ghi khoản chi", "Ghi khoản thu", "Người nạp tiền vừa chuyển tiền", "Đưa tạm ứng", "Mua hàng", "Nhập sao kê"]);
  const ui = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
  assert.ok(ui.includes("Trả tiền ngay hay mua nợ?"));
  assert.ok(!/method:\s*"POST"/.test(ui), "Việc của tôi never writes; every action happens on the screen it opens");
});
test("one colour-coded menu (07/11/2026); old URLs keep working inside their tab; the count sits on Hôm nay", () => {
  const shell = readFileSync(join(__dirname, "../src/components/accounting/AccountingShell.tsx"), "utf8");
  const tabs = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
  const labels = [...tabs.matchAll(/\{ id: "(\w+)", label: "([^"]+)"/g)].map((m) => m[2]);
  // eight tabs (Dòng tiền first since B242), then the pages that sit inside them (nothing removed)
  assert.deepEqual(labels, [
    "Dòng tiền", "Hôm nay", "Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ", "Tiền công ty", "Thiết lập",
    "Biến động", "Sao kê công ty", "Đợt nạp (chỉ xem)", "Ứng tiền", "Công nợ", "Trả lương", "Chứng từ & dữ liệu", "Hợp đồng",
    "Theo tài khoản", "Đợt nạp", "Tổng quan", "Minh bạch thu chi", "Chi tiết tiền & đợt nạp", "Sao kê cần xử lý", "Nhập sao kê & đối soát", "Sổ quỹ ACB (cũ)", "Tài khoản & người giữ", "Nối ACB tự động", "Hướng dẫn",
  ]);
  assert.ok(shell.includes("<AreaSubNav section={section} onSelect={onSelect} />") && tabs.includes('advances: "owed", debts: "owed", payroll: "owed"') && tabs.includes('cashflow: "money"'), "the old menu items open inside their tab");
  assert.ok(shell.includes('const hasCount = tab.id === "today" && typeof count === "number";'));
  const wl = readFileSync(join(__dirname, "../src/app/accounting/worklist/page.tsx"), "utf8");
  assert.ok(wl.includes('section="worklist"') && !wl.includes("BankSubNav"), "the work list is its own sub-tab now");
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes("<MyWork"));
  assert.ok(!ws.includes('aria-label="Nghiệp vụ kế toán"'), "no second menu inside the page");
  const types = readFileSync(join(__dirname, "../src/components/accounting/types.ts"), "utf8");
  assert.ok(types.includes('label: "Hôm nay"'));
  // the old ACB cash book is still reachable, now under Tiền công ty
  assert.ok(tabs.includes('{ id: "cashbook", label: "Sổ quỹ ACB (cũ)", href: "/accounting/cashbook", ownerOnly: true }'));
});

test("Hôm nay's big cards: counts from existing reads only, a missing source shows no card, each opens where the work is", () => {
  const t = tasks([g("SETTLEMENT", 2, [item({ party: "An", advanceBalance: "2000000" }), item({ id: "i2" })]), g("DEBT_DUE", 1, [item({ party: "UBND xã A", remaining: "5000000", dueDate: "2026-11-09" })])]);
  const cards = todayCards(t, { feed: { accounts: [{}], counts: { waiting: 2, machine: 3 } }, missing: Array.from({ length: 50 }, () => ({})), payroll: [{ entryId: null }, { entryId: "e" }, { entryId: null }], month: "2026-11" });
  assert.deepEqual(cards.map((c) => [c.key, c.count, c.more, c.tab]), [["feed", 5, false, "feed"], ["papers", 50, true, "papers"], ["advances", 2, false, "owed"], ["debts", 1, false, "owed"], ["payroll", 2, false, "owed"]]);
  assert.deepEqual(cards.map((c) => c.title), ["Biến động chờ xác nhận", "Khoản thiếu hóa đơn", "Ứng chưa quyết toán", "Công nợ đến hạn", "Lương chờ ghi chi"]);
  assert.deepEqual(cards.map((c) => c.go), [
    { kind: "href", href: "/accounting/feed" }, { kind: "href", href: "/accounting/data" }, { kind: "filter", filter: "SETTLEMENT" }, { kind: "filter", filter: "DUE_SOON" }, { kind: "module", module: "payroll" },
  ]);
  assert.equal(cards[0].note, "2 cần chọn loại · 3 máy đã nhận");
  assert.match(cards[2].note, /^An · còn treo 2\.000\.000 đ · và 1 khoản khác$/);
  assert.match(cards[4].note, /tháng 11\/2026/);
  // an accountant who keeps no account, a source that did not answer: no card (never a made-up zero)
  const few = todayCards(tasks([]), { feed: { accounts: [], counts: { waiting: 0, machine: 0 } }, missing: null, payroll: null, month: "2026-11" });
  assert.deepEqual(few.map((c) => [c.key, c.count]), [["advances", 0], ["debts", 0]]);
  const ui = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
  for (const p of ['optional("/bank/feed")', 'optional("/documents/missing")', "optional(`/payroll-sources?month=${month}`)"]) assert.ok(ui.includes(p), p);
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes('if (key === "SETTLEMENT") setAdvanceTab("work");'), "open advances open on the work-advance list");
});
console.log(`\n${passed} passed`);
