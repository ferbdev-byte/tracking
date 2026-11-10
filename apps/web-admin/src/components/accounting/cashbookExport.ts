import type ExcelJS from "exceljs";
import { Cashbook, dateLabel } from "./types";

/** Excel đối chiếu sổ quỹ: sheet chi tiết (dòng lệch tô đỏ, dòng đã đảo gạch) và sheet tổng hợp. */
export async function downloadCashbookExcel(
  data: Cashbook,
  range: { from: string; to: string },
) {
  const imported = await import("exceljs");
  const Excel = ((imported as { default?: typeof import("exceljs") }).default ||
    imported) as typeof import("exceljs");
  const book = new Excel.Workbook();
  book.creator = "Bảo Long Scrap Hub";
  book.created = new Date();
  const header: Partial<ExcelJS.Style> = {
    font: { bold: true, color: { argb: "FFFFFF" } },
    fill: { type: "pattern", pattern: "solid", fgColor: { argb: "1E293B" } },
    alignment: { vertical: "middle", wrapText: true },
  };
  const red: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FEE2E2" } };
  const grey: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "F1F5F9" } };
  const num = (value: string | null) => (value === null ? null : Number(value));

  const detail = book.addWorksheet("Chi tiết", { views: [{ state: "frozen", ySplit: 1 }] });
  detail.columns = [
    { header: "Ngày", key: "date", width: 12 },
    { header: "Mã giao dịch", key: "reference", width: 18 },
    { header: "Hồ sơ", key: "title", width: 32 },
    { header: "Đối tượng", key: "party", width: 22 },
    { header: "Nhóm", key: "category", width: 18 },
    { header: "Thu (đ)", key: "in", width: 15 },
    { header: "Chi (đ)", key: "out", width: 15 },
    { header: "Số dư hệ thống (đ)", key: "system", width: 19 },
    { header: "Số dư ngân hàng (đ)", key: "bank", width: 19 },
    { header: "Đối chiếu", key: "match", width: 22 },
    { header: "Người ghi", key: "actor", width: 18 },
  ];
  detail.getRow(1).eachCell((cell) => Object.assign(cell, { style: header }));
  for (const r of data.rows) {
    const row = detail.addRow({
      date: dateLabel(r.date),
      reference: r.reference,
      title: r.title,
      party: r.party,
      category: r.category,
      in: r.direction === "IN" ? Number(r.amount) : null,
      out: r.direction === "OUT" ? Number(r.amount) : null,
      system: num(r.balanceAfter),
      bank: num(r.bankBalanceAfter),
      match: r.reversed
        ? "Đã đảo · không tính"
        : r.isMatched === true
          ? "Khớp"
          : r.isMatched === false
            ? `LỆCH ${Number(r.mismatchAmount).toLocaleString("vi-VN")} đ`
            : "Chưa nhập số dư NH",
      actor: r.actorName,
    });
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      if (col >= 6 && col <= 9) cell.numFmt = "#,##0";
      if (r.reversed) {
        cell.fill = grey;
        cell.font = { strike: col === 6 || col === 7, color: { argb: "64748B" } };
      } else if (r.isMatched === false) cell.fill = red;
    });
  }

  const s = data.summary!;
  const summary = book.addWorksheet("Tổng hợp");
  summary.columns = [
    { header: "Chỉ tiêu", key: "label", width: 38 },
    { header: "Giá trị", key: "value", width: 22 },
  ];
  summary.getRow(1).eachCell((cell) => Object.assign(cell, { style: header }));
  const lines: [string, string | number | null][] = [
    ["Tài khoản", data.settings!.account],
    ["Kỳ đối chiếu", `${dateLabel(range.from)} → ${dateLabel(range.to)}`],
    ["Số dư đầu kỳ (đ)", Number(s.openingBalance)],
    ["Tổng thu trong kỳ (đ)", Number(s.totalIn)],
    ["Tổng chi trong kỳ (đ)", Number(s.totalOut)],
    ["Số dư cuối kỳ (đ)", Number(s.closingBalance)],
    ["Số dư ngân hàng nhập gần nhất (đ)", num(s.lastBank?.bank ?? null)],
    ["Số dư hệ thống tại khoản đó (đ)", num(s.lastBank?.system ?? null)],
    ["Chênh lệch ngân hàng − hệ thống (đ)", num(s.lastBank?.diff ?? null)],
    ["Số khoản lệch (từ đầu kỳ sổ)", s.mismatchCount],
    ["Khoản chưa nhập số dư NH trong kỳ", s.missingBankCount],
    ["", null],
    ["TỔNG THEO NHÓM", null],
    ...s.totalsByCategory.map(
      (c): [string, number] => [`${c.direction === "IN" ? "Thu" : "Chi"} · ${c.category}`, Number(c.total)],
    ),
  ];
  for (const [label, value] of lines) {
    const row = summary.addRow({ label, value });
    if (typeof value === "number") row.getCell("value").numFmt = "#,##0";
    if (label === "TỔNG THEO NHÓM") row.font = { bold: true };
    if (label.startsWith("Chênh lệch") && value) row.getCell("value").font = { bold: true, color: { argb: "DC2626" } };
  }

  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  const a = document.createElement("a");
  a.href = url;
  a.download = `Doi-chieu-so-quy-${range.from}-${range.to}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
