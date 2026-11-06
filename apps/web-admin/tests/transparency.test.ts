/**
 * Minh bạch thu chi (DAC-TA-WEB-CAP-CAO.md, bước 4): the words of the three checks, the counts, the request, and the page
 * contract — SUPER_ADMIN only, every count filters the list, every record opens its details.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BANK, DOCUMENT, ISSUE_LABELS, invoiceWord, share, transparencyQuery } from "../src/components/accounting/transparencyLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("the words of the three checks", () => {
  assert.equal(DOCUMENT.ATTACHED.label, "Có chứng từ");
  assert.equal(DOCUMENT.REASON.label, "Thiếu, đã ghi lý do");
  assert.equal(BANK.MATCHED.label, "Đã khớp sao kê");
  assert.equal(BANK.UNMATCHED.label, "Chuyển khoản chưa khớp sao kê");
  assert.equal(BANK.CASH.label, "Tiền mặt");
  assert.deepEqual(invoiceWord(true), { label: "Có hóa đơn", tone: "ok" });
  assert.deepEqual(Object.keys(ISSUE_LABELS), ["NO_DOCUMENT", "NO_INVOICE", "BANK_UNMATCHED", "NOT_PAID"]);
  // the same four issues as the server
  const server = readFileSync(join(__dirname, "../../api-server/src/services/accounting/transparency.ts"), "utf8");
  assert.ok(server.includes('export const ISSUES = ["NO_DOCUMENT", "NO_INVOICE", "BANK_UNMATCHED", "NOT_PAID"] as const;'));
});

test("counts and the request", () => {
  assert.equal(share(2, 4), "2 / 4 (50%)");
  assert.equal(share(0, 0), "—");
  assert.equal(transparencyQuery({ month: "2026-11", contractId: "", issue: "" }), "?month=2026-11");
  assert.equal(transparencyQuery({ month: "2026-11", contractId: "c1", issue: "BANK_UNMATCHED" }), "?month=2026-11&contractId=c1&issue=BANK_UNMATCHED");
});

test("page contract: SUPER_ADMIN only, in Báo cáo; counts filter, records open their details", () => {
  const page = readFileSync(join(__dirname, "../src/app/accounting/transparency/page.tsx"), "utf8");
  assert.ok(page.includes('<AccountingShell section="transparency" ownerOnly guide={false}>'));
  // Kế toán, giao diện mới (07/11/2026): the menu lives in accountingTabs.ts; the page sits in "Tiền công ty" with the other owner reports
  const shell = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
  assert.ok(shell.includes('{ id: "transparency", label: "Minh bạch thu chi", href: "/accounting/transparency", ownerOnly: true }') && shell.includes('transparency: "money"'));
  const ui = readFileSync(join(__dirname, "../src/components/accounting/Transparency.tsx"), "utf8");
  assert.ok(ui.includes("call(`/transparency${transparencyQuery({ month, contractId, issue })}`)"));
  assert.ok(ui.includes('onClick={() => pick("BANK_UNMATCHED")}'), "a count shows the records it counts");
  assert.ok(ui.includes("requestAccountingEntry(r.id)"), "a record opens its details");
  assert.ok(!/method:\s*"(POST|PUT|PATCH|DELETE)"/.test(ui), "the page never writes");
});

console.log(`\n${passed} passed (transparency)`);
