#!/usr/bin/env node
'use strict';
/**
 * File Excel chấm công MINH HỌA (đúng mẫu bộ đọc của web: tiêu đề tháng, MÃ NV, HỌ TÊN, ĐỊA ĐIỂM, ngày 01–31, TỔNG CÔNG,
 * CÔNG CHUẨN, TĂNG CA, dòng TỔNG CỘNG) cho các nhân viên thử nghiệm. Dùng khi chụp bước "Nhập bảng chấm công".
 *   node scripts/visual-guides/demo-timesheet.cjs <đường-dẫn.xlsx> [tháng] [năm]
 */
const path = require('node:path');
const ExcelJS = require(require.resolve('exceljs', { paths: [path.resolve(__dirname, '../../apps/web-admin')] }));

async function build(file, month, year) {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const standard = days - 4;
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Chấm công');
  sheet.addRow([`BẢNG CHẤM CÔNG THÁNG ${month} NĂM ${year}`]);
  sheet.addRow(['MÃ NV', 'HỌ TÊN', 'ĐỊA ĐIỂM', ...Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')), 'TỔNG CÔNG', 'CÔNG CHUẨN', 'TĂNG CA']);
  const people = [['E2E-NV01', 'Nguyễn Văn An', 24, 6], ['E2E-NV02', 'Trần Thị Bình', 26, 0], ['E2E-NV99', 'Người chưa có tài khoản', 20, 0]];
  for (const [code, name, worked, overtime] of people) {
    const cells = Array.from({ length: 31 }, (_, i) => (i < days && i < worked + Math.floor(worked / 6) && (i + 1) % 7 !== 0 ? 8 : 0));
    let total = cells.reduce((n, h) => n + h, 0) / 8;
    while (total > worked) { const k = cells.lastIndexOf(8); cells[k] = 0; total--; }
    sheet.addRow([code, name, 'CTY', ...cells, total, standard, overtime]);
  }
  sheet.addRow(['TỔNG CỘNG']);
  await book.xlsx.writeFile(file);
  return file;
}
module.exports = { build };
if (require.main === module) {
  const now = new Date(Date.now() + 7 * 3600e3);
  const [file = 'bang-cham-cong-minh-hoa.xlsx', m = now.getUTCMonth() + 1, y = now.getUTCFullYear()] = process.argv.slice(2);
  build(path.resolve(file), Number(m), Number(y)).then((f) => console.log('Đã tạo', f));
}
