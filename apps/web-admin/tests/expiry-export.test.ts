/**
 * Bước 5 (DAC-TA-WEB-CAP-CAO.md): the "hết hạn" words of a paper, the "sắp hết hạn" filter (also opened from Hôm nay), where
 * the two new work-list groups lead, and the Sổ thu chi Excel totals (cancelled records listed but not counted).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expiryWord, libraryQuery, NO_FILTERS } from "../src/components/accounting/documentInboxLogic";
import { goFor, ACTION } from "../src/components/accounting/myWorkLogic";
import { ledgerTotals } from "../src/components/accounting/ledgerExport";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("expiry words: ended, ending within 30 days, later, none", () => {
  assert.deepEqual(expiryWord("2026-11-06", "2026-11-07"), { label: "Đã hết hạn 1 ngày", tone: "danger" });
  assert.deepEqual(expiryWord("2026-11-07", "2026-11-07"), { label: "Hết hạn hôm nay", tone: "warn" });
  assert.deepEqual(expiryWord("2026-11-27", "2026-11-07"), { label: "Còn 20 ngày hết hạn", tone: "warn" });
  assert.deepEqual(expiryWord("2026-12-31", "2026-11-07"), { label: "Còn hạn", tone: "mute" });
  assert.equal(expiryWord(null, "2026-11-07"), null);
  assert.equal(libraryQuery({ ...NO_FILTERS, expiring: true }), "?expiring=1");
});

test("Hôm nay: papers open the store on 'sắp hết hạn', contracts open the contracts page", () => {
  const g = (id: string) => ({ id, title: "", hint: "", owner: "", total: 2, items: [{ id: "x", title: "t", action: { label: "Xem", target: { type: "PAPER", id: "x" } } }] }) as any;
  assert.deepEqual(goFor(g("PAPER_EXPIRING")), { kind: "href", href: "/accounting/data?expiring=1" });
  assert.deepEqual(goFor(g("CONTRACT_ENDING")), { kind: "href", href: "/accounting/contracts" });
  assert.equal(ACTION.PAPER_EXPIRING, "Xem giấy tờ");
  const ui = readFileSync(join(__dirname, "../src/components/accounting/DocumentInbox.tsx"), "utf8");
  assert.ok(ui.includes('new URLSearchParams(window.location.search).get("expiring") === "1"'));
});

test("Sổ thu chi Excel totals: in and out, recorded and paid; cancelled and internal transfers left out", () => {
  const rows = [
    { kind: "RECEIVABLE", amount: "89556000", paid: "50000000", status: "APPROVED" },
    { kind: "EXPENSE", amount: "1250000", paid: "1250000", status: "APPROVED" },
    { kind: "EXPENSE", amount: "999", paid: "0", status: "CANCELLED" },
    { kind: "TRANSFER_OUT", amount: "7000000", paid: "7000000", status: "APPROVED" },
  ];
  assert.deepEqual(ledgerTotals(rows), { records: 3, inRecorded: 89556000, inPaid: 50000000, outRecorded: 1250000, outPaid: 1250000 });
  const page = readFileSync(join(__dirname, "../src/components/accounting/DataImport.tsx"), "utf8");
  assert.ok(page.includes("<LedgerExportCard />"));
  const card = readFileSync(join(__dirname, "../src/components/accounting/LedgerExportCard.tsx"), "utf8");
  assert.ok(card.includes("/api/v1/accounting/entries?month=${month}&module=overview&filter=ALL&page=${page}") && card.includes("if (!d.hasMore) break;"));
  assert.ok(!/method:\s*"(POST|PUT|PATCH|DELETE)"/.test(card), "the export never writes");
});

console.log(`\n${passed} passed (expiry + export)`);
