import type ExcelJS from 'exceljs';

async function getExcelJS() {
  const ExcelJSModule = await import('exceljs');
  return ((ExcelJSModule as any).default || ExcelJSModule) as typeof import('exceljs');
}

export interface TimesheetSummaryItem {
  userId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  attendanceMode?: string;
  attendanceExemptNote?: string | null;
  hideAttendanceMode?: boolean;
  totalWorkDays: number;
  lateCount: number;
  totalWorkHours: number;
  totalOvertimeHours: number;
  approvedLeaveDays: number;
  unauthorizedLeaveDays: number;
  forgotEndShiftDays: number;
}

export interface TimesheetDetailItem {
  date: string; // YYYY-MM-DD
  userId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  checkinTime: string | null;
  checkoutTime: string | null;
  isLate: boolean;
  workHours: number;
  overtimeHours: number;
  locationName: string;
  leaveType: string | null;
  isForgotEndShift: boolean;
  statusNote: string;
  attendanceMode?: string;
  hideAttendanceMode?: boolean;
}

export interface TimesheetExportData {
  summary: TimesheetSummaryItem[];
  details: TimesheetDetailItem[];
  meta: {
    startDate: string;
    endDate: string;
    totalUsers: number;
    generatedAt: string;
  };
}

/**
 * Format YYYY-MM-DD sang DD/MM/YYYY
 */
function formatDateVN(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

/**
 * Tạo và tải file Excel chấm công (.xlsx)
 */
export async function downloadTimesheetExcel(
  data: TimesheetExportData,
  fileName?: string
): Promise<void> {
  const ExcelJS = await getExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tracking System';
  workbook.lastModifiedBy = 'Admin';
  workbook.created = new Date();
  workbook.modified = new Date();

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: '1E3A8A' }, // Navy blue
  };

  const headerFont: Partial<ExcelJS.Font> = {
    name: 'Segoe UI',
    size: 11,
    bold: true,
    color: { argb: 'FFFFFF' },
  };

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  /* ════════════════════════════════════════════════════════
     1. SHEET "TỔNG HỢP"
     ════════════════════════════════════════════════════════ */
  const summarySheet = workbook.addWorksheet('Tổng hợp', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  summarySheet.columns = [
    { header: 'STT', key: 'stt', width: 8 },
    { header: 'Mã NV', key: 'employeeCode', width: 14 },
    { header: 'Họ và tên', key: 'fullName', width: 26 },
    { header: 'Phòng ban', key: 'department', width: 20 },
    { header: 'Chế độ chấm công', key: 'attendanceModeLabel', width: 30 },
    { header: 'Số ngày công', key: 'totalWorkDays', width: 16 },
    { header: 'Số lần đi trễ', key: 'lateCount', width: 16 },
    { header: 'Tổng giờ làm (h)', key: 'totalWorkHours', width: 18 },
    { header: 'Tổng giờ tăng ca (h)', key: 'totalOvertimeHours', width: 20 },
    { header: 'Nghỉ phép duyệt', key: 'approvedLeaveDays', width: 18 },
    { header: 'Vắng không phép', key: 'unauthorizedLeaveDays', width: 18 },
    { header: 'Quên kết thúc ca', key: 'forgotEndShiftDays', width: 18 },
  ];

  // Style header row
  const sumHeaderRow = summarySheet.getRow(1);
  sumHeaderRow.height = 28;
  sumHeaderRow.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = thinBorder;
  });

  // Add data rows
  data.summary.forEach((item, index) => {
    const hasAttendanceMode = Boolean(item.attendanceMode) && !item.hideAttendanceMode;
    const isExempt = hasAttendanceMode && item.attendanceMode === 'EXEMPT';
    const attendanceModeLabel = !hasAttendanceMode
      ? ''
      : isExempt
        ? (item.attendanceExemptNote ? `Miễn chấm công (${item.attendanceExemptNote})` : 'Miễn chấm công (Founder duyệt)')
        : 'Tiêu chuẩn';

    const row = summarySheet.addRow({
      stt: index + 1,
      employeeCode: (item.employeeCode || '').toUpperCase(),
      fullName: item.fullName,
      department: item.department || '',
      attendanceModeLabel,
      totalWorkDays: item.totalWorkDays,
      lateCount: item.lateCount,
      totalWorkHours: Number(item.totalWorkHours.toFixed(2)),
      totalOvertimeHours: Number(item.totalOvertimeHours.toFixed(2)),
      approvedLeaveDays: item.approvedLeaveDays,
      unauthorizedLeaveDays: item.unauthorizedLeaveDays,
      forgotEndShiftDays: item.forgotEndShiftDays,
    });

    row.height = 22;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Segoe UI', size: 10 };
      cell.border = thinBorder;

      // Alignments
      if (colNumber === 1 || colNumber === 2) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 3 || colNumber === 4 || colNumber === 5) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      }

      // Numbers format
      if (colNumber === 8 || colNumber === 9) {
        cell.numFmt = '#,##0.00';
      } else if (colNumber >= 6) {
        cell.numFmt = '#,##0';
      }

      // Highlight exempt mode
      if (isExempt && colNumber === 5) {
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: '047857' } };
      }
    });

    // Alternate background for readability, or subtle green for exempt
    if (isExempt) {
      row.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'F0FDF4' }, // very light mint green
        };
      });
    } else if (index % 2 === 1) {
      row.eachCell((cell) => {
        if (!cell.fill || (cell.fill as any).type !== 'pattern') {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'F8FAFC' },
          };
        }
      });
    }
  });

  /* ════════════════════════════════════════════════════════
     2. SHEET "CHI TIẾT NGÀY"
     ════════════════════════════════════════════════════════ */
  const detailSheet = workbook.addWorksheet('Chi tiết ngày', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  detailSheet.columns = [
    { header: 'STT', key: 'stt', width: 8 },
    { header: 'Ngày', key: 'date', width: 14 },
    { header: 'Mã NV', key: 'employeeCode', width: 14 },
    { header: 'Họ và tên', key: 'fullName', width: 26 },
    { header: 'Phòng ban', key: 'department', width: 18 },
    { header: 'Giờ vào', key: 'checkinTime', width: 12 },
    { header: 'Giờ ra', key: 'checkoutTime', width: 12 },
    { header: 'Trễ', key: 'isLate', width: 10 },
    { header: 'Giờ làm (h)', key: 'workHours', width: 14 },
    { header: 'Giờ tăng ca (h)', key: 'overtimeHours', width: 16 },
    { header: 'Điểm check-in', key: 'locationName', width: 22 },
    { header: 'Trạng thái / Ghi chú', key: 'statusNote', width: 28 },
  ];

  // Style header row
  const detHeaderRow = detailSheet.getRow(1);
  detHeaderRow.height = 28;
  detHeaderRow.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = thinBorder;
  });

  // Add detail rows
  data.details.forEach((item, index) => {
    const isLeave = item.leaveType === 'P';
    const isLate = item.isLate;
    const isExempt = item.attendanceMode === 'EXEMPT' || item.statusNote.includes('Miễn chấm công');

    const row = detailSheet.addRow({
      stt: index + 1,
      date: formatDateVN(item.date),
      employeeCode: (item.employeeCode || '').toUpperCase(),
      fullName: item.fullName,
      department: item.department || '',
      checkinTime: item.checkinTime || '-',
      checkoutTime: item.checkoutTime || '-',
      isLate: isExempt ? 'Không' : (item.isLate ? 'Có' : 'Không'),
      workHours: Number(item.workHours.toFixed(2)),
      overtimeHours: Number(item.overtimeHours.toFixed(2)),
      locationName: item.locationName,
      statusNote: isLeave ? 'P' : item.statusNote,
    });

    row.height = 22;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Segoe UI', size: 10 };
      cell.border = thinBorder;

      if (colNumber === 1 || colNumber === 2 || colNumber === 3 || colNumber === 6 || colNumber === 7 || colNumber === 8) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 4 || colNumber === 5 || colNumber === 11 || colNumber === 12) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      }

      if (colNumber === 9 || colNumber === 10) {
        cell.numFmt = '#,##0.00';
      }

      // Highlight special statuses
      if (isLeave) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'EFF6FF' }, // light blue
        };
      } else if (isExempt) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'F0FDF4' }, // subtle mint green for exempt
        };
        if (colNumber === 12) {
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: '047857' } };
        }
      } else if (isLate && colNumber === 8) {
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'DC2626' } };
      } else if (item.isForgotEndShift && colNumber === 7) {
        cell.font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: 'D97706' } };
      }
    });

    if (!isLeave && !isExempt && index % 2 === 1) {
      row.eachCell((cell) => {
        if (!cell.fill || (cell.fill as any).type !== 'pattern') {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'F8FAFC' },
          };
        }
      });
    }
  });

  // Export to Blob and trigger download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const finalName = fileName || `Bang_Cham_Cong_${data.meta.startDate}_den_${data.meta.endDate}.xlsx`;
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.URL.revokeObjectURL(url);
}

export interface PeriodReportSummaryData {
  meta: {
    from: string;
    to: string;
    groupBy: 'user' | 'team' | 'department';
    totalCount: number;
    generatedAt: string;
  };
  overview: {
    totalWorkHours: number;
    lateCount: number;
    onTimeRate: number;
    totalOvertimeHours: number;
    approvedLeaveDays: number;
    unauthorizedLeaveDays: number;
    forgotEndShiftDays: number;
  };
  dailyTrends: Array<{
    date: string;
    workHours: number;
    overtimeHours: number;
    lateCount: number;
  }>;
  breakdown: Array<{
    key: string;
    label: string;
    code?: string;
    department?: string;
    memberCount?: number;
    totalWorkDays: number;
    totalWorkHours: number;
    totalOvertimeHours: number;
    lateCount: number;
    onTimeRate: number;
    approvedLeaveDays: number;
    unauthorizedLeaveDays: number;
    forgotEndShiftDays: number;
  }>;
  notes?: string[];
}

/**
 * Tạo và tải file Excel báo cáo tổng hợp tuần / tháng (.xlsx)
 */
export async function downloadPeriodSummaryExcel(
  data: PeriodReportSummaryData,
  fileName?: string
): Promise<void> {
  const ExcelJS = await getExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Tracking System';
  workbook.lastModifiedBy = 'Admin';
  workbook.created = new Date();
  workbook.modified = new Date();

  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: '1E3A8A' },
  };

  const headerFont: Partial<ExcelJS.Font> = {
    name: 'Segoe UI',
    size: 11,
    bold: true,
    color: { argb: 'FFFFFF' },
  };

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'CBD5E1' } },
    left: { style: 'thin', color: { argb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'CBD5E1' } },
    right: { style: 'thin', color: { argb: 'CBD5E1' } },
  };

  // Sheet 1: Tổng hợp phân nhóm
  const groupLabel = data.meta.groupBy === 'user' ? 'Nhân viên' : data.meta.groupBy === 'team' ? 'Đội nhóm' : 'Phòng ban';
  const summarySheet = workbook.addWorksheet(`Tổng hợp ${groupLabel}`, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const columns: Partial<ExcelJS.Column>[] = [
    { header: 'STT', key: 'stt', width: 8 },
    { header: groupLabel, key: 'label', width: 28 },
  ];

  if (data.meta.groupBy === 'user') {
    columns.push(
      { header: 'Mã NV', key: 'code', width: 14 },
      { header: 'Phòng ban', key: 'department', width: 20 }
    );
  } else {
    columns.push({ header: 'Số thành viên', key: 'memberCount', width: 14 });
  }

  columns.push(
    { header: 'Số ngày công', key: 'totalWorkDays', width: 15 },
    { header: 'Số lần trễ', key: 'lateCount', width: 14 },
    { header: 'Tỷ lệ đúng giờ (%)', key: 'onTimeRate', width: 18 },
    { header: 'Tổng giờ làm (h)', key: 'totalWorkHours', width: 18 },
    { header: 'Giờ tăng ca (h)', key: 'totalOvertimeHours', width: 18 },
    { header: 'Nghỉ phép', key: 'approvedLeaveDays', width: 14 },
    { header: 'Vắng không phép', key: 'unauthorizedLeaveDays', width: 16 },
    { header: 'Quên kết ca', key: 'forgotEndShiftDays', width: 14 }
  );

  summarySheet.columns = columns;

  const headerRow = summarySheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = thinBorder;
  });

  data.breakdown.forEach((item, index) => {
    const rowData: Record<string, any> = {
      stt: index + 1,
      label: item.label,
      totalWorkDays: item.totalWorkDays,
      lateCount: item.lateCount,
      onTimeRate: item.onTimeRate,
      totalWorkHours: Number(item.totalWorkHours.toFixed(2)),
      totalOvertimeHours: Number(item.totalOvertimeHours.toFixed(2)),
      approvedLeaveDays: item.approvedLeaveDays,
      unauthorizedLeaveDays: item.unauthorizedLeaveDays,
      forgotEndShiftDays: item.forgotEndShiftDays,
    };

    if (data.meta.groupBy === 'user') {
      rowData.code = item.code || '-';
      rowData.department = item.department || '-';
    } else {
      rowData.memberCount = item.memberCount || 0;
    }

    const row = summarySheet.addRow(rowData);
    row.height = 22;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Segoe UI', size: 10 };
      cell.border = thinBorder;

      if (colNumber === 1 || (data.meta.groupBy === 'user' && colNumber === 3)) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 2 || (data.meta.groupBy === 'user' && colNumber === 4)) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      }

      if (colNumber >= 5) {
        cell.numFmt = '#,##0.00';
      }
    });

    if (index % 2 === 1) {
      row.eachCell((cell) => {
        if (!cell.fill || (cell.fill as any).type !== 'pattern') {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'F8FAFC' },
          };
        }
      });
    }
  });

  // Sheet 2: Biểu đồ theo ngày
  if (data.dailyTrends && data.dailyTrends.length > 0) {
    const trendSheet = workbook.addWorksheet('Biểu đồ theo ngày', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    trendSheet.columns = [
      { header: 'STT', key: 'stt', width: 8 },
      { header: 'Ngày', key: 'date', width: 14 },
      { header: 'Tổng giờ làm (h)', key: 'workHours', width: 18 },
      { header: 'Giờ tăng ca (h)', key: 'overtimeHours', width: 18 },
      { header: 'Số lượt trễ', key: 'lateCount', width: 14 },
    ];

    const tHeader = trendSheet.getRow(1);
    tHeader.height = 28;
    tHeader.eachCell((cell) => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = thinBorder;
    });

    data.dailyTrends.forEach((day, index) => {
      const row = trendSheet.addRow({
        stt: index + 1,
        date: formatDateVN(day.date),
        workHours: Number(day.workHours.toFixed(2)),
        overtimeHours: Number(day.overtimeHours.toFixed(2)),
        lateCount: day.lateCount,
      });
      row.height = 22;
      row.eachCell((cell, colNumber) => {
        cell.font = { name: 'Segoe UI', size: 10 };
        cell.border = thinBorder;
        if (colNumber === 1 || colNumber === 2) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        }
        if (colNumber === 3 || colNumber === 4) {
          cell.numFmt = '#,##0.00';
        } else if (colNumber === 5) {
          cell.numFmt = '#,##0';
        }
      });

      if (index % 2 === 1) {
        row.eachCell((cell) => {
          if (!cell.fill || (cell.fill as any).type !== 'pattern') {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'F8FAFC' },
            };
          }
        });
      }
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const finalName = fileName || `Bao_Cao_${groupLabel}_${data.meta.from}_den_${data.meta.to}.xlsx`;
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.URL.revokeObjectURL(url);
}
