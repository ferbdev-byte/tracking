import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Account, blankForm, formFrom, validateForm, toBody, missingSetup, holderLabels, treatmentLabels } from "../src/components/accounting/accountCatalogLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const acct = (over: Partial<Account> = {}): Account => ({
  id: "1", name: "ACB", type: "BANK", bankName: "ACB", accountLast4: "1234", statementKey: null, holderType: "UNSPECIFIED", holderNote: "",
  bookTreatment: "UNDECIDED", openingBalance: null, openingDate: null, isActive: true, version: 3, ...over,
});

test("a blank form assumes nothing: unspecified holder, undecided treatment, no opening balance", () => {
  const f = blankForm();
  assert.equal(f.holderType, "UNSPECIFIED");
  assert.equal(f.bookTreatment, "UNDECIDED");
  assert.equal(f.openingBalance, "");
  assert.equal(f.openingDate, "");
});

test("validation: name, 4 digits only, cash has no bank, balance and date travel together, negatives allowed", () => {
  assert.ok(validateForm(blankForm()).name);
  const ok = { ...blankForm(), name: "ACB doanh nghiệp" };
  assert.deepEqual(validateForm(ok), {});
  assert.match(validateForm({ ...ok, accountLast4: "12345678" }).accountLast4, /4 chữ số cuối/);
  assert.ok(validateForm({ ...ok, type: "CASH", bankName: "ACB" }).bankName);
  assert.ok(validateForm({ ...ok, openingBalance: "1000" }).openingDate);
  assert.ok(validateForm({ ...ok, openingDate: "2026-11-01" }).openingDate);
  assert.ok(validateForm({ ...ok, openingBalance: "1.5", openingDate: "2026-11-01" }).openingBalance);
  assert.deepEqual(validateForm({ ...ok, openingBalance: "-5000000", openingDate: "2026-11-01" }), {});
});

test("request body: empty opening balance is null (never 0), cash drops bank fields, treatment sent only for SUPER_ADMIN", () => {
  const f = { ...blankForm(), name: " Quỹ ", type: "CASH" as const, bankName: "ACB", accountLast4: "1234" };
  const accountant = toBody(f, { canDecideTreatment: false });
  assert.equal(accountant.openingBalance, null);
  assert.equal(accountant.openingDate, null);
  assert.equal(accountant.bankName, ""); assert.equal(accountant.accountLast4, "");
  assert.equal("bookTreatment" in accountant, false, "an accountant never overwrites the treatment");
  assert.equal(accountant.name, "Quỹ");
  const admin = toBody({ ...f, bookTreatment: "FUNDING_SOURCE" }, { canDecideTreatment: true, version: 4 });
  assert.equal(admin.bookTreatment, "FUNDING_SOURCE"); assert.equal(admin.version, 4);
});

test("bank + last 4 digits only asks: the confirmation flag is sent only after the person confirmed", () => {
  const f = { ...blankForm(), name: "ACB khác", bankName: "ACB", accountLast4: "1234" };
  assert.equal("confirmDistinct" in toBody(f, { canDecideTreatment: false }), false);
  assert.equal(toBody(f, { canDecideTreatment: false, confirmDistinct: true }).confirmDistinct, true);
  const src2 = readFileSync(join(__dirname, "../src/components/accounting/AccountCatalog.tsx"), "utf8");
  assert.match(src2, /ACCOUNT_POSSIBLE_DUPLICATE/);
  assert.match(src2, /chưa chắc là cùng một tài khoản/);
});

test("editing round-trips what the server returned without inventing values", () => {
  const f = formFrom(acct({ openingBalance: "25000000", openingDate: "2026-11-01", holderType: "PERSONAL", holderNote: "khai báo" }));
  assert.equal(f.openingBalance, "25000000"); assert.equal(f.holderType, "PERSONAL");
  assert.equal(formFrom(acct()).openingBalance, "");
});

test("setup checklist lists exactly what is missing and never claims anything is known", () => {
  assert.deepEqual(missingSetup(acct()), ["Chưa đặt số dư đầu ngày D", "Chưa khai báo chủ tài khoản", "Chưa quyết định cách tính vào sổ công ty", "Chưa có mã tài khoản trên sao kê"]);
  assert.deepEqual(missingSetup(acct({ openingBalance: "0", openingDate: "2026-11-01", holderType: "COMPANY", bookTreatment: "COMPANY", statementKey: "K" })), []);
  assert.deepEqual(missingSetup(acct({ type: "CASH", openingBalance: "0", openingDate: "2026-11-01", holderType: "COMPANY", bookTreatment: "COMPANY" })), []);
});

test("labels mark declared facts as declared; no label implies ownership is verified", () => {
  assert.match(holderLabels.COMPANY, /theo khai báo/); assert.match(holderLabels.PERSONAL, /theo khai báo/);
  assert.equal(holderLabels.UNSPECIFIED, "Chưa xác định"); assert.equal(treatmentLabels.UNDECIDED, "Chưa quyết định");
});

const src = readFileSync(join(__dirname, "../src/components/accounting/AccountCatalog.tsx"), "utf8");
test("screen: guidance separates accounts from purposes, nothing automatic is shown, every input is labelled, empty state tells what to do", () => {
  assert.match(src, /mục đích<\/strong> của giao dịch, không phải tài khoản/);
  assert.match(src, /không tự tạo tài khoản, không tự đặt số dư/);
  assert.doesNotMatch(src, /đồng bộ|kết nối ngân hàng|tự động kéo|ACB ONE/i);
  const controls = (src.match(/<(input|select|textarea)\b/g) || []).length;
  assert.ok((src.match(/htmlFor=/g) || []).length >= 1 && (src.match(/<Field id=/g) || []).length >= controls - 3, "controls sit inside labelled Fields");
  assert.match(src, /Chưa có tài khoản nào\./);
  assert.match(src, /Chỉ Kế toán và SUPER_ADMIN/);
});
test("screen: success notice appears only after the server answered; treatment select is disabled for non-admins", () => {
  const save = src.match(/async function save\([^)]*\)[\s\S]*?finally/)![0];
  assert.ok(save.indexOf("await request(") < save.indexOf("setNotice("));
  assert.match(src, /disabled=\{!canDecideTreatment\}/);
});
test("the holder is who the account is in the name of, never what a transaction is", () => {
  assert.match(src, /Mục này không làm giao dịch thành khoản riêng: giao dịch chỉ là khoản riêng khi SUPER_ADMIN phân loại như vậy\./);
  assert.doesNotMatch(src, /không dùng mục này để cấp hay chặn quyền/, "the old hint said the holder changed nothing; it hides unclassified lines from the accountant");
});

console.log(`\n${passed} tests passed (account catalogue)`);
