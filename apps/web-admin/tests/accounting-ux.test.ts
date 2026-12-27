/**
 * Accounting UX redesign (2026-11-05): behaviour of the pure rules behind "Việc hôm nay", the record-in-one-go entry form,
 * the state words, plus a few source contracts that matter for money (order of writes, ids reused on retry, no write from "Hôm nay").
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recordState, moneyState, checkState, advanceState, rowAction, companyMoney, bookFigures, firstSteps, bankVerification } from "../src/components/accounting/overviewLogic";
import { recordSteps, validatePay, documentProblem, fileProblem, whatHappens, payQuestion, PAY_DEFAULTS, type PayFields } from "../src/components/accounting/recordPlan";
import { NO_BANK_ACCOUNT, type AccountChoice } from "../src/components/accounting/paymentAccount";
import { QUICK_GUIDE } from "../src/components/accounting/quickGuide";
import { quickProblems, quickModeOf, autoPaymentReference, moneyLineKind, MISSING_DOCUMENT_LATER } from "../src/components/accounting/quickEntry";
import { filterEmployees, selectionTotal, selectionProblems, autoReference, ADVANCE_STATE, batchItems } from "../src/components/accounting/salaryAdvanceLogic";
import { today, filters, type Entry, type Summary } from "../src/components/accounting/types";
import type { Metrics } from "../src/components/accounting/moneyLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const entry = (over: Partial<Entry> = {}): Entry => ({
  id: "e1", kind: "EXPENSE", title: "Mua dầu", party: "Nhà xe", category: "Khác", workplace: "", amount: "1500000", date: "2026-11-05", dueDate: null,
  status: "APPROVED", note: "", missingDocumentReason: "", createdBy: "kt", creatorName: "Kế toán", approvedBy: "kt", version: 3, reconciledVersion: null,
  paid: "0", returned: "0", expensed: "0", remaining: "1500000", advanceBalance: "0", documents: 0, pendingAdjustments: 0, payrollSlipId: null, ...over,
});
const pay = (over: Partial<PayFields> = {}): PayFields => ({ ...PAY_DEFAULTS(), ...over });
const one: AccountChoice = { state: "one", account: { id: "a1", name: "TK công ty", type: "BANK", bookTreatment: "COMPANY", isActive: true } };

test("record state: recorded by the accountant reads 'Đã ghi nhận'; approved by someone else reads 'Đã duyệt'", () => {
  assert.equal(recordState(entry()).label, "Đã ghi nhận");
  assert.equal(recordState(entry({ approvedBy: "chu" })).label, "Đã duyệt");
  assert.equal(recordState(entry({ status: "DRAFT", approvedBy: null })).label, "Bản nháp");
  assert.equal(recordState(entry({ status: "SUBMITTED", approvedBy: null })).label, "Chờ duyệt");
  assert.equal(recordState(entry({ status: "REJECTED", approvedBy: null })).tone, "bad");
});

test("money state is separate from the record state, in the words of the kind", () => {
  assert.equal(moneyState(entry()).label, "Chưa chi", "recorded is not paid");
  assert.equal(moneyState(entry({ paid: "500000", remaining: "1000000" })).label, "Đã chi một phần");
  assert.equal(moneyState(entry({ paid: "1500000", remaining: "0" })).label, "Đã chi đủ");
  assert.equal(moneyState(entry({ kind: "INCOME", paid: "1500000", remaining: "0" })).label, "Đã thu đủ");
  assert.equal(moneyState(entry({ kind: "PAYABLE", paid: "1", remaining: "1499999" })).label, "Đã trả một phần");
  assert.equal(moneyState(entry({ kind: "ADVANCE" })).label, "Chưa đưa tiền ứng");
  assert.match(moneyState(entry({ status: "DRAFT" })).label, /^Chưa đến bước/);
});

test("record check and advance state never merge with money", () => {
  assert.equal(checkState(entry()).label, "Chưa đối chiếu");
  assert.equal(checkState(entry({ reconciledVersion: 3 })).label, "Đã đối chiếu");
  assert.equal(checkState(entry({ reconciledVersion: 2 })).label, "Chưa đối chiếu", "a newer version needs a new check");
  assert.equal(advanceState(entry()), null);
  assert.match(advanceState(entry({ kind: "ADVANCE", paid: "3000000", advanceBalance: "2300000" }))!.label, /Còn 2\.300\.000 đ chưa quyết toán/);
});

test("row action: one short next step per record", () => {
  assert.equal(rowAction(entry({ status: "DRAFT", approvedBy: null }), "kt"), "Tiếp tục");
  assert.equal(rowAction(entry({ status: "DRAFT", approvedBy: null }), "other"), "Xem");
  assert.equal(rowAction(entry(), "kt"), "Ghi đã chi");
  assert.equal(rowAction(entry({ kind: "PAYABLE" }), "kt"), "Ghi đã trả");
  assert.equal(rowAction(entry({ kind: "ADVANCE", paid: "3000000", remaining: "0", advanceBalance: "100" }), "kt"), "Quyết toán");
  assert.equal(rowAction(entry({ status: "SUBMITTED", approvedBy: null }), "chu"), "Xem & duyệt");
});

const summary: Summary = { cash: [{ direction: "IN", method: "BANK", amount: "2000000" }], open: { review: 1, adjustments: 0, payment: 1, advanceBalance: "2300000", overdue: 1, receivable: "0", payable: "6000000" } };
const metrics = (over: Partial<Metrics> = {}): Metrics => ({
  generatedAt: "", range: { from: "", to: "" }, hasCompanyAccount: true, funders: [],
  s1: { amount: "20000000", lines: 1, pending: { count: 0, amount: "0" } }, s2: { amount: null, groups: [], blockers: [{ code: "X", message: "Còn dòng chưa phân loại." }] },
  s3: { amount: null }, s4: { amount: "18000000", blockers: [], certainThrough: null, certainAmount: null }, s5: { amount: null, at: null, reason: null },
  s6: { amount: null }, s7: { amount: null, reason: null, balanceGaps: 0 }, s8: { amount: "0", settledAdvances: "0", note: "" },
  s9: { amount: "0", notBooked: "0", people: [] }, s10: { count: 0, in: "0", out: "0", withoutAccount: 0, items: [] }, s11: { amount: null }, accounts: [],
  transactionCheck: { unclassified: 1, toMatch: 0, recordedNotOnStatement: 0, open: 1 }, anomalies: [{ code: "GAP", message: "Số dư không liền mạch" }], ...over,
});

test("company money: numbers only from the API; book money never presented as a verified bank balance", () => {
  assert.equal(companyMoney(null, "Tiền đã nạp"), null);
  assert.equal(companyMoney(metrics({ hasCompanyAccount: false }), "Tiền đã nạp"), null, "no account: the screen says so instead of numbers");
  const f = companyMoney(metrics(), "Tiền Lê Thanh Duy đã nạp")!;
  assert.deepEqual(f.map((x) => x.key), ["funded", "spent", "left", "open"]);
  assert.equal(f[0].label, "Tiền Lê Thanh Duy đã nạp");
  assert.equal(f[1].value, null, "a figure that cannot be computed has no number");
  assert.equal(f[1].note, "Còn dòng chưa phân loại.", "…and says why");
  assert.match(f[2].label, /theo sổ/);
  assert.match(f[2].note, /Chưa xác minh số dư ngân hàng/);
  assert.match(bankVerification(metrics({ s5: { amount: "1", at: "2026-11-04", reason: null, verification: "STATEMENT_FILE" } })), /chưa xác minh trực tiếp/);
});

test("book figures work without any bank account; warnings count statement warnings and overdue debts", () => {
  const b = bookFigures(summary, null);
  assert.deepEqual(b.map((x) => x.key), ["advance", "warn"]);
  assert.equal(b[0].value, "2.300.000 đ");
  assert.equal(b[1].value, "1");
  assert.equal(bookFigures(summary, metrics())[1].value, "2");
  assert.deepEqual(bookFigures(null, null), []);
});

test("first-time help is honest about a missing bank account", () => {
  assert.match(firstSteps(false).join(" "), /chủ thiết lập tài khoản ngân hàng/);
  assert.doesNotMatch(firstSteps(true).join(" "), /ACB/, "not every company account is ACB");
});

test("record in one go: steps in order; payroll never recorded directly; no payment unless the money moved", () => {
  assert.deepEqual(recordSteps("EXPENSE", 2, pay({ paidNow: "yes" })).map((s) => s.id), ["create", "documents", "post", "pay"]);
  assert.deepEqual(recordSteps("EXPENSE", 0, pay({ paidNow: "no" })).map((s) => s.id), ["create", "post"]);
  assert.deepEqual(recordSteps("PAYROLL", 0, pay({ paidNow: "yes" })).map((s) => s.id), ["create"]);
  assert.match(recordSteps("INCOME", 0, pay({ paidNow: "yes", payMethod: "BANK" }))[2].label, /thu tiền \(chuyển khoản\)/);
});

test("checks before recording: an answer is required, a reference prevents double entries, no bank account means cash or later", () => {
  assert.ok(validatePay("EXPENSE", pay(), one).paidNow);
  assert.deepEqual(validatePay("EXPENSE", pay({ paidNow: "no" }), one), {});
  assert.ok(validatePay("EXPENSE", pay({ paidNow: "yes" }), one).payReference);
  assert.deepEqual(validatePay("EXPENSE", pay({ paidNow: "yes", payReference: "PC-1" }), one), {});
  assert.match(validatePay("EXPENSE", pay({ paidNow: "yes", payReference: "PC-1", payMethod: "BANK" }), { state: "none" }).payMethod, new RegExp(NO_BANK_ACCOUNT.slice(0, 20)));
  assert.ok(validatePay("EXPENSE", pay({ paidNow: "yes", payReference: "PC-1", payMethod: "BANK" }), { state: "many", options: [] }).payAccountId);
  assert.ok(validatePay("EXPENSE", pay({ paidNow: "yes", payReference: "PC-1", payDate: "2999-01-01" }), one).payDate, "not in the future");
});

test("documents: an expense needs a file or a reason before recording; income does not; files are checked", () => {
  assert.ok(documentProblem("EXPENSE", 0, ""));
  assert.equal(documentProblem("EXPENSE", 1, ""), null);
  assert.equal(documentProblem("EXPENSE", 0, "Hóa đơn gửi sau"), null);
  assert.equal(documentProblem("INCOME", 0, ""), null);
  assert.ok(fileProblem({ name: "a.docx", type: "application/msword", size: 10 }));
  assert.ok(fileProblem({ name: "a.pdf", type: "application/pdf", size: 3 * 1024 * 1024 }));
  assert.equal(fileProblem({ name: "a.pdf", type: "application/pdf", size: 1024 }), null);
});

test("the review step says what will happen, including that no bank money moves", () => {
  const yes = whatHappens("EXPENSE", "1500000", 1, pay({ paidNow: "yes", payReference: "PC-1" })).join(" ");
  assert.match(yes, /1\.500\.000 đ/); assert.match(yes, /tiền mặt/); assert.match(yes, /không chuyển tiền ngân hàng/);
  assert.match(whatHappens("PAYABLE", "1", 0, pay({ paidNow: "no" })).join(" "), /Ghi đã trả/);
  assert.equal(payQuestion("ADVANCE"), "Đã đưa tiền ứng cho người nhận chưa?");
});

const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
const mywork = readFileSync(join(__dirname, "../src/components/accounting/MyWork.tsx"), "utf8");
test("source contract: one write at a time, in order; ids made once so a retry never creates or pays twice; success only after the server", () => {
  // recordEntry(input?) — "Ghi nhanh" hands it a Draft: the same steps, never an earlier form's finished steps
  const fn = ws.match(/async function recordEntry\(input\?: Draft\)[\s\S]*?\n {2}\}\r?\n/)![0];
  assert.match(fn, /const done: RecordStepId\[\] = !input && progress\?\.done \? \[\.\.\.progress\.done\] : \[\];/, "a quick line starts from no finished step");
  // the order of the writes inside the step loop (the "Xin chi" helper above the loop also calls /transition)
  const loop = fn.slice(fn.indexOf("for (step of steps)"));
  const at = (s: string) => { const i = loop.indexOf(s); assert.ok(i >= 0, s); return i; };
  // the files go up through attachFiles (shared with "Lưu nháp"): one at a time, each counted only once the server confirmed it
  assert.ok(at('request("/entries", { method: "POST"') < at("attachFiles(") && at("attachFiles(") < at("/transition`") && at("/transition`") < at("/payments`"));
  const attach = readFileSync(join(__dirname, "../src/components/accounting/attachFiles.ts"), "utf8");
  assert.ok(attach.indexOf("/documents`") < attach.indexOf("confirmed(i + 1)"), "a file is counted after the server answered");
  assert.match(fn, /if \(done\.includes\(step\)\) continue;/, "confirmed steps are skipped on retry");
  assert.match(fn, /id: paymentId\.current/, "the payment id is made once per form");
  assert.ok(fn.indexOf("setRecorded(") > fn.lastIndexOf("done.push(step)"), "the success text comes after the last confirmed step");
  assert.match(ws, /paymentId\.current = crypto\.randomUUID\(\);/);
});

test("'Việc hôm nay' never writes; the old second menu is gone; job screens carry their own 'Cách làm'", () => {
  assert.ok(!/method:\s*"POST"/.test(mywork));
  assert.ok(!ws.includes('aria-label="Nghiệp vụ kế toán"'));
  assert.ok(ws.includes("<ModuleGuide module={module}"));
  assert.ok(!/sếp|co-founder|đồng sáng lập/i.test(mywork + ws), "no nicknames for the funder");
});

test("written quick guide: covers the daily jobs, names the real buttons, never claims the system moves money", () => {
  const all = JSON.stringify(QUICK_GUIDE);
  for (const s of ["“Hôm nay”", "“Ứng và công nợ” › “Ứng tiền”", "“Biến động ACB”", "Ghi khoản chi", "Ứng tiền công việc", "Ghi khoản phải trả", "Lập hồ sơ thanh toán", "Chưa thiết lập tài khoản ngân hàng", "Báo sai sót"]) assert.ok(all.includes(s), s);
  assert.match(all, /không chuyển tiền ngân hàng/);
  assert.ok(!/sếp|co-founder|S\d{1,2}\b/i.test(all));
});

// ── Giai đoạn 1 (master plan): one-screen forms and "Ứng lương" ──
// Paid today (a fixed date failed whenever the machine clock was earlier than it: "paid money is never in the future").
const draftOf = (over: Record<string, unknown> = {}) => ({ id: "11111111-1111-4111-8111-111111111111", kind: "EXPENSE", title: "Mua dầu", party: "Nhà xe", partyId: "", noParty: false, category: "", workplace: "", amount: "150000", date: today(), dueDate: "", note: "", missingDocumentReason: "", payrollSlipId: "", paidNow: "yes", payMethod: "CASH", payAccountId: "", payReference: "", payDate: today(), ...over } as any);
test("one-screen form: every everyday kind has it; payroll and transfers keep the step form", () => {
  assert.equal(quickModeOf("EXPENSE"), "money"); assert.equal(quickModeOf("INCOME"), "money");
  assert.equal(quickModeOf("PAYABLE"), "debt"); assert.equal(quickModeOf("RECEIVABLE"), "debt");
  assert.equal(quickModeOf("ADVANCE"), "advance");
  assert.equal(quickModeOf("PAYROLL"), null); assert.equal(quickModeOf("TRANSFER_OUT"), null);
});
test("one-screen form checks: amount, content, a person for debts/advances, due date, paid-or-not; no reference or document required", () => {
  assert.deepEqual(quickProblems("money", draftOf(), one), [], "cash expense with no reference and no file is ready");
  assert.deepEqual(quickProblems("money", draftOf({ party: "", noParty: false }), one), [], "an expense may have no named person");
  assert.ok(quickProblems("money", draftOf({ amount: "0" }), one).some((p) => p.field === "amount"));
  assert.ok(quickProblems("money", draftOf({ title: " " }), one).some((p) => p.field === "title"));
  assert.ok(quickProblems("money", draftOf({ paidNow: "" }), one).some((p) => p.field === "paidNow"), "never assumes the money moved");
  assert.ok(quickProblems("debt", draftOf({ kind: "PAYABLE", dueDate: "", paidNow: "no" }), one).some((p) => p.field === "dueDate"));
  assert.ok(quickProblems("advance", draftOf({ kind: "ADVANCE", party: "" }), one).some((p) => p.field === "party"));
  assert.ok(quickProblems("money", draftOf({ payMethod: "BANK" }), { state: "none" }).some((p) => p.field === "payMethod"), "no bank account: cash or later");
  assert.ok(quickProblems("money", draftOf({ date: "2999-01-01" }), one).some((p) => p.field === "date"), "paid money is never in the future");
});
test("automatic slip numbers and the 'thiếu chứng từ' state", () => {
  assert.equal(autoPaymentReference("EXPENSE", "abcdef12-0000-4000-8000-000000000000", "2026-11-06"), "PC-20261106-ABCDEF");
  assert.equal(autoPaymentReference("INCOME", "abcdef12-0000-4000-8000-000000000000", "2026-11-06"), "PT-20261106-ABCDEF");
  // cash handed back on an advance is money coming IN: a receipt (PT), although the record itself is a payment out
  assert.equal(autoPaymentReference(moneyLineKind("ADVANCE", "CASH_RETURN"), "abcdef12-0000-4000-8000-000000000000", "2026-11-10"), "PT-20261110-ABCDEF");
  assert.equal(autoPaymentReference(moneyLineKind("ADVANCE", undefined), "abcdef12-0000-4000-8000-000000000000", "2026-11-10"), "PC-20261110-ABCDEF", "paying the advance out stays a payment slip");
  assert.equal(moneyLineKind("RECEIVABLE", undefined), "RECEIVABLE");
  const workspace = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(workspace.includes("autoPaymentReference(moneyLineKind(detail.entry.kind, action.payload.kind)"), "the later-payment form numbers a refund as a receipt");
  assert.match(MISSING_DOCUMENT_LATER, /bổ sung sau/);
  assert.equal(autoReference("abcdef12-3456-4000-8000-000000000000", "BANK"), "CK-UL-ABCDEF12");
});
test("Ứng lương screen rules: accent-free search, total of valid amounts, nothing confirmable without a valid amount", () => {
  const people = [{ id: "1", name: "Nguyễn Văn An", username: "an", employeeCode: "NV01", position: null, role: "USER", openAdvance: "0" }, { id: "2", name: "Trần Thị Bình", username: "binh", employeeCode: "NV02", position: null, role: "USER", openAdvance: "0" }];
  assert.deepEqual(filterEmployees(people, "van an").map((p) => p.id), ["1"]);
  assert.deepEqual(filterEmployees(people, "nv02").map((p) => p.id), ["2"]);
  assert.equal(filterEmployees(people, "").length, 2);
  assert.equal(selectionTotal([{ amount: "1500000" }, { amount: "2000000" }, { amount: "" }]), BigInt(3500000));
  assert.ok(selectionProblems([]).length);
  assert.ok(selectionProblems([{ userId: "1", amount: "0" }]).length);
  assert.deepEqual(selectionProblems([{ userId: "1", amount: "1500000" }, { userId: "2", amount: "2000000" }]), []);
  // B259: a line filled from an employee's ask on the app carries that ask (the server answers it with this advance); the others do not
  assert.deepEqual(batchItems([{ userId: "1", amount: "1000000" }, { userId: "2", amount: "500000" }], { "1": "r1" }, ""), [{ userId: "1", amount: "1000000", requestId: "r1" }, { userId: "2", amount: "500000" }]);
  assert.deepEqual(batchItems([{ userId: "2", amount: "500000" }], { "1": "r1" }, " giữa tháng "), [{ userId: "2", amount: "500000", note: "giữa tháng" }]);
  assert.deepEqual(Object.keys(ADVANCE_STATE), ["WAITING_TRANSFER", "TRANSFERRED", "RECONCILED", "PAYROLL_DONE"]);
  assert.doesNotMatch(JSON.stringify(ADVANCE_STATE), /đã nhận tiền/i);
});
test("source contract: the everyday buttons open the one-screen form; Ứng tiền has Ứng lương and Ứng tiền công việc", () => {
  assert.ok(ws.includes("{!editing && quickModeOf(draft.kind) ? ("));
  assert.ok(ws.includes("<SalaryAdvancePanel />"));
  assert.ok(ws.includes(">Ứng lương</button>") && ws.includes(">Ứng tiền công việc</button>"));
  const panel = readFileSync(join(__dirname, "../src/components/accounting/SalaryAdvancePanel.tsx"), "utf8");
  assert.ok(panel.includes('"/salary-advances/batch"') && panel.includes("batchId"), "one confirmation, one batch id (a retry never duplicates)");
  assert.ok(panel.includes("batchItems(selection, askOf, note)") && panel.includes("Ghi chú: {r.note}") && panel.includes("nhân viên không thấy"), "an optional note goes with the confirmation, shows in the office list, and says the employee never sees it");
  assert.ok(!/sếp|co-founder/i.test(panel));
});

test("words an accountant reads (review 4.3): no role code, no version or server talk, no raw history codes, no always-on 'chưa đối chiếu'", () => {
  const dir = join(__dirname, "../src/components/accounting");
  const read = (f: string) => readFileSync(join(dir, f), "utf8");
  for (const f of ["AccountingWorkspace.tsx", "AccountingShell.tsx", "BankFeed.tsx", "DocumentInbox.tsx", "quickGuide.ts", "paymentAccount.ts", "cashOpening.ts"]) {
    const shown = read(f).split(/\r?\n/).filter((l) => !/^\s*(\*|\/\/|\/\*|\{\/\*)/.test(l) && /(?<!")SUPER_ADMIN(?!")/.test(l) && !/\/\/.*SUPER_ADMIN|the SUPER_ADMIN/.test(l));
    assert.deepEqual(shown, [], `${f} shows the role code`);
  }
  assert.ok(!ws.includes("Phiên bản {e.version}") && !ws.includes("trên server") && !ws.includes("API có quyền") && !ws.includes("(đã ghi lý do)"));
  assert.ok(ws.includes('{["DRAFT", "REJECTED", "SUBMITTED"].includes(e.status) && (<>'), "the pre-recording checklist is gone once the record is in the books");
  assert.deepEqual(Object.keys(filters), ["ALL", "DRAFT", "REVIEW", "PAYMENT", "SETTLEMENT", "DUE_SOON", "OVERDUE"]);
  assert.equal(filters.REVIEW, "Lương, điều chỉnh chờ duyệt");
  assert.ok(read("FourStatusBar.tsx").includes('c.tone === "ok" && <Chip compact={compact} dimension="Đối chiếu hồ sơ"'), "the check chip shows only once checked");
  const trail = read("HistoryTrail.tsx");
  assert.ok(!trail.includes("<Chip") && trail.includes('kinds[str] || str') && trail.includes("dateLabel(str)") && trail.includes('"Quyết toán chi phí"'));
});


console.log(`\n${passed} tests passed (accounting UX redesign)`);
