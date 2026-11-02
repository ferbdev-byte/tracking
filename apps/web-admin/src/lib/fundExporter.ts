import type ExcelJS from 'exceljs';
import { FundListResult, getFundUserName } from './fundApi';

async function getExcelJS() {
  const ExcelJSModule = await import('exceljs');
  return ((ExcelJSModule as { default?: typeof import('exceljs') }).default || ExcelJSModule) as typeof import('exceljs');
}

/**
 * Format YYYY-MM-DD sang DD/MM/YYYY
 */
function formatDateVN(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
}

function formatDateTimeVN(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/**
 * Tạo và tải file Excel đối chiếu sổ quỹ thu chi (.xlsx)
 * proofBaseUrl: link mở ảnh chứng từ trên Web Admin (cần đăng nhập), vd https://admin.example.com/fund
 */
export async function downloadFundExcel(
  data: FundListResult,
  range: { from: string; to: string },
  proofBaseUrl: string,
  fileName?: string
): Promise<void> {
  const ExcelJS = await getExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tracking System';
  workbook.created = new Date();

  const headerFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A8A' } };
  const headerFont: Partial<ExcelJS.Font> = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FFFFFF' } };
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };
  const mismatchFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEE2E2' } };
  const voidedFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F1F5F9' } };

  /* ════════════════════════════════════════════════════════
     1. SHEET "CHI TIẾT" (sắp xếp tăng dần theo thời gian để dò số dư)
     ════════════════════════════════════════════════════════ */
  const detailSheet = workbook.addWorksheet('Chi tiết', { views: [{ state: 'frozen', ySplit: 1 }] });
  detailSheet.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Ngày giờ', key: 'date', width: 18 },
    { header: 'Thu/Chi', key: 'type', width: 9 },
    { header: 'Hạng mục', key: 'category', width: 16 },
    { header: 'Người nhận', key: 'recipient', width: 22 },
    { header: 'Nội dung', key: 'description', width: 36 },
    { header: 'Thu (đ)', key: 'in', width: 16 },
    { header: 'Chi (đ)', key: 'out', width: 16 },
    { header: 'Số dư hệ thống (đ)', key: 'balance', width: 20 },
    { header: 'Số dư ngân hàng (đ)', key: 'bankBalance', width: 20 },
    { header: 'Đối chiếu', key: 'match', width: 22 },
    { header: 'Người nhập', key: 'creator', width: 18 },
    { header: 'Trạng thái', key: 'status', width: 28 },
    { header: 'Ảnh chứng từ', key: 'proof', width: 14 },
  ];

  const headerRow = detailSheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = thinBorder;
  });

  const ascending = [...data.items].sort((a, b) => {
    const byDate = new Date(a.transactionDate).getTime() - new Date(b.transactionDate).getTime();
    return byDate !== 0 ? byDate : new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  ascending.forEach((tx, index) => {
    const isVoided = Boolean(tx.voidedAt);
    const matchLabel = isVoided
      ? ''
      : tx.isMatched === true
        ? 'Khớp'
        : tx.isMatched === false
          ? `LỆCH ${tx.mismatchAmount.toLocaleString('vi-VN')} đ`
          : 'Chưa nhập số dư NH';

    const row = detailSheet.addRow({
      stt: index + 1,
      date: formatDateTimeVN(tx.transactionDate),
      type: tx.type === 'IN' ? 'THU' : 'CHI',
      category: tx.categoryLabel,
      recipient: tx.recipientName || getFundUserName(tx.recipient),
      description: tx.description,
      in: tx.type === 'IN' ? tx.amount : null,
      out: tx.type === 'OUT' ? tx.amount : null,
      balance: tx.balanceAfter,
      bankBalance: tx.bankBalanceAfter,
      match: matchLabel,
      creator: getFundUserName(tx.creator),
      status: isVoided ? `ĐÃ HỦY: ${tx.voidReason || ''}` : 'Hiệu lực',
      proof: tx.hasProof ? { text: 'Xem ảnh', hyperlink: `${proofBaseUrl}?tx=${encodeURIComponent(tx.id)}` } : '',
    });

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.border = thinBorder;
      cell.font = { name: 'Segoe UI', size: 10 };
      cell.alignment = { vertical: 'middle', wrapText: colNumber === 6 || colNumber === 13 };
      if (colNumber >= 7 && colNumber <= 10) cell.numFmt = '#,##0';
      if (isVoided) {
        cell.fill = voidedFill;
        cell.font = { name: 'Segoe UI', size: 10, strike: colNumber >= 7 && colNumber <= 8, color: { argb: '64748B' } };
      } else if (tx.isMatched === false) {
        cell.fill = mismatchFill;
      }
    });
    const proofCell = row.getCell('proof');
    if (tx.hasProof) proofCell.font = { name: 'Segoe UI', size: 10, underline: true, color: { argb: '2563EB' } };
  });

  /* ════════════════════════════════════════════════════════
     2. SHEET "TỔNG HỢP"
     ════════════════════════════════════════════════════════ */
  const summarySheet = workbook.addWorksheet('Tổng hợp');
  summarySheet.columns = [
    { header: 'Chỉ tiêu', key: 'label', width: 34 },
    { header: 'Giá trị', key: 'value', width: 24 },
  ];
  const sumHeader = summarySheet.getRow(1);
  sumHeader.height = 26;
  sumHeader.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = thinBorder;
  });

  const s = data.summary;
  const bankDiff = s.lastBankDiff;
  const summaryRows: Array<[string, string | number | null]> = [
    ['Kỳ đối chiếu', `${formatDateVN(range.from)} → ${formatDateVN(range.to)}`],
    ['Số dư đầu kỳ (đ)', s.openingBalance],
    ['Tổng thu trong kỳ (đ)', s.totalIn],
    ['Tổng chi trong kỳ (đ)', s.totalOut],
    ['Số dư cuối kỳ (đ)', s.closingBalance],
    ['Số dư hệ thống hiện tại (đ)', s.currentBalance],
    ['Số dư ngân hàng nhập gần nhất (đ)', s.lastBankBalance],
    ['Số dư hệ thống tại khoản đó (đ)', s.lastBankSystemBalance],
    ['Chênh lệch ngân hàng − hệ thống (đ)', bankDiff],
    ['Số khoản lệch trong kỳ', s.rangeMismatchCount],
    ['', null],
    ['TỔNG THEO HẠNG MỤC', null],
  ];
  s.totalsByCategory.forEach((c) => {
    summaryRows.push([`${c.type === 'IN' ? 'Thu' : 'Chi'} · ${c.name}`, c.total]);
  });

  summaryRows.forEach(([label, value]) => {
    const row = summarySheet.addRow({ label, value });
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { name: 'Segoe UI', size: 10, bold: label === 'TỔNG THEO HẠNG MỤC' };
      if (label) cell.border = thinBorder;
      if (colNumber === 2 && typeof value === 'number') cell.numFmt = '#,##0';
    });
    if (label.startsWith('Chênh lệch') && bankDiff) {
      row.getCell('value').font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'DC2626' } };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const finalName = fileName || `Doi_Soat_Thu_Chi_${range.from}_den_${range.to}.xlsx`;
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.URL.revokeObjectURL(url);
}
