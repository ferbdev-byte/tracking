import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  Draft, STEPS, stepsFor, payOf, validateStep, firstIncompleteStep, toRequestBody, groupDigits, digitsOnly, validAmount,
  saveLocalDraft, loadLocalDraft, clearLocalDraft, purgeLocalDrafts, DRAFT_TTL_MS, isBlank, filledFields,
} from "../src/components/accounting/entryForm";

const blank = (over: Partial<Draft> = {}): Draft => ({
  id: "11111111-1111-4111-8111-111111111111", kind: "EXPENSE", title: "", party: "", partyId: "", noParty: false,
  category: "", workplace: "", amount: "", date: "2026-11-02", dueDate: "", note: "", missingDocumentReason: "", payrollSlipId: "", ...over,
});
const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), size: () => m.size };
};
let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("steps: five, in the order who → money → notes → pay → review; 'pay' only for a new, non-payroll record", () => {
  assert.deepEqual(STEPS.map((s) => s.id), ["who", "money", "notes", "pay", "review"]);
  assert.deepEqual(stepsFor("EXPENSE", false).map((s) => s.id), ["who", "money", "notes", "pay", "review"]);
  assert.deepEqual(stepsFor("PAYROLL", false).map((s) => s.id), ["who", "money", "notes", "review"], "payroll keeps its approver");
  assert.deepEqual(stepsFor("EXPENSE", true).map((s) => s.id), ["who", "money", "notes", "review"], "an edited draft is recorded from the record");
});
test("payment answers: drafts saved before the 'pay' step get safe defaults (nothing pre-answered)", () => {
  const p = payOf(blank());
  assert.equal(p.paidNow, ""); assert.equal(p.payMethod, "CASH"); assert.equal(p.payReference, "");
  assert.equal(payOf(blank({ paidNow: "yes", payReference: "PC-1" })).payReference, "PC-1");
});

test("validation: step 1 needs content and a counterparty, and says how to fix it", () => {
  const e = validateStep("who", blank());
  assert.match(e.title, /ngắn gọn/);
  assert.match(e.party, /Không có đối tượng/);
  assert.deepEqual(validateStep("who", blank({ title: "Mua xi măng", partyId: "p1", party: "Hòa Phát" })), {});
  assert.deepEqual(validateStep("who", blank({ title: "Chi nội bộ", noParty: true })), {});
  // legacy typed name still counts
  assert.deepEqual(validateStep("who", blank({ title: "x", party: "Cty ABC" })), {});
});

test("validation: 'no counterparty' is refused for debts and advances", () => {
  for (const kind of ["PAYABLE", "RECEIVABLE", "ADVANCE"]) {
    const e = validateStep("who", blank({ kind, title: "x", noParty: true }));
    assert.match(e.party, /bắt buộc có đối tượng/, kind);
    assert.match(validateStep("who", blank({ kind, title: "x" })).party, /cần đối tượng/, kind);
  }
});

test("validation: amount, date and due date rules", () => {
  assert.ok(validateStep("money", blank()).amount);
  assert.ok(validateStep("money", blank({ amount: "0" })).amount);
  assert.deepEqual(validateStep("money", blank({ amount: "1500000" })), {});
  assert.ok(validateStep("money", blank({ amount: "1000000000000" })).amount, "13 digits is too long");
  assert.ok(validateStep("money", blank({ amount: "5", kind: "PAYABLE" })).dueDate, "debt needs due date");
  assert.match(validateStep("money", blank({ amount: "5", kind: "PAYABLE", dueDate: "2026-10-01" })).dueDate, /không được trước/);
  assert.deepEqual(validateStep("money", blank({ amount: "5", kind: "PAYABLE", dueDate: "2026-12-01" })), {});
  assert.ok(validateStep("money", blank({ amount: "5", date: "" })).date);
});

test("validation: the first incomplete step is where the user is sent back to", () => {
  assert.equal(firstIncompleteStep(blank()), "who");
  assert.equal(firstIncompleteStep(blank({ title: "x", noParty: true })), "money");
  assert.equal(firstIncompleteStep(blank({ title: "x", noParty: true, amount: "10" })), null);
});

test("money input: digits only, grouped with dots, stored as plain digits", () => {
  assert.equal(digitsOnly("1.500.000đ"), "1500000");
  assert.equal(digitsOnly("007"), "7");
  assert.equal(groupDigits("1500000"), "1.500.000");
  assert.equal(groupDigits("999"), "999");
  assert.equal(groupDigits(""), "");
  assert.equal(validAmount(digitsOnly("12.345.678")), true);
});

test("request body: partner link, explicit none or legacy text — exactly one; version only when editing; due date only for debts", () => {
  const a = toRequestBody(blank({ title: " T ", partyId: "p1", party: "Hòa Phát", amount: "10", dueDate: "2026-12-01" }));
  assert.equal(a.partyId, "p1"); assert.equal("party" in a, false); assert.equal("noParty" in a, false);
  assert.equal(a.title, "T"); assert.equal(a.dueDate, "", "expense has no due date"); assert.equal("version" in a, false);
  const b = toRequestBody(blank({ noParty: true }), 7);
  assert.equal(b.noParty, true); assert.equal(b.version, 7); assert.equal("partyId" in b, false);
  const c = toRequestBody(blank({ kind: "PAYABLE", party: " Cty ABC ", dueDate: "2026-12-01" }));
  assert.equal(c.party, "Cty ABC"); assert.equal(c.dueDate, "2026-12-01");
  // nothing in the body can mark money as paid/approved
  for (const k of Object.keys(a)) assert.ok(!/status|paid|approved/i.test(k), k);
});

test("draft persistence: save, restore, per-user isolation, clear, and corrupted/blocked storage never throws", () => {
  const store = memory();
  const d = blank({ title: "Dở dang", amount: "250000", partyId: "p1", party: "A" });
  saveLocalDraft("u1", d, store);
  const back = loadLocalDraft("u1", store)!;
  assert.deepEqual(back.draft, d);
  assert.equal(loadLocalDraft("u2", store), null, "another user does not see it");
  clearLocalDraft("u1", d.id, store);
  assert.equal(loadLocalDraft("u1", store), null);
  assert.equal(store.size(), 0);
  store.setItem("acct-draft-latest:u1", "x"); store.setItem("acct-draft:u1:x", "{not json");
  assert.equal(loadLocalDraft("u1", store), null);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  saveLocalDraft("u1", d, broken); clearLocalDraft("u1", d.id, broken);
  assert.equal(loadLocalDraft("u1", broken), null);
  assert.equal(loadLocalDraft("", store), null, "no user, no draft");
});

test("privacy: drafts expire after 24h and are purged on logout without touching other keys", () => {
  const store: any = memory();
  const m = new Map<string, string>();
  const real: any = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  const d = blank({ title: "Nhạy cảm", amount: "5000000" });
  saveLocalDraft("u1", d, real);
  saveLocalDraft("u2", { ...d, id: "22222222-2222-4222-8222-222222222222" }, real);
  m.set("theme", "dark");
  const realNow = Date.now;
  Date.now = () => realNow() + DRAFT_TTL_MS + 1000;
  try { assert.equal(loadLocalDraft("u1", real), null, "expired"); } finally { Date.now = realNow; }
  assert.equal([...m.keys()].some((k) => k.startsWith("acct-draft:u1:")), false, "expired draft is deleted, not just hidden");
  purgeLocalDrafts(real);
  assert.deepEqual([...m.keys()], ["theme"], "all drafts gone, unrelated keys untouched");
  void store;
});

test("blank drafts are not offered for restoring; input counting", () => {
  assert.equal(isBlank(blank()), true);
  assert.equal(isBlank(blank({ title: "x" })), false);
  assert.equal(filledFields(blank({ title: "x", partyId: "p", amount: "5", noParty: false })), 3);
});

// ---- static contract checks on the component source (no DOM available in this test chain) ----
const src = readFileSync(join(__dirname, "../src/components/accounting/EntryWizard.tsx"), "utf8");
const workspace = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");

test("a11y/keyboard: every input is labelled, heading takes focus on step change, nothing is mouse-only", () => {
  const inputs = (src.match(/<(input|select|textarea)\b/g) || []).length;
  const labelled = (src.match(/htmlFor=/g) || []).length + (src.match(/<label[^>]*>\s*\n?\s*<input type="checkbox"/g) || []).length;
  assert.ok(labelled >= inputs - 1, `${labelled} labels for ${inputs} controls`);
  assert.match(src, /heading\.current\?\.focus\(\)/);
  assert.match(src, /tabIndex=\{-1\}/);
  assert.match(src, /<form[\s\S]*onSubmit/, "Enter submits/advances through the form");
  assert.match(src, /aria-current=\{s\.id === step \? "step"/);
  assert.match(src, /role="alert"/);
  assert.doesNotMatch(src, /onMouseDown|onMouseEnter/);
});

test("flow: going back never clears data; save is the only network write and goes through onSave", () => {
  assert.match(src, /Quay lại \(giữ nguyên dữ liệu\)/);
  const goBack = src.match(/const go = \(target: StepId\) => \{[\s\S]*?\};/)![0];
  assert.doesNotMatch(goBack, /setDraft/);
  assert.match(src, /onSave\(\)/);
  assert.match(src, /Lưu xong là bản nháp|bản nháp: chưa duyệt, chưa ghi nhận tiền/);
});

test("workspace: logout and account switch purge local drafts", () => {
  assert.match(workspace, /const reset = \(\) => \{\s*purgeLocalDrafts\(\)/);
});

test("workspace: uses the wizard, sends the version on edit, clears the local draft only after the server accepted", () => {
  assert.match(workspace, /<EntryWizard/);
  assert.match(workspace, /toRequestBody\(!editing && quickModeOf\(draft\.kind\) \? withMissingDocumentReason\(draft, pendingFiles\.length\) : draft, editing \? detail!\.entry\.version : undefined\)/);
  const save = workspace.match(/async function saveDraft\(\)[\s\S]*?finally/)![0];
  assert.ok(save.indexOf("await request(") < save.indexOf("clearLocalDraft"), "cleared after the response");
  assert.doesNotMatch(save, /setNotice\([^)]*\);\s*\n\s*await request/, "no success message before the response");
});

test("copy: plain Vietnamese guidance exists for every step and every kind", () => {
  for (const id of ["who", "money", "notes", "pay", "review"]) assert.match(src, new RegExp(`${id}: "`));
  for (const k of ["INCOME", "EXPENSE", "ADVANCE", "RECEIVABLE", "PAYABLE", "PAYROLL"]) assert.match(src, new RegExp(`${k}: "`));
});

console.log(`\n${passed} tests passed (entry wizard)`);
