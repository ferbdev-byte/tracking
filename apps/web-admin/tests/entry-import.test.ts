/**
 * "Chứng từ & dữ liệu" › nhập thu chi / công nợ từ Excel (Giai đoạn 2): how the page reads a sheet before anything is sent —
 * column detection from real-looking headers, Vietnamese words for kind / paid / method, money and date formats, blank and
 * total lines, rows it cannot read (sent with their reason so the server logs them, never imports them), the error sheet,
 * the sample file, and the page/menu contracts (no write on upload, honest Google Sheets wording).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  detectEntryHeader, parseEntryRows, toServerRows, kindOf, paidOf, methodOf, dayOf, errorSheet, cellText, TEMPLATE, DEFAULTS,
} from "../src/components/accounting/entryImport";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("headers as accountants write them are recognised (accents, case, '?' and slashes ignored)", () => {
  const grid = [
    ["SỔ THU CHI THÁNG 10/2026"],
    [],
    ["STT", "Ngày", "Số phiếu", "Diễn giải", "Người nhận / người trả", "Thu", "Chi", "Ghi chú"],
    ["1", "01/10/2026", "PT01", "Thu tiền khách", "Công ty A", "5.000.000", "", ""],
  ];
  const found = detectEntryHeader(grid)!;
  assert.equal(found.headerRow, 2);
  assert.deepEqual(found.mapping, { date: 1, reference: 2, title: 3, party: 4, income: 5, expense: 6, note: 7 });
  const template = detectEntryHeader(TEMPLATE)!;
  assert.equal(template.headerRow, 0);
  assert.deepEqual(Object.keys(template.mapping).sort(), ["amount", "category", "date", "dueDate", "kind", "method", "note", "paid", "party", "reference", "title"]);
  assert.equal(detectEntryHeader([["a", "b"], ["1", "2"]]), null);
});

test("words for kind, paid and method", () => {
  assert.equal(kindOf("Chi"), "EXPENSE"); assert.equal(kindOf("phiếu thu"), "INCOME"); assert.equal(kindOf("Phải trả"), "PAYABLE");
  assert.equal(kindOf("CÔNG NỢ PHẢI THU"), "RECEIVABLE"); assert.equal(kindOf("chuyển khoản"), null);
  assert.equal(paidOf("Đã"), true); assert.equal(paidOf("x"), true); assert.equal(paidOf("Chưa"), false); assert.equal(paidOf(""), undefined); assert.equal(paidOf("có lẽ"), null);
  assert.equal(methodOf("Tiền mặt"), "CASH"); assert.equal(methodOf("CK"), "BANK"); assert.equal(methodOf(""), undefined); assert.equal(methodOf("séc"), null);
});

test("dates: dd/mm/yyyy, ISO, an Excel day number; impossible dates refused", () => {
  assert.equal(dayOf("15/10/2026"), "2026-10-15");
  assert.equal(dayOf("2026-10-15"), "2026-10-15");
  assert.equal(dayOf("46310"), "2026-10-15"); // 45658 = 01/01/2025
  assert.equal(dayOf("31/02/2026"), null);
  assert.equal(dayOf("32/10/2026"), null, "a typo must not crash the page");
  assert.equal(dayOf("99/99/2026"), null);
  assert.equal(dayOf("hôm qua"), null);
});

test("the sample file reads back as four valid rows of each kind", () => {
  const found = detectEntryHeader(TEMPLATE)!;
  const { rows, skipped } = parseEntryRows(TEMPLATE, found.headerRow, found.mapping);
  assert.equal(skipped, 0);
  assert.deepEqual(rows.map((r) => [r.line, r.kind, r.date, r.amount, r.paid, r.method, r.dueDate, r.problems.length]), [
    [2, "EXPENSE", "2026-10-15", "350000", true, "CASH", "", 0],
    [3, "INCOME", "2026-10-16", "12000000", true, "BANK", "", 0],
    [4, "PAYABLE", "2026-10-17", "5400000", false, "", "2026-11-30", 0],
    [5, "RECEIVABLE", "2026-10-18", "3000000", false, "", "2026-11-20", 0],
  ]);
});

test("a cash book with separate Thu / Chi columns: the column that has money says the kind; totals and blanks skipped", () => {
  const grid = [
    ["Ngày", "Diễn giải", "Thu", "Chi"],
    ["01/10/2026", "Thu tiền khách", "5.000.000", ""],
    ["02/10/2026", "Mua văn phòng phẩm", "", "350,000"],
    ["", "", "", ""],
    ["", "Tổng cộng", "5.000.000", "350.000"],
    ["03/10/2026", "Dòng sai", "100.000", "200.000"],
  ];
  const { rows, skipped } = parseEntryRows(grid, 0, detectEntryHeader(grid)!.mapping, { ...DEFAULTS, paid: "yes", method: "CASH" });
  assert.equal(skipped, 2);
  assert.deepEqual(rows.map((r) => [r.line, r.kind, r.amount, r.paid, r.method]), [[2, "INCOME", "5000000", true, "CASH"], [3, "EXPENSE", "350000", true, "CASH"], [6, "", "", true, "CASH"]]);
  assert.match(rows[2].problems.join(" "), /cả tiền thu và tiền chi/);
});

test("no kind column: one kind for every row, or the sign of the amount (only when chosen)", () => {
  const grid = [["Ngày", "Nội dung", "Số tiền"], ["01/10/2026", "Bán hàng", "1.000.000"], ["02/10/2026", "Mua hàng", "-400.000"]];
  const map = detectEntryHeader(grid)!.mapping;
  const none = parseEntryRows(grid, 0, map, DEFAULTS).rows;
  assert.match(none[0].problems.join(" "), /Chưa rõ là thu, chi hay công nợ/);
  assert.match(none[1].problems.join(" "), /Số tiền âm/);
  const sign = parseEntryRows(grid, 0, map, { ...DEFAULTS, kind: "SIGN" }).rows;
  assert.deepEqual(sign.map((r) => [r.kind, r.amount, r.problems.length]), [["INCOME", "1000000", 0], ["EXPENSE", "400000", 0]]);
  const all = parseEntryRows(grid, 0, map, { ...DEFAULTS, kind: "EXPENSE" }).rows;
  assert.equal(all[0].kind, "EXPENSE");
});

test("rows the page cannot read carry their reason to the server; good rows carry none", () => {
  const grid = [
    ["Loại", "Ngày", "Nội dung", "Số tiền", "Đã thanh toán", "Hình thức"],
    ["Chi", "15/10/2026", "Mua giấy", "1500.5", "Đã", "Tiền mặt"],
    ["Chuyển", "15/10/2026", "Sai loại", "100.000", "", ""],
    ["Chi", "15/13/2026", "Sai ngày", "100.000", "", ""],
    ["Chi", "15/10/2026", "Không rõ trả", "100.000", "có lẽ", ""],
    ["Chi", "15/10/2026", "Không rõ cách", "100.000", "Đã", "séc"],
    ["Chi", "15/10/2026", "Đúng", "100.000", "Đã", "CK"],
  ];
  const { rows } = parseEntryRows(grid, 0, detectEntryHeader(grid)!.mapping);
  const server = toServerRows(rows);
  assert.match(server[0].problem!, /phần lẻ/);
  assert.match(server[1].problem!, /Không hiểu loại “Chuyển”/);
  assert.match(server[2].problem!, /không phải ngày/);
  assert.match(server[3].problem!, /Đã thanh toán/);
  assert.match(server[4].problem!, /hình thức “séc”/);
  assert.equal(server[5].problem, undefined);
  assert.deepEqual({ ...server[5] }, { line: 7, kind: "EXPENSE", date: "2026-10-15", title: "Đúng", party: "", amount: "100000", category: "", dueDate: "", paid: true, method: "BANK", reference: "", note: "" });
  assert.ok(!("problems" in server[5]));
});

test("a debt is never 'paid' by the file-wide default; an unpaid row carries no method", () => {
  const grid = [["Loại", "Ngày", "Nội dung", "Số tiền", "Hạn"], ["Phải trả", "15/10/2026", "Nợ vật tư", "100.000", "30/11/2026"], ["Chi", "15/10/2026", "Mua", "50.000", ""]];
  const { rows } = parseEntryRows(grid, 0, detectEntryHeader(grid)!.mapping, { kind: "", paid: "yes", method: "CASH" });
  assert.deepEqual(rows.map((r) => [r.kind, r.paid, r.method]), [["PAYABLE", false, ""], ["EXPENSE", true, "CASH"]]);
  const unpaid = parseEntryRows(grid, 0, detectEntryHeader(grid)!.mapping, { kind: "", paid: "no", method: "CASH" }).rows;
  assert.equal(unpaid[1].method, "");
});

test("error sheet: the original cells of each problem row, its row number and the reason, in file order", () => {
  const grid = [["Ngày", "Số tiền"], ["x", "1"], ["01/10/2026", "2"], ["y", "3"]];
  const sheet = errorSheet(grid, 0, new Map([[4, "Sai ngày y"], [2, "Sai ngày x"]]));
  assert.deepEqual(sheet, [["Ngày", "Số tiền", "Dòng trong tệp", "Lý do chưa nhập"], ["x", "1", "2", "Sai ngày x"], ["y", "3", "4", "Sai ngày y"]]);
});

test("Excel cells: dates, formulas (their computed value), links and rich text", () => {
  assert.equal(cellText(new Date(Date.UTC(2026, 9, 15))), "2026-10-15");
  assert.equal(cellText({ formula: "B2*C2", result: 350000 }), "350000");
  assert.equal(cellText({ sharedFormula: "B2", result: new Date(Date.UTC(2026, 9, 1)) }), "2026-10-01");
  assert.equal(cellText({ text: "Hóa đơn", hyperlink: "https://example.com" }), "Hóa đơn");
  assert.equal(cellText({ richText: [{ text: "Mua " }, { text: "giấy" }] }), "Mua giấy");
  assert.equal(cellText({ error: "#REF!" }), "");
  assert.equal(cellText(null), "");
});

test("page contract: nothing is sent on upload except the preview; Google Sheets is described as export-then-import", () => {
  const ui = readFileSync(join(__dirname, "../src/components/accounting/DataImport.tsx"), "utf8");
  assert.ok(ui.includes('call("/imports/preview"') && ui.includes('call("/imports", {'));
  assert.equal((ui.match(/call\("\/imports", \{/g) || []).length, 1, "one import call, from the confirm button only");
  assert.ok(/async function confirm\(\)[\s\S]*call\("\/imports", \{/.test(ui));
  assert.ok(ui.includes("Tệp › Tải xuống › Microsoft Excel (.xlsx)"));
  assert.ok(ui.includes("chưa kết nối thẳng với Google Sheets"));
  assert.ok(!/đã đồng bộ|tự đồng bộ với Google|đã sao lưu lên Google/i.test(ui.replace("không tự đồng bộ", "")));
  // the colour-coded menu (07/11/2026): "Giấy tờ" opens this page first
  const tabs = readFileSync(join(__dirname, "../src/components/accounting/accountingTabs.ts"), "utf8");
  assert.ok(tabs.includes('{ id: "data", label: "Chứng từ & dữ liệu", href: "/accounting/data" }') && tabs.includes('{ id: "papers", label: "Giấy tờ", href: "/accounting/data"'));
});

console.log(`\n${passed} passed`);
