/**
 * "Tiền công ty" and Thiết lập › "Người giữ tài khoản" / "Nối tự động (SePay)" (07/11/2026, SUPER_ADMIN): pure helpers plus the
 * page contracts read from the source (existing endpoints only, owner gates, the token never kept, "Thôi giao" shows the money first).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { moneyCards, companyMoneyIn, MONEY_PAGES, weekView, openingProblems, openingBody, openingErrorText, type KeptAccount } from "../src/components/accounting/companyMoneyLogic";
import type { Week } from "../src/components/accounting/moneyLogic";
import {
  keepable, activeAccountants, assignProblem, reasonProblem, keeperBody, keeperErrorText, KEEPER_STAYS,
  connectionOf, connectState, createBody, activateBody, defaultEvidence, connectProblems, connectErrorText, LIVE_DISABLED_TEXT, type Conn,
} from "../src/components/accounting/keeperLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (p: string) => readFileSync(join(__dirname, "../src", p), "utf8");
const acct = (over: Partial<KeptAccount> = {}): KeptAccount => ({ id: "a1", name: "ACB kế toán", type: "BANK", bankName: "ACB", accountLast4: "1234", bookTreatment: "COMPANY", isActive: true, keeperUserId: "u1", keeperName: "Nguyễn Kế Toán", version: 3, ...over });
const per = (over: Record<string, unknown> = {}) => ({
  account: { id: "a1", name: "ACB kế toán", last4: "1234", holderType: "PERSONAL", openingDate: "2026-11-01", openingBalance: "0", lastImportAt: null, latestLineDate: null },
  blockers: [], s4: "59000000", s5: "60000000", s5Reason: null, s5At: "2026-11-07", s6: "1000000", s7: "0", s7Reason: null, certainThrough: null, certainAmount: null, balanceGaps: 0, history: [], ...over,
});
const metrics = (accounts: unknown[]) => ({ accounts } as any);

test("one card per company account: whose account holds the company money, how much, the bank balance, and whether they agree", () => {
  const [c] = moneyCards(metrics([per()]), [acct()]);
  assert.equal(c.title, "Tiền công ty đang ở tài khoản của Nguyễn Kế Toán");
  assert.equal(c.subtitle, "ACB kế toán ···1234");
  assert.deepEqual(c.company, { value: "59.000.000 đ", reason: null });
  assert.deepEqual(c.bank, { value: "60.000.000 đ", reason: null });
  assert.equal(c.personal, "1.000.000 đ");
  assert.equal(c.match.tone, "ok"); assert.equal(c.match.text, "Khớp");
  const off = moneyCards(metrics([per({ s7: "-11000" })]), [acct({ keeperName: null, keeperUserId: null })])[0];
  assert.equal(off.title, "Tiền công ty đang ở tài khoản ACB kế toán");
  assert.match(off.subtitle, /chưa giao người giữ/);
  assert.deepEqual([off.match.tone, off.match.text], ["bad", "Lệch −11.000 đ"]);
  const unknown = moneyCards(metrics([per({ s4: null, s5: null, s7: null, blockers: [{ code: "NO_OPENING", message: "Chưa có số dư đầu kỳ." }], s5Reason: "Chưa có số dư do ngân hàng báo.", s7Reason: "Chưa đủ dữ liệu." })]), [])[0];
  assert.deepEqual(unknown.company, { value: null, reason: "Chưa có số dư đầu kỳ." }, "never a guessed number");
  assert.deepEqual(unknown.bank, { value: null, reason: "Chưa có số dư do ngân hàng báo." });
  assert.equal(unknown.match.text, "Chưa xác minh số dư ngân hàng");
  assert.deepEqual(moneyCards(null, [acct()]), []);
  assert.deepEqual(MONEY_PAGES.map((p) => p.href), ["/accounting/cofounder", "/accounting/cashflow", "/accounting/worklist", "/accounting/bank", "/accounting/cashbook"]);
});

const week = (over: Partial<Week> = {}): Week => ({
  from: "2026-11-02", to: "2026-11-08", lines: 3, start: "90000000", recordedIn: "100000000", recordedOut: "20000000", expected: "170000000",
  end: "170000000", endReported: true, difference: "0", gap: false, state: "MATCH", reason: null,
  unrecorded: { count: 0, in: "0", out: "0", items: [] }, orphans: { count: 0, items: [] }, ...over,
});

test("Đối chiếu tuần: the owner's sum in rows, the verdict coloured, and what makes it differ listed", () => {
  const ok = weekView(week(), "ACB");
  assert.equal(ok.title, "Tuần 02/11 – 08/11/2026");
  assert.equal(weekView(week(), "Vietcombank").rows[0].label, "Số dư Vietcombank đầu tuần", "the account's own bank, never ACB for every account");
  assert.equal(weekView(week()).rows[0].label, "Số dư ngân hàng đầu tuần");
  assert.deepEqual(ok.rows.map((r) => [r.label, r.value]), [
    ["Số dư ACB đầu tuần", "90.000.000 đ"], ["+ Tiền vào đã ghi sổ", "100.000.000 đ"], ["− Tiền ra đã ghi sổ", "20.000.000 đ"],
    ["= Số dư phải có", "170.000.000 đ"], ["Số dư ACB cuối tuần", "170.000.000 đ"],
  ]);
  assert.deepEqual([ok.tone, ok.verdict], ["ok", "Khớp"]);
  const off = weekView(week({
    end: "165000000", difference: "-5000000", state: "MISMATCH",
    unrecorded: { count: 21, in: "0", out: "5000000", items: [{ id: "l1", date: "2026-11-07", direction: "OUT", amount: "5000000", description: "CK Ben A tien hang", machine: true }] },
    orphans: { count: 1, items: [{ entryId: "e1", date: "2026-11-06", direction: "OUT", amount: "1500000", title: "Mua dầu", party: "Cây xăng" }] },
  }), "ACB");
  assert.deepEqual([off.tone, off.verdict], ["bad", "Lệch −5.000.000 đ"]);
  assert.match(off.detail!, /21 biến động chưa có hồ sơ\. 1 hồ sơ ghi chuyển khoản mà ACB chưa có biến động\./);
  assert.deepEqual(off.unrecorded, [{ id: "l1", date: "07/11/2026", amount: "−5.000.000 đ", text: "CK Ben A tien hang", machine: true }]);
  assert.equal(off.unrecordedMore, 20);
  assert.deepEqual(off.orphans, [{ key: "e1", date: "06/11/2026", amount: "−1.500.000 đ", text: "Mua dầu · Cây xăng" }]);
  const pairing = weekView(week({ state: "OPEN", unrecorded: { count: 1, in: "0", out: "1", items: [] }, orphans: { count: 1, items: [] } }));
  assert.deepEqual([pairing.tone, pairing.verdict], ["wait", "Khớp số tiền, còn việc"]);
  const unknown = weekView(week({ start: null, expected: null, difference: null, state: "UNKNOWN", reason: "Chưa biết số dư ACB đầu tuần." }));
  assert.deepEqual([unknown.tone, unknown.verdict, unknown.detail, unknown.rows], ["wait", "Chưa so được", "Chưa biết số dư ACB đầu tuần.", []], "never a guessed number");
  assert.match(weekView(week({ end: "1", endReported: false })).rows[4].label, /tính từ biến động/);
  assert.match(weekView(week({ lines: 0 })).detail!, /chưa có biến động/);
  assert.match(weekView(week({ state: "MISMATCH", gap: true })).detail!, /không liền mạch/);
});

test("the card carries this week, the earlier weeks as chips, and 'Khai số dư đầu' only while the company money waits for it", () => {
  const [c] = moneyCards(metrics([per({ weeks: [week(), week({ from: "2026-10-26", to: "2026-11-01", state: "MISMATCH", difference: "-1" })], weeksReason: null })]), [acct()]);
  assert.equal(c.week!.verdict, "Khớp");
  assert.deepEqual(c.pastWeeks, [{ key: "2026-10-26", title: "Tuần 26/10 – 01/11/2026", tone: "bad", verdict: "Lệch −1 đ" }]);
  assert.deepEqual(c.opening, { needed: false, date: "2026-11-01", balance: "0", version: 3, bank: "ACB" });
  const waiting = moneyCards(metrics([per({ s4: null, blockers: [{ code: "OPENING_NOT_SPLIT", message: "x" }], weeks: [], weeksReason: null })]), [acct()])[0];
  assert.equal(waiting.opening.needed, true);
  assert.equal(waiting.week, null); assert.equal(waiting.weeksReason, "Chưa có biến động ACB nào để đối chiếu.");
  assert.equal(moneyCards(metrics([per({ blockers: [{ code: "NO_OPENING", message: "x" }] })]), [])[0].opening.version, null, "no version, no save");
  assert.equal(moneyCards(metrics([per({ weeks: [], weeksReason: "Tài khoản có giao dịch đang giữ kín nên chưa đối chiếu được theo tuần." })]), [acct()])[0].weeksReason, "Tài khoản có giao dịch đang giữ kín nên chưa đối chiếu được theo tuần.");
});

test("'Khai số dư đầu': date not after today, a balance, a company part no bigger than it; the body is the existing account update", () => {
  assert.deepEqual(Object.keys(openingProblems({ date: "", balance: "", company: "" }, "2026-11-07")).sort(), ["balance", "company", "date"]);
  assert.match(openingProblems({ date: "2026-11-08", balance: "1", company: "1" }, "2026-11-07").date!, /sau hôm nay/);
  assert.match(openingProblems({ date: "2026-11-07", balance: "1.000", company: "2.000" }, "2026-11-07").company!, /không lớn hơn/);
  assert.deepEqual(openingProblems({ date: "2026-11-07", balance: "90.000.000 đ", company: "90000000" }, "2026-11-07"), {});
  assert.deepEqual(openingBody(4, { date: "2026-11-02", balance: "90.000.000", company: "85.000.000" }), { version: 4, openingDate: "2026-11-02", openingBalance: "90000000", companyOpeningBalance: "85000000" });
  assert.deepEqual(openingBody(4, { date: "2026-11-02", balance: "0", company: "0" }), { version: 4, openingDate: "2026-11-02", openingBalance: "0", companyOpeningBalance: "0" });
  assert.match(openingErrorText("STALE_VERSION", "x"), /Đã tải lại/);
  assert.equal(openingErrorText(undefined, "Lỗi máy chủ"), "Lỗi máy chủ");
});

test("'Thôi giao' first says the company money still in the account, or why it cannot", () => {
  assert.deepEqual(companyMoneyIn(metrics([per()]), "a1"), { value: "59.000.000 đ", text: "Tiền công ty còn trong tài khoản này: 59.000.000 đ" });
  assert.match(companyMoneyIn(null, "a1").text, /Chưa tải được/);
  assert.match(companyMoneyIn(metrics([]), "a1").text, /chưa có số liệu/);
  assert.match(companyMoneyIn(metrics([per({ s4: null, blockers: [{ code: "X", message: "Còn dòng chưa phân loại." }] })]), "a1").text, /Chưa tính được .*Còn dòng chưa phân loại\./);
});

test("keepers: only company-book bank accounts in use, only active accountants, a reason to change or end", () => {
  assert.equal(keepable(acct()), true);
  assert.equal(keepable(acct({ bookTreatment: "FUNDING_SOURCE" })), false, "the funder's account is never given to a keeper");
  assert.equal(keepable(acct({ type: "CASH" })), false);
  assert.equal(keepable(acct({ isActive: false })), false);
  assert.deepEqual(activeAccountants([
    { id: "1", username: "kt2", fullName: "Trần B", role: "ACCOUNTANT", isActive: true }, { id: "2", username: "it", role: "IT" },
    { id: "3", username: "kt1", fullName: "", role: "ACCOUNTANT" }, { id: "4", username: "old", fullName: "Cũ", role: "ACCOUNTANT", isActive: false },
    { id: "5", username: "boss", fullName: "Chủ", role: "SUPER_ADMIN" },
  ]), [{ id: "3", name: "kt1" }, { id: "1", name: "Trần B" }]);
  assert.equal(assignProblem("", null, ""), "Chọn kế toán sẽ giữ tài khoản.");
  assert.equal(assignProblem("u2", null, ""), "", "a first keeper needs no reason");
  assert.match(assignProblem("u2", "u1", "ok"), /ít nhất 5 ký tự/, "changing the keeper needs a reason");
  assert.equal(assignProblem("u1", "u1", "whatever"), "Người này đang giữ tài khoản.");
  assert.equal(reasonProblem("Kế toán nghỉ việc, đã chuyển trả tiền"), "");
  assert.deepEqual(keeperBody(3, null, "  Kế toán nghỉ việc  "), { userId: null, version: 3, reason: "Kế toán nghỉ việc" });
  assert.deepEqual(keeperBody(3, "u2"), { userId: "u2", version: 3 });
  assert.match(KEEPER_STAYS, /không có gì bị xóa/);
  assert.match(keeperErrorText("STALE_VERSION"), /Đã tải lại/);
});

test("SePay in one form: create a LIVE polling connection sharing ALL, then activate with the token; a half-done one is only activated", () => {
  const conns: Conn[] = [{ id: "c0", accountId: "a1", status: "REVOKED", environment: "LIVE", ingestMode: "POLLING", version: 4 }];
  assert.equal(connectionOf(conns, "a1"), null, "a revoked connection is history");
  assert.deepEqual(connectState(acct(), null, true), { kind: "ready", text: "Chưa nối tự động.", steps: ["create", "activate"] });
  const halfDone = connectState(acct(), { id: "c1", accountId: "a1", status: "PENDING_OWNER_GRANT", environment: "LIVE", ingestMode: "POLLING", version: 1 }, true);
  assert.equal(halfDone.kind, "ready");
  assert.deepEqual((halfDone as { steps: string[] }).steps, ["activate"], "created earlier, activation refused: never a second connection");
  assert.equal(connectState(acct(), { id: "c1", accountId: "a1", status: "PENDING_OWNER_GRANT", environment: "SANDBOX", ingestMode: "WEBHOOK", version: 1 }, true).kind, "blocked");
  assert.equal(connectState(acct(), { id: "c1", accountId: "a1", status: "ACTIVE", environment: "LIVE", ingestMode: "POLLING", version: 2 }, true).kind, "active");
  assert.deepEqual(connectState(acct(), null, false), { kind: "blocked", text: LIVE_DISABLED_TEXT });
  assert.equal(LIVE_DISABLED_TEXT, "Máy chủ chưa bật kết nối thật — cần thêm BANK_LIVE_ENABLED trên Render.");
  assert.match(connectState(acct({ accountLast4: null }), null, true).text, /Thiếu 4 số cuối/);
  assert.deepEqual(createBody(acct()), { accountId: "a1", provider: "SEPAY", environment: "LIVE", providerAccountLast4: "1234", ingestMode: "POLLING", shareScope: "ALL" });
  assert.deepEqual(activateBody(2, "  Kế toán tự liên kết  ", " tok "), { version: 2, ownerConfirmed: true, ownerGrantEvidence: "Kế toán tự liên kết", apiToken: "tok" });
  const ev = defaultEvidence(acct(), "Nguyễn Kế Toán", "07/11/2026");
  assert.equal(ev, "Nguyễn Kế Toán tự liên kết tài khoản ACB ···1234 trên SePay và tạo mã API ngày 07/11/2026.");
  assert.ok(ev.length >= 10);
  assert.deepEqual(Object.keys(connectProblems({ apiToken: "", linked: false, evidence: "ngắn" })).sort(), ["apiToken", "evidence", "linked"]);
  assert.deepEqual(connectProblems({ apiToken: "x", linked: true, evidence: ev }), {});
  assert.equal(connectErrorText("LIVE_DISABLED", "x"), LIVE_DISABLED_TEXT);
  assert.match(connectErrorText("ACCOUNT_NOT_VERIFIED", "Chưa xác minh được quyền kết nối: sai mã."), /^SePay chưa xác nhận tài khoản này\..*sai mã\.$/);
  assert.match(connectErrorText("SECRETS_UNAVAILABLE"), /BANK_SECRETS_KEY/);
});

test("page contracts: existing endpoints only, SUPER_ADMIN pages, the token leaves memory with the form, the full panel stays under Nâng cao", () => {
  const money = src("components/accounting/CompanyMoney.tsx");
  assert.ok(money.includes("/api/v1/bank-integration/metrics") && money.includes("/api/v1/accounting/accounts?all=1"));
  assert.ok(!/method:\s*"POST"/.test(money), "the money page creates nothing");
  assert.equal((money.match(/method:\s*"PUT"/g) ?? []).length, 1, "its one write is 'Khai số dư đầu'");
  assert.ok(money.includes('authFetch(`${API}/api/v1/accounting/accounts/${c.accountId}`, { method: "PUT", body: JSON.stringify(openingBody(c.opening.version, opening.form)) })'), "the existing account update, with its version");
  assert.ok(money.includes("{c.opening.needed && ("), "shown only while the company money waits for it");
  // the company does have a business bank account (owner, 04/11/2026): the page never says it could not open one
  assert.ok(!/(chưa|không) mở được tài khoản doanh nghiệp/.test(money));
  assert.ok(money.includes("Tiền chi tiêu hằng ngày của công ty có thể nằm trong tài khoản đứng tên người."));
  assert.ok(money.includes("disabled={opening.busy}"), "one press at a time");
  const keep = src("components/accounting/AccountKeepers.tsx");
  assert.ok(keep.includes("call(`/accounts/${assign.account.id}/keeper`, keeperBody(") && keep.includes("call(`/accounts/${release.account.id}/keeper`, keeperBody(release.account.version, null, release.reason))"));
  assert.ok(keep.includes('bank<{ id: string }>("/connections", createBody(connect.account))') && keep.includes("bank(`/connections/${conn!.id}/activate`, activateBody("));
  assert.ok(keep.includes('type="password" autoComplete="off"'), "the token is typed hidden");
  assert.ok(keep.includes("setConnect(null); // the token leaves the page's memory with the form"));
  assert.ok(!/console\.|localStorage|sessionStorage/.test(keep), "the token is never logged or stored");
  const release = keep.slice(keep.indexOf("{release && ("));
  assert.ok(release.indexOf("release.money.text") < release.indexOf("Lý do thôi giao"), "the money is said before the reason is asked");
  assert.ok(keep.includes("disabled={busy || !!reasonProblem(release.reason)}"));
  assert.ok(keep.includes("getCandidateUsers()"), "accountants from the existing account list");
  const page = src("app/accounting/accounts/page.tsx");
  assert.ok(page.includes('<AccountingShell section="settings" ownerOnly>') && page.includes("<AccountKeepers/>") && page.includes("<AdvancedConnections><BankConnectionsPanel/></AdvancedConnections>"));
  assert.match(src("app/accounting/money/page.tsx"), /<AccountingShell section="money" guide=\{false\} ownerOnly><CompanyMoney \/><\/AccountingShell>/);
});

console.log(`\n${passed} passed (company money, keepers)`);
