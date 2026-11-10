import type ExcelJS from "exceljs";
import { kinds, statuses } from "./types";

/**
 * Xuất Sổ thu chi ra Excel (DAC-TA-WEB-CAP-CAO.md, bước 5): every record of a month as the list shows it — for the outside
 * accountant (dịch vụ kế toán) to enter the official books without retyping. Read only. A sheet of records and a sheet of
 * totals. Cancelled records are listed (marked "Đã hủy") but left out of the totals.
 */
export type LedgerRow = {
  date: string; kind: string; title: string; party: string; category: string; workplace: string; amount: string; paid: string;
  remaining: string; status: string; documents: number; missingDocumentReason: string; note: string; creatorName: string;
};
const OUT = ["EXPENSE", "PAYABLE", "ADVANCE", "PAYROLL", "TRANSFER_OUT"];
const IN = ["INCOME", "RECEIVABLE", "TRANSFER_IN"];
/** Totals in and out of the records that are not cancelled (transfers between the company's own accounts apart). */
export function ledgerTotals(rows: Pick<LedgerRow, "kind" | "amount" | "paid" | "status">[]) {
  const live = rows.filter((r) => r.status !== "CANCELLED");
  const sum = (list: string[], f: "amount" | "paid") => live.filter((r) => list.includes(r.kind) && !r.kind.startsWith("TRANSFER")).reduce((s, r) => s + Number(r[f] || 0), 0);
  return { records: live.length, inRecorded: sum(IN, "amount"), inPaid: sum(IN, "paid"), outRecorded: sum(OUT, "amount"), outPaid: sum(OUT, "paid") };
}

export async function downloadLedgerExcel(month: string, rows: LedgerRow[]) {
  const imported = await import("exceljs");
  const Excel = ((imported as { default?: typeof import("exceljs") }).default || imported) as typeof import("exceljs");
  const book = new Excel.Workbook();
  book.creator = "Bảo Long Scrap Hub";
  book.created = new Date();
  const header: Partial<ExcelJS.Style> = {
    font: { bold: true, color: { argb: "FFFFFF" } },
    fill: { type: "pattern", pattern: "solid", fgColor: { argb: "1E293B" } },
    alignment: { vertical: "middle", wrapText: true },
  };
  const sheet = book.addWorksheet("Sổ thu chi", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = [
    { header: "Ngày", key: "date", width: 12 },
    { header: "Loại", key: "kind", width: 20 },
    { header: "Nội dung", key: "title", width: 36 },
    { header: "Đối tượng", key: "party", width: 24 },
    { header: "Nhóm", key: "category", width: 18 },
    { header: "Kho / công trình", key: "workplace", width: 18 },
    { header: "Số tiền", key: "amount", width: 16 },
    { header: "Đã thu / đã trả", key: "paid", width: 16 },
    { header: "Còn lại", key: "remaining", width: 16 },
    { header: "Trạng thái", key: "status", width: 14 },
    { header: "Số chứng từ", key: "documents", width: 10 },
    { header: "Lý do thiếu chứng từ", key: "missing", width: 28 },
    { header: "Ghi chú", key: "note", width: 28 },
    { header: "Người lập", key: "creator", width: 18 },
  ];
  sheet.getRow(1).eachCell((c) => { c.style = header; });
  for (const r of rows) {
    const row = sheet.addRow({
      date: r.date.slice(0, 10), kind: kinds[r.kind] ?? r.kind, title: r.title, party: r.party, category: r.category, workplace: r.workplace,
      amount: Number(r.amount), paid: Number(r.paid || 0), remaining: Number(r.remaining || 0), status: statuses[r.status] ?? r.status,
      documents: r.documents, missing: r.missingDocumentReason, note: r.note, creator: r.creatorName,
    });
    for (const k of ["amount", "paid", "remaining"]) row.getCell(k).numFmt = "#,##0";
    if (r.status === "CANCELLED") row.font = { strike: true, color: { argb: "94A3B8" } };
  }
  const t = ledgerTotals(rows);
  const summary = book.addWorksheet("Tổng");
  summary.columns = [{ header: `Tháng ${month}`, key: "label", width: 36 }, { header: "VND", key: "value", width: 18 }];
  summary.getRow(1).eachCell((c) => { c.style = header; });
  for (const [label, value] of [["Số khoản (không tính khoản đã hủy)", t.records], ["Thu đã ghi", t.inRecorded], ["Thu đã nhận", t.inPaid], ["Chi đã ghi", t.outRecorded], ["Chi đã trả", t.outPaid]] as [string, number][]) {
    const row = summary.addRow({ label, value });
    if (label !== "Số khoản (không tính khoản đã hủy)") row.getCell("value").numFmt = "#,##0";
  }
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  const a = document.createElement("a");
  a.href = url;
  a.download = `So-thu-chi-${month}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
