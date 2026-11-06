/**
 * Làm lại Kế toán, đợt 5 — nhắc việc kế toán on the web: a reminder in the bell opens Ngân hàng (statement lines waiting) or
 * Hôm nay (debts due, missing documents); the server's reminder text carries counts only, never an amount or a name.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const bell = readFileSync(join(__dirname, "../src/components/NotificationCenter.tsx"), "utf8");
const server = readFileSync(join(__dirname, "../../api-server/src/services/accounting/reminders.ts"), "utf8");

test("the bell opens the right Kế toán page for each reminder", () => {
  assert.ok(bell.includes("row.type === 'ACCOUNTING_REMINDER' ? (row.resourceId === 'BANK_WAITING' ? '/accounting/worklist' : '/accounting') : ''"));
});

test("the reminder texts are counts only (no amount, no partner, no line detail)", () => {
  const texts = server.slice(server.indexOf("export const REMINDER_TEXT"), server.indexOf("const TODAY"));
  assert.equal((texts.match(/\(n\) => \(\{ title:/g) || []).length, 3, "three kinds");
  assert.ok(!/amount|party|description|title: `/.test(texts.replace(/title: "[^"]*"/g, "")), "only the count is interpolated");
  assert.equal((texts.match(/\$\{n\}/g) || []).length, 3);
});

console.log(`\n${passed} passed`);
