/**
 * Đợt 1 (T7): what the web shows for company money on the accountant's personal account.
 * Pure logic + source checks (the server enforces the rules; these make sure the page never says more than the server proved).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkView, statusView, transactionRows, STATUS_TEXT, type Metrics } from "../src/components/accounting/moneyLogic";
import { blankForm, validateForm, toBody, missingSetup, treatmentLabels, type Account } from "../src/components/accounting/accountCatalogLogic";
import { labelsFor, labelMeaning, matchOnly, classifyHelp, actionFor } from "../src/components/accounting/worklistLogic";
import { classLabels, allowedLabels } from "../src/components/accounting/statementImport";
import { dayChecks } from "../src/components/accounting/myWorkLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (f: string) => readFileSync(join(__dirname, "../src/components/accounting", f), "utf8");
const base = (over: Partial<Metrics> = {}): Metrics => ({
  generatedAt: "", range: { from: "2026-11-01", to: "2026-11-05" }, hasCompanyAccount: true, funders: [],
  s1: { amount: "50000000", lines: 1, pending: { count: 0, amount: "0" } },
  s2: { amount: "13000000", lines: 3, groups: [] }, s3: { amount: "1000000" },
  s4: { amount: "58000000", blockers: [], certainThrough: null, certainAmount: null },
  s5: { amount: "60850000", at: "2026-11-04", reason: null, source: "STATEMENT" }, s6: { amount: "2850000" }, s7: { amount: "0", reason: null, balanceGaps: 0 },
  s8: { amount: "0", settledAdvances: "0", note: "" }, s9: { amount: "0", notBooked: "0", people: [] },
  s10: { count: 0, in: "0", out: "0", withoutAccount: 0, items: [] }, s11: { amount: "58000000" }, accounts: [],
  status: "RECONCILED", balanceCheck: { state: "MATCH", difference: "0", reason: null, verifiedAt: "2026-11-04", source: "STATEMENT", lastReported: null },
  transactionCheck: { unclassified: 0, toMatch: 0, recordedNotOnStatement: 0, open: 0 }, anomalies: [], personal: { lines: 2, in: "2000000", out: "350000", note: "" },
  ...over,
});

test("A: 'Khớp' only with a bank-reported balance; without one the page says 'Chưa xác minh số dư ngân hàng', even when everything is classified", () => {
  assert.equal(checkView(base()).tone, "ok");
  const un = base({ status: "UNVERIFIED", s5: { amount: null, at: null, reason: "Chưa xác minh số dư ngân hàng: …", source: null }, s7: { amount: null, reason: "Chưa xác minh số dư ngân hàng: …", balanceGaps: 0 },
    balanceCheck: { state: "UNVERIFIED", difference: null, reason: "Chưa xác minh số dư ngân hàng: dòng sao kê mới nhất không có cột số dư.", verifiedAt: null, source: null, lastReported: null } });
  const v = checkView(un);
  assert.equal(v.tone, "wait"); assert.equal(v.text, "Chưa xác minh số dư ngân hàng"); assert.doesNotMatch(v.text, /Khớp/);
  assert.equal(statusView(un)!.text, "Chưa xác minh số dư ngân hàng");
  // older payload shape (no balanceCheck): S5 missing but S4 known still reads "chưa xác minh", never "Khớp"
  const old = base({ balanceCheck: undefined, status: undefined, s5: { amount: null, at: null, reason: "x" }, s7: { amount: null, reason: "x", balanceGaps: 0 } });
  assert.equal(checkView(old).text, "Chưa xác minh số dư ngân hàng");
  assert.equal(checkView(base({ balanceCheck: { state: "INSUFFICIENT", difference: null, reason: "Thiếu số dư đầu ngày D", verifiedAt: null, source: null, lastReported: null }, s7: { amount: null, reason: null, balanceGaps: 0 } })).text, "Chưa so được");
});

test("D: the two reconciliations are shown apart; a matching balance with open records is not 'Đã đối soát'", () => {
  const open = base({ status: "OPEN", transactionCheck: { unclassified: 1, toMatch: 2, recordedNotOnStatement: 1, open: 4 } });
  assert.equal(checkView(open).tone, "ok", "the balance itself matches");
  assert.notEqual(statusView(open)!.text, STATUS_TEXT.RECONCILED.text);
  assert.deepEqual(transactionRows(open).map((r) => r.count), [1, 2, 1]);
  const s = src("MoneyOverview.tsx");
  assert.match(s, /Đối soát số dư/); assert.match(s, /Đối soát giao dịch với hồ sơ/);
  assert.match(s, /Khoản riêng không cần ghép; hoàn ứng chỉ ghép với khoản hoàn ứng đã ghi/);
});

test("C: warnings are listed to verify, with no accusation and no debt; corrections are allowed and logged", () => {
  const s = src("MoneyOverview.tsx");
  assert.match(s, /không tự tạo công nợ và không kết luận dùng sai tiền/);
  assert.equal(STATUS_TEXT.ANOMALY.text, "Có cảnh báo cần kiểm tra");
  const m = base({ status: "ANOMALY", anomalies: [{ code: "PERSONAL_NEGATIVE", amount: "800000", since: "2026-11-03", message: "Tiền riêng trên tài khoản bị âm tới 800.000 đ từ ngày 03/11/2026: … Cần xác minh." }] });
  const checks = dayChecks({ groups: [] } as any, m);
  const w = checks[checks.length - 1];
  assert.equal(w.ok, false); assert.match(w.text, /1 cảnh báo cần kiểm tra/); assert.equal(w.href, "/accounting/cashflow");
});

test("Business wording: the account stays the accountant's personal account, used for company money", () => {
  assert.equal(treatmentLabels.COMPANY, "Dùng thu/chi hộ công ty (tài khoản kế toán)");
  assert.match(src("AccountCatalog.tsx"), /Tài khoản cá nhân kế toán · dùng thu\/chi hộ công ty/);
  assert.ok(!/RETURN_TO_FUNDER/.test(Object.keys(classLabels).join()), "no return-to-funder label");
});

test("Opening at D: start of day, company part ≤ balance, only the owner sends it", () => {
  const f = { ...blankForm(), name: "ACB kế toán", type: "BANK" as const, holderType: "PERSONAL" as const, bookTreatment: "COMPANY" as const, openingBalance: "21200000", openingDate: "2026-11-01", companyOpeningBalance: "20000000" };
  assert.equal(validateForm(f).companyOpeningBalance, undefined);
  assert.match(validateForm({ ...f, companyOpeningBalance: "30000000" }).companyOpeningBalance!, /không thể lớn hơn/);
  assert.match(validateForm({ ...f, openingBalance: "", openingDate: "", companyOpeningBalance: "1" }).companyOpeningBalance!, /số dư đầu ngày D trước/);
  assert.equal((toBody(f, { canDecideTreatment: true }) as any).companyOpeningBalance, "20000000");
  assert.equal("companyOpeningBalance" in (toBody(f, { canDecideTreatment: false }) as any), false, "the accountant never sends it");
  const acc = { holderType: "PERSONAL", bookTreatment: "COMPANY", openingBalance: "21200000", companyOpeningBalance: null, openingDate: "2026-11-01", statementKey: "x", accountLast4: "1111", type: "BANK" } as unknown as Account;
  assert.ok(missingSetup(acc).includes("Chưa nhập phần tiền công ty trong số dư đầu ngày D"));
  assert.match(src("AccountCatalog.tsx"), /NGAY TRƯỚC giao dịch đầu tiên của ngày D \(theo giờ Việt Nam\)/);
});

test("Labels: refund only on money IN and only matched (no new record); personal needs a tick and sometimes a reason", () => {
  assert.ok(labelsFor("IN").includes("ADVANCE_RETURN")); assert.ok(!labelsFor("OUT").includes("ADVANCE_RETURN"));
  assert.ok(!allowedLabels("OUT").includes("ADVANCE_RETURN"));
  assert.ok(labelsFor("IN").includes("PERSONAL") && labelsFor("OUT").includes("PERSONAL"));
  assert.equal(matchOnly("ADVANCE_RETURN"), true); assert.equal(matchOnly("REVENUE"), false);
  assert.match(labelMeaning.ADVANCE_RETURN, /Không phải doanh thu/);
  assert.match(actionFor({ classification: "ADVANCE_RETURN" } as any).text, /không tạo khoản thu mới/);
  assert.equal(actionFor({ classification: "PERSONAL" } as any).kind, "NONE");
  assert.ok(classifyHelp.CONFIRM_PERSONAL && classifyHelp.PERSONAL_NEEDS_REASON);
  const w = src("BankWorklist.tsx");
  assert.match(w, /confirmPersonal: !!p\?\.sure/); assert.match(w, /Khoản này không liên quan công ty/);
  assert.match(w, /!matchOnly\(l\.classification\) && <button/);
});

test("Statement without a balance column is flagged before import", () => {
  const s = src("StatementImportPanel.tsx");
  assert.match(s, /mapping\.balance === undefined && <p role="alert"/);
  assert.match(s, /Sao kê thiếu cột số dư: không xác minh được số dư ngân hàng và không phát hiện được giao dịch bị thiếu/);
});

test("Privacy is not a page trick: the page only renders what the server sent (masked text in italics), it never unmasks", () => {
  const s = src("MoneyOverview.tsx");
  assert.match(s, /x\.masked \? <em>\{x\.description\}<\/em>/);
  for (const f of ["MoneyOverview.tsx", "BankWorklist.tsx", "moneyLogic.ts"]) assert.doesNotMatch(src(f), /role === "SUPER_ADMIN" \? .*description/);
});

test("A/B/C: a match on an uploaded file is never called bank-verified; continuity breaks are warned; figures carry date and source", () => {
  const fileMatch = base({ balanceCheck: { ...base().balanceCheck!, verification: "STATEMENT_FILE", gaps: 0 }, s5: { ...base().s5, verification: "STATEMENT_FILE", atTime: null } });
  const a = checkView(fileMatch);
  assert.equal(a.text, "Khớp theo file sao kê đã nhập"); assert.match(a.detail, /Chưa xác minh trực tiếp từ ngân hàng/); assert.match(a.detail, /sau giao dịch cuối cùng ngày 04\/11\/2026 trong file/);
  assert.equal(statusView(fileMatch)!.text, "Đã đối soát theo file sao kê");
  assert.doesNotMatch(JSON.stringify([a, statusView(fileMatch)]), /xác minh từ ngân hàng"|Đã xác minh ACB/);
  const bank = base({ balanceCheck: { ...base().balanceCheck!, verification: "BANK_CONNECTION" }, s5: { ...base().s5, source: "PROVIDER", verification: "BANK_CONNECTION", atTime: "2026-11-04T09:30:00.000Z" } });
  assert.equal(checkView(bank).text, "Khớp · đã xác minh từ ngân hàng"); assert.match(checkView(bank).detail, /lúc .*16:30|lúc 16:30/);
  assert.equal(statusView(bank)!.text, "Đã đối soát · số dư đã xác minh từ ngân hàng");
  const none = base({ status: "UNVERIFIED", balanceCheck: { ...base().balanceCheck!, state: "UNVERIFIED", verification: "NONE" }, s5: { amount: null, at: null, reason: "x", verification: "NONE" }, s7: { amount: null, reason: "x", balanceGaps: 0 } });
  assert.equal(checkView(none).text, "Chưa xác minh số dư ngân hàng");
  const broken = base({ s7: { amount: "0", reason: null, balanceGaps: 2 } });
  assert.equal(checkView(broken).tone, "bad", "a zero difference with a broken chain is not shown as green");
  assert.match(checkView(broken).detail, /không liền mạch ở 2 chỗ/);
  const s = src("MoneyOverview.tsx");
  assert.match(s, /Tính đến giao dịch cuối cùng đã nhập \(ngày \$\{dateLabel\(m\.s4\.asOf\)\}\) · nguồn/); assert.match(s, /Tiền riêng \(S6\) tính đến giao dịch cuối cùng đã nhập/); assert.match(s, /Chênh lệch \(S7\) so tại giao dịch cuối cùng có số dư/);
  assert.match(s, /\$\{sourceText\(m\)\} Gồm cả tiền riêng/);
});

test("UX: a refund reads 'Thu hồi tạm ứng' (never revenue); totals separate the whole account from company business; the bank screen opens on the last 30 days", () => {
  assert.equal(classLabels.ADVANCE_RETURN, "Thu hồi tạm ứng (nhân viên trả lại)");
  assert.match(actionFor({ classification: "ADVANCE_RETURN" } as any).text, /Thu hồi tạm ứng/);
  const o = src("MoneyOverview.tsx");
  assert.match(o, /Thu hồi tạm ứng \{money\(backTotal\.toString\(\)\)\} \(không phải doanh thu\)/);
  assert.match(o, /Doanh thu và khoản thu khác/); assert.doesNotMatch(o, /`Thu về \$\{/); assert.doesNotMatch(o, />Vào lại</);
  const b = src("BankReconciliation.tsx");
  assert.match(b, /Biến động toàn tài khoản \(mọi giao dịch theo bộ lọc, gồm cả khoản riêng và dòng chưa phân loại\)/);
  assert.match(b, /<strong>Nghiệp vụ công ty<\/strong>/);
  assert.doesNotMatch(b, /Tổng theo bộ lọc · mọi trang: Thu/);
  assert.match(b, /useState\(daysBefore\(today,29\)\),\[to,setTo\]=useState\(today\),\[state,setState\]=useState\('ALL'\)/);
  assert.match(b, /<strong>Đang xem:<\/strong>/); assert.match(b, /Xem 90 ngày gần nhất/);
});

test("Release safety: a new page on an old API never claims the company part was saved, and says the server is not updated", () => {
  const c = src("AccountCatalog.tsx");
  assert.match(c, /sent\.companyOpeningBalance != null && String\(saved\?\.companyOpeningBalance/);
  assert.match(c, /Máy chủ chưa cập nhật phiên bản mới nên CHƯA lưu phần tiền công ty/);
  assert.match(src("MoneyOverview.tsx"), /\{!m\.status && <p role="status"/);
});

console.log(`\n${passed} passed (Đợt 1 web)`);
