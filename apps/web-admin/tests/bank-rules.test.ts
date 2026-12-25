/**
 * Làm lại Kế toán, đợt 5 — quy tắc cho dòng sao kê lặp lại, on the web: a rule never says PERSONAL, the words are compared
 * the way the server compares them, the suggestion drops numbers, the line says which rule labelled it and its one undo
 * press sends UNCLASSIFIED; the import message counts what the rules labelled.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canRule, fold, ruleFits, suggestPattern, ruleProblem, ruleCaption, RULE_LABELS } from "../src/components/accounting/bankRuleLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const src = (f: string) => readFileSync(join(__dirname, "../src/components/accounting", f), "utf8");
const server = readFileSync(join(__dirname, "../../api-server/src/services/accounting/bankRules.ts"), "utf8");

test("a rule may give every company label, never PERSONAL or UNCLASSIFIED — the same list as the server", () => {
  assert.equal(canRule("PERSONAL"), false);
  assert.equal(canRule("UNCLASSIFIED"), false);
  for (const k of ["FUNDING", "REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER", "ADVANCE_RETURN"]) assert.ok(canRule(k), k);
  assert.ok(server.includes(`export const RULE_LABELS = ${JSON.stringify(RULE_LABELS).replace(/,/g, ", ")};`), "server and web lists are the same");
});

test("words are compared accent-free and whole, like the server", () => {
  assert.equal(fold("Phí SMS Banking tháng 09/2026"), "phi sms banking thang 09 2026");
  assert.equal(fold("Đóng BHXH"), "dong bhxh");
  assert.ok(ruleFits("phi sms", "PHI SMS BANKING T10"));
  assert.ok(ruleFits("Phí SMS", "phi sms banking"));
  assert.ok(!ruleFits("an", "THANH TOAN"), "never inside a word");
  assert.ok(!ruleFits("", "anything"));
  // line endings depend on the checkout (CRLF on Windows), the folding code must not
  const folding = (s: string) => (s.replace(/\r/g, "").match(/normalize\("NFD"\)[^\n]*/) || [""])[0];
  assert.ok(folding(server).length > 40);
  assert.equal(folding(src("bankRuleLogic.ts")), folding(server), "same folding on the server");
});

test("the suggested words skip numbers (dates and ids change every time) and fit the line", () => {
  assert.equal(suggestPattern("PHI SMS BANKING THANG 10/2026"), "phi sms banking");
  assert.equal(suggestPattern("LE THANH DUY chuyen tien"), "le thanh duy");
  assert.equal(suggestPattern("FT26300123 IBFT TRA TIEN HANG"), "ibft tra tien");
  assert.equal(ruleProblem(suggestPattern("PHI SMS BANKING THANG 10/2026"), "PHI SMS BANKING THANG 10/2026"), "");
  assert.match(ruleProblem("ck", "ck 500k"), /ít nhất 4 ký tự/);
  assert.match(ruleProblem("tien dien", "PHI SMS"), /không có cụm chữ/);
});

test("an account in a person's name: the suggestion skips the account's own name, and words made only of it are refused", () => {
  assert.equal(suggestPattern("LE THANH DUY CHUYEN TIEN CHO KE TOAN", "ACB Lê Thanh Duy"), "chuyen tien cho");
  assert.equal(suggestPattern("PHI SMS BANKING ACB THANG 10", "ACB kế toán"), "phi sms banking");
  // B121: "toan" belongs to the account's name; skipping it must not glue words across the gap ("thanh tien dien" never fits)
  const line = "THANH TOAN TIEN DIEN THANG 12 VP";
  assert.equal(suggestPattern(line, "ACB kế toán Lê Kế Toán"), "tien dien thang");
  assert.ok(ruleFits(suggestPattern(line, "ACB kế toán Lê Kế Toán"), line));
  assert.equal(ruleProblem(suggestPattern(line, "ACB kế toán Lê Kế Toán"), line, "ACB kế toán Lê Kế Toán"), "");
  assert.equal(suggestPattern("CK 0900 ABCD 12", "ACB"), "abcd", "a lone word of 4 letters or more when no two words stand together");
  assert.match(ruleProblem("le thanh duy", "LE THANH DUY CHUYEN TIEN", "ACB Lê Thanh Duy"), /chỉ là tên tài khoản/);
  assert.match(ruleProblem("acb ke toan", "CK ACB KE TOAN 0900", "ACB kế toán"), /chỉ là tên tài khoản/);
  assert.equal(ruleProblem("chuyen tien cho", "LE THANH DUY CHUYEN TIEN CHO KE TOAN", "ACB Lê Thanh Duy"), "");
  assert.equal(ruleProblem("le thanh duy", "LE THANH DUY chuyen tien", "ACB doanh nghiệp"), "", "a sender's name on another account is that line's content");
  const w = src("BankWorklist.tsx");
  assert.ok(w.includes("suggestPattern(l.description, l.accountName)"));
  const calls = w.match(/ruleProblem\([^)]*\)/g) || [];
  assert.equal(calls.length, 3, "the warning, its text and the save button");
  assert.ok(calls.every((c) => c === "ruleProblem(asRule[l.id].pattern, l.description, l.accountName)"), calls.join(" | "));
  assert.ok(server.includes('{ code: "RULE_ACCOUNT_NAME_ONLY" }'), "the server refuses it too (and also checks the holder note and the account number)");
});

test("Ngân hàng › Cần xử lý: save-as-rule only for company labels, the line says which rule labelled it, undo is one press", () => {
  const w = src("BankWorklist.tsx");
  assert.ok(w.includes("{scrap && pick[l.id] && canRule(pick[l.id]) && l.accountId && ("), "the tick only shows for a label a rule may give (B242: and only while the scrap trade is on)");
  assert.ok(/call\("\/bank\/rules", \{ id: asRule\[l\.id\]\.id, accountId: l\.accountId, direction: l\.direction, pattern: asRule\[l\.id\]\.pattern, classification: pick\[l\.id\], fromLineId: l\.id \}\)/.test(w), "one request with the id made once");
  assert.ok(w.includes(`const undoRule = (l: Line) => void run(async () => { await call("/bank/classify", { ids: [l.id], classification: "UNCLASSIFIED" });`), "undo = back to unclassified");
  assert.ok(w.includes("{l.ruleId && <p className=\"acct-caption mt-1\">{ruleCaption(l.rulePattern)}</p>}"));
  assert.ok(w.includes("<RuleUndo l={l} busy={busy} onUndo={undoRule} />"), "funding and transfer lines too");
  assert.ok(w.includes("call(`/bank/rules/${r.id}/disable`, {})"), "a rule can be turned off");
  assert.equal(ruleCaption("phi sms"), "Tự phân loại theo quy tắc “phi sms”.");
  assert.ok(!/confirmPersonal[^\n]*\/bank\/rules|\/bank\/rules[^\n]*PERSONAL/.test(w), "never a personal rule");
});

test("import says how many lines the rules labelled; the full table marks them", () => {
  assert.ok(src("StatementImportPanel.tsx").includes("auto += Number(r.autoClassified || 0);"));
  assert.ok(src("StatementImportPanel.tsx").includes("Tự phân loại ${auto} dòng theo quy tắc"));
  // B121: the keeper imports here but labels the lines at Biến động ACB; the message says where to go next
  assert.ok(src("StatementImportPanel.tsx").includes('only.current ? " Dòng nào chưa rõ là tiền gì thì chọn loại ở mục Biến động ACB."'));
  assert.ok(src("BankReconciliation.tsx").includes("{!r.movementId&&r.classifiedByRuleId&&<span className=\"acct-caption\"> Tự phân loại theo quy tắc</span>}"));
});

console.log(`\n${passed} passed`);
