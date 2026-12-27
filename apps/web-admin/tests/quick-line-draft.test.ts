/**
 * "Ghi nhanh" on Hôm nay: a typed line becomes the one-screen form's own Draft (same save steps, same checks), or one
 * question with one-tap answers. Covers every kind, the bank-account cases, debts' due date, advances' employee, salary
 * advances (their own screen), and that every ready Draft passes the form's own quickProblems.
 */
import assert from "node:assert/strict";
import { planQuickLine, lineContext, type QuickPlan } from "../src/components/accounting/quickLineDraft";
import { quickProblems, quickModeOf } from "../src/components/accounting/quickEntry";
import { PURPOSE_GROUPS } from "../src/components/accounting/types";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

const T = "2026-11-02";
const ctx = lineContext(
  [{ id: "p1", name: "Công ty Vật tư Minh Phát" }, { id: "p2", name: "Khách hàng Hòa Bình" }],
  [{ id: "u1", name: "Nguyễn Văn An" }, { id: "u2", name: "Trần Thị Bình" }],
);
const acb = { id: "a1", name: "ACB công ty", bankName: "ACB", accountLast4: "1234" } as any;
const vcb = { id: "a2", name: "VCB công ty", bankName: "VCB", accountLast4: "9876" } as any;
const none = { state: "none" } as const;
const one = { state: "one", account: acb } as any;
const many = { state: "many", options: [acb, vcb] } as any;
const plan = (text: string, bank: any = none, answers = {}) => planQuickLine(text, ctx, answers, bank, T);
const ready = (p: QuickPlan) => { assert.equal(p.state, "ready", JSON.stringify(p)); return (p as Extract<QuickPlan, { state: "ready" }>).draft; };
const asked = (p: QuickPlan) => { assert.equal(p.state, "ask", JSON.stringify(p)); return (p as Extract<QuickPlan, { state: "ask" }>).question; };
const formOk = (d: ReturnType<typeof ready>, bank: any) => assert.deepEqual(quickProblems(quickModeOf(d.kind)!, { id: "x", ...d }, bank), []);

test("a cash expense with nobody in particular is ready: noParty, paid now, cash, the group from its words", () => {
  const d = ready(plan("chi 350k mua dầu máy cắt sắt tiền mặt"));
  assert.deepEqual([d.kind, d.amount, d.party, d.partyId, d.noParty, d.paidNow, d.payMethod, d.payAccountId, d.category],
    ["EXPENSE", "350000", "", "", true, "yes", "CASH", "", PURPOSE_GROUPS[2]]);
  assert.equal(d.note, "Ghi nhanh: chi 350k mua dầu máy cắt sắt tiền mặt", "the typed line stays on the record");
  formOk(d, none);
});

test("a transfer uses the company's only bank account; with several, one tap picks it", () => {
  const d = ready(plan("thu 5tr Hòa Bình ck", one));
  assert.deepEqual([d.kind, d.partyId, d.noParty, d.payMethod, d.payAccountId, d.category], ["INCOME", "p2", false, "BANK", "a1", PURPOSE_GROUPS[0]]);
  formOk(d, one);
  const q = asked(plan("thu 5tr Hòa Bình ck", many));
  assert.equal(q.key, "account");
  assert.deepEqual(q.choices.map((c) => c.answer.accountId), ["a1", "a2"]);
  const picked = ready(plan("thu 5tr Hòa Bình ck", many, { accountId: "a2" }));
  assert.equal(picked.payAccountId, "a2");
  formOk(picked, many);
  assert.equal(asked(plan("thu 5tr Hòa Bình ck", many, { accountId: "someone-else" })).key, "account", "an account of another list is never used");
});

test("no company bank account: a transfer is never recorded; cash or 'not paid yet' instead", () => {
  const q = asked(plan("chi 1tr2 sửa xe ck"));
  assert.equal(q.key, "method");
  assert.deepEqual(q.choices.map((c) => c.label), ["Tiền mặt", "Chưa trả, ghi sau"]);
  const later = ready(plan("chi 1tr2 sửa xe ck", none, { paid: "later" }));
  assert.deepEqual([later.paidNow, later.payAccountId], ["no", ""]);
  assert.equal(asked(plan("chi 1tr2 sửa xe ck", { state: "loading" })).key, "wait");
});

test("debts: the partner and the due date are asked when missing; a debt is never paid by Ghi nhanh", () => {
  const q = asked(plan("nợ Minh Phát 5tr4 vật tư"));
  assert.equal(q.key, "due");
  assert.equal(q.choices.length, 4);
  assert.deepEqual(q.choices.map((c) => c.answer.dueDate), ["2026-11-09", "2026-11-17", "2026-12-02", "2026-11-30"]);
  const d = ready(plan("nợ Minh Phát 5tr4 vật tư", none, { dueDate: "2026-11-30" }));
  assert.deepEqual([d.kind, d.partyId, d.dueDate, d.paidNow, d.category], ["PAYABLE", "p1", "2026-11-30", "no", PURPOSE_GROUPS[1]]);
  formOk(d, none);
  const who = asked(plan("nợ 5tr vật tư hạn 30/11"));
  assert.equal(who.key, "party");
  assert.deepEqual(who.choices.map((c) => c.answer.party?.id), ["p1", "p2"]);
  assert.equal(ready(plan("Hòa Bình nợ 3tr hạn 20/11")).kind, "RECEIVABLE");
});

test("work advance: the employee comes from the staff list, as the form does", () => {
  const q = asked(plan("ứng 2tr đi công trình tm"));
  assert.equal(q.key, "person");
  const d = ready(plan("ứng 2tr đi công trình tm", none, { person: { id: "u1", name: "Nguyễn Văn An" } }));
  assert.deepEqual([d.kind, d.party, d.partyId, d.noParty, d.paidNow, d.payMethod, d.category], ["ADVANCE", "Nguyễn Văn An", "", false, "yes", "CASH", PURPOSE_GROUPS[2]]);
  formOk(d, none);
});

test("salary advances go to their own screen with the employee and amount", () => {
  const p = plan("ứng lương Bình 1tr");
  assert.equal(p.state, "salary-advance");
  assert.deepEqual(p.state === "salary-advance" && [p.person?.id, p.amount], ["u2", "1000000"]);
});

test("one question at a time: kind first, then how the money moved", () => {
  const q = asked(plan("350k mua dầu"));
  assert.equal(q.key, "kind");
  assert.equal(q.choices.length, 6);
  assert.equal(asked(plan("350k mua dầu", none, { kind: "EXPENSE" })).key, "method");
  const d = ready(plan("350k mua dầu", none, { kind: "EXPENSE", method: "CASH" }));
  assert.deepEqual([d.kind, d.amount, d.payMethod], ["EXPENSE", "350000", "CASH"]);
});

test("money doubts are fixed in the text, never with buttons", () => {
  const q = asked(plan("chi 350 mua giấy tm"));
  assert.equal(q.key, "text");
  assert.equal(q.choices.length, 0);
  assert.match(q.text, /350 đồng hay 350\.000 đồng/);
  assert.equal(asked(plan("chi mua giấy tm")).key, "text");
  assert.equal(asked(plan("trả nợ Minh Phát 5tr4")).key, "text", "settling a debt is not a new record");
});

test("the form's own rules still apply: money cannot have moved on a future day", () => {
  const q = asked(plan("chi 350k mua dầu tm 30/12/2099"));
  assert.equal(q.key, "text");
  assert.match(q.text, /không được sau hôm nay/);
  assert.equal(planQuickLine("   ", ctx, {}, none, T).state, "empty");
});

test("đợt 4: a partner is filled like last time (method, group); what the line or a tap says still wins", () => {
  const ctx2 = lineContext([{ id: "p3", name: "Nhà xe Thành Công", lastMethod: "BANK", lastCategory: "Sửa chữa xe" }], []);
  const usual = planQuickLine("chi 500k Thành Công", ctx2, {}, one, T);
  const d = ready(usual);
  assert.deepEqual([d.payMethod, d.payAccountId, d.category], ["BANK", "a1", "Sửa chữa xe"]);
  assert.deepEqual(usual.state === "ready" && usual.learned, ["chuyển khoản như lần trước với Nhà xe Thành Công", "nhóm “Sửa chữa xe” như lần trước"]);
  assert.equal(ready(planQuickLine("chi 500k Thành Công tiền mặt", ctx2, {}, one, T)).payMethod, "CASH", "the line wins");
  assert.equal(ready(planQuickLine("chi 500k Thành Công", ctx2, { method: "CASH" }, one, T)).payMethod, "CASH", "a tap wins");
  assert.equal(ready(planQuickLine("chi 1tr2 sửa xe Thành Công", ctx2, {}, one, T)).category, PURPOSE_GROUPS[2], "words in the line win over last time");
  assert.equal(asked(planQuickLine("chi 500k Thành Công", ctx2, {}, many, T)).key, "account", "a learned transfer still asks which account when there are several");
  const fresh = lineContext([{ id: "p9", name: "Cửa hàng Mới", lastMethod: null, lastCategory: null }], []);
  assert.equal(asked(planQuickLine("chi 500k Cửa hàng Mới", fresh, {}, one, T)).key, "method", "nothing learned yet: ask");
});

test("two partners share the name in the line: one question with both, never a silent pick (11/11/2026)", () => {
  const two = lineContext([{ id: "s1", name: "Cửa hàng xăng dầu Tân Hiệp" }, { id: "s2", name: "Vựa phế liệu Tân Hiệp" }], []);
  const which = asked(planQuickLine("thu 19tr2 Tân Hiệp tm", two, {}, none, T));
  assert.equal(which.key, "party");
  assert.deepEqual(which.choices.map((c) => c.label), ["Cửa hàng xăng dầu Tân Hiệp", "Vựa phế liệu Tân Hiệp"]);
  const d = ready(planQuickLine("thu 19tr2 Tân Hiệp tm", two, which.choices[1].answer, none, T));
  assert.deepEqual([d.partyId, d.party, d.noParty, d.amount, d.payMethod], ["s2", "Vựa phế liệu Tân Hiệp", false, "19200000", "CASH"]);
  formOk(d, none);
  // the line says which one: no question
  assert.equal(ready(planQuickLine("thu 19tr2 vựa Tân Hiệp tm", two, {}, none, T)).partyId, "s2");
  // a name that belongs to another, longer name is not a partner: recorded with nobody in particular, as typed
  const other = ready(plan("thu tiền xã Vĩnh Bình 45 triệu tm"));
  assert.deepEqual([other.partyId, other.noParty, other.title], ["", true, "Xã Vĩnh Bình"]);
});

test("page contract: the box only reads; the workspace saves with the form's own steps and fresh ids", () => {
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const { join } = require("node:path") as typeof import("node:path");
  const src = (f: string) => readFileSync(join(__dirname, "../src/components/accounting", f), "utf8");
  const box = src("QuickLineBox.tsx");
  assert.ok(!/method:\s*"(POST|PUT|PATCH|DELETE)"/.test(box), "Ghi nhanh never writes by itself");
  assert.ok(box.includes("onRecord(ready.draft)") && box.includes("sent === text"), "one press per typed line, handed to the workspace");
  const aw = src("AccountingWorkspace.tsx");
  assert.ok(aw.includes("async function recordEntry(input?: Draft)"));
  assert.ok(aw.includes("const files = input ? [] : pendingFiles;"));
  assert.ok(aw.includes("const done: RecordStepId[] = !input && progress?.done ? [...progress.done] : [];"), "a quick line never inherits an earlier form's finished steps");
  assert.ok(/const startQuick = [\s\S]*?id: crypto\.randomUUID\(\)[\s\S]*?paymentId\.current = crypto\.randomUUID\(\);[\s\S]*?if \(recordNow\) void recordEntry\(next\);/.test(aw), "new record id and payment id for every quick line");
  assert.ok(aw.includes("<QuickLineBox request={request} onRecord={(d) => startQuick(d, true)} onOpenForm={(d) => startQuick(d, false)}"), "Thu chi's box hands each line to the workspace");
  assert.ok(!src("MyWork.tsx").includes("QuickLineBox"), "B257: one Ghi nhanh box, on Thu chi (Cần xử lý is the queue)");
});

console.log(`\n${passed} passed`);
