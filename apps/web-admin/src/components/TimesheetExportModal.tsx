'use client';

import React, { useState, useEffect } from 'react';
import { X, FileSpreadsheet, Calendar, Users, Building, Download, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { authFetch } from '../lib/auth';
import { downloadTimesheetExcel, TimesheetExportData } from '../lib/timesheetExporter';
import { getTodayDateStringGMT7 } from '../lib/dateUtils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface TimesheetExportModalProps {
  open: boolean;
  onClose: () => void;
}

export default function TimesheetExportModal({ open, onClose }: TimesheetExportModalProps) {
  const today = getTodayDateStringGMT7();
  const currentMonth = today.slice(0, 7); // YYYY-MM

  const [mode, setMode] = useState<'MONTH' | 'RANGE'>('MONTH');
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [startDate, setStartDate] = useState(() => {
    // 1st of current month
    return `${currentMonth}-01`;
  });
  const [endDate, setEndDate] = useState(today);

  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [selectedUserId, setSelectedUserId] = useState('ALL');

  const [employees, setEmployees] = useState<{ id: string; fullName?: string; name?: string; username: string; department?: string; employeeCode?: string }[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Fetch employees list for filtering options
  useEffect(() => {
    if (!open) return;
    const loadEmployees = async () => {
      try {
        const res = await authFetch(`${API_URL}/api/v1/admin/employees`);
        if (res.ok) {
          const list = await res.json();
          setEmployees(list || []);
          const deptSet = new Set<string>();
          list.forEach((e: any) => {
            if (e.department) deptSet.add(e.department);
          });
          setDepartments(Array.from(deptSet).sort());
        }
      } catch (err) {
        console.error('Failed to load employees for filter:', err);
      }
    };
    loadEmployees();
  }, [open]);

  if (!open) return null;

  // Calculate actual date range based on mode
  const getActualDateRange = (): { start: string; end: string } => {
    if (mode === 'MONTH') {
      const [yearStr, monthStr] = selectedMonth.split('-');
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10);
      // Last day of month
      const lastDay = new Date(year, month, 0).getDate();
      return {
        start: `${selectedMonth}-01`,
        end: `${selectedMonth}-${String(lastDay).padStart(2, '0')}`,
      };
    }
    return { start: startDate, end: endDate };
  };

  const handleExport = async () => {
    setError(null);
    setSuccess(false);

    const { start, end } = getActualDateRange();

    if (!start || !end) {
      setError('Vui lòng chọn ngày bắt đầu và kết thúc');
      return;
    }

    const d1 = new Date(start);
    const d2 = new Date(end);
    if (d1.getTime() > d2.getTime()) {
      setError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
      return;
    }

    const diffDays = Math.round((d2.getTime() - d1.getTime()) / (24 * 3600 * 1000)) + 1;
    if (diffDays > 31) {
      setError('Khoảng thời gian tối đa để xuất bảng công là 31 ngày');
      return;
    }

    setLoading(true);
    try {
      const params = new URLSearchParams({
        startDate: start,
        endDate: end,
      });
      if (selectedDepartment !== 'ALL') {
        params.append('department', selectedDepartment);
      }
      if (selectedUserId !== 'ALL') {
        params.append('userId', selectedUserId);
      }

      const res = await authFetch(`${API_URL}/api/v1/admin/timesheet-range?${params.toString()}`);
      if (!res.ok) {
        const contentType = res.headers.get('content-type') || '';
        let errorMsg = '';

        if (contentType.includes('application/json')) {
          try {
            const errJson = await res.json();
            errorMsg = errJson.error || errJson.message || '';
          } catch {
            // Ignore parse error and fallback to status mapping
          }
        } else {
          // Read to drain stream, prevent leaking raw HTML to user
          await res.text().catch(() => '');
        }

        if (!errorMsg) {
          if (res.status === 404) {
            errorMsg = 'Server chưa hỗ trợ chức năng này, vui lòng thử lại sau.';
          } else if (res.status === 401) {
            errorMsg = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
          } else if (res.status === 403) {
            errorMsg = 'Bạn không có quyền thực hiện thao tác này (yêu cầu quyền reports.view).';
          } else if (res.status >= 500) {
            errorMsg = 'Máy chủ gặp sự cố nội bộ khi tổng hợp bảng công. Vui lòng thử lại sau.';
          } else {
            errorMsg = `Yêu cầu xuất dữ liệu thất bại (Mã lỗi ${res.status}). Vui lòng thử lại sau.`;
          }
        }

        throw new Error(errorMsg);
      }

      let data: TimesheetExportData;
      try {
        data = await res.json();
      } catch {
        throw new Error('Dữ liệu máy chủ trả về không đúng định dạng JSON. Vui lòng thử lại sau.');
      }

      if (!data.summary || data.summary.length === 0) {
        throw new Error('Không có dữ liệu nhân viên nào trong khoảng thời gian đã chọn');
      }

      const fileName = `Bang_Cham_Cong_${start}_den_${end}.xlsx`;
      await downloadTimesheetExcel(data, fileName);

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Đã xảy ra lỗi khi tạo file Excel');
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="fixed inset-0 z-[6000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fp-fade-in">
      <div 
        className="w-full max-w-lg bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-fp-scale-in"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--fp-border)] flex items-center justify-between bg-[var(--fp-bg-panel)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--fp-text-primary)]">Xuất bảng công Excel</h2>
              <p className="text-[11px] text-[var(--fp-text-muted)]">Tải file .xlsx gồm sheet Tổng hợp &amp; Chi tiết ngày</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] rounded-lg hover:bg-[var(--fp-bg-elevated)] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4 text-xs">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/25 rounded-xl text-red-400 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-emerald-400 flex items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0 text-emerald-500" />
              <span>Đã xuất file thành công! Đang đóng cửa sổ...</span>
            </div>
          )}

          {/* Mode Selector */}
          <div className="flex bg-[var(--fp-bg-elevated)] p-1 rounded-xl border border-[var(--fp-border)] gap-1">
            <button
              type="button"
              onClick={() => setMode('MONTH')}
              className={`flex-1 py-1.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all ${
                mode === 'MONTH'
                  ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
              }`}
            >
              <Calendar size={13} />
              Theo tháng
            </button>
            <button
              type="button"
              onClick={() => setMode('RANGE')}
              className={`flex-1 py-1.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all ${
                mode === 'RANGE'
                  ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
              }`}
            >
              <Calendar size={13} />
              Khoảng ngày (Tối đa 31 ngày)
            </button>
          </div>

          {/* Date Picker Form */}
          {mode === 'MONTH' ? (
            <div className="flex flex-col gap-1.5">
              <label className="text-[var(--fp-text-secondary)] font-medium">Chọn tháng</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="w-full bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] rounded-xl px-3 py-2 text-[var(--fp-text-primary)] font-semibold outline-none focus:border-[var(--fp-accent)]"
                style={{ colorScheme: 'dark' }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[var(--fp-text-secondary)] font-medium">Từ ngày</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] rounded-xl px-3 py-2 text-[var(--fp-text-primary)] font-semibold outline-none focus:border-[var(--fp-accent)]"
                  style={{ colorScheme: 'dark' }}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[var(--fp-text-secondary)] font-medium">Đến ngày</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] rounded-xl px-3 py-2 text-[var(--fp-text-primary)] font-semibold outline-none focus:border-[var(--fp-accent)]"
                  style={{ colorScheme: 'dark' }}
                />
              </div>
            </div>
          )}

          {/* Filter: Department */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[var(--fp-text-secondary)] font-medium flex items-center gap-1.5">
              <Building size={13} />
              Phòng ban / Đơn vị
            </label>
            <select
              value={selectedDepartment}
              onChange={e => setSelectedDepartment(e.target.value)}
              className="w-full bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] rounded-xl px-3 py-2 text-[var(--fp-text-primary)] outline-none focus:border-[var(--fp-accent)]"
            >
              <option value="ALL">Tất cả phòng ban</option>
              {departments.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Filter: Employee */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[var(--fp-text-secondary)] font-medium flex items-center gap-1.5">
              <Users size={13} />
              Nhân viên cụ thể
            </label>
            <select
              value={selectedUserId}
              onChange={e => setSelectedUserId(e.target.value)}
              className="w-full bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] rounded-xl px-3 py-2 text-[var(--fp-text-primary)] outline-none focus:border-[var(--fp-accent)]"
            >
              <option value="ALL">Tất cả nhân viên ({employees.length})</option>
              {employees
                .filter(e => selectedDepartment === 'ALL' || e.department === selectedDepartment)
                .map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName || emp.name || emp.username} {emp.employeeCode ? `(${emp.employeeCode.toUpperCase()})` : ''}
                  </option>
                ))}
            </select>
          </div>

          {/* Business rules hint */}
          <div className="bg-[var(--fp-bg-elevated)]/60 border border-[var(--fp-border)] rounded-xl p-3 text-[11px] text-[var(--fp-text-muted)] flex flex-col gap-1">
            <span className="font-semibold text-[var(--fp-text-secondary)]">Quy tắc tính toán áp dụng:</span>
            <span>• Giờ làm: 08:00 - 11:30 &amp; 13:00 - 17:30 (Trừ nghỉ trưa 1.5h, chuẩn 8.0h/ngày).</span>
            <span>• Đi trễ: Bắt đầu ca sau 08:15. Ca tăng ca được miễn trễ.</span>
            <span>• Ca thường tối đa tính đến 17:30. Sau 17:30 tính vào giờ tăng ca.</span>
            <span>• Ngày nghỉ phép đã duyệt được đánh dấu "P". Toàn bộ theo giờ Asia/Ho_Chi_Minh.</span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-elevated)] transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center gap-1.5 transition-all disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Đang tạo file Excel...
              </>
            ) : (
              <>
                <Download size={14} />
                Tải file .xlsx
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
