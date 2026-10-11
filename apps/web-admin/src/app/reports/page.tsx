'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import {
  BarChart2,
  Calendar,
  Search,
  Filter,
  Clock,
  CheckCircle2,
  TrendingUp,
  CalendarOff,
  RotateCw,
  Download,
  FileSpreadsheet,
  AlertCircle,
  Info,
  Users,
  Building2,
  Layers,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  UserCheck,
  FileText,
} from 'lucide-react';
import { useToast } from '../../components/providers/ToastProvider';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  downloadPeriodSummaryExcel,
  PeriodReportSummaryData,
} from '../../lib/timesheetExporter';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

type TabType = 'summary' | 'daily';
type PresetType = 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'custom';
type GroupByType = 'user' | 'team' | 'department';

interface DailyReport {
  id: string;
  userId: string;
  organizationId: string;
  date: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    fullName: string;
    employeeCode: string;
  };
}

interface PeriodBreakdownItem {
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
 * Lấy ngày hôm nay theo giờ Việt Nam (UTC+7) định dạng YYYY-MM-DD
 */
function getTodayVN(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  return formatter.format(new Date());
}

/**
 * Tính khoảng ngày theo Preset (theo giờ Việt Nam)
 */
function getPresetDates(preset: PresetType): { from: string; to: string } {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const todayStr = formatter.format(new Date());
  const now = new Date(todayStr + 'T00:00:00+07:00');

  if (preset === 'this_week') {
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const monday = new Date(now.getTime() - diffToMonday * 86400000);
    return { from: formatter.format(monday), to: todayStr };
  }

  if (preset === 'last_week') {
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const thisWeekMon = new Date(now.getTime() - diffToMonday * 86400000);
    const lastWeekMon = new Date(thisWeekMon.getTime() - 7 * 86400000);
    const lastWeekSun = new Date(thisWeekMon.getTime() - 1 * 86400000);
    return { from: formatter.format(lastWeekMon), to: formatter.format(lastWeekSun) };
  }

  if (preset === 'this_month') {
    const parts = todayStr.split('-');
    return { from: `${parts[0]}-${parts[1]}-01`, to: todayStr };
  }

  if (preset === 'last_month') {
    const parts = todayStr.split('-');
    const curYear = parseInt(parts[0], 10);
    const curMonth = parseInt(parts[1], 10);
    const lastMonthYear = curMonth === 1 ? curYear - 1 : curYear;
    const lastMonthNum = curMonth === 1 ? 12 : curMonth - 1;
    const lastMonthStr = String(lastMonthNum).padStart(2, '0');
    const lastDay = new Date(curYear, curMonth - 1, 0).getDate();
    return {
      from: `${lastMonthYear}-${lastMonthStr}-01`,
      to: `${lastMonthYear}-${lastMonthStr}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  return { from: todayStr, to: todayStr };
}

export default function ReportsPage() {
  const { showToast } = useToast();
  const [userInfo, setUserInfo] = useState<{ username: string; role: string } | null>(null);

  // Tab chuyển đổi: mặc định là Tổng hợp tuần/tháng
  const [activeTab, setActiveTab] = useState<TabType>('summary');

  /* ════════════════════════════════════════════════════════
     STATE CHO TAB 1: TỔNG HỢP TUẦN / THÁNG
     ════════════════════════════════════════════════════════ */
  const [preset, setPreset] = useState<PresetType>('this_week');
  const initialDates = useMemo(() => getPresetDates('this_week'), []);
  const [fromDate, setFromDate] = useState<string>(initialDates.from);
  const [toDate, setToDate] = useState<string>(initialDates.to);
  const [groupBy, setGroupBy] = useState<GroupByType>('user');

  const [summaryData, setSummaryData] = useState<PeriodReportSummaryData | null>(null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(true);
  const [summaryError, setSummaryError] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Sorting cho breakdown table
  const [sortField, setSortField] = useState<keyof PeriodBreakdownItem>('totalWorkHours');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  /* ════════════════════════════════════════════════════════
     STATE CHO TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
     ════════════════════════════════════════════════════════ */
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [dailyLoading, setDailyLoading] = useState<boolean>(false);
  const [dailyError, setDailyError] = useState<string>('');
  const [dailySearchQuery, setDailySearchQuery] = useState<string>('');
  const [dailyFilterDate, setDailyFilterDate] = useState<string>('');

  // Khởi tạo Auth
  useEffect(() => {
    const info = getUserInfo();
    setUserInfo(info);
    if (!info) {
      window.location.href = '/login';
    } else {
      const today = getTodayVN();
      setDailyFilterDate(today);
    }
  }, []);

  /* ════════════════════════════════════════════════════════
     VALIDATION & FETCH CHO TAB 1: SUMMARY
     ════════════════════════════════════════════════════════ */
  const validateDates = useCallback((from: string, to: string): string | null => {
    const today = getTodayVN();
    if (!from || !to) return 'Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc';
    if (from > to) return 'Ngày bắt đầu không được lớn hơn ngày kết thúc';
    if (to > today) return 'Ngày kết thúc không được vượt quá ngày hôm nay';

    const fromMs = new Date(from + 'T00:00:00+07:00').getTime();
    const toMs = new Date(to + 'T00:00:00+07:00').getTime();
    const diffDays = Math.round((toMs - fromMs) / (24 * 3600 * 1000)) + 1;
    if (diffDays > 62) {
      return 'Khoảng thời gian tối đa được chọn là 62 ngày';
    }
    return null;
  }, []);

  const fetchSummary = useCallback(
    async (isRefresh = false) => {
      const valErr = validateDates(fromDate, toDate);
      if (valErr) {
        setSummaryError(valErr);
        setSummaryLoading(false);
        return;
      }

      try {
        setSummaryLoading(true);
        setSummaryError('');
        const refreshParam = isRefresh ? '&refresh=1' : '';
        const res = await authFetch(
          `${API_URL}/api/v1/admin/reports/summary?from=${fromDate}&to=${toDate}&groupBy=${groupBy}${refreshParam}`
        );

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || `[${res.status}] ${res.statusText}`);
        }

        const json = await res.json();
        setSummaryData(json.data);
        if (isRefresh) {
          showToast('Đã làm mới dữ liệu báo cáo!', 'success');
        }
      } catch (err: any) {
        setSummaryError(err.message || 'Lỗi kết nối khi tải báo cáo tổng hợp');
      } finally {
        setSummaryLoading(false);
      }
    },
    [fromDate, toDate, groupBy, validateDates, showToast]
  );

  // Kích hoạt fetch khi thay đổi ngày hoặc phân nhóm (ở tab summary)
  useEffect(() => {
    if (userInfo && activeTab === 'summary') {
      fetchSummary();
    }
  }, [userInfo, activeTab, fromDate, toDate, groupBy, fetchSummary]);

  // Đổi preset
  const handlePresetChange = useCallback((newPreset: PresetType) => {
    setPreset(newPreset);
    if (newPreset !== 'custom') {
      const dates = getPresetDates(newPreset);
      setFromDate(dates.from);
      setToDate(dates.to);
    }
  }, []);

  // Sắp xếp breakdown table
  const handleSort = useCallback((field: keyof PeriodBreakdownItem) => {
    setSortField((prev) => {
      if (prev === field) {
        setSortOrder((order) => (order === 'asc' ? 'desc' : 'asc'));
        return field;
      }
      setSortOrder('desc');
      return field;
    });
  }, []);

  const sortedBreakdown = useMemo(() => {
    if (!summaryData?.breakdown) return [];
    const list = [...summaryData.breakdown];
    list.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];
      if (typeof aVal === 'string') {
        return sortOrder === 'asc'
          ? (aVal as string).localeCompare(bVal as string)
          : (bVal as string).localeCompare(aVal as string);
      }
      aVal = Number(aVal) || 0;
      bVal = Number(bVal) || 0;
      return sortOrder === 'asc'
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number);
    });
    return list;
  }, [summaryData?.breakdown, sortField, sortOrder]);

  // Xuất Excel
  const handleExportExcel = useCallback(async () => {
    if (!summaryData) return;
    try {
      setIsExporting(true);
      await downloadPeriodSummaryExcel(summaryData);
      showToast('Xuất báo cáo Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi xuất file Excel', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [summaryData, showToast]);

  /* ════════════════════════════════════════════════════════
     FETCH CHO TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
     ════════════════════════════════════════════════════════ */
  const fetchDailyReports = useCallback(async (silent = false) => {
    try {
      if (!silent) setDailyLoading(true);
      const res = await authFetch(`${API_URL}/api/v1/reports`);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`[${res.status}] ${text || res.statusText}`);
      }
      const json = await res.json();
      setDailyReports(json.data || []);
      setDailyError('');
    } catch (err: any) {
      setDailyError(err.message || 'Lỗi kết nối API');
    } finally {
      setDailyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (userInfo && activeTab === 'daily') {
      fetchDailyReports();
    }
  }, [userInfo, activeTab, fetchDailyReports]);

  // Polling cũ chỉ duy trì khi người dùng đang ở tab Nhật ký báo cáo ngày
  useEffect(() => {
    if (!userInfo || activeTab !== 'daily') return;

    const handleFocus = () => fetchDailyReports(true);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') fetchDailyReports(true);
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchDailyReports(true);
    }, 20000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [userInfo, activeTab, fetchDailyReports]);

  const filteredDailyReports = useMemo(() => {
    return dailyReports.filter((r) => {
      if (dailyFilterDate && !r.date.startsWith(dailyFilterDate)) return false;
      if (dailySearchQuery) {
        const q = dailySearchQuery.toLowerCase();
        const matchName = r.user?.fullName?.toLowerCase().includes(q);
        const matchCode = r.user?.employeeCode?.toLowerCase().includes(q);
        if (!matchName && !matchCode) return false;
      }
      return true;
    });
  }, [dailyReports, dailyFilterDate, dailySearchQuery]);

  return (
    <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg)' }}>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER & TABS SWITCHER */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[var(--fp-border)] pb-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <BarChart2 className="text-[var(--fp-accent)]" size={28} />
              Báo cáo & Thống kê
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1 text-sm">
              Theo dõi dữ liệu công chuẩn xác, xu hướng làm việc và nhật ký báo cáo nhân sự
            </p>
          </div>

          {/* TAB BUTTONS */}
          <div className="flex p-1 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)]">
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                activeTab === 'summary'
                  ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                  : 'text-[var(--fp-text-secondary)] hover:text-white'
              }`}
            >
              <TrendingUp size={16} />
              Tổng hợp tuần / tháng
            </button>
            <button
              onClick={() => setActiveTab('daily')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                activeTab === 'daily'
                  ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                  : 'text-[var(--fp-text-secondary)] hover:text-white'
              }`}
            >
              <FileText size={16} />
              Nhật ký báo cáo ngày
            </button>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════
            NỘI DUNG TAB 1: TỔNG HỢP TUẦN / THÁNG
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'summary' && (
          <div className="space-y-6">
            {/* TOOLBAR CONTROLS: PRESET, DATE PICKER, GROUP BY, ACTIONS */}
            <div
              className="p-4 rounded-xl flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4"
              style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
            >
              {/* PRESETS & DATE INPUTS */}
              <div className="flex flex-wrap items-center gap-3">
                {/* PRESET PILLS */}
                <div className="flex items-center gap-1 p-1 bg-[var(--fp-bg)] rounded-lg border border-[var(--fp-border)]">
                  {(
                    [
                      { id: 'this_week', label: 'Tuần này' },
                      { id: 'last_week', label: 'Tuần trước' },
                      { id: 'this_month', label: 'Tháng này' },
                      { id: 'last_month', label: 'Tháng trước' },
                      { id: 'custom', label: 'Tùy chọn' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handlePresetChange(p.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                        preset === p.id
                          ? 'bg-[var(--fp-accent)] text-white font-semibold'
                          : 'text-[var(--fp-text-secondary)] hover:text-white hover:bg-[var(--fp-bg-hover)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {/* DATE RANGE PICKER */}
                <div className="flex items-center gap-2 bg-[var(--fp-bg)] px-3 py-1.5 rounded-lg border border-[var(--fp-border)]">
                  <Calendar size={16} className="text-[var(--fp-text-muted)] shrink-0" />
                  <input
                    type="date"
                    value={fromDate}
                    max={getTodayVN()}
                    onChange={(e) => {
                      setPreset('custom');
                      setFromDate(e.target.value);
                    }}
                    className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
                    style={{ colorScheme: 'dark' }}
                  />
                  <span className="text-[var(--fp-text-muted)] text-xs">đến</span>
                  <input
                    type="date"
                    value={toDate}
                    max={getTodayVN()}
                    onChange={(e) => {
                      setPreset('custom');
                      setToDate(e.target.value);
                    }}
                    className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
                    style={{ colorScheme: 'dark' }}
                  />
                </div>
              </div>

              {/* GROUP BY & ACTIONS */}
              <div className="flex flex-wrap items-center gap-3">
                {/* GROUP BY SELECTOR */}
                <div className="flex items-center gap-1 p-1 bg-[var(--fp-bg)] rounded-lg border border-[var(--fp-border)]">
                  <button
                    onClick={() => setGroupBy('user')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-all ${
                      groupBy === 'user'
                        ? 'bg-[var(--fp-accent)] text-white'
                        : 'text-[var(--fp-text-secondary)] hover:text-white'
                    }`}
                  >
                    <Users size={14} />
                    Nhân viên
                  </button>
                  <button
                    onClick={() => setGroupBy('team')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-all ${
                      groupBy === 'team'
                        ? 'bg-[var(--fp-accent)] text-white'
                        : 'text-[var(--fp-text-secondary)] hover:text-white'
                    }`}
                  >
                    <Layers size={14} />
                    Đội nhóm
                  </button>
                  <button
                    onClick={() => setGroupBy('department')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-all ${
                      groupBy === 'department'
                        ? 'bg-[var(--fp-accent)] text-white'
                        : 'text-[var(--fp-text-secondary)] hover:text-white'
                    }`}
                  >
                    <Building2 size={14} />
                    Phòng ban
                  </button>
                </div>

                {/* REFRESH BUTTON */}
                <button
                  onClick={() => fetchSummary(true)}
                  disabled={summaryLoading}
                  className="p-2 rounded-lg bg-[var(--fp-bg)] text-[var(--fp-text-secondary)] hover:text-white border border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors disabled:opacity-50"
                  title="Làm mới dữ liệu (bỏ qua cache)"
                >
                  <RotateCw size={16} className={summaryLoading ? 'animate-spin' : ''} />
                </button>

                {/* EXPORT EXCEL BUTTON */}
                <button
                  onClick={handleExportExcel}
                  disabled={isExporting || summaryLoading || !summaryData}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                >
                  <FileSpreadsheet size={16} />
                  {isExporting ? 'Đang xuất...' : 'Xuất Excel'}
                </button>
              </div>
            </div>

            {/* ERROR BANNER */}
            {summaryError && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-start gap-3">
                <AlertCircle size={20} className="shrink-0 mt-0.5 text-red-500" />
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-red-300">Không thể tải báo cáo</p>
                  <p className="mt-0.5">{summaryError}</p>
                </div>
                <button
                  onClick={() => fetchSummary()}
                  className="px-3 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-red-300"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* NOTES BANNER */}
            {summaryData?.notes && summaryData.notes.length > 0 && (
              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-300 flex items-start gap-3">
                <Info size={18} className="shrink-0 mt-0.5 text-blue-400" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-blue-200">Ghi chú giới hạn báo cáo:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-blue-300/90">
                    {summaryData.notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* SKELETON KHI TẢI DỮ LIỆU */}
            {summaryLoading ? (
              <div className="space-y-6">
                {/* 4 Cards Skeleton */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] animate-pulse space-y-3"
                    >
                      <div className="flex justify-between items-center">
                        <div className="h-4 w-24 bg-slate-700/60 rounded" />
                        <div className="w-8 h-8 rounded-lg bg-slate-700/60" />
                      </div>
                      <div className="h-7 w-32 bg-slate-700/80 rounded" />
                      <div className="h-3 w-40 bg-slate-700/40 rounded" />
                    </div>
                  ))}
                </div>

                {/* Chart Skeleton */}
                <div className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] animate-pulse space-y-4">
                  <div className="h-5 w-48 bg-slate-700/60 rounded" />
                  <div className="h-64 w-full bg-slate-800/40 rounded-lg" />
                </div>

                {/* Table Skeleton */}
                <div className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] animate-pulse space-y-3">
                  <div className="h-5 w-40 bg-slate-700/60 rounded" />
                  <div className="space-y-2">
                    {[1, 2, 3, 4, 5].map((r) => (
                      <div key={r} className="h-10 w-full bg-slate-800/50 rounded" />
                    ))}
                  </div>
                </div>
              </div>
            ) : !summaryData || summaryData.breakdown.length === 0 ? (
              /* EMPTY STATE */
              <div
                className="flex flex-col items-center justify-center py-20 text-center rounded-xl"
                style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
              >
                <div className="w-16 h-16 rounded-full bg-slate-800/80 flex items-center justify-center text-[var(--fp-text-muted)] mb-4">
                  <BarChart2 size={32} />
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">
                  Không có dữ liệu trong khoảng thời gian này
                </h3>
                <p className="text-[var(--fp-text-secondary)] text-sm max-w-md mb-4">
                  Từ ngày {formatDateVN(fromDate)} đến {formatDateVN(toDate)} chưa ghi nhận dữ liệu
                  chấm công hoặc nghỉ phép nào trong phạm vi quản lý của bạn.
                </p>
                <button
                  onClick={() => handlePresetChange('this_month')}
                  className="px-4 py-2 text-xs font-semibold bg-[var(--fp-bg)] text-[var(--fp-accent)] border border-[var(--fp-border)] rounded-lg hover:border-[var(--fp-accent)] transition-colors"
                >
                  Xem dữ liệu tháng này
                </button>
              </div>
            ) : (
              /* DỮ LIỆU ĐẦY ĐỦ */
              <div className="space-y-6">
                {/* 4 THẺ TỔNG QUAN */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* CARD 1: TỔNG GIỜ LÀM VIỆC */}
                  <div
                    className="p-5 rounded-xl border flex flex-col justify-between"
                    style={{
                      background: 'var(--fp-surface)',
                      borderColor: 'var(--fp-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--fp-text-secondary)]">
                        Tổng giờ làm việc
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
                        <Clock size={18} />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold text-white tracking-tight">
                        {summaryData.overview.totalWorkHours.toLocaleString('vi-VN', {
                          maximumFractionDigits: 1,
                        })}{' '}
                        <span className="text-sm font-normal text-[var(--fp-text-muted)]">giờ</span>
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Quên kết thúc ca:{' '}
                        <span className="text-amber-400 font-medium">
                          {summaryData.overview.forgotEndShiftDays}
                        </span>{' '}
                        lần
                      </p>
                    </div>
                  </div>

                  {/* CARD 2: TỶ LỆ ĐÚNG GIỜ */}
                  <div
                    className="p-5 rounded-xl border flex flex-col justify-between"
                    style={{
                      background: 'var(--fp-surface)',
                      borderColor: 'var(--fp-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--fp-text-secondary)]">
                        Tỷ lệ đúng giờ
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                        <CheckCircle2 size={18} />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold text-white tracking-tight">
                        {summaryData.overview.onTimeRate}%
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Số lượt đi trễ:{' '}
                        <span className="text-rose-400 font-medium">
                          {summaryData.overview.lateCount}
                        </span>{' '}
                        lượt
                      </p>
                    </div>
                  </div>

                  {/* CARD 3: TỔNG GIỜ TĂNG CA */}
                  <div
                    className="p-5 rounded-xl border flex flex-col justify-between"
                    style={{
                      background: 'var(--fp-surface)',
                      borderColor: 'var(--fp-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--fp-text-secondary)]">
                        Tổng giờ tăng ca (OT)
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center">
                        <TrendingUp size={18} />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold text-white tracking-tight">
                        {summaryData.overview.totalOvertimeHours.toLocaleString('vi-VN', {
                          maximumFractionDigits: 1,
                        })}{' '}
                        <span className="text-sm font-normal text-[var(--fp-text-muted)]">giờ</span>
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Tăng ca ngoài khung giờ hành chính
                      </p>
                    </div>
                  </div>

                  {/* CARD 4: NGHỈ PHÉP & VẮNG */}
                  <div
                    className="p-5 rounded-xl border flex flex-col justify-between"
                    style={{
                      background: 'var(--fp-surface)',
                      borderColor: 'var(--fp-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--fp-text-secondary)]">
                        Nghỉ phép & Vắng mặt
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center">
                        <CalendarOff size={18} />
                      </div>
                    </div>
                    <div className="mt-3">
                      <div className="text-2xl font-bold text-white tracking-tight">
                        {summaryData.overview.approvedLeaveDays}{' '}
                        <span className="text-sm font-normal text-[var(--fp-text-muted)]">
                          ngày phép
                        </span>
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Vắng không phép:{' '}
                        <span className="text-rose-400 font-medium">
                          {summaryData.overview.unauthorizedLeaveDays}
                        </span>{' '}
                        ngày
                      </p>
                    </div>
                  </div>
                </div>

                {/* BIỂU ĐỒ RECHARTS (GIỜ LÀM & TĂNG CA THEO NGÀY) */}
                <div
                  className="p-5 rounded-xl border space-y-4"
                  style={{
                    background: 'var(--fp-surface)',
                    borderColor: 'var(--fp-border)',
                  }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        Biểu đồ xu hướng giờ làm việc & Tăng ca
                      </h3>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-0.5">
                        Tổng hợp toàn bộ nhân sự theo từng ngày trong giai đoạn từ{' '}
                        {formatDateVN(fromDate)} đến {formatDateVN(toDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-blue-500 inline-block" />
                        <span className="text-[var(--fp-text-secondary)]">Giờ làm việc</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" />
                        <span className="text-[var(--fp-text-secondary)]">Tăng ca (OT)</span>
                      </div>
                    </div>
                  </div>

                  {summaryData.dailyTrends.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
                      Chưa có dữ liệu theo ngày
                    </div>
                  ) : (
                    <div className="w-full h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={summaryData.dailyTrends}
                          margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="var(--fp-border)"
                            opacity={0.3}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="date"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 11, fill: 'var(--fp-text-muted)' }}
                            tickFormatter={(v: string) => {
                              const p = v.split('-');
                              return p.length === 3 ? `${p[2]}/${p[1]}` : v;
                            }}
                          />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 11, fill: 'var(--fp-text-muted)' }}
                            unit="h"
                          />
                          <Tooltip
                            content={({ active, payload, label }) => {
                              if (active && payload && payload.length) {
                                const dayData = payload[0].payload;
                                return (
                                  <div
                                    className="p-3 rounded-lg border text-xs space-y-1.5 shadow-xl"
                                    style={{
                                      background: 'var(--fp-bg-elevated, #0f172a)',
                                      borderColor: 'var(--fp-border)',
                                      color: 'white',
                                    }}
                                  >
                                    <p className="font-semibold text-sm border-b border-[var(--fp-border)] pb-1 mb-1">
                                      {formatDateVN(dayData.date)}
                                    </p>
                                    <div className="flex justify-between items-center gap-4 text-blue-400">
                                      <span>Giờ làm việc:</span>
                                      <span className="font-bold">{dayData.workHours}h</span>
                                    </div>
                                    <div className="flex justify-between items-center gap-4 text-amber-400">
                                      <span>Tăng ca (OT):</span>
                                      <span className="font-bold">{dayData.overtimeHours}h</span>
                                    </div>
                                    <div className="flex justify-between items-center gap-4 text-rose-400">
                                      <span>Số lượt trễ:</span>
                                      <span className="font-bold">{dayData.lateCount}</span>
                                    </div>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Bar
                            dataKey="workHours"
                            name="Giờ làm việc"
                            fill="#3b82f6"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={40}
                          />
                          <Bar
                            dataKey="overtimeHours"
                            name="Tăng ca"
                            fill="#f59e0b"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={40}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* BẢNG PHÂN TÍCH CHI TIẾT (BREAKDOWN TABLE CÓ SORT) */}
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{
                    background: 'var(--fp-surface)',
                    borderColor: 'var(--fp-border)',
                  }}
                >
                  <div className="p-4 border-b border-[var(--fp-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        Bảng thống kê theo{' '}
                        {groupBy === 'user'
                          ? 'nhân viên'
                          : groupBy === 'team'
                          ? 'đội nhóm'
                          : 'phòng ban'}
                      </h3>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-0.5">
                        Tổng số {sortedBreakdown.length} đối tượng được tổng hợp
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead
                        className="bg-[var(--fp-bg)] text-[var(--fp-text-secondary)] border-b border-[var(--fp-border)]"
                      >
                        <tr>
                          <th className="py-3 px-3 w-12 text-center">STT</th>
                          <th
                            className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                            onClick={() => handleSort('label')}
                          >
                            <div className="flex items-center gap-1">
                              <span>
                                {groupBy === 'user'
                                  ? 'Nhân viên'
                                  : groupBy === 'team'
                                  ? 'Đội nhóm'
                                  : 'Phòng ban'}
                              </span>
                              {sortField === 'label' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          {groupBy === 'user' ? (
                            <>
                              <th className="py-3 px-3">Mã NV</th>
                              <th className="py-3 px-3">Phòng ban</th>
                            </>
                          ) : (
                            <th
                              className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                              onClick={() => handleSort('memberCount')}
                            >
                              <div className="flex items-center justify-end gap-1">
                                <span>Thành viên</span>
                                {sortField === 'memberCount' ? (
                                  sortOrder === 'asc' ? (
                                    <ArrowUp size={12} />
                                  ) : (
                                    <ArrowDown size={12} />
                                  )
                                ) : (
                                  <ArrowUpDown size={12} className="opacity-40" />
                                )}
                              </div>
                            </th>
                          )}
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('totalWorkDays')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Ngày công</span>
                              {sortField === 'totalWorkDays' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('lateCount')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Lượt trễ</span>
                              {sortField === 'lateCount' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('onTimeRate')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Đúng giờ</span>
                              {sortField === 'onTimeRate' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('totalWorkHours')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Tổng giờ làm</span>
                              {sortField === 'totalWorkHours' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('totalOvertimeHours')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Tăng ca (OT)</span>
                              {sortField === 'totalOvertimeHours' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('approvedLeaveDays')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Phép</span>
                              {sortField === 'approvedLeaveDays' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('unauthorizedLeaveDays')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Vắng</span>
                              {sortField === 'unauthorizedLeaveDays' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                          <th
                            className="py-3 px-3 text-right cursor-pointer hover:text-white select-none"
                            onClick={() => handleSort('forgotEndShiftDays')}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <span>Quên kết ca</span>
                              {sortField === 'forgotEndShiftDays' ? (
                                sortOrder === 'asc' ? (
                                  <ArrowUp size={12} />
                                ) : (
                                  <ArrowDown size={12} />
                                )
                              ) : (
                                <ArrowUpDown size={12} className="opacity-40" />
                              )}
                            </div>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--fp-border)]">
                        {sortedBreakdown.map((row, idx) => (
                          <tr
                            key={row.key}
                            className="hover:bg-[var(--fp-bg-hover)] transition-colors"
                          >
                            <td className="py-2.5 px-3 text-center text-[var(--fp-text-muted)]">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-white">
                              {row.label}
                            </td>
                            {groupBy === 'user' ? (
                              <>
                                <td className="py-2.5 px-3 text-[var(--fp-text-secondary)]">
                                  {row.code || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-[var(--fp-text-muted)]">
                                  {row.department || '-'}
                                </td>
                              </>
                            ) : (
                              <td className="py-2.5 px-3 text-right text-[var(--fp-text-secondary)]">
                                {row.memberCount || 0}
                              </td>
                            )}
                            <td className="py-2.5 px-3 text-right text-white font-medium">
                              {row.totalWorkDays}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-medium ${
                                row.lateCount > 0 ? 'text-rose-400' : 'text-[var(--fp-text-muted)]'
                              }`}
                            >
                              {row.lateCount}
                            </td>
                            <td className="py-2.5 px-3 text-right text-[var(--fp-text-secondary)]">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                                  row.onTimeRate >= 90
                                    ? 'bg-emerald-500/10 text-emerald-400'
                                    : row.onTimeRate >= 70
                                    ? 'bg-amber-500/10 text-amber-400'
                                    : 'bg-rose-500/10 text-rose-400'
                                }`}
                              >
                                {row.onTimeRate}%
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-blue-400">
                              {row.totalWorkHours.toFixed(1)}h
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-amber-400">
                              {row.totalOvertimeHours.toFixed(1)}h
                            </td>
                            <td className="py-2.5 px-3 text-right text-purple-400">
                              {row.approvedLeaveDays}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-medium ${
                                row.unauthorizedLeaveDays > 0
                                  ? 'text-rose-400'
                                  : 'text-[var(--fp-text-muted)]'
                              }`}
                            >
                              {row.unauthorizedLeaveDays}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right ${
                                row.forgotEndShiftDays > 0
                                  ? 'text-amber-400'
                                  : 'text-[var(--fp-text-muted)]'
                              }`}
                            >
                              {row.forgotEndShiftDays}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════
            NỘI DUNG TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'daily' && (
          <div className="space-y-6">
            {dailyError && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500">
                {dailyError}
              </div>
            )}

            <div
              className="flex flex-col md:flex-row gap-4 p-4 rounded-xl"
              style={{
                background: 'var(--fp-surface)',
                border: '1px solid var(--fp-border)',
              }}
            >
              <div className="relative flex-1">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]"
                  size={18}
                />
                <input
                  type="text"
                  placeholder="Tìm tên, mã nhân viên..."
                  value={dailySearchQuery}
                  onChange={(e) => setDailySearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
                />
              </div>

              <div className="flex gap-4">
                <div className="relative">
                  <Calendar
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]"
                    size={18}
                  />
                  <input
                    type="date"
                    value={dailyFilterDate}
                    onChange={(e) => setDailyFilterDate(e.target.value)}
                    className="pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] cursor-pointer"
                    style={{ colorScheme: 'dark' }}
                  />
                </div>
                <button
                  onClick={() => setDailyFilterDate('')}
                  className="px-4 py-2 bg-[var(--fp-bg)] text-[var(--fp-text-secondary)] rounded-lg border border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  Xóa ngày
                </button>
              </div>
            </div>

            {dailyLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] animate-pulse flex flex-col h-48 space-y-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700/60 shrink-0" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-4 w-28 bg-slate-200 dark:bg-slate-700/60 rounded" />
                        <div className="h-3 w-16 bg-slate-200 dark:bg-slate-700/40 rounded" />
                      </div>
                      <div className="h-5 w-20 bg-slate-200 dark:bg-slate-700/40 rounded" />
                    </div>
                    <div className="flex-1 bg-[var(--fp-bg)] rounded-lg p-3 border border-[var(--fp-border)]/50 space-y-2">
                      <div className="h-3.5 w-full bg-slate-200 dark:bg-slate-700/50 rounded" />
                      <div className="h-3.5 w-4/5 bg-slate-200 dark:bg-slate-700/40 rounded" />
                    </div>
                    <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700/30 rounded ml-auto" />
                  </div>
                ))}
              </div>
            ) : filteredDailyReports.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center py-20 text-center"
                style={{
                  background: 'var(--fp-surface)',
                  border: '1px solid var(--fp-border)',
                  borderRadius: '12px',
                }}
              >
                <BarChart2 size={48} className="text-[var(--fp-text-muted)] mb-4 opacity-50" />
                {dailySearchQuery || dailyFilterDate ? (
                  <>
                    <h3 className="text-lg font-medium text-white mb-2">
                      Không tìm thấy báo cáo phù hợp
                    </h3>
                    <p className="text-[var(--fp-text-secondary)] mb-4 max-w-md">
                      Không có báo cáo nào khớp với ngày{' '}
                      {dailyFilterDate ? `"${dailyFilterDate}"` : ''} hoặc từ khóa tìm kiếm đã chọn.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDailyFilterDate('');
                        setDailySearchQuery('');
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-[var(--fp-bg)] text-[var(--fp-accent)] border border-[var(--fp-border)] rounded-lg hover:border-[var(--fp-accent)] transition-colors"
                    >
                      Xem tất cả báo cáo
                    </button>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-medium text-white mb-2">Chưa có báo cáo nào</h3>
                    <p className="text-[var(--fp-text-secondary)] max-w-md">
                      Hiện chưa có nhân sự nào gửi báo cáo công việc trên hệ thống.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredDailyReports.map((report) => (
                  <div
                    key={report.id}
                    className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] hover:border-[var(--fp-accent)] transition-colors flex flex-col h-full"
                  >
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-10 h-10 rounded-full bg-[var(--fp-bg)] border border-[var(--fp-border)] flex items-center justify-center shrink-0">
                        <span className="text-[var(--fp-accent)] font-bold text-sm">
                          {report.user?.fullName?.charAt(0) || '?'}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-white font-medium">
                          {report.user?.fullName || 'Không xác định'}
                        </h3>
                        <p className="text-[var(--fp-text-muted)] text-xs">
                          {report.user?.employeeCode || 'Không có mã NV'}
                        </p>
                      </div>
                      <div className="ml-auto text-xs text-[var(--fp-text-secondary)] bg-[var(--fp-bg)] px-2 py-1 rounded border border-[var(--fp-border)]">
                        {report.date.split('T')[0]}
                      </div>
                    </div>

                    <div className="flex-1 bg-[var(--fp-bg)] rounded-lg p-3 border border-[var(--fp-border)]">
                      <p className="text-sm text-white whitespace-pre-wrap">{report.content}</p>
                    </div>

                    <div className="mt-3 text-[11px] text-[var(--fp-text-muted)] text-right">
                      Cập nhật: {new Date(report.updatedAt).toLocaleString('vi-VN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
