/**
 * Dòng tiền (B242): what the page says and the one write it makes (moneyFlowLogic.ts), plus the page contract read from the source:
 * every call through authFetch, a new id for every label press, "saved" only after the server answered, labels as toggle buttons
 * (no select that saves while the arrow keys browse it), the chart with a table twin for the keyboard and screen readers.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  FLOW_TAGS, TAG_LABELS, net, periodTiles, chart, shiftDay, dayTitle, dayTotals, lineView, tagBody, nextTag, tagSavedText, tagErrorText, tagRows, balanceRows,
  flowQuery, listTitle, filterLines, byDay, notSetUp, RANGES, SOURCE_FILTERS, TAG_FILTERS,
  type Flow, type FlowLine,
} from "../src/components/accounting/moneyFlowLogic";
import { tabsFor, tabOf } from "../src/components/accounting/accountingTabs";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const line = (over: Partial<FlowLine> = {}): FlowLine => ({
  id: "l1", source: "BANK", account: "ACB kế toán …4321", date: "2026-12-25", time: "09:10", direction: "OUT", amount: "2500000", text: "CK LUONG T12",
  note: null, counted: true, tag: null, taggedBy: null, taggedAt: null, canTag: true, alerts: [], ...over,
});
const flow = (over: Partial<Flow> = {}): Flow => ({
  generatedAt: "2026-12-25T03:00:00.000Z", today: "2026-12-25", day: "2026-12-25", accounts: 1,
  periods: {
    today: { from: "2026-12-25", to: "2026-12-25", in: "10000000", out: "2650000" },
    week: { from: "2026-12-21", to: "2026-12-25", in: "15000000", out: "3700000" },
    month: { from: "2026-12-01", to: "2026-12-25", in: "15000000", out: "3700000" },
  },
  days: Array.from({ length: 30 }, (_, i) => ({ date: shiftDay("2026-11-26", i), in: "0", out: "0" })),
  tags: { month: { SALARY: "2500000", OPERATIONS: "150000", PAYMENT: "0", OTHER: "0", UNTAGGED: "1050000" }, untagged: 2 },
  lines: [], balance: { bankVisible: true, bank: [], cash: null }, alerts: null, ...over,
});

test("totals per period: in, out, and in minus out with its sign", () => {
  assert.equal(net({ in: "10000000", out: "2650000" }), "+7.350.000 đ");
  assert.equal(net({ in: "100", out: "250" }), "−150 đ");
  assert.equal(net({ in: "5", out: "5" }), "0 đ");
  assert.deepEqual(periodTiles(flow()).map((t) => [t.label, t.range, t.inText, t.outText, t.netText]), [
    ["Hôm nay", "25/12/2026", "10.000.000 đ", "2.650.000 đ", "+7.350.000 đ"],
    ["Tuần này", "21/12 – 25/12", "15.000.000 đ", "3.700.000 đ", "+11.300.000 đ"],
    ["Tháng này", "01/12 – 25/12", "15.000.000 đ", "3.700.000 đ", "+11.300.000 đ"],
  ]);
});

test("30-day chart: bars in % of the biggest day, a stub for a small day, and a sentence instead of the picture", () => {
  const days = flow().days.map((d, i) => (i === 29 ? { ...d, in: "10000000", out: "2650000" } : i === 28 ? { ...d, out: "10000" } : d));
  const c = chart(days);
  assert.equal(c.bars.length, 30);
  assert.deepEqual([c.bars[29].in, c.bars[29].out, c.bars[28].out, c.bars[0].in], [100, 26.5, 2, 0]);
  assert.equal(c.summary, "Biểu đồ 30 ngày, từ 26/11/2026 đến 25/12/2026. Tiền vào 10.000.000 đ, tiền ra 2.660.000 đ. Ngày ra nhiều nhất là 25/12/2026: 2.650.000 đ.");
  assert.deepEqual([c.empty, c.first, c.last], [false, "2026-11-26", "2026-12-25"]);
  const none = chart(flow().days);
  assert.deepEqual([none.empty, none.bars.every((b) => b.in === 0 && b.out === 0)], [true, true]);
  assert.match(none.summary, / Chưa có khoản ra nào\.$/);
});

test("one day at a time: today, yesterday, a named day; the day's totals leave out money between the company's own accounts", () => {
  assert.equal(shiftDay("2026-12-01", -1), "2026-11-30");
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(dayTitle("2026-12-25", "2026-12-25"), "Hôm nay, 25/12/2026");
  assert.equal(dayTitle("2026-12-24", "2026-12-25"), "Hôm qua, 24/12/2026");
  assert.equal(dayTitle("2026-12-01", "2026-12-25"), "Ngày 01/12/2026");
  const lines = [line(), line({ id: "l2", direction: "IN", amount: "10000000", note: "FUNDING", canTag: false }), line({ id: "l3", amount: "1000000", counted: false, note: "INTERNAL", canTag: false })];
  assert.deepEqual(dayTotals(lines), { in: "10.000.000 đ", out: "2.500.000 đ", count: 3 });
});

test("a line: when and where, what the bank says, the amount with its sign, and plain warnings", () => {
  assert.deepEqual(lineView(line()), { when: "09:10 · ACB kế toán …4321", text: "CK LUONG T12", amount: "−2.500.000 đ", chips: [], tagged: null });
  assert.deepEqual(lineView(line({ alerts: ["BIG", "NEW"] })).chips.map((c) => [c.tone, c.text]), [["danger", "Chi lớn chưa duyệt"], ["warn", "Người nhận lần đầu"]]);
  assert.deepEqual(lineView(line({ note: "INTERNAL", counted: false })).chips.map((c) => c.text), ["Chuyển giữa tài khoản công ty, không tính"]);
  assert.deepEqual(lineView(line({ direction: "IN", note: "FUNDING" })).chips.map((c) => c.text), ["Tiền nạp"]);
  assert.equal(lineView(line({ direction: "IN" })).amount, "+2.500.000 đ");
  assert.equal(lineView(line({ source: "CASH", account: "Tiền mặt", time: null })).when, "Tiền mặt");
  assert.equal(lineView(line({ text: "" })).text, "Ngân hàng không ghi nội dung");
  assert.equal(lineView(line({ tag: "SALARY", taggedBy: "Kế toán A", taggedAt: null })).tagged, "Kế toán A gắn");
});

test("labels: the four the owner named, a new id for every press, pressing the label again takes it off", () => {
  assert.deepEqual(FLOW_TAGS.map((t) => TAG_LABELS[t]), ["Lương", "Vận hành", "Chi trả", "Khác"]);
  assert.deepEqual(tagBody(line(), "SALARY", "id-1"), { id: "id-1", source: "BANK", lineId: "l1", tag: "SALARY" });
  assert.deepEqual(tagBody(line({ source: "CASH" }), null, "id-2"), { id: "id-2", source: "CASH", lineId: "l1", tag: null });
  assert.equal(nextTag(line(), "OTHER"), "OTHER");
  assert.equal(nextTag(line({ tag: "OTHER" }), "OTHER"), null);
  assert.equal(nextTag(line({ tag: "OTHER" }), "SALARY"), "SALARY");
  assert.equal(tagSavedText(line(), "PAYMENT"), "Đã gắn nhãn Chi trả cho khoản −2.500.000 đ lúc 09:10.");
  assert.equal(tagSavedText(line({ time: null }), null), "Đã bỏ nhãn của khoản −2.500.000 đ.");
  assert.match(tagErrorText("KEEPER_ONLY", "x"), /không giữ tài khoản này/);
  assert.equal(tagErrorText(undefined, undefined), "Chưa lưu được nhãn. Tải lại rồi thử lại.");
  assert.deepEqual(tagRows(flow()).map((r) => [r.label, r.text]), [["Lương", "2.500.000 đ"], ["Vận hành", "150.000 đ"], ["Chi trả", "0 đ"], ["Khác", "0 đ"], ["Chưa gắn nhãn", "1.050.000 đ"]]);
});

test("money held: each bank balance with its date (owner only), the cash book, a negative cash figure explained", () => {
  const owner = balanceRows(flow({ balance: { bankVisible: true, cash: { amount: "950000", since: "2026-11-25", problem: null }, bank: [
    { accountId: "a1", name: "ACB kế toán …4321", amount: "1545678", date: "2026-12-25", time: "12:00", personalHolder: true },
    { accountId: "a2", name: "VCB …1111", amount: null, date: null, time: null, personalHolder: false },
  ] } }));
  assert.deepEqual(owner.map((r) => [r.label, r.value]), [["ACB kế toán …4321", "1.545.678 đ"], ["VCB …1111", null], ["Tiền mặt", "950.000 đ"]]);
  assert.equal(owner[0].note, "Số dư ngân hàng báo ngày 25/12/2026 lúc 12:00. Tài khoản đứng tên cá nhân nên có thể gồm cả tiền riêng của chủ tài khoản.");
  assert.equal(owner[1].note, "Ngân hàng chưa gửi số dư cho tài khoản này.");
  assert.equal(owner[2].note, "Theo sổ tiền mặt, tính từ ngày 25/11/2026.");
  const accountant = balanceRows(flow({ balance: { bankVisible: false, bank: [], cash: { amount: "-50000", since: null, problem: null } } }));
  assert.deepEqual(accountant.map((r) => [r.label, r.value, r.note]), [["Tiền mặt", "-50.000 đ", "Theo sổ tiền mặt. Số âm: có thể còn khoản thu tiền mặt chưa ghi."]]);
  assert.equal(balanceRows(flow())[0].note, "Chưa có khoản tiền mặt nào trong sổ.");
  assert.equal(balanceRows(flow({ balance: { bankVisible: false, bank: [], cash: { amount: "0", since: null, problem: "Có nhiều quỹ tiền mặt" } } }))[0].note, "Có nhiều quỹ tiền mặt");
});

test("the page: authFetch only, one write per press, saved only after the server answered, the chart has a table twin", () => {
  const page = src("components/accounting/MoneyFlow.tsx");
  assert.ok(!/\bfetch\(/.test(page.replace(/authFetch\(/g, "")), "every call through authFetch");
  assert.ok(page.includes('`${API}/api/v1/accounting/flow${flowQuery(range, d)}`'));
  assert.ok(page.includes('send("/flow/tag", tagBody(l, tag, crypto.randomUUID()))'), "a new id for every press");
  assert.ok(/const r = await send\("\/flow\/tag"[^]*?setStatus\(tagSavedText\(l, r\.tag \?\? null\)\)/.test(page), "the saved text follows the server's answer and shows the server's label");
  assert.ok(page.includes('role="img" aria-label={c.summary}') && page.includes("<summary>Xem số từng ngày</summary>") && page.includes('<th scope="row">'), "the chart has a table twin");
  assert.ok(page.includes('role="group" aria-label={`Nhãn khoản ${v.amount}') && page.includes("aria-pressed={l.tag === t}"), "labels are toggle buttons, one press each");
  assert.ok(!page.includes("<select") && !/suggest/i.test(page), "no select that saves while browsing, nothing suggested");
  assert.ok(page.includes("aria-disabled={busy !== null || undefined}") && !/\sdisabled=\{busy/.test(page), "a busy button keeps the keyboard focus (aria-disabled, not disabled)");
  assert.ok(page.includes('<p role="status" className="acct-notice"') && page.includes('<p role="alert" className="acct-alert">'));
  assert.ok(!/sếp|co-founder|đồng sáng lập|\bS\d{1,2}\b/i.test(page + src("components/accounting/moneyFlowLogic.ts")));
  const route = src("app/accounting/dong-tien/page.tsx");
  assert.ok(route.includes('<AccountingShell section="flow" guide={false}><MoneyFlow /></AccountingShell>') && !route.includes("ownerOnly"), "open to the accountant; the server decides what each sees");
  assert.deepEqual([tabsFor(false)[0].href, tabsFor(true)[0].label, tabOf("flow", false), tabOf("flow", true)], ["/accounting/dong-tien", "Dòng tiền", "flow", "flow"]);
  const css = src("components/accounting/accounting-calm.css");
  const at = css.indexOf("/* ── Dòng tiền (B242");
  assert.ok(at > 0 && !/#[0-9a-f]{3,8}\b/i.test(css.slice(at)), "the page's own CSS uses the calm tokens only");
});

test("B257 one list: today keeps the bare address, one day, this week or this month; filters by source and label; days newest first", () => {
  assert.deepEqual([flowQuery(null, null), flowQuery(null, "2026-12-24"), flowQuery("week", null), flowQuery("month", "2026-12-24")], ["", "?day=2026-12-24", "?range=week", "?range=month"]);
  assert.deepEqual([listTitle(flow()), listTitle(flow({ range: "week" })), listTitle(flow({ range: "month" })), listTitle(flow({ day: "2026-12-24" }))],
    ["Hôm nay, 25/12/2026", "Tuần này, 21/12 – 25/12", "Tháng này, 01/12 – 25/12", "Hôm qua, 24/12/2026"]);
  const ls = [
    line({ id: "a", tag: "SALARY" }),
    line({ id: "b", source: "CASH", account: "Tiền mặt", time: null }),
    line({ id: "c", date: "2026-12-24", direction: "IN", amount: "10000000", canTag: false }),
    line({ id: "d", date: "2026-12-24", note: "INTERNAL", counted: false, canTag: false }),
  ];
  const ids = (x: { id: string }[]) => x.map((l) => l.id);
  assert.deepEqual([filterLines(ls, "ALL", "ALL"), filterLines(ls, "BANK", "ALL"), filterLines(ls, "CASH", "ALL"), filterLines(ls, "ALL", "SALARY")].map(ids),
    [["a", "b", "c", "d"], ["a", "c", "d"], ["b"], ["a"]]);
  assert.deepEqual(ids(filterLines(ls, "ALL", "NONE")), ["b"], "Chưa gắn nhãn = money out a person can still label");
  assert.deepEqual(ids(filterLines(ls, "BANK", "NONE")), []);
  assert.deepEqual(byDay(ls, "2026-12-25").map((g) => [g.title, ids(g.lines), g.totals.in, g.totals.out]), [
    ["Hôm nay, 25/12/2026", ["a", "b"], "0 đ", "5.000.000 đ"],
    ["Hôm qua, 24/12/2026", ["c", "d"], "10.000.000 đ", "0 đ"],
  ], "a transfer between the company's own accounts is listed but not counted");
  assert.deepEqual([RANGES, SOURCE_FILTERS, TAG_FILTERS].map((x) => x.map((o) => o.label)),
    [["Hôm nay", "Tuần này", "Tháng này"], ["Cả hai", "Ngân hàng", "Tiền mặt"], ["Mọi nhãn", "Lương", "Vận hành", "Chi trả", "Khác", "Chưa gắn nhãn"]]);
  const page = src("components/accounting/MoneyFlow.tsx");
  assert.ok(page.includes('const shown = data ? filterLines(data.lines, source, tagF) : [];') && page.includes("byDay(shown, data.today)"), "the filters only hide lines already read");
  assert.ok(page.includes('const pick = (d: string) => { if (data && /^\\d{4}-\\d{2}-\\d{2}$/.test(d) && d <= data.today) { setRange(null);'), "a day picked on the chart shows that day");
  assert.ok(page.includes('href={moduleHref("cash")} className={`${buttonStyle} acct-btn--sm`}>Ghi khoản tiền mặt</Link>'), "hand-written cash lines are added on Thu chi");
});

test("B257 nothing set up yet: one card instead of a page of zeros, its setup link for the owner only", () => {
  assert.deepEqual([notSetUp(flow({ accounts: 0 })), notSetUp(flow()), notSetUp(flow({ accounts: 0, balance: { bankVisible: true, bank: [], cash: { amount: "0", since: null, problem: null } } }))], [true, false, false]);
  const page = src("components/accounting/MoneyFlow.tsx");
  assert.ok(page.includes("{data && c && (notSetUp(data) ? ("), "the card replaces the whole page");
  assert.ok(page.includes('{data.balance.bankVisible && <Link href="/accounting/accounts" className={`${buttonStyle} acct-btn--primary`}>Kết nối ACB</Link>}'), "the server says who sees the bank side");
  assert.ok(page.includes('<Link href={moduleHref("cash")} className={buttonStyle}>Thêm tiền mặt</Link>'));
});

console.log(`\n${passed} passed (money flow)`);
