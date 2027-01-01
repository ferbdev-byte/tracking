'use client';

import React, { useState, useEffect, useId } from 'react';
import { X, Calendar, Users, Building, Download, Loader2, AlertCircle, CheckCircle2 } from '@/icons';
import { authFetch } from '../lib/auth';
import { downloadTimesheetExcel, TimesheetExportData } from '../lib/timesheetExporter';
import { getTodayDateStringGMT7 } from '../lib/dateUtils';
import '@/components/calm/payroll/calm-payroll.css';
import '@/components/calm/calm-primitives.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface TimesheetExportModalProps {
  open: boolean;
  onClose: () => void;
}

export default function TimesheetExportModal({ open, onClose }: TimesheetExportModalProps) {
  const today = getTodayDateStringGMT7();
  const currentMonth = today.slice(0, 7); // YYYY-MM
  const titleId = useId();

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
        // all=1: the export also covers locked accounts (former staff), the team boards do not
        const res = await authFetch(`${API_URL}/api/v1/admin/employees?all=1`);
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
    <div className="py-modal-bg fp-calm" style={{ background: 'var(--calm-overlay)' }}>
      <div
        className="py-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="py-modal-head">
          <div>
            <h2 id={titleId} className="py-modal-title">Xuất bảng công Excel</h2>
            <p className="py-muted" style={{ margin: 0 }}>Tải file .xlsx gồm sheet Tổng hợp &amp; Chi tiết ngày</p>
          </div>
          <button type="button" onClick={onClose} className="py-iconbtn" aria-label="Đóng xuất bảng công">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        {error && (
          <div className="py-alert py-row" role="alert" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <AlertCircle size={15} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="py-alert py-alert--ok py-row" role="status" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <CheckCircle2 size={16} aria-hidden="true" style={{ flex: 'none' }} />
            <span>Đã xuất file thành công! Đang đóng cửa sổ...</span>
          </div>
        )}

        {/* Mode Selector */}
        <div className="py-seg" role="group" aria-label="Chế độ xuất" style={{ alignSelf: 'flex-start' }}>
          <button type="button" onClick={() => setMode('MONTH')} aria-pressed={mode === 'MONTH'}>
            <Calendar size={13} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
            Theo tháng
          </button>
          <button type="button" onClick={() => setMode('RANGE')} aria-pressed={mode === 'RANGE'}>
            <Calendar size={13} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
            Khoảng ngày (Tối đa 31 ngày)
          </button>
        </div>

        {/* Date Picker Form */}
        {mode === 'MONTH' ? (
          <label className="py-field" style={{ maxWidth: 240 }}>
            <span className="py-lbl">Chọn tháng</span>
            <input type="month" className="py-inp" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} />
          </label>
        ) : (
          <div className="py-row">
            <label className="py-field" style={{ flex: '1 1 180px' }}>
              <span className="py-lbl">Từ ngày</span>
              <input type="date" className="py-inp" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </label>
            <label className="py-field" style={{ flex: '1 1 180px' }}>
              <span className="py-lbl">Đến ngày</span>
              <input type="date" className="py-inp" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </label>
          </div>
        )}

        <div className="py-row">
          {/* Filter: Department */}
          <label className="py-field" style={{ flex: '1 1 200px' }}>
            <span className="py-lbl"><Building size={13} aria-hidden="true" style={{ marginRight: 4, verticalAlign: '-2px' }} />Phòng ban / Đơn vị</span>
            <select className="py-inp" value={selectedDepartment} onChange={e => setSelectedDepartment(e.target.value)}>
              <option value="ALL">Tất cả phòng ban</option>
              {departments.map(dept => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </label>

          {/* Filter: Employee */}
          <label className="py-field" style={{ flex: '1 1 200px' }}>
            <span className="py-lbl"><Users size={13} aria-hidden="true" style={{ marginRight: 4, verticalAlign: '-2px' }} />Nhân viên cụ thể</span>
            <select className="py-inp" value={selectedUserId} onChange={e => setSelectedUserId(e.target.value)}>
              <option value="ALL">Tất cả nhân viên ({employees.length})</option>
              {employees
                .filter(e => selectedDepartment === 'ALL' || e.department === selectedDepartment)
                .map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName || emp.name || emp.username} {emp.employeeCode ? `(${emp.employeeCode.toUpperCase()})` : ''}
                  </option>
                ))}
            </select>
          </label>
        </div>

        {/* Business rules hint */}
        <div className="py-card py-card--pad py-card--sunken">
          <div className="py-strong" style={{ marginBottom: 4 }}>Quy tắc tính toán áp dụng:</div>
          <ul className="py-muted" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Giờ làm: 08:00 - 11:30 &amp; 13:00 - 17:30 (Trừ nghỉ trưa 1.5h, chuẩn 8.0h/ngày).</li>
            <li>Đi trễ: Bắt đầu ca sau 08:15. Ca tăng ca được miễn trễ.</li>
            <li>Ca thường tối đa tính đến 17:30. Sau 17:30 tính vào giờ tăng ca.</li>
            <li>Ngày nghỉ phép đã duyệt được đánh dấu "P". Toàn bộ theo giờ Asia/Ho_Chi_Minh.</li>
          </ul>
        </div>

        {/* Footer */}
        <div className="py-modal-foot">
          <button type="button" onClick={onClose} disabled={loading} className="calm-btn">
            Hủy
          </button>
          <button type="button" onClick={handleExport} disabled={loading} className="calm-btn calm-btn--primary" aria-busy={loading}>
            {loading ? (
              <>
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                Đang tạo file Excel...
              </>
            ) : (
              <>
                <Download size={14} aria-hidden="true" />
                Tải file .xlsx
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
