/**
 * Làm lại Kế toán, đợt 5 — nhắc việc kế toán on the web: a reminder in the bell opens Hôm nay (debts due, missing documents);
 * there is no statement reminder (statements are the SUPER_ADMIN's since 06/11/2026). The server's reminder text carries counts only,
 * never an amount or a name.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const bell = readFileSync(join(__dirname, "../src/components/NotificationCenter.tsx"), "utf8");
const server = readFileSync(join(__dirname, "../../api-server/src/services/accounting/reminders.ts"), "utf8");

test("the bell opens Hôm nay for every accounting reminder, and Biến động ACB for the keeper's one; none leads to the statements", () => {
  // B242: bare /accounting opens Dòng tiền when ACCOUNTING_SCRAP is off, so Hôm nay is linked by its own slug
  assert.ok(bell.includes("row.type === 'ACCOUNTING_REMINDER' ? (row.resourceId === 'BANK_FEED' ? '/accounting/feed' : '/accounting?muc=hom-nay') : ''"));
  assert.ok(!bell.includes("BANK_WAITING"), "no statement reminder any more");
});

test("the reminder texts are counts only (no amount, no partner, no line detail); none is about statements", () => {
  const texts = server.slice(server.indexOf("export const REMINDER_TEXT"), server.indexOf("export async function keeperWaiting"));
  assert.equal((texts.match(/\(n\) => \(\{ title:/g) || []).length, 3, "three kinds: debts due, missing documents, papers/contracts ending (bước 5)");
  assert.equal((texts.match(/\(n: number\) => \(\{ title:/g) || []).length, 1, "and the keeper's Biến động ACB reminder (07/11/2026)");
  assert.ok(!/amount|party|description|title: `/.test(texts.replace(/title: "[^"]*"/g, "")), "only the count is interpolated");
  assert.equal((texts.match(/\$\{n\}/g) || []).length, 4);
  assert.ok(!/sao kê/i.test(texts), "no statement reminder");
});

console.log(`\n${passed} passed`);
