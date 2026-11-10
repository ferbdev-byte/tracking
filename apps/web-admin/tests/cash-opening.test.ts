/**
 * Tiền mặt đầu kỳ (09/11/2026): the card says where "Tiền mặt theo sổ" comes from (the count at the start of day D plus the
 * cash recorded from D on, or "not declared yet"), only the SUPER_ADMIN gets the form, and the form never sends a negative or
 * future count. The server keeps the rule (tests/cash-opening-http.test.ts in the API).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cashSourceText, openingDoneText, openingProblems, OPENING_ACCOUNTANT_HINT } from "../src/components/accounting/cashOpening";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("where the figure comes from: the count at the start of day D, or every cash movement while nothing is declared", () => {
  assert.equal(
    cashSourceText({ since: "2026-11-07", opening: { amount: "5000000", date: "2026-11-07" }, beforeOpening: 2 }),
    "Gồm 5.000.000 đ tiền mặt đếm được đầu ngày 07/11/2026, cộng trừ các khoản tiền mặt ghi từ ngày đó. 2 khoản tiền mặt trước ngày đó đã nằm trong số đếm nên không tính lại.",
  );
  assert.equal(cashSourceText({ since: "2026-11-07", opening: { amount: "0", date: "2026-11-07" }, beforeOpening: 0 }),
    "Gồm 0 đ tiền mặt đếm được đầu ngày 07/11/2026, cộng trừ các khoản tiền mặt ghi từ ngày đó.");
  assert.equal(cashSourceText({ since: "2026-11-04", opening: null }), "Tiền mặt đã thu, đã rút về trừ tiền mặt đã chi, đã nộp, từ 04/11/2026. Chưa khai tiền mặt đầu kỳ.");
  assert.equal(cashSourceText({ since: null }), "Tiền mặt đã thu, đã rút về trừ tiền mặt đã chi, đã nộp. Chưa khai tiền mặt đầu kỳ.", "an older server answer still reads");
  assert.equal(openingDoneText("12500000", "2026-11-09"), "Đã khai 12.500.000 đ tiền mặt đếm được đầu ngày 09/11/2026.");
});

test("the form: a count of 0 or more in đồng, a day not after today", () => {
  const today = "2026-11-09";
  assert.deepEqual(openingProblems({ amount: "5000000", date: today }, today), []);
  assert.deepEqual(openingProblems({ amount: "0", date: "2026-11-01" }, today), [], "an empty cash box is 0");
  assert.deepEqual(openingProblems({ amount: "", date: today }, today), ["Nhập số tiền mặt đếm được (đồng)."]);
  assert.deepEqual(openingProblems({ amount: "-5", date: today }, today), ["Nhập số tiền mặt đếm được (đồng)."]);
  assert.deepEqual(openingProblems({ amount: "5000000", date: "2026-11-10" }, today), ["Ngày đếm không được sau hôm nay."]);
});

test("only the SUPER_ADMIN gets the form; the accountant is told to ask; the card posts to /cash/opening", () => {
  const card = readFileSync(join(__dirname, "../src/components/accounting/CashOnHand.tsx"), "utf8");
  const workspace = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.match(workspace, /<CashOnHand request=\{request\} owner=\{role === "SUPER_ADMIN"\} reloadKey=\{written\} \/>/);
  assert.match(card, /\{owner && !opening && \(/);
  assert.match(card, /\{owner && opening && \(/);
  assert.match(card, /\{!cash\.opening && !owner && <p className="acct-hint"[^>]*>\{OPENING_ACCOUNTANT_HINT\}<\/p>\}/);
  assert.match(card, /request\("\/cash\/opening", \{ method: "POST", body: JSON\.stringify\(\{ amount: opening\.amount, date: opening\.date \}\) \}\)/);
  assert.match(OPENING_ACCOUNTANT_HINT, /báo chủ \(SUPER_ADMIN\)/);
  assert.doesNotMatch(card + OPENING_ACCOUNTANT_HINT, /sếp|co-founder|đồng sáng lập/i);
});

console.log(`\n${passed} passed (opening cash)`);
