/**
 * Hộp chứng từ chờ gắn (Giai đoạn 4): the words and checks of the web page — four states kept apart (never "đã sao lưu
 * offline"), file types and sizes refused before sending, the upload summary, and the page contract (upload and link only
 * through the accounting API, honest Google wording).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileStates, kindLabel, precheck, sizeLabel, uploadSummary, ACCEPT } from "../src/components/accounting/documentInboxLogic";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("four states: received, stored, linked or waiting, and offline backup never claimed", () => {
  assert.deepEqual(fileStates({ links: [] }).map((s) => [s.label, s.done]), [["Đã nhận file", true], ["Đã lưu an toàn", true], ["Chờ gắn hồ sơ", false], ["Chưa sao lưu offline", false]]);
  assert.deepEqual(fileStates({ links: [{ entryId: "a", title: "A", amount: "1" }, { entryId: "b", title: "B", amount: "2" }] })[2], { label: "Đã gắn 2 hồ sơ", done: true });
  assert.ok(!fileStates({ links: [] }).some((s) => /đã sao lưu/i.test(s.label)));
});

test("types and sizes: the five kinds accepted, old Excel/Word told how to fix, empty and over 5 MB refused", () => {
  for (const name of ["a.jpg", "b.JPEG", "c.png", "d.pdf", "e.xlsx", "f.docx"]) assert.equal(precheck({ name, size: 1000 }), null, name);
  assert.match(precheck({ name: "cu.xls", size: 10 })!, /lưu lại dạng \.xlsx\/\.docx/);
  assert.match(precheck({ name: "ghi.txt", size: 10 })!, /chỉ nhận ảnh JPG\/PNG, PDF, Excel \(\.xlsx\), Word \(\.docx\)/);
  assert.match(precheck({ name: "x.pdf", size: 0 })!, /trống/);
  assert.match(precheck({ name: "x.pdf", size: 5 * 1024 * 1024 + 1 })!, /lớn hơn 5 MB/);
  assert.equal(ACCEPT, ".jpg,.jpeg,.png,.pdf,.xlsx,.docx");
});

test("labels: kind and size in plain words", () => {
  assert.equal(kindLabel("image/jpeg"), "Ảnh");
  assert.equal(kindLabel("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), "Excel");
  assert.equal(kindLabel("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "Word");
  assert.equal(sizeLabel(2048), "2 KB");
  assert.equal(sizeLabel(1572864), "1,5 MB");
});

test("upload summary: saved, already there (not stored twice), failed", () => {
  const s = uploadSummary([{ name: "a", ok: true }, { name: "b", ok: true, already: true }, { name: "c", ok: false, error: "x" }]);
  assert.equal(s.text, "Đã nhận và lưu 1 tệp · 1 tệp đã có sẵn (không lưu lần hai) · 1 tệp chưa lưu được");
  assert.equal(s.failed.length, 1);
});

test("page contract: upload, open and link only through the accounting API; the link reads the record's version first", () => {
  const ui = readFileSync(join(__dirname, "../src/components/accounting/DocumentInbox.tsx"), "utf8");
  assert.ok(ui.includes('call("/files", { method: "POST", body })'));
  assert.ok(/const view = await call\(`\/entries\/\$\{r\.id\}`\);\s*const out = await call\(`\/files\/\$\{file\.id\}\/link`/.test(ui), "version read just before linking");
  assert.ok(ui.includes("Google Drive, Google Docs: chưa kết nối"));
  assert.ok(!/đã lưu lên Google|đã sao lưu offline/i.test(ui));
  const page = readFileSync(join(__dirname, "../src/components/accounting/DataImport.tsx"), "utf8");
  assert.ok(page.includes("<DocumentInbox />"));
});

console.log(`\n${passed} passed (document inbox)`);
