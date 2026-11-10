/**
 * Hộp chứng từ chờ gắn (Giai đoạn 4): the words and checks of the web page — four states kept apart (never "đã sao lưu
 * offline"), file types and sizes refused before sending, the upload summary, and the page contract (upload and link only
 * through the accounting API, honest Google wording).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileStates, kindLabel, precheck, sizeLabel, uploadSummary, ACCEPT, DOC_KINDS, docKindLabel, guessKind, libraryQuery, NO_FILTERS, opensInBrowser } from "../src/components/accounting/documentInboxLogic";
import { missingHeading, MISSING_LIMIT } from "../src/components/accounting/myWorkLogic";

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

test("kho tài liệu: the ten kinds match the server list, a record's own receipt has its own label", () => {
  const server = readFileSync(join(__dirname, "../../api-server/src/services/accounting/files.ts"), "utf8");
  const list = server.match(/export const KINDS = \[([^\]]+)\]/)![1].match(/"([A-Z_]+)"/g)!.map((s) => s.slice(1, -1));
  assert.deepEqual(DOC_KINDS.map((k) => k.id), list);
  assert.equal(docKindLabel("HAZARD_MANIFEST"), "Chứng từ chất thải nguy hại");
  assert.equal(docKindLabel(null), "Chứng từ của khoản thu chi");
});

test("kho tài liệu: a first guess from the file name, accents or not; unknown names are 'Khác'", () => {
  const cases: [string, string][] = [
    ["Hợp đồng thu gom xã Bình Sơn.pdf", "CONTRACT"], ["HD_12_2026.pdf", "CONTRACT"], ["phu-luc-01.docx", "CONTRACT"],
    ["Biên bản nghiệm thu đợt 1.pdf", "ACCEPTANCE"], ["xac nhan khoi luong T10.xlsx", "ACCEPTANCE"],
    ["Chứng từ chất thải nguy hại 0012.pdf", "HAZARD_MANIFEST"], ["CTNH-lien3.jpg", "HAZARD_MANIFEST"],
    ["Phiếu cân 2 tấn.jpg", "WEIGH_TICKET"], ["bien ban giao nhan xa.pdf", "HANDOVER"], ["Bảo lãnh thực hiện HĐ.pdf", "GUARANTEE"],
    ["Giấy phép môi trường.pdf", "PERMIT"], ["Mã QLCTNH.pdf", "PERMIT"], ["Hóa đơn GTGT 0001.pdf", "INVOICE"],
    ["Sao kê ACB tháng 10.xlsx", "BANK_RECEIPT"], ["biên lai chuyển khoản.png", "BANK_RECEIPT"], ["IMG_2031.jpg", "OTHER"],
  ];
  for (const [name, kind] of cases) assert.equal(guessKind(name), kind, name);
});

test("kho tài liệu: the list query carries only the filters that are set", () => {
  assert.equal(libraryQuery(NO_FILTERS), "");
  assert.equal(libraryQuery({ ...NO_FILTERS, q: "  " }), "");
  const q = new URLSearchParams(libraryQuery({ status: "waiting", kind: "CONTRACT", partyId: "p1", month: "2026-11", q: "hợp đồng" }, 2).slice(1));
  assert.deepEqual(Object.fromEntries(q), { status: "waiting", kind: "CONTRACT", partyId: "p1", month: "2026-11", q: "hợp đồng", page: "2" });
  assert.equal(opensInBrowser("application/pdf"), true);
  assert.equal(opensInBrowser("image/png"), true);
  assert.equal(opensInBrowser("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), false);
});

test("kho tài liệu page contract: list from /library, description saved with PATCH /files/:id, upload sends the kind (guessed when not chosen)", () => {
  const ui = readFileSync(join(__dirname, "../src/components/accounting/DocumentInbox.tsx"), "utf8");
  assert.ok(ui.includes("call(`/library${libraryQuery(f, p)}`)"));
  assert.ok(ui.includes('call(`/files/${item.id}`, { method: "PATCH"'));
  assert.ok(ui.includes('body.append("kind", upKind || guessKind(f.name))'));
  // only stored files can be described or attached; a record's own receipt opens from /documents/:id
  assert.ok(ui.includes('f.origin === "FILE" ? "files" : "documents"'));
  assert.ok(ui.includes('{f.origin === "FILE" && <>'));
});

test("tải bộ hồ sơ (bước 3): the bundle uses the same filters as the list, a whole year, and the contract's papers", () => {
  const ui = readFileSync(join(__dirname, "../src/components/accounting/DocumentInbox.tsx"), "utf8");
  assert.ok(ui.includes("authFetch(`${API}/api/v1/accounting/library/bundle${query}`)"));
  assert.ok(ui.includes("void takeBundle(libraryQuery(filters))"), "the bundle is exactly what the list shows");
  assert.ok(ui.includes("void takeBundle(`?year=${bundleYear}`)"));
  assert.ok(ui.includes("Mỗi lần tải đều được ghi lại."));
  const contracts = readFileSync(join(__dirname, "../src/components/accounting/Contracts.tsx"), "utf8");
  assert.ok(contracts.includes("downloadBundle(`?contractId=${c.id}`)"));
});

test("khoản chi còn thiếu chứng từ (11/11/2026): the card on Hôm nay opens a page that lists them, each one opens on its Chứng từ tab", () => {
  assert.equal(missingHeading(7), "7 khoản chi còn thiếu chứng từ");
  assert.equal(missingHeading(1), "1 khoản chi còn thiếu chứng từ");
  assert.equal(missingHeading(MISSING_LIMIT), "50 khoản chi gần nhất còn thiếu chứng từ", "the server answers at most 50: never called the whole list");
  const page = readFileSync(join(__dirname, "../src/components/accounting/DataImport.tsx"), "utf8");
  assert.ok(page.indexOf("<MissingDocuments />") > 0 && page.indexOf("<MissingDocuments />") < page.indexOf("<DocumentInbox />"), "the list comes first on Giấy tờ, where the card says to go");
  const list = readFileSync(join(__dirname, "../src/components/accounting/MissingDocuments.tsx"), "utf8");
  assert.ok(list.includes("authFetch(`${API}/api/v1/accounting/documents/missing`)"), "the same read as the card's count: one number, one list");
  assert.ok(list.includes('requestAccountingEntry(row.id, "DOCUMENTS")') && list.includes('router.push("/accounting")'), "opens the record where the file is attached");
  assert.ok(list.includes("if (!rows || rows.length === 0) return null;"), "nothing missing (or not loaded): no empty box");
  assert.ok(!/method:\s*"(POST|PUT|PATCH|DELETE)"/.test(list), "read only");
  const shell = readFileSync(join(__dirname, "../src/components/accounting/AccountingShell.tsx"), "utf8");
  assert.ok(shell.includes("export function requestAccountingEntry(id: string, tab?: string)"));
  const ws = readFileSync(join(__dirname, "../src/components/accounting/AccountingWorkspace.tsx"), "utf8");
  assert.ok(ws.includes("if (asked) void openDetail(asked.id, asked.tab);"));
  const logic = readFileSync(join(__dirname, "../src/components/accounting/myWorkLogic.ts"), "utf8");
  assert.ok(logic.includes('title: "Khoản thiếu hóa đơn", count: n, more: n >= MISSING_LIMIT, tab: "papers", go: { kind: "href", href: "/accounting/data" }'), "the card still leads to Giấy tờ");
});

console.log(`\n${passed} passed (document inbox)`);
