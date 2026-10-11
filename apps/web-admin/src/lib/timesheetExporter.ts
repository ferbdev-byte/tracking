import ExcelJS from 'exceljs';

export interface TimesheetSummaryItem {
  userId: string;
  employeeCode: string;
  fullName: string;
  department: string;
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
    const row = summarySheet.addRow({
      stt: index + 1,
      employeeCode: item.employeeCode,
      fullName: item.fullName,
      department: item.department,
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
      } else if (colNumber === 3 || colNumber === 4) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      }

      // Numbers format
      if (colNumber === 7 || colNumber === 8) {
        cell.numFmt = '#,##0.00';
      } else if (colNumber >= 5) {
        cell.numFmt = '#,##0';
      }
    });

    // Alternate background for readability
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
    { header: 'Trạng thái / Ghi chú', key: 'statusNote', width: 22 },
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

    const row = detailSheet.addRow({
      stt: index + 1,
      date: formatDateVN(item.date),
      employeeCode: item.employeeCode,
      fullName: item.fullName,
      department: item.department,
      checkinTime: item.checkinTime || '-',
      checkoutTime: item.checkoutTime || '-',
      isLate: item.isLate ? 'Có' : 'Không',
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
      } else if (isLate && colNumber === 8) {
        cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'DC2626' } };
      } else if (item.isForgotEndShift && colNumber === 7) {
        cell.font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: 'D97706' } };
      }
    });

    if (!isLeave && index % 2 === 1) {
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
