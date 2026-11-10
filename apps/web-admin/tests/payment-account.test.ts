import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { accountChoice, accountBlocker, defaultAccountId, defaultPayMethod, withAccount, accountLabel, type CatalogAccount } from "../src/components/accounting/paymentAccount";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const acc = (over: Partial<CatalogAccount>): CatalogAccount => ({ id: "a1", name: "ACB kế toán", type: "BANK", bankName: "ACB", accountLast4: "5678", bookTreatment: "COMPANY", isActive: true, ...over });

test("only active BANK accounts declared as company books can be chosen", () => {
  const list = [acc({}), acc({ id: "f", name: "ACB người cấp", bookTreatment: "FUNDING_SOURCE" }), acc({ id: "u", name: "Chưa quyết", bookTreatment: "UNDECIDED" }), acc({ id: "o", name: "Ngoài sổ", bookTreatment: "OUTSIDE_BOOKS" }), acc({ id: "x", name: "Cũ", isActive: false }), acc({ id: "c", name: "Quỹ", type: "CASH" })];
  const c = accountChoice(list);
  assert.equal(c.state, "one"); assert.equal(c.state === "one" && c.account.id, "a1");
});
test("none / one / many / not loaded", () => {
  assert.equal(accountChoice(null).state, "loading");
  assert.equal(accountChoice([]).state, "none");
  assert.equal(accountChoice([acc({ bookTreatment: "FUNDING_SOURCE" })]).state, "none");
  const many = accountChoice([acc({ id: "b", name: "B" }), acc({ id: "a", name: "A" })]);
  assert.equal(many.state, "many"); assert.deepEqual(many.state === "many" && many.options.map((o) => o.id), ["a", "b"]);
});
test("preselect only when there is exactly one; never guess among several", () => {
  assert.equal(defaultAccountId(accountChoice([acc({})])), "a1");
  assert.equal(defaultAccountId(accountChoice([acc({ id: "a" }), acc({ id: "b" })])), "");
  assert.equal(defaultAccountId(accountChoice([])), "");
});
test("save is blocked for a bank payment without a valid account, never for cash", () => {
  assert.match(accountBlocker("BANK", "", accountChoice([]))!, /Chưa thiết lập tài khoản ngân hàng để nhập sao kê hoặc ghi nhận chuyển khoản/);
  assert.match(accountBlocker("BANK", "", accountChoice([acc({ id: "a" }), acc({ id: "b" })]))!, /Chọn tài khoản/);
  assert.match(accountBlocker("BANK", "zzz", accountChoice([acc({ id: "a" }), acc({ id: "b" })]))!, /Chọn tài khoản/, "an id that is not in the list does not count");
  assert.equal(accountBlocker("BANK", "b", accountChoice([acc({ id: "a" }), acc({ id: "b" })])), null);
  assert.equal(accountBlocker("BANK", "", accountChoice([acc({})])), null, "the single account is used");
  assert.match(accountBlocker("BANK", "", accountChoice(null))!, /Đang tải/);
  for (const c of [accountChoice([]), accountChoice(null), accountChoice([acc({ id: "a" }), acc({ id: "b" })])]) assert.equal(accountBlocker("CASH", "", c), null);
});
test("the request carries the account for a bank movement and none for cash", () => {
  const one = accountChoice([acc({})]);
  assert.equal((withAccount({ method: "BANK", amount: "1" }, one) as any).accountId, "a1");
  assert.equal((withAccount({ method: "CASH", amount: "1", accountId: "a1" }, one) as any).accountId, undefined);
  const many = accountChoice([acc({ id: "a" }), acc({ id: "b" })]);
  assert.equal((withAccount({ method: "BANK", accountId: "b" }, many) as any).accountId, "b");
  assert.equal(accountLabel(acc({})), "ACB kế toán · ACB · …5678");
});

test("the starting method of a later payment: like the record's last money line, else by the kind of record", () => {
  // a line already on the record wins: re-recording a reversed cash payment, or cash handed back on a cash advance
  assert.equal(defaultPayMethod("PAYABLE", [{ method: "CASH" }]), "CASH");
  assert.equal(defaultPayMethod("EXPENSE", [{ method: "BANK" }]), "BANK");
  assert.equal(defaultPayMethod("ADVANCE", [{ method: "CASH" }, { method: "BANK" }]), "CASH", "the newest line is first in the list");
  // nothing recorded yet: everyday chi / thu / ứng start on cash like the one-screen form; debts and salary on a transfer
  for (const kind of ["EXPENSE", "INCOME", "ADVANCE"]) assert.equal(defaultPayMethod(kind, []), "CASH", kind);
  for (const kind of ["PAYABLE", "RECEIVABLE", "PAYROLL"]) assert.equal(defaultPayMethod(kind, []), "BANK", kind);
  assert.equal(defaultPayMethod("EXPENSE", [{ method: "" }]), "CASH", "a line without a method says nothing");
});

const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
test("the later-payment form starts on that method (never a fixed 'chuyển khoản')", () => {
  assert.ok(ws.includes("method: defaultPayMethod(detail.entry.kind, detail.movements)"));
  assert.ok(!/startAction[\s\S]{0,600}method: "BANK",/.test(ws), "no hard-coded default in startAction");
});
test("the payment / refund form shows the account field and blocks saving until it is valid", () => {
  assert.ok(ws.includes('request("/accounts")'), "loads the catalogue when a payment or settlement starts");
  assert.ok(ws.includes("Chuyển từ tài khoản") && ws.includes("Nhận vào tài khoản"));
  assert.ok(ws.includes("Thiết lập › Tài khoản"), "explains how to set up when there is no account");
  assert.ok(ws.includes("!!accountProblem(action)"), "the confirm button is disabled while the account is missing");
  assert.ok(/accountProblem\(action\)\) return;/.test(ws), "the submit handler re-checks before sending");
  assert.ok(ws.includes('a.type === "settlement" && a.payload.kind === "CASH_RETURN"'), "only money that moves needs an account (not a settlement with receipts)");
});
console.log(`\n${passed} passed`);
