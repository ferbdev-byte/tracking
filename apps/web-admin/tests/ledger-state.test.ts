/**
 * Làm lại Kế toán, đợt 2: one state word per record in the lists, in the owner's words (Đã lưu hồ sơ · Đã ghi nhận ·
 * Đã ghi tiền · Đã đối soát ngân hàng) or the one thing that stops it. The record itself keeps every dimension.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { listState } from "../src/components/accounting/ledgerState";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const T = "2026-11-02";
const e = (over: Record<string, unknown> = {}) => ({
  status: "APPROVED", kind: "EXPENSE", paid: "100000", remaining: "0", advanceBalance: "0", pendingAdjustments: 0, dueDate: null,
  documents: 1, missingDocumentReason: "", bankMatched: 0, ...over,
}) as any;
const word = (over: Record<string, unknown> = {}) => listState(e(over), T).label;

test("before it is recorded: the record's own state", () => {
  assert.equal(word({ status: "DRAFT" }), "Đã lưu hồ sơ");
  assert.equal(word({ status: "SUBMITTED" }), "Chờ duyệt");
  assert.equal(word({ status: "REJECTED" }), "Bị trả lại");
  assert.equal(listState(e({ status: "REJECTED" }), T).tone, "bad");
  assert.equal(word({ status: "CANCELLED" }), "Đã hủy");
});

test("recorded but money not (fully) recorded: never claims the money moved", () => {
  assert.equal(word({ paid: "0", remaining: "100000" }), "Đã ghi nhận");
  assert.equal(word({ paid: "40000", remaining: "60000" }), "Đã ghi nhận · đã chi một phần");
  assert.equal(word({ kind: "INCOME", paid: "0", remaining: "5" }), "Đã ghi nhận");
  assert.equal(word({ kind: "PAYABLE", paid: "0", remaining: "5", dueDate: "2026-11-30" }), "Đã ghi nhận");
  assert.equal(word({ kind: "PAYABLE", paid: "0", remaining: "5", dueDate: "2026-10-30" }), "Quá hạn");
  assert.equal(listState(e({ kind: "RECEIVABLE", paid: "0", remaining: "5", dueDate: "2026-11-01T00:00:00.000Z" }), T).tone, "bad", "past due date, even with a time part");
});

test("money recorded: what is still missing comes first, then the furthest state reached", () => {
  assert.equal(word({ pendingAdjustments: 1 }), "Điều chỉnh chờ duyệt");
  assert.equal(word({ kind: "ADVANCE", advanceBalance: "2000000" }), "Đã ghi tiền · chưa quyết toán");
  assert.equal(word({ documents: 0, missingDocumentReason: "Chưa có chứng từ khi ghi; bổ sung sau." }), "Đã ghi tiền · thiếu chứng từ");
  assert.equal(word({ kind: "INCOME", documents: 0 }), "Đã ghi tiền", "income does not need a document");
  assert.equal(word({}), "Đã ghi tiền");
  assert.equal(listState(e({}), T).tone, "ok");
  assert.equal(word({ bankMatched: 1 }), "Đã đối soát ngân hàng");
});

test("the lists show one word; the record still shows every dimension", () => {
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes("<ListStateChip entry={row} />"));
  assert.ok(!ws.includes("<FourStatusBar entry={row} compact />"));
  assert.ok(ws.includes("<FourStatusBar entry={e} />"), "the record keeps one chip per dimension");
});

console.log(`\n${passed} passed`);
