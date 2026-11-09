import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  detectHeader, parseAmount, parseDate, parseRows, checkBalances, parseCsv, toServerRows, chunk, fold,
  mappingToHeaders, mappingFromHeaders, allowedLabels, classLabels,
} from "../src/components/accounting/statementImport";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

// NOTE: these grids are SYNTHETIC layouts used to test the generic reader. They are NOT a verified ACB export.
const split: string[][] = [
  ["SAO KÊ TÀI KHOẢN", "", "", "", "", ""],
  ["Từ ngày 01/10/2026 đến 31/10/2026", "", "", "", "", ""],
  ["", "", "", "", "", ""],
  ["Ngày giao dịch", "Nội dung giao dịch", "Số tham chiếu", "Số tiền ghi nợ", "Số tiền ghi có", "Số dư"],
  ["01/10/2026", "Nhận tiền", "FT001", "", "50.000.000", "50.000.000"],
  ["02/10/2026", "Thanh toán NCC", "FT002", "12.000.000", "", "38.000.000"],
  ["03/10/2026", "Khách trả", "FT003", "", "3.500.000", "41.500.000"],
  ["", "Tổng cộng", "", "12.000.000", "53.500.000", ""],
];

test("header is found below title lines; accents and punctuation in headers do not matter", () => {
  const d = detectHeader(split)!;
  assert.equal(d.headerRow, 3);
  assert.deepEqual(d.mapping, { date: 0, description: 1, reference: 2, debit: 3, credit: 4, balance: 5 });
  assert.equal(detectHeader([["a", "b"], ["1", "2"]]), null, "nothing statement-like is never guessed");
  assert.equal(fold("Số tiền ghi nợ (VND)"), "so tien ghi no vnd");
  const loose = detectHeader([["Ngày", "Diễn giải", "Số tiền ghi nợ (VND)", "Số tiền ghi có (VND)"]])!;
  assert.deepEqual(loose.mapping, { date: 0, description: 1, debit: 2, credit: 3 });
});

test("amounts: Vietnamese and English separators, trailing zeros ok, real fractions and junk refused", () => {
  const ok = (s: string) => { const r = parseAmount(s); assert.ok(r && r.ok, s); return r.ok ? r.digits : ""; };
  assert.equal(ok("1.234.567"), "1234567");
  assert.equal(ok("1,234,567"), "1234567");
  assert.equal(ok("1 234 567"), "1234567");
  assert.equal(ok("1.234.567,00"), "1234567");
  assert.equal(ok("1,234,567.00"), "1234567");
  assert.equal(ok("50000000"), "50000000");
  assert.equal(ok("1.234"), "1234");
  assert.equal(ok("500.000 đ"), "500000");
  assert.equal(parseAmount(""), null);
  for (const bad of ["1.5", "12abc", "1,234.56", "9.999.999.999.999"]) { const r = parseAmount(bad); assert.ok(r && !r.ok, bad); }
  const neg = parseAmount("-5.000"); assert.ok(neg && neg.ok && neg.negative && neg.digits === "5000");
  const par = parseAmount("(5.000)"); assert.ok(par && par.ok && par.negative);
});

test("dates: dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd; impossible or ambiguous two-digit years refused", () => {
  assert.equal(parseDate("01/10/2026"), "2026-10-01");
  assert.equal(parseDate("1-2-2026"), "2026-02-01");
  assert.equal(parseDate("2026-10-31"), "2026-10-31");
  assert.equal(parseDate("31/10/2026 14:05:00"), "2026-10-31");
  assert.equal(parseDate("31/02/2026"), null);
  assert.equal(parseDate("01/10/26"), null);
  assert.equal(parseDate("abc"), null);
  assert.equal(parseDate(""), null);
});

test("rows: debit/credit columns become OUT/IN; blank and total lines are skipped; line numbers match the file", () => {
  const d = detectHeader(split)!;
  const { rows, skipped } = parseRows(split, d.headerRow, d.mapping);
  assert.equal(rows.length, 3); assert.equal(skipped, 1, "the 'Tổng cộng' line has no date");
  assert.deepEqual(rows.map((r) => [r.line, r.date, r.direction, r.amount, r.balanceAfter, r.reference]), [
    [5, "2026-10-01", "IN", "50000000", "50000000", "FT001"],
    [6, "2026-10-02", "OUT", "12000000", "38000000", "FT002"],
    [7, "2026-10-03", "IN", "3500000", "41500000", "FT003"],
  ]);
  assert.ok(rows.every((r) => r.problems.length === 0));
});

test("rows: every kind of bad line is reported on its own line number and never silently dropped or guessed", () => {
  const g: string[][] = [["Ngày", "Nội dung", "Ghi nợ", "Ghi có"],
    ["01/10/2026", "cả hai", "100", "100"], ["02/10/2026", "không tiền", "", ""], ["31/02/2026", "sai ngày", "5", ""], ["03/10/2026", "chữ", "abc", ""], ["03/10/2026", "lẻ", "1.5", ""], ["", "thiếu ngày", "7", ""]];
  const d = detectHeader(g)!;
  const { rows } = parseRows(g, d.headerRow, d.mapping);
  assert.equal(rows.length, 6, "a row without a date but with money is a problem, not a silent skip");
  const msg = (i: number) => rows[i].problems.join(" | ");
  assert.match(msg(0), /cả tiền vào và tiền ra/);
  assert.match(msg(1), /không có số tiền/);
  assert.match(msg(2), /Ngày .* không hiểu/);
  assert.match(msg(3), /không phải là số tiền/);
  assert.match(msg(4), /phần lẻ/);
  assert.match(msg(5), /Thiếu ngày/);
  assert.ok(rows.every((r) => r.problems.length > 0));
});

test("single amount column: direction column wins; without it the sign decides and the user is told", () => {
  const withDir: string[][] = [["Ngày", "Nội dung", "Số tiền", "Loại giao dịch"], ["01/10/2026", "a", "100", "Cr"], ["01/10/2026", "b", "200", "Dr"], ["01/10/2026", "c", "300", "???"]];
  let d = detectHeader(withDir)!;
  let r = parseRows(withDir, d.headerRow, d.mapping);
  assert.deepEqual(r.rows.map((x) => x.direction), ["IN", "OUT", ""]);
  assert.match(r.rows[2].problems[0], /không hiểu được/);
  const signed: string[][] = [["Ngày", "Nội dung", "Số tiền"], ["01/10/2026", "a", "-100"], ["01/10/2026", "b", "250"]];
  d = detectHeader(signed)!; r = parseRows(signed, d.headerRow, d.mapping);
  assert.deepEqual(r.rows.map((x) => x.direction), ["OUT", "IN"]);
  assert.match(r.notes[0], /ÂM được hiểu là tiền ra/);
});

test("balance check: continuous in either file order is silent; a missing line is pointed out by line number", () => {
  const d = detectHeader(split)!;
  const rows = parseRows(split, d.headerRow, d.mapping).rows;
  assert.deepEqual(checkBalances(rows), { order: "ASC", warnings: [] });
  const desc = checkBalances([...rows].reverse());
  assert.equal(desc.order, "DESC"); assert.deepEqual(desc.warnings, []);
  const gap = rows.filter((r) => r.line !== 6);
  const w = checkBalances(gap);
  assert.equal(w.warnings.length, 1); assert.equal(w.warnings[0].line, 7); assert.match(w.warnings[0].message, /thiếu dòng/);
  assert.deepEqual(checkBalances([rows[0]]), { order: "UNKNOWN", warnings: [] });
});

test("CSV: quotes, commas inside quotes, semicolon and tab delimiters, BOM and blank lines", () => {
  assert.deepEqual(parseCsv('﻿a,b,c\n1,"x, y",3\n\n'), [["a", "b", "c"], ["1", "x, y", "3"]]);
  assert.deepEqual(parseCsv("a;b\r\n1;2\r\n"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv('a\tb\n"he said ""hi"""\t2'), [["a", "b"], ['he said "hi"', "2"]]);
});

test("CSV: title lines without a delimiter before the header do not confuse the delimiter detection", () => {
  const text = 'SAO KÊ MẪU\n\nNgày giao dịch,Nội dung,Số tiền ghi nợ,Số tiền ghi có\n01/10/2026,"a, b",100,\n';
  const g = parseCsv(text);
  assert.equal(g[1].length, 4);
  assert.deepEqual(detectHeader(g)!.mapping, { date: 0, description: 1, debit: 2, credit: 3 });
  assert.equal(parseCsv("Ngày;Nội dung;Ghi nợ\n01/10/2026;x;5")[1].length, 3);
});

test("server payload: only the fields the server needs; empty reference/balance are omitted so the server generates/keeps them honestly", () => {
  const payload = toServerRows([{ line: 2, date: "2026-10-01", description: "x", reference: "", direction: "IN", amount: "5", balanceAfter: "", problems: [] }]);
  assert.deepEqual(payload, [{ date: "2026-10-01", direction: "IN", amount: "5", description: "x" }]);
  assert.equal(chunk(Array.from({ length: 1201 }, (_, i) => i)).map((c) => c.length).join(","), "500,500,201");
});

test("mapping is remembered by header text, so reordered columns still map correctly", () => {
  const header = ["Ngày giao dịch", "Nội dung giao dịch", "Số dư"];
  const saved = mappingToHeaders({ date: 0, description: 1, balance: 2 }, header);
  assert.deepEqual(mappingFromHeaders(saved, ["Số dư", "Ngày giao dịch", "Nội dung giao dịch"]), { date: 1, description: 2, balance: 0 });
  assert.deepEqual(mappingFromHeaders(saved, ["Khác"]), {}, "unknown headers are never guessed");
});

test("classification labels: seven, plain Vietnamese (purchase and advance added in M2); direction rules mirror the server", () => {
  assert.deepEqual(Object.keys(classLabels), ["UNCLASSIFIED", "FUNDING", "REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER", "ADVANCE_RETURN", "PERSONAL"]);
  assert.equal(classLabels.UNCLASSIFIED, "Chưa phân loại");
  assert.deepEqual(allowedLabels("OUT"), ["UNCLASSIFIED", "EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER", "PERSONAL"]);  // Đợt 1: a refund is money IN only
  assert.deepEqual(allowedLabels("IN"), ["UNCLASSIFIED", "FUNDING", "REVENUE", "INTERNAL_TRANSFER", "ADVANCE_RETURN", "PERSONAL"]);
});

const recon = readFileSync(join(__dirname, "../src/components/accounting/BankReconciliation.tsx"), "utf8");
test("unmatch: matched rows offer 'Gỡ khớp'; it needs a reason and an explicit tick, calls /unmatch, and reloads/announces only after the server answered", () => {
  assert.match(recon, /\{r\.movementId\?"Gỡ khớp":"Đối soát"\}/);
  assert.match(recon, /disabled=\{busy\|\|!confirm\|\|!note\.trim\(\)\} className=\{primaryStyle\} onClick=\{\(\)=>void act\(async\(\)=>\{await request\("\/"\+selected\.id\+"\/unmatch",\{reason:note,confirm\}\);setSelected\(null\);setMessage\(/);
  assert.match(recon, /aria-label="Lý do gỡ khớp"/);
  // act() reloads the list after success; a server refusal (e.g. 409 record created from this line) is shown verbatim inside the open drawer.
  assert.match(recon, /async function act\(fn:\(\)=>Promise<void>\)\{[^}]*await fn\(\);await load\(\);/);
  assert.match(recon, /throw Error\(data\.error\|\|/);
  assert.equal((recon.match(/\{error&&<p role="alert" className="acct-alert">\{error\}<\/p>\}/g) || []).length, 3, "the three drawers (gỡ khớp, khớp, khoản riêng) show the server error as-is");
});

console.log(`\n${passed} tests passed (statement import)`);
