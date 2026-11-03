import { getDefaultStandardWorkDays } from './payrollApi';

async function getExcelJS() {
  const ExcelJSModule = await import('exceljs');
  return ((ExcelJSModule as any).default || ExcelJSModule) as typeof import('exceljs');
}

export interface ParsedTimesheetRow {
  rowNumber: number;
  employeeCode: string;
  fullName: string;
  department?: string;
  actualWorkDays: number;
  standardWorkDays: number;
  effectiveWorkDays: number;
  leaveDays: number;
  leaveHours: number;
  overtimeHours: number;
  dailyHoursSum: number;
  hasStandardWorkDaysInFile: boolean;
  warnings: string[];
  isOverStandard: boolean;
  isDailyMismatch: boolean;
  isDuplicateInFile?: boolean;
}

export interface ParsedTimesheetResult {
  fileName: string;
  month: number;
  year: number;
  extractedFromTitle: boolean;
  defaultStandardWorkDays: number;
  rows: ParsedTimesheetRow[];
  totalEmployees: number;
  duplicateCodesInFile: string[];
  warnings: string[];
}

/**
 * Chuẩn hóa chuỗi tiêu đề ô:
 * - Thay thế xuống dòng (\r, \n) thành khoảng trắng
 * - Xóa khoảng trắng thừa liên tiếp
 * - Chuyển sang chữ hoa để so sánh không phân biệt hoa thường
 */
export function normalizeHeader(val: any): string {
  if (val == null) return '';
  return String(val)
    .replace(/\r?\n|\r/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/**
 * Trích xuất giá trị thực tế của ô Excel:
 * - Nếu là ô công thức ({ formula, result }), lấy result
 * - Nếu là giá trị thông thường, lấy value
 */
export function getRawCellValue(cell: any): any {
  if (cell == null || cell.value == null) return null;
  const v = cell.value;
  if (typeof v === 'object') {
    if ('result' in v) {
      return v.result;
    }
    if (Array.isArray(v.richText)) {
      return v.richText.map((rt: any) => rt?.text || '').join('');
    }
  }
  return v;
}

export interface NumericParseResult {
  value: number;
  isEmpty: boolean;
  isInvalid: boolean;
  rawText: string;
}

/**
 * Ép kiểu sang số an toàn với trạng thái chi tiết:
 * - Ô trống, null, undefined, '-' hoặc '--' = 0 (isEmpty = true)
 * - Chấp nhận dấu phẩy thập phân ',' thay vì '.'
 * - Nếu không parse được thành số hợp lệ (chuỗi lạ, text không hợp lệ): isInvalid = true
 */
export function parseNumericWithStatus(val: any): NumericParseResult {
  if (val == null) {
    return { value: 0, isEmpty: true, isInvalid: false, rawText: '' };
  }

  let extracted = val;
  if (typeof val === 'object') {
    if ('result' in val) {
      extracted = val.result;
    } else if (Array.isArray(val.richText)) {
      extracted = val.richText.map((rt: any) => rt?.text || '').join('');
    }
  }

  if (extracted == null) {
    return { value: 0, isEmpty: true, isInvalid: false, rawText: '' };
  }

  const str = String(extracted).trim();
  if (!str || str === '-' || str === '--' || str === '–' || str === '—') {
    return { value: 0, isEmpty: true, isInvalid: false, rawText: str };
  }

  const cleaned = str.replace(/,/g, '.');
  const n = parseFloat(cleaned);
  if (isNaN(n)) {
    return { value: 0, isEmpty: false, isInvalid: true, rawText: str };
  }

  return { value: Math.max(0, n), isEmpty: false, isInvalid: false, rawText: str };
}

/**
 * Ép kiểu sang số an toàn (giữ tương thích)
 */
export function parseNumeric(val: any): number {
  return parseNumericWithStatus(val).value;
}

/**
 * Phân tích file Excel Bảng chấm công hoàn toàn trên trình duyệt client
 */
export async function parseTimesheetFile(file: File, policy?: { standardWorkDays: number }): Promise<ParsedTimesheetResult> {
  const buffer = await file.arrayBuffer();
  const ExcelJS = await getExcelJS();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('File Excel không có sheet nào');
  }

  // 1. Quét tìm Tháng/Năm ở 15 dòng đầu tiên
  let month = new Date().getMonth() + 1;
  let year = new Date().getFullYear();
  let extractedFromTitle = false;

  const maxScanRows = Math.min(15, worksheet.rowCount);
  for (let r = 1; r <= maxScanRows; r++) {
    const row = worksheet.getRow(r);
    row.eachCell((cell) => {
      const text = normalizeHeader(getRawCellValue(cell));
      // Bắt mẫu: THÁNG 09 NĂM 2026 hoặc THÁNG 9/2026
      const match1 = text.match(/THÁNG\s*0?(\d{1,2})\s*NĂM\s*(\d{4})/i);
      const match2 = text.match(/THÁNG\s*0?(\d{1,2})\s*[\/\-]\s*(\d{4})/i);
      const match = match1 || match2;
      if (match && !extractedFromTitle) {
        const m = parseInt(match[1], 10);
        const y = parseInt(match[2], 10);
        if (m >= 1 && m <= 12 && y >= 2000 && y <= 2100) {
          month = m;
          year = y;
          extractedFromTitle = true;
        }
      }
    });
    if (extractedFromTitle) break;
  }

  if (policy && (!Number.isInteger(policy.standardWorkDays) || policy.standardWorkDays < 1 || policy.standardWorkDays > 31)) throw new Error('Công chuẩn không hợp lệ.');
  const defaultStandardWorkDays = policy?.standardWorkDays ?? getDefaultStandardWorkDays(year, month);

  // 2. Tìm dòng tiêu đề cột của Bảng 1 (Header row)
  let table1HeaderRowNum = -1;
  let codeCol = -1;
  let nameCol = -1;
  let deptCol = -1;
  let totalWorkCol = -1;
  let stdWorkCol = -1;
  let overtimeCol = -1;
  let leaveDaysCol = -1;
  let leaveHoursCol = -1;
  const dayCols: { day: number; col: number }[] = [];

  for (let r = 1; r <= Math.min(25, worksheet.rowCount); r++) {
    const row = worksheet.getRow(r);
    let hasCode = false;
    let hasName = false;

    row.eachCell((cell, colNum) => {
      const norm = normalizeHeader(getRawCellValue(cell));
      if (norm.includes('MÃ NV') || norm === 'MANV' || norm.includes('MÃ NHÂN VIÊN') || norm.includes('MA NV')) {
        hasCode = true;
      }
      if (norm.includes('HỌ TÊN') || norm.includes('HỌ VÀ TÊN') || norm.includes('HO TEN') || norm.includes('HO VA TEN')) {
        hasName = true;
      }
    });

    if (hasCode && hasName) {
      table1HeaderRowNum = r;
      break;
    }
  }

  if (table1HeaderRowNum === -1) {
    throw new Error('Không tìm thấy dòng tiêu đề có cột "Mã NV" và "Họ tên" trong bảng chấm công');
  }

  // Map các cột của Bảng 1
  const headerRow = worksheet.getRow(table1HeaderRowNum);
  headerRow.eachCell((cell, colNum) => {
    const norm = normalizeHeader(getRawCellValue(cell));
    if (norm.includes('MÃ NV') || norm === 'MANV' || norm.includes('MÃ NHÂN VIÊN') || norm.includes('MA NV')) {
      codeCol = colNum;
    } else if (norm.includes('HỌ TÊN') || norm.includes('HỌ VÀ TÊN') || norm.includes('HO TEN') || norm.includes('HO VA TEN')) {
      nameCol = colNum;
    } else if (norm.includes('ĐỊA ĐIỂM') || norm.includes('BỘ PHẬN') || norm.includes('PHÒNG BAN') || norm.includes('DIA DIEM')) {
      deptCol = colNum;
    } else if (norm.includes('TỔNG CÔNG') || norm.includes('TONG CONG') || norm === 'TC') {
      totalWorkCol = colNum;
    } else if (norm.includes('CÔNG CHUẨN') || norm.includes('CONG CHUAN') || norm === 'CC') {
      stdWorkCol = colNum;
    } else if (norm.includes('TĂNG CA') || norm.includes('TANG CA') || norm.includes('GIỜ TC') || norm === 'TC (H)') {
      overtimeCol = colNum;
    } else if (
      norm.includes('NGHỈ (NGÀY)') ||
      norm.includes('NGHI (NGAY)') ||
      norm.includes('SỐ NGÀY NGHỈ') ||
      norm.includes('SO NGAY NGHI') ||
      norm.includes('NGHỈ PHÉP') ||
      norm.includes('NGHI PHEP') ||
      norm.includes('NGHỈ NGÀY') ||
      norm.includes('NGHI NGAY') ||
      norm === 'NGHỈ' ||
      norm === 'NGHI'
    ) {
      leaveDaysCol = colNum;
    } else if (
      norm.includes('NGHỈ (GIỜ)') ||
      norm.includes('NGHI (GIO)') ||
      norm.includes('GIỜ NGHỈ') ||
      norm.includes('GIO NGHI') ||
      norm.includes('NGHỈ GIỜ') ||
      norm.includes('NGHI GIO') ||
      norm.includes('SỐ GIỜ NGHỈ') ||
      norm.includes('SO GIO NGHI')
    ) {
      leaveHoursCol = colNum;
    } else {
      // Nhận diện cột ngày 01..31 hoặc 1..31
      const dayNum = parseInt(norm, 10);
      if (!isNaN(dayNum) && dayNum >= 1 && dayNum <= 31 && String(dayNum) === norm.replace(/^0+/, '')) {
        dayCols.push({ day: dayNum, col: colNum });
      }
    }
  });

  if (codeCol === -1 || nameCol === -1) {
    throw new Error('Không xác định được cột "Mã NV" hoặc "Họ tên"');
  }
  if (totalWorkCol === -1) {
    throw new Error('Không tìm thấy cột "Tổng công" trong bảng chấm công');
  }

  // 3. Phân biệt Bảng 1 và Bảng 2 theo dòng "TỔNG CỘNG" đầu tiên
  let firstTotalRowNum = -1;
  for (let r = table1HeaderRowNum + 1; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    let isTotalRow = false;
    row.eachCell((cell) => {
      const norm = normalizeHeader(getRawCellValue(cell));
      if (norm === 'TỔNG CỘNG' || norm === 'TONG CONG' || norm === 'TỔNG' || norm === 'TONG') {
        isTotalRow = true;
      }
    });
    if (isTotalRow) {
      firstTotalRowNum = r;
      break;
    }
  }

  // 4. Nếu Bảng 1 thiếu cột "Tăng ca", quét Bảng 2 phía sau dòng "TỔNG CỘNG" đầu tiên để lấy giờ tăng ca
  const table2OvertimeMap = new Map<string, { value: number; isInvalid: boolean; rawText: string }>();
  if (overtimeCol === -1 && firstTotalRowNum > 0 && firstTotalRowNum < worksheet.rowCount) {
    let t2HeaderRow = -1;
    let t2CodeCol = -1;
    let t2TotalCol = -1;

    for (let r = firstTotalRowNum + 1; r <= Math.min(firstTotalRowNum + 10, worksheet.rowCount); r++) {
      const row = worksheet.getRow(r);
      row.eachCell((cell, colNum) => {
        const norm = normalizeHeader(getRawCellValue(cell));
        if (norm.includes('MÃ NV') || norm === 'MANV' || norm.includes('MÃ NHÂN VIÊN')) {
          t2CodeCol = colNum;
          t2HeaderRow = r;
        }
        if (norm.includes('TỔNG') || norm.includes('TỔNG CỘNG') || norm.includes('TĂNG CA')) {
          t2TotalCol = colNum;
        }
      });
      if (t2CodeCol > 0) break;
    }

    if (t2HeaderRow > 0 && t2CodeCol > 0) {
      for (let r = t2HeaderRow + 1; r <= worksheet.rowCount; r++) {
        const row = worksheet.getRow(r);
        const codeVal = getRawCellValue(row.getCell(t2CodeCol));
        if (!codeVal) continue;
        const codeStr = String(codeVal).trim().toUpperCase();
        if (codeStr === 'TỔNG CỘNG' || codeStr === 'TONG CONG' || codeStr === 'TỔNG') {
          break; // Hết bảng 2
        }

        let otVal = 0;
        let otInvalid = false;
        let otRawText = '';

        if (t2TotalCol > 0 && t2TotalCol !== t2CodeCol) {
          const parsed = parseNumericWithStatus(getRawCellValue(row.getCell(t2TotalCol)));
          otVal = parsed.value;
          otInvalid = parsed.isInvalid;
          otRawText = parsed.rawText;
        } else {
          // Cộng dồn các ô số bên phải mã
          row.eachCell((cell, colNum) => {
            if (colNum > t2CodeCol + 1) {
              const parsed = parseNumericWithStatus(getRawCellValue(cell));
              if (parsed.isInvalid) {
                otInvalid = true;
                otRawText = parsed.rawText;
              } else {
                otVal += parsed.value;
              }
            }
          });
        }
        table2OvertimeMap.set(codeStr, { value: otVal, isInvalid: otInvalid, rawText: otRawText });
      }
    }
  }

  // 5. Đọc từng dòng nhân viên trong Bảng 1
  const endTable1Row = firstTotalRowNum > 0 ? firstTotalRowNum - 1 : worksheet.rowCount;
  const parsedRows: ParsedTimesheetRow[] = [];
  const seenCodes = new Set<string>();
  const duplicateCodesInFile: string[] = [];

  for (let r = table1HeaderRowNum + 1; r <= endTable1Row; r++) {
    const row = worksheet.getRow(r);
    const rawCode = getRawCellValue(row.getCell(codeCol));
    if (!rawCode) continue;

    const codeStr = String(rawCode).trim();
    if (!codeStr) continue;

    // Bỏ qua dòng tiêu đề phụ lặp lại hoặc dòng tổng
    const normCode = normalizeHeader(codeStr);
    if (normCode === 'TỔNG CỘNG' || normCode === 'TONG CONG' || normCode === 'STT' || normCode.includes('MÃ NV')) {
      continue;
    }

    const rawName = getRawCellValue(row.getCell(nameCol));
    const fullName = rawName != null ? String(rawName).trim() : '';

    const rawDept = deptCol > 0 ? getRawCellValue(row.getCell(deptCol)) : null;
    const department = rawDept != null ? String(rawDept).trim() : undefined;

    const warnings: string[] = [];

    // Tổng công
    const totalWorkParsed = parseNumericWithStatus(getRawCellValue(row.getCell(totalWorkCol)));
    if (policy && (totalWorkParsed.isInvalid || totalWorkParsed.isEmpty)) throw new Error(`Dòng ${r} (${codeStr}): không đọc được Tổng công. Hãy mở và lưu lại Excel để cập nhật kết quả công thức; không tự dùng 0 công.`);
    const actualWorkDays = totalWorkParsed.value;
    if (totalWorkParsed.isInvalid) {
      warnings.push(`Ô Tổng công không đọc được giá trị số ('${totalWorkParsed.rawText}')`);
    }

    // Công chuẩn
    let standardWorkDays = defaultStandardWorkDays;
    let hasStandardWorkDaysInFile = false;
    if (stdWorkCol > 0) {
      const stdParsed = parseNumericWithStatus(getRawCellValue(row.getCell(stdWorkCol)));
      if (stdParsed.isInvalid) {
        warnings.push(`Ô Công chuẩn không đọc được giá trị số ('${stdParsed.rawText}')`);
      } else if (!stdParsed.isEmpty) {
        standardWorkDays = policy?.standardWorkDays ?? stdParsed.value;
        if (policy && stdParsed.value !== policy.standardWorkDays) warnings.push(`Công chuẩn trong file là ${stdParsed.value}; bản nhập này áp dụng ${policy.standardWorkDays} công theo quy tắc công ty.`);
        hasStandardWorkDaysInFile = true;
      }
    }

    // Tăng ca
    let overtimeHours = 0;
    if (overtimeCol > 0) {
      const otParsed = parseNumericWithStatus(getRawCellValue(row.getCell(overtimeCol)));
      if (policy && otParsed.isInvalid) throw new Error(`Dòng ${r} (${codeStr}): giờ tăng ca không hợp lệ.`);
      if (otParsed.isInvalid) {
        warnings.push(`Ô Tăng ca không đọc được giá trị số ('${otParsed.rawText}')`);
      } else {
        overtimeHours = otParsed.value;
      }
    } else if (table2OvertimeMap.has(codeStr.toUpperCase())) {
      const t2Data = table2OvertimeMap.get(codeStr.toUpperCase())!;
      overtimeHours = t2Data.value;
      if (t2Data.isInvalid) {
        warnings.push(`Ô Tăng ca (Bảng 2) không đọc được giá trị số ('${t2Data.rawText}')`);
      }
    }

    // Đối soát tổng giờ các ngày / 8
    let dailyHoursSum = 0;
    for (const dc of dayCols) {
      const dayParsed = parseNumericWithStatus(getRawCellValue(row.getCell(dc.col)));
      if (dayParsed.isInvalid) {
        warnings.push(`Ô ngày ${dc.day < 10 ? '0' + dc.day : dc.day} không đọc được giá trị số ('${dayParsed.rawText}')`);
      } else {
        dailyHoursSum += dayParsed.value;
      }
    }

    // Kiểm tra trùng mã trong phạm vi Bảng 1
    const upperCode = codeStr.toUpperCase();
    let isDuplicateInFile = false;
    if (seenCodes.has(upperCode)) {
      isDuplicateInFile = true;
      if (!duplicateCodesInFile.includes(upperCode)) {
        duplicateCodesInFile.push(upperCode);
      }
      warnings.push(`Mã NV '${codeStr}' bị lặp lại trong file`);
    } else {
      seenCodes.add(upperCode);
    }

    // Cảnh báo công thực tế > công chuẩn (chỉ mang tính thông tin)
    const isOverStandard = actualWorkDays > standardWorkDays;
    if (isOverStandard) {
      warnings.push(
        `Công thực tế (${actualWorkDays}) > Công chuẩn (${standardWorkDays}): tính lương ${Math.min(
          actualWorkDays,
          standardWorkDays
        )} công (phần vượt chi trả qua tăng ca)`
      );
    }

    // Cảnh báo đối soát tổng giờ
    const isDailyMismatch = dayCols.length > 0 && Math.abs(dailyHoursSum / 8 - actualWorkDays) > 0.5;
    if (isDailyMismatch) {
      warnings.push(
        `Tổng công (${actualWorkDays}) lệch so với tổng giờ các ngày/8 (${(dailyHoursSum / 8).toFixed(1)}) quá 0.5 công`
      );
    }

    const effectiveWorkDays = Math.min(actualWorkDays, standardWorkDays);

    // Nghỉ (ngày) & Nghỉ (giờ)
    // Quy tắc: Nếu file không có cột nghỉ thì tự tính leaveDays = max(0, công chuẩn - công thực tế), leaveHours = leaveDays * 8
    let leaveDays = 0;
    let leaveHours = 0;

    if (leaveDaysCol > 0) {
      const lDaysParsed = parseNumericWithStatus(getRawCellValue(row.getCell(leaveDaysCol)));
      if (lDaysParsed.isInvalid) {
        warnings.push(`Ô Nghỉ (ngày) không đọc được giá trị số ('${lDaysParsed.rawText}')`);
        leaveDays = Math.max(0, Number((standardWorkDays - actualWorkDays).toFixed(2)));
      } else if (!lDaysParsed.isEmpty) {
        leaveDays = lDaysParsed.value;
      } else {
        leaveDays = Math.max(0, Number((standardWorkDays - actualWorkDays).toFixed(2)));
      }
    } else {
      leaveDays = Math.max(0, Number((standardWorkDays - actualWorkDays).toFixed(2)));
    }

    if (leaveHoursCol > 0) {
      const lHoursParsed = parseNumericWithStatus(getRawCellValue(row.getCell(leaveHoursCol)));
      if (lHoursParsed.isInvalid) {
        warnings.push(`Ô Nghỉ (giờ) không đọc được giá trị số ('${lHoursParsed.rawText}')`);
        leaveHours = Number((leaveDays * 8).toFixed(2));
      } else if (!lHoursParsed.isEmpty) {
        leaveHours = lHoursParsed.value;
      } else {
        leaveHours = Number((leaveDays * 8).toFixed(2));
      }
    } else {
      leaveHours = Number((leaveDays * 8).toFixed(2));
    }

    parsedRows.push({
      rowNumber: r,
      employeeCode: codeStr,
      fullName,
      department,
      actualWorkDays,
      standardWorkDays,
      effectiveWorkDays,
      leaveDays,
      leaveHours,
      overtimeHours,
      dailyHoursSum,
      hasStandardWorkDaysInFile,
      warnings,
      isOverStandard,
      isDailyMismatch,
      isDuplicateInFile
    });
  }

  const globalWarnings: string[] = [];
  if (duplicateCodesInFile.length > 0) {
    globalWarnings.push(`Phát hiện ${duplicateCodesInFile.length} mã nhân viên xuất hiện nhiều lần trong Bảng 1`);
  }
  if (!extractedFromTitle) {
    globalWarnings.push(
      `Không nhận diện được 'THÁNG ... NĂM ...' trong tiêu đề, mặc định chọn Tháng ${month}/${year}. Bạn có thể chỉnh lại tháng/năm trước khi áp dụng.`
    );
  }

  return {
    fileName: file.name,
    month,
    year,
    extractedFromTitle,
    defaultStandardWorkDays,
    rows: parsedRows,
    totalEmployees: parsedRows.length,
    duplicateCodesInFile,
    warnings: globalWarnings
  };
}
