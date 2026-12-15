// B116 GĐ1 duyệt chi on the web: which buttons a large spending record gets, the next-step text, the Thiết lập form, and the
// owner's red list. Pure rules plus a few source checks (no browser). Same rule as the server: EXPENSE/PAYABLE/ADVANCE above the limit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { needsOwnerApproval, spendStep, limitLabel, limitProblem, limitBody } from "../src/components/accounting/spendApproval";
import { nextStep } from "../src/components/accounting/nextStep";
import { goFor, ACTION, INFO_ONLY, detailFor } from "../src/components/accounting/myWorkLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const L = "5000000";
const rec = (over: any = {}) => ({ kind: "EXPENSE", amount: "6000000", status: "DRAFT", createdBy: "ke-toan", ...over });

test("only spending kinds strictly above the limit need the owner; unknown limit changes nothing", () => {
  assert.equal(needsOwnerApproval("EXPENSE", "5000001", L), true);
  assert.equal(needsOwnerApproval("EXPENSE", "5000000", L), false, "at the limit: recorded directly");
  assert.equal(needsOwnerApproval("PAYABLE", "9000000", L), true);
  assert.equal(needsOwnerApproval("ADVANCE", "9000000", L), true);
  for (const k of ["INCOME", "RECEIVABLE", "PAYROLL", "TRANSFER_OUT", "TRANSFER_IN"]) assert.equal(needsOwnerApproval(k, "90000000", L), false, k);
  assert.equal(needsOwnerApproval("EXPENSE", "90000000", null), false);
});

test("the author asks, the owner decides, everyone else waits", () => {
  assert.equal(spendStep(rec(), "ke-toan", false, L), "ASK");
  assert.equal(spendStep(rec({ status: "REJECTED" }), "ke-toan", false, L), "ASK", "refused: fix and ask again");
  assert.equal(spendStep(rec(), "chu", true, L), null, "the owner's own record is recorded directly");
  assert.equal(spendStep(rec({ createdBy: "chu" }), "chu", true, L), null);
  assert.equal(spendStep(rec({ status: "SUBMITTED" }), "ke-toan", false, L), "WAIT_OWNER");
  assert.equal(spendStep(rec({ status: "SUBMITTED" }), "ke-toan-2", false, L), "WAIT_OWNER", "another accountant cannot decide it");
  assert.equal(spendStep(rec({ status: "SUBMITTED" }), "chu", true, L), "OWNER_DECIDES");
  assert.equal(spendStep(rec({ status: "APPROVED" }), "ke-toan", false, L), null);
  assert.equal(spendStep(rec({ amount: "100000" }), "ke-toan", false, L), null);
});

test("next step names the buttons that are on the screen", () => {
  const base: any = { kind: "EXPENSE", createdBy: "ke-toan", actor: "ke-toan", documents: 1, missingDocumentReason: "", amount: "6000000", paid: "0", advanceBalance: "0", pendingAdjustments: 0, version: 1, reconciledVersion: null };
  assert.match(nextStep({ ...base, status: "DRAFT", spend: "ASK" }).text, /Xin chi/);
  assert.match(nextStep({ ...base, status: "DRAFT", spend: "ASK", documents: 0 }).text, /chứng từ.*Xin chi/);
  assert.equal(nextStep({ ...base, status: "SUBMITTED", spend: "WAIT_OWNER" }).who, "OTHER");
  const owner = nextStep({ ...base, actor: "chu", status: "SUBMITTED", spend: "OWNER_DECIDES" });
  assert.equal(owner.who, "YOU"); assert.match(owner.text, /Duyệt chi/); assert.match(owner.text, /Từ chối/);
  assert.match(nextStep({ ...base, status: "DRAFT" }).text, /Ghi nhận/, "ordinary records unchanged");
});

test("Thiết lập form: dots and spaces are fine, zero and text are not", () => {
  assert.equal(limitProblem("5.000.000"), null);
  assert.deepEqual(limitBody("5.000.000 đ"), { amount: "5000000" });
  assert.ok(limitProblem("0")); assert.ok(limitProblem("")); assert.ok(limitProblem("năm triệu"));
  assert.ok(limitProblem("9".repeat(13)));
  assert.equal(limitLabel("5000000"), "5.000.000 đ");
});

test("Hôm nay: red large lines go to the statement page, each can be approved; the accountant's waiting request is information", () => {
  const big = { id: "BIG_SPEND", title: "Chi lớn chưa được duyệt", hint: "", total: 2, items: [
    { id: "b1", title: "CK", amount: "6000000", direction: "OUT", overdue: true, action: { label: "Xem", target: { type: "BANK", id: "b1" } } },
    { id: "b2", title: "CK", amount: "7000000", direction: "OUT", overdue: true, action: { label: "Xem", target: { type: "BANK", id: "b2" } } },
  ] };
  assert.deepEqual(goFor(big), { kind: "href", href: "/accounting/bank#chi-lon" });
  assert.equal(ACTION.BIG_SPEND, "Xem sao kê");
  assert.match(detailFor(big), /2 dòng · −6\.000\.000/);
  assert.ok(INFO_ONLY.includes("SPEND_ASKED"));
});

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
test("the screens carry the buttons and the settings card, never the word for the boss", () => {
  const ws = read("src/components/accounting/AccountingWorkspace.tsx");
  assert.match(ws, /label: "Xin chi", onClick: act\.ask/);
  assert.match(ws, /label: "Duyệt chi", onClick: act\.approveSpend/);
  assert.match(ws, />\s*Từ chối\s*</);
  assert.match(ws, /spend !== "ASK" &&/, "no Ghi nhận button on a record that must be asked for");
  const card = read("src/components/accounting/SpendLimitCard.tsx");
  assert.match(card, /Màn này để/); assert.match(card, /Lưu mức/); assert.match(card, /minHeight: 44/);
  assert.match(read("src/app/accounting/accounts/page.tsx"), /<SpendLimitCard\/>/);
  // the approval of a red line happens on the statement page; "Hôm nay" only points there
  const panel = read("src/components/accounting/BigSpendPanel.tsx");
  assert.match(panel, /Duyệt khoản này/); assert.match(panel, /spend-ok/); assert.match(panel, /id="chi-lon"/); assert.match(panel, /Màn này để/);
  assert.match(panel, /if \(!owner \|\|/, "nothing for anyone but the owner");
  assert.match(read("src/app/accounting/bank/page.tsx"), /<BigSpendPanel\/><BankReconciliation\/>/);
  const my = read("src/components/accounting/MyWork.tsx");
  assert.doesNotMatch(my, /spend-ok/);
  for (const f of [card, panel, my, read("src/components/accounting/spendApproval.ts"), read("src/components/accounting/nextStep.ts")]) assert.doesNotMatch(f, /sếp/i);
});

console.log(`${passed} checks passed (spend approval web)`);
