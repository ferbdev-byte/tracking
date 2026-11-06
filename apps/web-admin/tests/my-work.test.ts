import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { goFor, detailFor, dayChecks, monthChecks, ACTION, WANTS, type Tasks, type TaskGroup } from "../src/components/accounting/myWorkLogic";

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
  for (const id of ["IMPORT_STATEMENT", "FUNDING_CONFIRM", "BANK_UNCLASSIFIED", "BANK_TO_BOOK", "MISSING_DOCUMENT", "PAYMENT", "SETTLEMENT", "DEBT_DUE"]) assert.ok(ACTION[id], id);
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
  assert.deepEqual(WANTS.map((w) => w.title), ["Ghi khoản chi", "Ghi khoản thu", "Người cấp tiền vừa chuyển tiền", "Đưa tạm ứng", "Mua hàng", "Nhập sao kê"]);
  const ui = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
  assert.ok(ui.includes("Trả tiền ngay hay mua nợ?"));
  assert.ok(!/method:\s*"POST"/.test(ui), "Việc của tôi never writes; every action happens on the screen it opens");
});
test("one menu that follows the day (UX redesign); old URLs keep working; the count sits on Việc hôm nay", () => {
  const shell = readFileSync(join(__dirname, "../src/components/accounting/AccountingShell.tsx"), "utf8");
  const labels = [...shell.matchAll(/\{ id: "(\w+)", label: "([^"]+)"/g)].map((m) => m[2]);
  // làm lại Kế toán, đợt 2: five areas + the gear, then the pages that now sit inside "Sổ thu chi" and "Báo cáo" (nothing removed)
  assert.deepEqual(labels, ["Hôm nay", "Sổ thu chi", "Ngân hàng", "Lương", "Báo cáo", "Thiết lập", "Thu & Chi", "Ứng tiền", "Công nợ", "Chứng từ & dữ liệu", "Hợp đồng", "Tổng quan", "Tiền công ty", "Minh bạch thu chi"]);
  assert.ok(shell.includes("<AreaSubNav area={area} active={section} onSelect={onSelectSection} />") && shell.includes('advances: "cash", debts: "cash", data: "cash"') && shell.includes('cashflow: "reports"'), "the old menu items open inside their area");
  assert.ok(shell.includes('match: ["/accounting/bank", "/accounting/worklist"]'));
  assert.ok(shell.includes('item.id === "overview" && typeof count === "number"'));
  const wl = readFileSync(join(__dirname, "../src/app/accounting/worklist/page.tsx"), "utf8");
  assert.ok(wl.includes('section="bank"') && wl.includes("BankSubNav"));
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes("<MyWork"));
  assert.ok(!ws.includes('aria-label="Nghiệp vụ kế toán"'), "no second menu inside the page");
  const types = readFileSync(join(__dirname, "../src/components/accounting/types.ts"), "utf8");
  assert.ok(types.includes('label: "Hôm nay"'));
  // the old ACB cash book left the menu but is still reachable from Thiết lập
  assert.ok(shell.includes('"/accounting/cashbook"]'));
});
console.log(`\n${passed} passed`);
