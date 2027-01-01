import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { goFor, actionFor, detailFor, dayChecks, monthChecks, queueFor, queueRows, menuExtra, monthBefore, ACTION, WANTS, type Tasks, type TaskGroup } from "../src/components/accounting/myWorkLogic";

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
  assert.ok(!/method:\s*"POST"/.test(ui), "Cần xử lý never writes by itself: papers are saved by Giấy tờ's own box, every other row opens the screen of its job");
});
test("one colour-coded menu (07/11/2026; B257 three places); old URLs keep working inside their tab; the count sits on Cần xử lý", () => {
  const shell = readFileSync(join(__dirname, "../src/components/accounting/AccountingShell.tsx"), "utf8");
  const tabs = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
  const labels = [...tabs.matchAll(/\{ id: "(\w+)", label: "([^"]+)"/g)].map((m) => m[2]);
  // eight tabs (Dòng tiền first since B242), then the pages that sit inside them (nothing removed; B257: the guide is linked
  // from each page's lesson instead of the menu)
  assert.deepEqual(labels, [
    "Dòng tiền", "Cần xử lý", "Biến động ACB", "Thu chi", "Ứng và công nợ", "Giấy tờ", "Tiền công ty", "Thiết lập",
    "Biến động", "Sao kê công ty", "Đợt nạp (chỉ xem)", "Ứng tiền", "Công nợ", "Trả lương", "Chứng từ & dữ liệu", "Hợp đồng",
    "Theo tài khoản", "Đợt nạp", "Tổng quan", "Minh bạch thu chi", "Chi tiết tiền & đợt nạp", "Sao kê cần xử lý", "Nhập sao kê & đối soát", "Sổ quỹ ACB (cũ)", "Tài khoản & người giữ", "Nối ACB tự động",
  ]);
  assert.ok(shell.includes("<AreaSubNav section={section} onSelect={onSelect} />") && tabs.includes('advances: "owed", debts: "owed", payroll: "owed"') && tabs.includes('cashflow: "money"'), "the old menu items open inside their tab");
  assert.ok(shell.includes('const hasCount = tab.id === "today" && typeof count === "number";'));
  const wl = readFileSync(join(__dirname, "../src/app/accounting/worklist/page.tsx"), "utf8");
  assert.ok(wl.includes('section="worklist"') && !wl.includes("BankSubNav"), "the work list is its own sub-tab now");
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes("<MyWork"));
  assert.ok(!ws.includes('aria-label="Nghiệp vụ kế toán"'), "no second menu inside the page");
  const types = readFileSync(join(__dirname, "../src/components/accounting/types.ts"), "utf8");
  assert.ok(types.includes('label: "Cần xử lý"'));
  // the old ACB cash book is still reachable, now under Tiền công ty
  assert.ok(tabs.includes('{ id: "cashbook", label: "Sổ quỹ ACB (cũ)", href: "/accounting/cashbook", ownerOnly: true }'));
});

test("Cần xử lý (B257): one queue; the added rows come from existing reads only, a missing or empty source adds no row, each row opens where the work is", () => {
  const t = tasks([g("SETTLEMENT", 2, [item({ party: "An", advanceBalance: "2000000" }), item({ id: "i2" })]), g("REVIEW"), g("PAYROLL_ADJUSTMENT_WAITING"), g("MISSING_DOCUMENT", 3, [item(), item({ id: "i2" })])]);
  const x = {
    feed: { accounts: [{}], counts: { waiting: 2, machine: 3 } }, papers: [{}, {}],
    advances: [{ state: "WAITING_TRANSFER", amount: "1500000", employeeName: "Bình" }, { state: "TRANSFERRED", amount: "900000", employeeName: "Cúc" }, { state: "WAITING_TRANSFER", amount: "500000", employeeName: "Dung" }],
    payroll: [{ entryId: null }, { entryId: "e" }, { entryId: null }], month: "2026-11",
  };
  // the accountant: each added row sits beside its kind of work, in the server's order; an information-only group stays out
  const q = queueFor(t, x, false);
  assert.deepEqual(q.map((r) => [r.id, r.total]), [["REVIEW", 1], ["FEED_WAITING", 5], ["PAPERS_READ", 2], ["MISSING_DOCUMENT", 3], ["SALARY_TRANSFER", 2], ["PAYROLL_TO_BOOK", 2], ["SETTLEMENT", 2]]);
  const row = (id: string) => q.find((r) => r.id === id)!;
  assert.equal(detailFor(row("FEED_WAITING")), "2 cần chọn loại · 3 máy đã nhận");
  assert.equal(detailFor(row("SALARY_TRANSFER")), "Bình, Dung · 2.000.000 đ", "only the advances still waiting, never the transferred one");
  assert.match(detailFor(row("PAYROLL_TO_BOOK")), /tháng 11\/2026/);
  assert.match(detailFor(row("SETTLEMENT")), /^An · còn treo 2\.000\.000 đ · và 1 khoản khác$/, "open advances: the server's row (was a card)");
  assert.deepEqual(["FEED_WAITING", "PAPERS_READ", "MISSING_DOCUMENT", "SALARY_TRANSFER", "PAYROLL_TO_BOOK", "SETTLEMENT"].map((id) => goFor(row(id))), [
    { kind: "href", href: "/accounting/feed" }, { kind: "href", href: "/accounting/data" }, { kind: "href", href: "/accounting/data" }, { kind: "salaryAdvance" }, { kind: "payroll" }, { kind: "filter", filter: "SETTLEMENT" },
  ]);
  assert.deepEqual(["FEED_WAITING", "PAPERS_READ", "SALARY_TRANSFER", "PAYROLL_TO_BOOK"].map((id) => actionFor(row(id))), ["Xác nhận", "Xem và xác nhận", "Ghi đã chuyển", "Lập hồ sơ"]);
  // the SUPER_ADMIN: no feed row (their statement lines are the BANK_UNCLASSIFIED / BANK_TO_BOOK rows of /tasks)
  assert.ok(!queueFor(t, x, true).some((r) => r.id === "FEED_WAITING"));
  // a source that did not answer, or nothing waiting: no row (never a made-up zero); a job done leaves the queue
  assert.deepEqual(queueRows({ feed: { accounts: [], counts: { waiting: 4, machine: 0 } }, papers: null, advances: [{ state: "TRANSFERRED", amount: "1" }], payroll: [{ entryId: "e" }], month: "2026-11" }, false), []);
  assert.deepEqual(queueFor(tasks([]), null, false), []);
  // a group this page does not know yet still shows, last
  assert.deepEqual(queueFor(tasks([g("NEW_KIND"), g("DRAFT")]), null, false).map((r) => r.id), ["DRAFT", "NEW_KIND"]);
  const ui = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
  for (const p of ['owner ? Promise.resolve(null) : optional("/bank/feed")', "authFetch(`${API}/api/v1/papers`)", 'optional("/salary-advances")', "optional(`/payroll-sources?month=${month}`)"]) assert.ok(ui.includes(p), p);
  assert.ok(ui.includes("<PapersToConfirm onSaved={() => void load()} />"), "papers are saved by Giấy tờ's own box, then the queue is read again");
  assert.ok(ui.includes("setQueueExtra(menuExtra(t, x, owner));"), "the menu count adds the same rows (menuExtra, tested below)");
  const shell = readFileSync(join(__dirname, "../src/components/accounting/AccountingShell.tsx"), "utf8");
  assert.ok(shell.includes('for (const e of ["auth-logout", "auth-account-changed"]) window.addEventListener(e, () => setQueueExtra(0));'), "signing out or in forgets the added rows: the next person's count never carries them");
  assert.ok(!ui.includes("acct-today-card") && !ui.includes("QuickLineBox") && !ui.includes("recent"), "no big cards, no second Ghi nhanh box, no record list (they are on Thu chi)");
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes('if (key === "SETTLEMENT") setAdvanceTab("work");'), "open advances open on the work-advance list");
});

test("Cần xử lý (B257): a salary advance waiting for its transfer is one job, in its own row only, never also under Chờ ghi nhận thu/chi; the menu says the page's number", () => {
  const adv = (entryId: string, state = "WAITING_TRANSFER") => ({ state, amount: "1000000", employeeName: "An", entryId });
  const pay = (ids: string[], total = ids.length) => g("PAYMENT", total, ids.map((id) => item({ id, kind: "EXPENSE", title: id, action: { label: "Ghi nhận", target: { type: "ENTRY", id } } })));
  const x = (advances: ReturnType<typeof adv>[]) => ({ feed: null, papers: null, advances, payroll: null, month: "2026-12" });
  const rows = (t: Tasks, e: ReturnType<typeof x>) => queueFor(t, e, false).map((r) => [r.id, r.total, r.items.map((i) => i.id).join(",")]);
  // the server lists every record of the group: the advances' records leave it by id; a transferred advance is not waiting
  assert.deepEqual(rows(tasks([pay(["e1", "a1", "a2"])]), x([adv("a1"), adv("a2"), adv("e1", "TRANSFERRED")])), [["PAYMENT", 1, "e1"], ["SALARY_TRANSFER", 2, ""]]);
  // nothing else in it: the row leaves the queue
  assert.deepEqual(rows(tasks([pay(["a1"])]), x([adv("a1")])), [["SALARY_TRANSFER", 1, ""]]);
  // more records than the 5 it lists: the waiting advances not listed come out of the rest of its count
  assert.deepEqual(rows(tasks([pay(["e1", "e2", "e3", "e4", "a1"], 9)]), x([adv("a1"), adv("a2"), adv("a3")])), [["PAYMENT", 6, "e1,e2,e3,e4"], ["SALARY_TRANSFER", 3, ""]]);
  // never fewer than the records it still lists
  assert.deepEqual(rows(tasks([pay(["e1", "e2"])]), x([adv("z9")])), [["PAYMENT", 2, "e1,e2"], ["SALARY_TRANSFER", 1, ""]]);
  // the menu: the server's count (AccountingShell useWorklistCount) plus menuExtra is this page's number
  const t = tasks([pay(["e1", "a1", "a2"]), g("REVIEW"), g("PAYROLL_ADJUSTMENT_WAITING")]);
  const e = x([adv("a1"), adv("a2")]);
  const page = queueFor(t, e, false).reduce((n, r) => n + r.total, 0);
  const server = t.groups.filter((r) => r.id !== "PAYROLL_ADJUSTMENT_WAITING").reduce((n, r) => n + r.total, 0);
  assert.equal(page, 4, "REVIEW 1 + PAYMENT 1 + the two advances");
  assert.equal(server + menuExtra(t, e, false), page);
});

test("Cần xử lý (B257 + B259): an employee's request for a salary advance sits where the server puts it, before the money still to pay and the approved advances' transfer", () => {
  const ask = (id: string) => item({ id, title: "Đề nghị ứng lương", action: { label: "Duyệt", target: { type: "SALARY_ADVANCE_REQUEST", id } } });
  const t = tasks([g("CONTRACT_ENDING"), g("SALARY_ADVANCE_REQUEST", 2, [ask("r1"), ask("r2")]), g("PAYMENT")]);
  const x = { feed: null, papers: null, advances: [{ state: "WAITING_TRANSFER", amount: "1000000", employeeName: "An", entryId: "a1" }], payroll: null, month: "2026-12" };
  assert.deepEqual(queueFor(t, x, false).map((r) => [r.id, r.total]), [["CONTRACT_ENDING", 1], ["SALARY_ADVANCE_REQUEST", 2], ["PAYMENT", 1], ["SALARY_TRANSFER", 1]]);
  // the requests are a group of /tasks, so the server's count has them: the menu adds only the transfer row this page adds
  assert.equal(menuExtra(t, x, false), 1);
});

test("Cần xử lý (B257, 01/01/2027): Lương chờ ghi chi also counts last month's published slips (paid early this month) and opens Trả lương on that month", () => {
  assert.equal(monthBefore("2027-01"), "2026-12");
  assert.equal(monthBefore("2026-11"), "2026-10");
  type Slips = { entryId: string | null }[];
  const payrollRow = (x: { payroll?: Slips; lastPayroll?: Slips | null }) =>
    queueRows({ feed: null, papers: null, advances: null, payroll: [], month: "2027-01", lastMonth: "2026-12", ...x }, false).find((r) => r.id === "PAYROLL_TO_BOOK");
  // December's slips published on 28/12 have no payment record yet; January has none published
  const jan = payrollRow({ lastPayroll: [{ entryId: null }, { entryId: null }, { entryId: null }, { entryId: null }, { entryId: "e" }] })!;
  assert.equal(jan.total, 4);
  assert.equal(detailFor(jan), "Phiếu lương tháng 12/2026 đã phát hành, chưa lập hồ sơ trả lương");
  assert.deepEqual(goFor(jan), { kind: "payroll", month: "2026-12" });
  // both months still open: both named, oldest first; the row opens the oldest
  const both = payrollRow({ payroll: [{ entryId: null }], lastPayroll: [{ entryId: null }] })!;
  assert.equal(both.total, 2);
  assert.equal(detailFor(both), "Phiếu lương tháng 12/2026 và 01/2027 đã phát hành, chưa lập hồ sơ trả lương");
  assert.deepEqual(goFor(both), { kind: "payroll", month: "2026-12" });
  // last month fully booked, or its read failed: this month only, as before; nothing left to book: no row
  for (const lastPayroll of [[{ entryId: "e" }], null]) {
    const r = payrollRow({ payroll: [{ entryId: null }], lastPayroll })!;
    assert.equal(r.total, 1);
    assert.equal(detailFor(r), "Phiếu lương tháng 01/2027 đã phát hành, chưa lập hồ sơ trả lương");
    assert.deepEqual(goFor(r), { kind: "payroll" });
  }
  assert.equal(payrollRow({ lastPayroll: [{ entryId: "e" }] }), undefined);
  const ui = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
  assert.ok(ui.includes("optional(`/payroll-sources?month=${lastMonth}`)"), "asks last month's slips");
  assert.ok(ui.includes('onOpenModule("payroll", undefined, target.month)'), "the row passes its month");
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes("if (mo) setMonth(mo);"), "Trả lương opens on the month the row names");
});
console.log(`\n${passed} passed`);
