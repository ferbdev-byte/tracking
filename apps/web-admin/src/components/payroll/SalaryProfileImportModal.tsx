'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Search,
  FileSpreadsheet,
  Upload,
  Download,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Save,
  RotateCcw,
  Sparkles,
  Info,
  Check,
  ChevronRight,
  User,
  SlidersHorizontal,
  Table as TableIcon
} from 'lucide-react';
import {
  getSalaryProfilesApi,
  bulkUpsertSalaryProfilesApi,
  previewSalaryProfilesApi,
  SalaryProfileEmployee,
  PreviewSalaryProfileRow,
  PreviewSalaryProfilesResult
} from '@/lib/payrollApi';
import { useToast } from '@/components/providers/ToastProvider';

interface Props {
  onClose: () => void;
  onSuccess: () => void;
}

async function getExcelJS() {
  const ExcelJSModule = await import('exceljs');
  return ((ExcelJSModule as any).default || ExcelJSModule) as typeof import('exceljs');
}

/**
 * Format số tiền VND phân cách hàng nghìn (ví dụ: 8.000.000)
 */
function formatVNDDisplay(val: number | null | undefined): string {
  if (val == null || isNaN(val)) return '0';
  return Math.floor(val).toLocaleString('vi-VN');
}

/**
 * Làm sạch chuỗi người dùng gõ hoặc dán thành số nguyên không âm
 * Chấp nhận cả "8.000.000", "8,000,000", "8000000"
 */
function parseCleanMoney(raw: string | number | null | undefined): number {
  if (raw == null) return 0;
  if (typeof raw === 'number') return isNaN(raw) || raw < 0 ? 0 : Math.floor(raw);
  const cleaned = String(raw).replace(/[^\d]/g, '');
  const num = parseInt(cleaned, 10);
  return isNaN(num) || num < 0 ? 0 : num;
}

/**
 * Parser dán text thông minh:
 * Tự động phân tách bằng Tab, dấu phẩy, chấm phẩy hoặc khoảng trắng (space)
 * Tự bỏ header, tự loại bỏ dấu chấm/phẩy trong số tiền
 */
function parsePastedSalaryText(text: string): Array<{
  employeeCode: string;
  baseSalary: number;
  positionBonus: number;
  responsibilityBonus: number;
  note?: string;
}> {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: Array<{
    employeeCode: string;
    baseSalary: number;
    positionBonus: number;
    responsibilityBonus: number;
    note?: string;
  }> = [];

  for (const line of lines) {
    let tokens: string[] = [];
    if (line.includes('\t')) {
      tokens = line.split('\t').map((t) => t.trim());
    } else if (line.includes(';')) {
      tokens = line.split(';').map((t) => t.trim());
    } else if (line.includes(',')) {
      tokens = line.split(',').map((t) => t.trim());
    } else {
      tokens = line.split(/\s+/).map((t) => t.trim());
    }

    tokens = tokens.filter((t) => t !== '');
    if (tokens.length === 0) continue;

    const rawCode = tokens[0];
    const lowerCode = rawCode.toLowerCase();

    // Bỏ qua dòng header nếu có
    if (
      lowerCode === 'mã nv' ||
      lowerCode === 'manv' ||
      lowerCode === 'mã' ||
      lowerCode === 'code' ||
      lowerCode === 'stt' ||
      lowerCode.startsWith('mã nhân') ||
      lowerCode.includes('employee')
    ) {
      continue;
    }

    const baseSalary = parseCleanMoney(tokens[1]);
    const positionBonus = parseCleanMoney(tokens[2]);
    const responsibilityBonus = parseCleanMoney(tokens[3]);
    const note = tokens.slice(4).join(' ').trim() || undefined;

    parsed.push({
      employeeCode: rawCode,
      baseSalary,
      positionBonus,
      responsibilityBonus,
      note
    });
  }

  return parsed;
}

export default function SalaryProfileImportModal({ onClose, onSuccess }: Props) {
  const { showToast } = useToast();

  // Chế độ: 'DIRECT_EDIT' (Bảng chỉnh trực tiếp) | 'EXCEL_IMPORT' (Nhập từ file/dán Excel)
  const [activeTab, setActiveTab] = useState<'DIRECT_EDIT' | 'EXCEL_IMPORT'>('DIRECT_EDIT');

  // Danh sách nhân viên từ Backend
  const [employees, setEmployees] = useState<SalaryProfileEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');

  // Bộ lọc
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMissingOnly, setFilterMissingOnly] = useState(false);

  // Trạng thái chỉnh sửa trực tiếp (keyed by userId)
  const [editedRows, setEditedRows] = useState<
    Record<
      string,
      {
        baseSalary: number;
        positionBonus: number;
        responsibilityBonus: number;
        note: string;
      }
    >
  >({});
  const [isSavingDirect, setIsSavingDirect] = useState(false);

  // Trạng thái Excel Import (phụ)
  const [pasteText, setPasteText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [previewResult, setPreviewResult] = useState<PreviewSalaryProfilesResult | null>(null);
  const [isValidatingPreview, setIsValidatingPreview] = useState(false);
  const [isSubmittingImport, setIsSubmittingImport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Tải danh sách hồ sơ từ backend
  const fetchProfiles = async () => {
    setLoading(true);
    setProfileError('');
    try {
      const res = await getSalaryProfilesApi();
      setEmployees(res.data || []);
      setEditedRows({});
    } catch (err: any) {
      setProfileError(err.message || 'Không thể tải danh sách hồ sơ lương');
      showToast(err.message || 'Không thể tải danh sách hồ sơ lương', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfiles();
  }, []);

  // Lọc danh sách nhân viên theo search và filter
  const filteredEmployees = useMemo(() => {
    let result = employees;
    if (filterMissingOnly) {
      result = result.filter((e) => !e.hasProfile);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (e) =>
          e.fullName?.toLowerCase().includes(q) ||
          e.employeeCode?.toLowerCase().includes(q) ||
          e.department?.toLowerCase().includes(q)
      );
    }
    return result;
  }, [employees, filterMissingOnly, searchQuery]);

  // Đếm số dòng đã sửa đổi
  const dirtyCount = Object.keys(editedRows).length;

  // Cảnh báo khi đóng modal mà còn thay đổi chưa lưu
  const handleClose = () => {
    if (dirtyCount > 0) {
      if (!confirm(`Bạn có ${dirtyCount} thay đổi chưa lưu. Bạn có chắc muốn đóng và hủy các thay đổi này?`)) {
        return;
      }
    }
    onClose();
  };

  // Cập nhật giá trị ô input trong bảng trực tiếp
  const handleCellChange = (
    userId: string,
    field: 'baseSalary' | 'positionBonus' | 'responsibilityBonus' | 'note',
    value: string
  ) => {
    const emp = employees.find((e) => e.userId === userId);
    if (!emp) return;

    const currentEdit = editedRows[userId] || {
      baseSalary: emp.baseSalary,
      positionBonus: emp.positionBonus,
      responsibilityBonus: emp.responsibilityBonus,
      note: emp.note || ''
    };

    let updatedEdit = { ...currentEdit };

    if (field === 'note') {
      updatedEdit.note = value;
    } else {
      updatedEdit[field] = parseCleanMoney(value);
    }

    // Kiểm tra xem dòng này có thực sự khác giá trị ban đầu không
    const isUnchanged =
      updatedEdit.baseSalary === emp.baseSalary &&
      updatedEdit.positionBonus === emp.positionBonus &&
      updatedEdit.responsibilityBonus === emp.responsibilityBonus &&
      (updatedEdit.note || '') === (emp.note || '');

    setEditedRows((prev) => {
      const next = { ...prev };
      if (isUnchanged) {
        delete next[userId];
      } else {
        next[userId] = updatedEdit;
      }
      return next;
    });
  };

  // Hủy mọi thay đổi trong bảng trực tiếp
  const handleDiscardChanges = () => {
    if (dirtyCount === 0) return;
    if (confirm('Khôi phục toàn bộ các ô về giá trị ban đầu?')) {
      setEditedRows({});
    }
  };

  // Lưu các dòng đã sửa trong bảng trực tiếp
  const handleSaveDirect = async () => {
    if (dirtyCount === 0) return;

    const rowsToSave = Object.entries(editedRows).map(([userId, val]) => {
      const emp = employees.find((e) => e.userId === userId);
      return {
        userId,
        employeeCode: emp?.employeeCode,
        baseSalary: val.baseSalary,
        positionBonus: val.positionBonus,
        responsibilityBonus: val.responsibilityBonus,
        note: val.note || null
      };
    });

    setIsSavingDirect(true);
    try {
      const res = await bulkUpsertSalaryProfilesApi(rowsToSave);
      showToast(
        `Đã lưu thành công ${res.data.matchedCount} hồ sơ lương (${res.data.created} mới, ${res.data.updated} cập nhật)`,
        'success'
      );
      setEditedRows({});
      await fetchProfiles();
      onSuccess();
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi lưu hồ sơ lương', 'error');
    } finally {
      setIsSavingDirect(false);
    }
  };

  // Xuất file Excel mẫu có sẵn danh sách nhân viên
  const handleDownloadTemplate = async () => {
    try {
      const ExcelJS = await getExcelJS();
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('HoSoLuong');

      // Định nghĩa cột
      worksheet.columns = [
        { header: 'Mã NV', key: 'employeeCode', width: 14 },
        { header: 'Họ và tên', key: 'fullName', width: 26 },
        { header: 'Phòng ban', key: 'department', width: 20 },
        { header: 'Chức vụ', key: 'position', width: 18 },
        { header: 'Lương cơ bản (VND)', key: 'baseSalary', width: 22 },
        { header: 'Thưởng công việc (VND)', key: 'positionBonus', width: 24 },
        { header: 'Lương trách nhiệm (VND)', key: 'responsibilityBonus', width: 24 },
        { header: 'Ghi chú', key: 'note', width: 28 }
      ];

      // Header style
      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E293B' }
      };

      // Điền sẵn toàn bộ nhân viên hiện có
      employees.forEach((emp) => {
        const row = worksheet.addRow({
          employeeCode: emp.employeeCode || '',
          fullName: emp.fullName || '',
          department: emp.department || '',
          position: emp.position || '',
          baseSalary: emp.baseSalary || 0,
          positionBonus: emp.positionBonus || 0,
          responsibilityBonus: emp.responsibilityBonus || 0,
          note: emp.note || ''
        });

        // Định dạng số cho các cột tiền
        row.getCell('baseSalary').numFmt = '#,##0';
        row.getCell('positionBonus').numFmt = '#,##0';
        row.getCell('responsibilityBonus').numFmt = '#,##0';
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Bang_Ho_So_Luong_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast('Đã tải xuống file mẫu Excel thành công', 'success');
    } catch (err: any) {
      console.error('[excel] Error exporting template:', err);
      showToast('Không thể tạo file Excel mẫu', 'error');
    }
  };

  // Đọc file Excel upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFileName(file.name);
    setIsParsingExcel(true);
    setPreviewResult(null);

    try {
      let rawRows: Array<{
        employeeCode: string;
        baseSalary: number;
        positionBonus: number;
        responsibilityBonus: number;
        note?: string;
      }> = [];

      if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
        const text = await file.text();
        rawRows = parsePastedSalaryText(text);
      } else {
        const buffer = await file.arrayBuffer();
        const ExcelJS = await getExcelJS();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer);
        const worksheet = workbook.worksheets[0];

        if (worksheet) {
          worksheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return; // Bỏ qua header
            const cell1 = String(row.getCell(1).value || '').trim();
            const cell2 = String(row.getCell(2).value || '').trim();

            if (!cell1 && !cell2) return;

            let employeeCode = '';
            let baseSalary = 0;
            let positionBonus = 0;
            let responsibilityBonus = 0;
            let note: string | undefined;

            // Nếu file mẫu 8 cột: [Mã NV, Họ tên, Phòng ban, Chức vụ, Lương CB, Thưởng CV, Lương TN, Ghi chú]
            if (row.cellCount >= 5 && isNaN(Number(cell2)) && cell2.length > 0) {
              employeeCode = cell1;
              baseSalary = parseCleanMoney(String(row.getCell(5).value || '0'));
              positionBonus = parseCleanMoney(String(row.getCell(6).value || '0'));
              responsibilityBonus = parseCleanMoney(String(row.getCell(7).value || '0'));
              note = String(row.getCell(8).value || '').trim() || undefined;
            } else {
              // Định dạng tối giản: [Mã NV, Lương CB, Thưởng CV, Lương TN, Ghi chú]
              employeeCode = cell1;
              baseSalary = parseCleanMoney(String(row.getCell(2).value || '0'));
              positionBonus = parseCleanMoney(String(row.getCell(3).value || '0'));
              responsibilityBonus = parseCleanMoney(String(row.getCell(4).value || '0'));
              note = String(row.getCell(5).value || '').trim() || undefined;
            }

            if (employeeCode) {
              rawRows.push({ employeeCode, baseSalary, positionBonus, responsibilityBonus, note });
            }
          });
        }
      }

      if (rawRows.length === 0) {
        showToast('Không tìm thấy dữ liệu hợp lệ trong file', 'error');
        return;
      }

      await runPreview(rawRows);
    } catch (err: any) {
      console.error('[excel] Parse file error:', err);
      showToast('Lỗi khi đọc file Excel: ' + (err.message || ''), 'error');
    } finally {
      setIsParsingExcel(false);
    }
  };

  // Chạy preview validate dữ liệu từ backend
  const runPreview = async (
    rows: Array<{
      employeeCode: string;
      baseSalary: number;
      positionBonus: number;
      responsibilityBonus: number;
      note?: string;
    }>
  ) => {
    setIsValidatingPreview(true);
    try {
      const res = await previewSalaryProfilesApi(rows);
      setPreviewResult(res.data);
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi kiểm tra dữ liệu', 'error');
    } finally {
      setIsValidatingPreview(false);
    }
  };

  // Parse text dán từ clipboard
  const handleParsePastedText = async () => {
    if (!pasteText.trim()) {
      showToast('Vui lòng dán dữ liệu vào ô trước', 'error');
      return;
    }
    const rows = parsePastedSalaryText(pasteText);
    if (rows.length === 0) {
      showToast('Không thể nhận diện dòng dữ liệu nào. Vui lòng kiểm tra lại định dạng', 'error');
      return;
    }
    await runPreview(rows);
  };

  // Xác nhận import các dòng hợp lệ từ Preview
  const handleConfirmImport = async () => {
    if (!previewResult || previewResult.validCount === 0) return;

    const validRows = previewResult.rows
      .filter((r) => r.status === 'VALID')
      .map((r) => ({
        employeeCode: r.employeeCode,
        userId: r.userId,
        baseSalary: r.newValues.baseSalary,
        positionBonus: r.newValues.positionBonus,
        responsibilityBonus: r.newValues.responsibilityBonus,
        note: r.newValues.note
      }));

    setIsSubmittingImport(true);
    try {
      const res = await bulkUpsertSalaryProfilesApi(validRows);
      showToast(
        `Đã import thành công ${res.data.matchedCount} hồ sơ lương (${res.data.created} tạo mới, ${res.data.updated} cập nhật)`,
        'success'
      );
      setPreviewResult(null);
      setPasteText('');
      setSelectedFileName(null);
      await fetchProfiles();
      setActiveTab('DIRECT_EDIT');
      onSuccess();
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi thực hiện import', 'error');
    } finally {
      setIsSubmittingImport(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-md" onClick={handleClose} />

      <div
        className="relative z-10 w-full max-w-6xl max-h-[94vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white border border-white/10"
        style={{ background: 'var(--surface-glass, #13141f)' }}
      >
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <TableIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white tracking-wide">Hồ sơ lương nhân viên</h2>
                {dirtyCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                    {dirtyCount} thay đổi chưa lưu
                  </span>
                )}
              </div>
              <p className="text-xs text-white/50">
                Kế toán thiết lập mức lương một lần, cập nhật khi có thay đổi; không cần nhập lại mỗi kỳ.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab Switcher */}
            <div className="flex bg-black/40 p-1 rounded-xl border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('DIRECT_EDIT')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'DIRECT_EDIT'
                    ? 'bg-purple-600 text-white shadow-md'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                Bảng chỉnh trực tiếp
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('EXCEL_IMPORT')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'EXCEL_IMPORT'
                    ? 'bg-purple-600 text-white shadow-md'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Nhập từ Excel
              </button>
            </div>

            <button
              onClick={handleClose}
              className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors text-white/60 hover:text-white ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* MODAL BODY */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {activeTab === 'DIRECT_EDIT' ? (
            /* ============================================================== */
            /* TAB 1: BẢNG CHỈNH TRỰC TIẾP (CHÍNH) */
            /* ============================================================== */
            <div className="flex-1 flex flex-col overflow-hidden p-6 gap-4">
              {/* Thanh công cụ tìm kiếm và lọc */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-[280px]">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm theo tên, mã NV, phòng ban..."
                      className="w-full pl-9 pr-4 py-2 rounded-xl text-xs bg-white/5 border border-white/10 text-white placeholder-white/40 focus:outline-none focus:border-purple-500/60"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40 hover:text-white text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer select-none bg-white/5 px-3 py-2 rounded-xl border border-white/10 hover:bg-white/10 transition-colors">
                    <input
                      type="checkbox"
                      checked={filterMissingOnly}
                      onChange={(e) => setFilterMissingOnly(e.target.checked)}
                      className="rounded border-white/20 text-purple-600 focus:ring-0"
                    />
                    <span>Chỉ hiện chưa có hồ sơ ({employees.filter((e) => !e.hasProfile).length})</span>
                  </label>

                  <span className="text-xs text-white/40">
                    Hiển thị <strong>{filteredEmployees.length}</strong> / {employees.length} nhân viên
                  </span>
                </div>

                {/* Các nút hành động chính */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="px-3 py-2 rounded-xl text-xs font-medium text-white/80 bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-1.5 transition-all"
                    title="Xuất file Excel có sẵn danh sách nhân viên để chỉnh sửa offline"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-400" />
                    Tải file mẫu Excel
                  </button>

                  {dirtyCount > 0 && (
                    <button
                      type="button"
                      onClick={handleDiscardChanges}
                      disabled={isSavingDirect}
                      className="px-3 py-2 rounded-xl text-xs font-medium text-white/60 hover:text-white bg-white/5 hover:bg-red-500/20 border border-white/10 hover:border-red-500/30 flex items-center gap-1.5 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Hủy thay đổi
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveDirect}
                    disabled={dirtyCount === 0 || isSavingDirect}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg flex items-center gap-1.5 transition-all"
                  >
                    {isSavingDirect ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Đang lưu...
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        Lưu {dirtyCount > 0 ? `(${dirtyCount})` : ''} thay đổi
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Bảng nhân viên (Header cố định khi cuộn) */}
              <div className="flex-1 overflow-auto rounded-xl border border-white/10 bg-black/20">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#161726] border-b border-white/10 shadow-sm text-white/60">
                    <tr>
                      <th className="px-3.5 py-3 font-semibold w-12 text-center">STT</th>
                      <th className="px-3.5 py-3 font-semibold min-w-[200px]">Họ và tên</th>
                      <th className="px-3.5 py-3 font-semibold w-28">Mã NV</th>
                      <th className="px-3.5 py-3 font-semibold min-w-[140px] text-right">Lương cơ bản (đ)</th>
                      <th className="px-3.5 py-3 font-semibold min-w-[140px] text-right">Thưởng công việc (đ)</th>
                      <th className="px-3.5 py-3 font-semibold min-w-[140px] text-right">Lương trách nhiệm (đ)</th>
                      <th className="px-3.5 py-3 font-semibold min-w-[130px] text-right">Tổng danh nghĩa (đ)</th>
                      <th className="px-3.5 py-3 font-semibold min-w-[180px]">Ghi chú</th>
                      <th className="px-3.5 py-3 font-semibold w-24 text-center">Hồ sơ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-white/40">
                          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-purple-400" />
                          Đang tải danh sách nhân viên...
                        </td>
                      </tr>
                    ) : filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-white/40">
                          {profileError || (employees.length === 0 ? 'Chưa có nhân viên để thiết lập. Quản trị hệ thống cần chuẩn bị tài khoản và mã nhân viên; kế toán sẽ nhập mức lương tại đây.' : 'Không có nhân viên khớp bộ lọc. Hãy xóa từ khóa hoặc tắt bộ lọc hồ sơ.')}
                          {profileError && <button type="button" onClick={fetchProfiles} className="block mx-auto mt-3 text-purple-300 underline">Thử tải lại danh sách</button>}
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp, index) => {
                        const edit = editedRows[emp.userId];
                        const isDirty = Boolean(edit);

                        const currentBase = isDirty ? edit.baseSalary : emp.baseSalary;
                        const currentPos = isDirty ? edit.positionBonus : emp.positionBonus;
                        const currentResp = isDirty ? edit.responsibilityBonus : emp.responsibilityBonus;
                        const currentNote = isDirty ? edit.note : emp.note || '';
                        const currentTotal = currentBase + currentPos + currentResp;

                        return (
                          <tr
                            key={emp.userId}
                            className={`transition-colors hover:bg-white/[0.03] ${
                              isDirty ? 'bg-amber-500/[0.06]' : ''
                            }`}
                          >
                            {/* STT */}
                            <td className="px-3.5 py-2.5 text-center text-white/40 font-mono">
                              {index + 1}
                            </td>

                            {/* Họ tên + Phòng ban */}
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-white/70 text-xs font-semibold flex-shrink-0">
                                  {emp.fullName?.slice(0, 1) || 'U'}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-medium text-white truncate">{emp.fullName || '—'}</p>
                                  <p className="text-[11px] text-white/40 truncate">
                                    {emp.department || 'Chưa phân phòng'} {emp.position ? `• ${emp.position}` : ''}
                                  </p>
                                </div>
                              </div>
                            </td>

                            {/* Mã NV */}
                            <td className="px-3.5 py-2.5 font-mono text-purple-300 font-semibold">
                              {emp.employeeCode || '—'}
                            </td>

                            {/* Ô nhập: Lương cơ bản */}
                            <td className="px-2 py-1.5 text-right">
                              <input
                                type="text"
                                value={formatVNDDisplay(currentBase)}
                                onChange={(e) => handleCellChange(emp.userId, 'baseSalary', e.target.value)}
                                className={`w-full text-right font-mono px-2.5 py-1.5 rounded-lg text-xs bg-white/5 text-white focus:outline-none focus:ring-1 focus:ring-purple-500 transition-all ${
                                  isDirty && currentBase !== emp.baseSalary
                                    ? 'border border-amber-400/60 bg-amber-500/10 text-amber-200'
                                    : 'border border-white/10'
                                }`}
                              />
                            </td>

                            {/* Ô nhập: Thưởng công việc */}
                            <td className="px-2 py-1.5 text-right">
                              <input
                                type="text"
                                value={formatVNDDisplay(currentPos)}
                                onChange={(e) => handleCellChange(emp.userId, 'positionBonus', e.target.value)}
                                className={`w-full text-right font-mono px-2.5 py-1.5 rounded-lg text-xs bg-white/5 text-white focus:outline-none focus:ring-1 focus:ring-purple-500 transition-all ${
                                  isDirty && currentPos !== emp.positionBonus
                                    ? 'border border-amber-400/60 bg-amber-500/10 text-amber-200'
                                    : 'border border-white/10'
                                }`}
                              />
                            </td>

                            {/* Ô nhập: Lương trách nhiệm */}
                            <td className="px-2 py-1.5 text-right">
                              <input
                                type="text"
                                value={formatVNDDisplay(currentResp)}
                                onChange={(e) => handleCellChange(emp.userId, 'responsibilityBonus', e.target.value)}
                                className={`w-full text-right font-mono px-2.5 py-1.5 rounded-lg text-xs bg-white/5 text-white focus:outline-none focus:ring-1 focus:ring-purple-500 transition-all ${
                                  isDirty && currentResp !== emp.responsibilityBonus
                                    ? 'border border-amber-400/60 bg-amber-500/10 text-amber-200'
                                    : 'border border-white/10'
                                }`}
                              />
                            </td>

                            {/* Tự tính: Tổng danh nghĩa */}
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-400">
                              {formatVNDDisplay(currentTotal)}đ
                            </td>

                            {/* Ô nhập: Ghi chú */}
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={currentNote}
                                onChange={(e) => handleCellChange(emp.userId, 'note', e.target.value)}
                                placeholder="Ghi chú..."
                                className={`w-full px-2.5 py-1.5 rounded-lg text-xs bg-white/5 text-white placeholder-white/30 focus:outline-none focus:ring-1 focus:ring-purple-500 transition-all ${
                                  isDirty && (currentNote || '') !== (emp.note || '')
                                    ? 'border border-amber-400/60 bg-amber-500/10'
                                    : 'border border-white/10'
                                }`}
                              />
                            </td>

                            {/* Trạng thái hồ sơ */}
                            <td className="px-3.5 py-2.5 text-center">
                              {isDirty ? (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  Đã sửa
                                </span>
                              ) : emp.hasProfile ? (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                  Đã có
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-medium bg-rose-500/10 text-rose-300 border border-rose-500/20">
                                  Chưa có
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer tóm tắt */}
              <div className="flex items-center justify-between text-xs text-white/50 pt-1 border-t border-white/5">
                <div className="flex items-center gap-4">
                  <span>💡 Gõ số trực tiếp vào ô, hệ thống tự động định dạng và tính tổng.</span>
                  {dirtyCount > 0 && (
                    <span className="text-amber-400 font-medium">
                      ⚠️ Bạn có {dirtyCount} nhân viên đã chỉnh sửa chưa lưu.
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-4 py-2 rounded-xl text-xs font-medium text-white/60 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                  >
                    Đóng
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveDirect}
                    disabled={dirtyCount === 0 || isSavingDirect}
                    className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg transition-all"
                  >
                    {isSavingDirect ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ============================================================== */
            /* TAB 2: NHẬP TỪ EXCEL / DÁN BẢNG TÍNH (PHỤ) */
            /* ============================================================== */
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* Hướng dẫn ngắn gọn (tối đa 1-2 dòng) */}
              <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-between gap-4">
                <div className="text-xs text-purple-200">
                  <p className="font-semibold text-white">Nhập hồ sơ lương hàng loạt qua file Excel hoặc dán text:</p>
                  <p className="text-purple-300/80 mt-0.5">
                    Hỗ trợ file .xlsx/.csv hoặc dán các cột: <strong>Mã NV | Lương CB | Thưởng CV | Lương TN | Ghi chú</strong>. Phân cách bằng Tab, dấu phẩy hoặc khoảng trắng.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-purple-600/80 hover:bg-purple-600 border border-purple-400/30 flex items-center gap-1.5 flex-shrink-0 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải file mẫu (.xlsx)
                </button>
              </div>

              {/* Khu vực chọn file & Dán text */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Upload file */}
                <div className="p-4 rounded-xl border border-white/10 bg-white/[0.02] flex flex-col justify-between">
                  <div>
                    <label className="text-xs font-semibold text-white/80 block mb-1">Cách 1: Chọn file Excel / CSV</label>
                    <p className="text-[11px] text-white/40 mb-3">Hỗ trợ định dạng .xlsx, .xls, .csv</p>

                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isParsingExcel}
                      className="w-full py-6 rounded-xl border border-dashed border-white/20 hover:border-purple-400/60 bg-white/5 hover:bg-white/10 flex flex-col items-center justify-center gap-2 transition-all"
                    >
                      <Upload className="w-6 h-6 text-purple-400" />
                      <span className="text-xs font-medium text-white/80">
                        {isParsingExcel ? 'Đang đọc file...' : selectedFileName || 'Bấm để chọn file từ máy tính'}
                      </span>
                      <span className="text-[10px] text-white/40">Kéo thả file vào đây hoặc bấm duyệt</span>
                    </button>
                  </div>
                </div>

                {/* Dán từ Clipboard */}
                <div className="p-4 rounded-xl border border-white/10 bg-white/[0.02] flex flex-col justify-between">
                  <div>
                    <label className="text-xs font-semibold text-white/80 block mb-1">Cách 2: Dán trực tiếp từ Excel / bảng tính</label>
                    <p className="text-[11px] text-white/40 mb-2">Sao chép các dòng trong Excel và dán vào ô bên dưới:</p>

                    <textarea
                      value={pasteText}
                      onChange={(e) => {
                        setPasteText(e.target.value);
                        setPreviewResult(null);
                      }}
                      placeholder={`NV000001\t8000000\t500000\t300000\nNV000025 10.000.000 1.000.000 0`}
                      rows={4}
                      className="w-full p-2.5 rounded-xl text-xs font-mono bg-black/30 border border-white/10 text-white placeholder-white/25 focus:outline-none focus:border-purple-500/60 resize-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleParsePastedText}
                    disabled={!pasteText.trim() || isValidatingPreview}
                    className="mt-3 w-full py-2 rounded-xl text-xs font-semibold text-purple-200 bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 disabled:opacity-40 transition-all flex items-center justify-center gap-1.5"
                  >
                    {isValidatingPreview ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Đang kiểm tra dữ liệu...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Kiểm tra & Xem trước
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* BẢNG XEM TRƯỚC (PREVIEW) */}
              {previewResult && (
                <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
                  {/* Tóm tắt */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-bold text-white">Kết quả kiểm tra:</span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        ✓ {previewResult.validCount} dòng hợp lệ
                      </span>
                      {previewResult.errorCount > 0 && (
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          ✕ {previewResult.errorCount} dòng lỗi (sẽ bị bỏ qua)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewResult(null);
                          setPasteText('');
                          setSelectedFileName(null);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white/50 hover:text-white"
                      >
                        Hủy
                      </button>

                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={previewResult.validCount === 0 || isSubmittingImport}
                        className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 shadow-lg flex items-center gap-1.5 transition-all"
                      >
                        {isSubmittingImport ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            Đang nạp vào DB...
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Xác nhận import ({previewResult.validCount} dòng)
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Bảng danh sách dòng preview */}
                  <div className="overflow-x-auto rounded-lg border border-white/10 max-h-72 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="sticky top-0 bg-[#1a1b2e] border-b border-white/10 text-white/60">
                        <tr>
                          <th className="px-3 py-2 w-12 text-center">Dòng</th>
                          <th className="px-3 py-2">Mã NV & Họ tên</th>
                          <th className="px-3 py-2 text-right">Lương cũ (CB + CV + TN)</th>
                          <th className="px-3 py-2 text-right">Lương mới (CB + CV + TN)</th>
                          <th className="px-3 py-2 w-48">Trạng thái / Lý do</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {previewResult.rows.map((row) => {
                          const isValid = row.status === 'VALID';
                          const oldSum = row.oldValues
                            ? row.oldValues.baseSalary +
                              row.oldValues.positionBonus +
                              row.oldValues.responsibilityBonus
                            : null;
                          const newSum =
                            row.newValues.baseSalary +
                            row.newValues.positionBonus +
                            row.newValues.responsibilityBonus;

                          return (
                            <tr
                              key={row.rowNumber}
                              className={isValid ? 'bg-white/[0.01]' : 'bg-rose-500/[0.08]'}
                            >
                              <td className="px-3 py-2 text-center text-white/40 font-mono">
                                {row.rowNumber}
                              </td>

                              <td className="px-3 py-2">
                                <span className="font-mono font-semibold text-purple-300">
                                  {row.employeeCode}
                                </span>
                                {row.fullName && (
                                  <span className="text-white/80 ml-2 font-medium">
                                    • {row.fullName}
                                  </span>
                                )}
                              </td>

                              <td className="px-3 py-2 text-right font-mono text-white/50">
                                {oldSum != null ? `${formatVNDDisplay(oldSum)}đ` : 'Chưa có hồ sơ'}
                              </td>

                              <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-400">
                                {formatVNDDisplay(newSum)}đ
                                <span className="text-[10px] text-white/40 block">
                                  ({formatVNDDisplay(row.newValues.baseSalary)} +{' '}
                                  {formatVNDDisplay(row.newValues.positionBonus)} +{' '}
                                  {formatVNDDisplay(row.newValues.responsibilityBonus)})
                                </span>
                              </td>

                              <td className="px-3 py-2">
                                {isValid ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Hợp lệ
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-rose-300 font-medium text-[11px]">
                                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-rose-400" />
                                    {row.reason || 'Lỗi dữ liệu'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
