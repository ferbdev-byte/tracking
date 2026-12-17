// B121: spending above the owner's limit typed in the entry form is sent as "Xin chi" (it was a dead end: the server refused
// "Ghi nhận" with NEEDS_OWNER_APPROVAL and the form had no Xin chi button). Pure rules plus source checks (no browser).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recordSteps, whatHappens, PAY_DEFAULTS } from "../src/components/accounting/recordPlan";
import { actionFor, type TaskGroup } from "../src/components/accounting/myWorkLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (f: string) => readFileSync(join(__dirname, "../src/components/accounting", f), "utf8");
const paid = { ...PAY_DEFAULTS(), paidNow: "yes" as const };

test("a Xin chi record is saved, its files attached, then sent to the owner: no 'Ghi nhận', no money line", () => {
  assert.deepEqual(recordSteps("EXPENSE", 2, paid, true).map((s) => s.id), ["create", "documents", "ask"]);
  assert.deepEqual(recordSteps("EXPENSE", 0, paid, true).map((s) => s.id), ["create", "ask"]);
  assert.deepEqual(recordSteps("EXPENSE", 0, paid).map((s) => s.id), ["create", "post", "pay"], "ordinary records unchanged");
});

test("the review list says the owner approves first and what to press afterwards", () => {
  const ask = whatHappens("EXPENSE", "6000000", 1, paid, true).join(" ");
  assert.match(ask, /Xin chi/);
  assert.match(ask, /chưa vào sổ/);
  assert.match(ask, /Ghi đã chi/);
  assert.doesNotMatch(ask, /không cần người khác duyệt/);
  assert.match(whatHappens("EXPENSE", "100000", 0, paid).join(" "), /không cần người khác duyệt/);
});

test("both entry forms know the limit and say 'Gửi Xin chi' on the button", () => {
  for (const f of ["QuickEntryForm.tsx", "EntryWizard.tsx"]) {
    const s = src(f);
    assert.match(s, /needsOwnerApproval\(draft\.kind, draft\.amount, spendLimit\)/, f);
    assert.match(s, /Gửi Xin chi/, f);
  }
  const w = src("AccountingWorkspace.tsx");
  assert.equal((w.match(/spendLimit=\{askLimit\}/g) || []).length, 2, "both forms get the limit");
  assert.match(w, /const askLimit = isAccountingOwner\(role\) \? null : spendLimit/, "the owner records their own spending directly");
});

test("recording sends SUBMIT for Xin chi, and falls back to it when the server answers NEEDS_OWNER_APPROVAL", () => {
  const w = src("AccountingWorkspace.tsx");
  const body = w.slice(w.indexOf("async function recordEntry"), w.indexOf("/** Money actually moves"));
  assert.match(body, /step === "ask"\) \{\s*await askOwner\(\)/);
  assert.match(body, /action: "SUBMIT"/);
  assert.match(body, /code !== "NEEDS_OWNER_APPROVAL"\) throw e;\s*await askOwner\(\)/);
  assert.match(body, /if \(asked\) \{ done\.push\(step\); break; \}/, "no payment line after Xin chi");
  assert.match(body, /d\.entry\.status !== "SUBMITTED"/, "a retry does not send Xin chi twice");
});

test("the to-do button says the verb of the records it opens", () => {
  const g = (kinds: string[]): TaskGroup => ({ id: "PAYMENT", title: "", hint: "", total: kinds.length, items: kinds.map((kind, i) => ({ id: String(i), kind, title: "x", action: { label: "", target: { type: "ENTRY", id: String(i) } } })) });
  assert.equal(actionFor(g(["EXPENSE"])), "Ghi đã chi");
  assert.equal(actionFor(g(["INCOME", "INCOME"])), "Ghi đã thu");
  assert.equal(actionFor(g(["ADVANCE"])), "Ghi đã đưa tiền");
  assert.equal(actionFor(g(["EXPENSE", "INCOME"])), "Ghi thu chi");
  assert.equal(actionFor({ ...g(["EXPENSE"]), id: "SETTLEMENT" }), "Quyết toán");
  assert.equal(actionFor({ ...g([]), id: "NEW_KIND" }), "Xem");
});

test("a typed partner name that is not chosen is explained, not silently dropped", () => {
  const s = src("DocumentInbox.tsx");
  assert.match(s, /Chữ vừa gõ không được lưu nếu chưa bấm chọn/);
  assert.match(s, /trong danh sách đối tác nên chưa chọn được/);
});

console.log(`\n${passed} passed`);
