'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import ReportReviewTable from '../../components/reports/ReportReviewTable';
import ReportGuide from '../../components/reports/ReportGuide';
import { matchesReportPeriod, reportSearchText, reportPresetDates, readReportSummary } from '../../lib/reportReview';
import { getUserInfo, canViewPayroll } from '../../lib/auth';
import EmptyState3D from '../../components/ui/EmptyState3D';
import { operationalFetch, peekOperationalCache } from '../../lib/operationalCache';
import { useVisibilityInterval } from '../../hooks/useVisibilityInterval';
import {
  BarChart2,
  Calendar,
  Search,
  Clock,
  CheckCircle2,
  TrendingUp,
  CalendarOff,
  RotateCw,
  FileSpreadsheet,
  AlertCircle,
  Info,
  Users,
  Building2,
  Layers,
  FileText,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useToast } from '../../components/providers/ToastProvider';
import { LucianReportSkeleton } from '../../components/ui/LucianBloomSkeleton';
import { LucianSlidingTabs } from '../../components/ui/LucianSlidingTabs';
import { LucianPeriodSegmented } from '../../components/ui/LucianPeriodSegmented';
import { LucianDateRangeCalendar } from '../../components/ui/LucianDateRangeCalendar';
const PeriodTrendsBarChart = dynamic(
  () => import('../../components/reports/PeriodTrendsBarChart'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-72 rounded-xl bg-[var(--fp-bg-panel)] animate-pulse flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
        Đang tải biểu đồ xu hướng…
      </div>
    ),
  }
);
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
function getPresetDates(preset: PresetType) { return reportPresetDates(preset, getTodayVN()); }

function ReportContent({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  return <><p className={`whitespace-pre-wrap text-sm text-[var(--fp-text-primary)] ${expanded ? '' : 'line-clamp-5'}`}>{content}</p>{content.length > 360 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="mt-3 text-xs font-semibold text-[var(--fp-accent)]">{expanded ? 'Thu gọn báo cáo' : 'Đọc báo cáo đầy đủ'}</button>}</>;
}

export default function ReportsPage() {
  const { showToast } = useToast();
  const summaryRequest = useRef(0);
  const [showTrends, setShowTrends] = useState(false);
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

  const initialSummaryUrl = `${API_URL}/api/v1/admin/reports/summary?from=${initialDates.from}&to=${initialDates.to}&groupBy=user`;
  type CachedReportSummary = { data?: PeriodReportSummaryData } | PeriodReportSummaryData;
  const cachedInitialSummary = peekOperationalCache<CachedReportSummary>(initialSummaryUrl);

  const [summaryData, setSummaryData] = useState<PeriodReportSummaryData | null>(() => readReportSummary(cachedInitialSummary));
  const [summaryLoading, setSummaryLoading] = useState<boolean>(!cachedInitialSummary);
  const [summaryError, setSummaryError] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  /* ════════════════════════════════════════════════════════
     STATE CHO TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
     ════════════════════════════════════════════════════════ */
  const dailyReportsUrl = `${API_URL}/api/v1/reports`;
  const cachedDaily = peekOperationalCache<DailyReport[] | { data?: DailyReport[] }>(dailyReportsUrl);

  const [dailyReports, setDailyReports] = useState<DailyReport[]>(() => {
    if (!cachedDaily) return [];
    return Array.isArray(cachedDaily) ? cachedDaily : (cachedDaily.data || []);
  });
  const [dailyLoading, setDailyLoading] = useState<boolean>(false);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !(activeTab === 'summary' ? summaryLoading : dailyLoading), activeTab);
  const [dailyError, setDailyError] = useState<string>('');
  const [dailySearchQuery, setDailySearchQuery] = useState<string>('');
  const [focusedReport, setFocusedReport] = useState('');
  const [dailyFilterDate, setDailyFilterDate] = useState<string>('');

  useEffect(() => {
    const openRecord = (event: Event) => {
      const value = (event as CustomEvent).detail;
      if (typeof value !== 'string') return;
      const target = new URL(value, window.location.origin);
      if (target.pathname !== '/reports') return;
      setActiveTab('daily'); setFocusedReport(target.searchParams.get('report') || ''); setDailySearchQuery('');
      const date = target.searchParams.get('date') || '';
      setDailyFilterDate(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : getTodayVN());
    };
    window.addEventListener('notification-open-record', openRecord);
    return () => window.removeEventListener('notification-open-record', openRecord);
  }, []);

  // Khởi tạo Auth
  useEffect(() => {
    const info = getUserInfo();
    setUserInfo(info);
    if (!info) {
      window.location.href = '/login';
    } else {
      const today = getTodayVN();
      const params = new URLSearchParams(window.location.search);
      const date = params.get('date') || '';
      setDailyFilterDate(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today);
      if (params.get('tab') === 'daily') setActiveTab('daily');
      setFocusedReport(params.get('report') || '');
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
      const request = ++summaryRequest.current;
      const valErr = validateDates(fromDate, toDate);
      if (valErr) {
        setSummaryData(null);
        setSummaryError(valErr);
        setSummaryLoading(false);
        return;
      }

      const currentSummaryUrl = `${API_URL}/api/v1/admin/reports/summary?from=${fromDate}&to=${toDate}&groupBy=${groupBy}`;

      try {
        setSummaryLoading(true);
        setSummaryError('');
        const refreshParam = isRefresh ? '&refresh=1' : '';
        const res = await operationalFetch(
          `${currentSummaryUrl}${refreshParam}`,
          undefined,
          isRefresh ? 0 : undefined
        );

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || `[${res.status}] ${res.statusText}`);
        }

        const json = await res.json();
        if (request !== summaryRequest.current) return;
        const data = readReportSummary(json);
        if (!matchesReportPeriod(data?.meta, fromDate, toDate, groupBy)) throw new Error('Dữ liệu chưa khớp kỳ đang chọn. Vui lòng tải lại.');
        setSummaryData(data);
        if (isRefresh) {
          showToast('Đã làm mới dữ liệu báo cáo!', 'success');
        }
      } catch (err: any) {
        if (request === summaryRequest.current) { setSummaryData(null); setSummaryError(err.message || 'Lỗi kết nối khi tải báo cáo tổng hợp'); }
      } finally {
        if (request === summaryRequest.current) setSummaryLoading(false);
      }
    },
    [fromDate, toDate, groupBy, validateDates, showToast]
  );

  // Kích hoạt fetch khi thay đổi ngày hoặc phân nhóm (ở tab summary)
  useEffect(() => {
    if (userInfo && activeTab === 'summary') {
      fetchSummary();
    }
    return () => { summaryRequest.current++; };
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

  const summaryMatches = matchesReportPeriod(summaryData?.meta, fromDate, toDate, groupBy);

  // Xuất Excel
  const handleExportExcel = useCallback(async () => {
    if (!summaryData || !summaryMatches) return;
    try {
      setIsExporting(true);
      await downloadPeriodSummaryExcel(summaryData);
      showToast('Xuất báo cáo Excel thành công!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi xuất file Excel', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [summaryData, summaryMatches, showToast]);

  /* ════════════════════════════════════════════════════════
     FETCH CHO TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
     ════════════════════════════════════════════════════════ */
  const fetchDailyReports = useCallback(async (silent = false, maxAgeMs?: number) => {
    try {
      if (!silent) setDailyLoading(true);
      const res = await operationalFetch(`${API_URL}/api/v1/reports`, undefined, maxAgeMs);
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
      const hasDailyCache = !!peekOperationalCache(`${API_URL}/api/v1/reports`);
      fetchDailyReports(hasDailyCache);
    }
  }, [userInfo, activeTab, fetchDailyReports]);

  // Polling tự động với Page Visibility khi đang ở tab Nhật ký báo cáo ngày (maxAgeMs = 10s khi poll định kỳ, undefined khi quay lại tab)
  useVisibilityInterval(
    (isPeriodic) => fetchDailyReports(true, isPeriodic ? 10000 : undefined),
    20000,
    { enabled: !!userInfo && activeTab === 'daily' }
  );

  const filteredDailyReports = useMemo(() => {
    return dailyReports.filter((r) => {
      if (focusedReport && r.id !== focusedReport) return false;
      if (dailyFilterDate && !r.date.startsWith(dailyFilterDate)) return false;
      if (dailySearchQuery) {
        const q = reportSearchText(dailySearchQuery);
        if (!reportSearchText(`${r.user?.fullName || ''} ${r.user?.employeeCode || ''} ${r.content || ''}`).includes(q)) return false;
      }
      return true;
    });
  }, [dailyReports, dailyFilterDate, dailySearchQuery, focusedReport]);

  return (
    <main ref={motionScope} data-fp-motion-scope className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg)' }}>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* HEADER & TABS SWITCHER */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[var(--fp-border)] pb-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight flex items-center gap-3">
              <BarChart2 className="text-[var(--fp-accent)]" size={28} />
              Báo cáo
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1 text-sm">
              Xem tổng quan theo kỳ và nội dung nhân viên gửi. Đây là nơi tra cứu; kiểm tra công và lập lương tại Công & Lương.
            </p>
          </div>

          {/* TAB BUTTONS */}
          <LucianSlidingTabs<TabType>
            tabs={[
              { id: 'summary', label: 'Tổng quan hoạt động', icon: TrendingUp },
              { id: 'daily', label: 'Báo cáo công việc', icon: FileText },
            ]}
            activeTab={activeTab}
            onChange={setActiveTab}
            ariaLabel="Chọn chế độ báo cáo"
          />
        </div>

        <ReportGuide section={activeTab} />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)] px-4 py-3 text-xs text-[var(--fp-text-secondary)]">
          <p>{activeTab === 'summary' ? 'Chọn kỳ → xem tổng quan → lọc trường hợp cần kiểm tra. Đối chiếu và lập lương tại Công & Lương.' : 'Đọc nội dung công việc nhân viên đã gửi. Tìm theo tên, mã hoặc nội dung báo cáo.'}</p>
          {canViewPayroll(userInfo?.role) && <Link href={`/timesheets?month=${fromDate.slice(0, 7)}&tab=review`} className="shrink-0 font-semibold text-[var(--fp-accent)]">Công & Lương tháng {Number(fromDate.slice(5, 7))} →</Link>}
        </div>

        {focusedReport && activeTab === 'daily' && <p className="text-sm text-orange-400">Đang xem báo cáo được mở từ thông báo. <button type="button" className="underline" onClick={() => setFocusedReport('')}>Xem tất cả báo cáo</button></p>}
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
                <span className="w-full text-xs font-semibold text-[var(--fp-text-secondary)]">1. Chọn kỳ báo cáo</span>
                {/* PRESET PILLS (#047 Period Segmented Control) */}
                <LucianPeriodSegmented<PresetType>
                  options={[
                    { id: 'this_week', label: 'Tuần này' },
                    { id: 'last_week', label: 'Tuần trước' },
                    { id: 'this_month', label: 'Tháng này' },
                    { id: 'last_month', label: 'Tháng trước' },
                    { id: 'custom', label: 'Tùy chọn' },
                  ]}
                  value={preset}
                  onChange={handlePresetChange}
                  ariaLabel="Chọn khoảng thời gian báo cáo"
                />

                {/* DATE RANGE PICKER (#030 Date Range Calendar) */}
                <LucianDateRangeCalendar
                  from={fromDate}
                  to={toDate}
                  maxDate={getTodayVN()}
                  onChange={({ from: nextFrom, to: nextTo }) => {
                    setPreset('custom');
                    setFromDate(nextFrom);
                    setToDate(nextTo);
                  }}
                />
              </div>

              {/* GROUP BY & ACTIONS */}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-[var(--fp-text-secondary)]">2. Xem theo</span>
                {/* GROUP BY SELECTOR */}
                <div className="flex items-center gap-1 p-1 bg-[var(--fp-bg)] rounded-lg border border-[var(--fp-border)]">
                  <button
                    onClick={() => setGroupBy('user')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-all ${
                      groupBy === 'user'
                        ? 'bg-[var(--fp-accent)] text-white'
                        : 'text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)]'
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
                        : 'text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)]'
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
                        : 'text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)]'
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
                  className="p-2 rounded-lg bg-[var(--fp-bg)] text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)] border border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors disabled:opacity-50"
                  aria-label="Làm mới báo cáo" title="Lấy số liệu mới nhất"
                >
                  <RotateCw size={16} className={summaryLoading ? 'animate-spin' : ''} />
                </button>

                {/* EXPORT EXCEL BUTTON */}
                <button
                  onClick={handleExportExcel}
                  disabled={isExporting || summaryLoading || !summaryData || !summaryMatches}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                >
                  <FileSpreadsheet size={16} />
                  {isExporting ? 'Đang xuất…' : 'Xuất Excel toàn kỳ'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--fp-text-secondary)]"><p>Kỳ đang xem: <strong className="text-[var(--fp-text-primary)]">{formatDateVN(fromDate)} – {formatDateVN(toDate)}</strong> · Theo {groupBy === 'user' ? 'nhân viên' : groupBy === 'team' ? 'đội nhóm' : 'phòng ban'}</p><p>{summaryLoading ? 'Đang tải số liệu…' : summaryMatches && summaryData ? `Cập nhật lúc ${new Date(summaryData.meta.generatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : ''}</p></div>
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
                  <p className="font-semibold text-blue-200">Lưu ý khi đọc báo cáo:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-blue-300/90">
                    {summaryData.notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* SKELETON KHI TẢI DỮ LIỆU */}
            {summaryError ? null : summaryLoading || (!!summaryData && !summaryMatches) ? (
              <LucianReportSkeleton />
            ) : !summaryData || summaryData.breakdown.length === 0 ? (
              /* EMPTY STATE */
              <div
                className="py-12 rounded-xl"
                style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
              >
                <EmptyState3D
                  enable3D={false}
                  icon={<BarChart2 size={26} />}
                  title="Không có dữ liệu trong khoảng thời gian này"
                  description={`Từ ngày ${formatDateVN(fromDate)} đến ${formatDateVN(toDate)} chưa ghi nhận dữ liệu chấm công hoặc nghỉ phép nào trong phạm vi quản lý của bạn.`}
                  action={
                    <button
                      onClick={() => handlePresetChange('this_month')}
                      className="px-4 py-2 text-xs font-semibold bg-[var(--fp-bg)] text-[var(--fp-accent)] border border-[var(--fp-border)] rounded-lg hover:border-[var(--fp-accent)] transition-colors"
                    >
                      Xem dữ liệu tháng này
                    </button>
                  }
                />
              </div>
            ) : (
              /* DỮ LIỆU ĐẦY ĐỦ */
              <div className="space-y-6">
                {/* 4 THẺ TỔNG QUAN */}
                <div data-fp-motion="cards" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                      <div className="text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
                        {summaryData.overview.totalWorkHours.toLocaleString('vi-VN', {
                          maximumFractionDigits: 1,
                        })}{' '}
                        <span className="text-sm font-normal text-[var(--fp-text-muted)]">giờ</span>
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Cần kiểm tra kết thúc ca:{' '}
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
                      <div className="text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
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
                      <div className="text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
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
                      <div className="text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
                        {summaryData.overview.approvedLeaveDays}{' '}
                        <span className="text-sm font-normal text-[var(--fp-text-muted)]">
                          ngày phép
                        </span>
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Vắng chưa có phép ghi nhận:{' '}
                        <span className="text-rose-400 font-medium">
                          {summaryData.overview.unauthorizedLeaveDays}
                        </span>{' '}
                        ngày
                      </p>
                    </div>
                  </div>
                </div>

                <ReportReviewTable rows={summaryData.breakdown} groupBy={groupBy} />
                <details onToggle={event => setShowTrends(event.currentTarget.open)} className="rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-surface)] p-4"><summary className="cursor-pointer font-semibold text-[var(--fp-text-primary)]">Xem xu hướng theo ngày</summary>
                  {showTrends && <div className="mt-4">                {/* BIỂU ĐỒ RECHARTS (GIỜ LÀM & TĂNG CA THEO NGÀY) */}
                <div
                  className="p-5 rounded-xl border space-y-4"
                  style={{
                    background: 'var(--fp-surface)',
                    borderColor: 'var(--fp-border)',
                  }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-[var(--fp-text-primary)]">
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

                  <PeriodTrendsBarChart dailyTrends={summaryData.dailyTrends} />
                </div>

</div>}
                </details>
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════
            NỘI DUNG TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
            ════════════════════════════════════════════════════════ */}
        {activeTab === 'daily' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-[var(--fp-text-secondary)]">Đang hiển thị {filteredDailyReports.length} báo cáo{dailyFilterDate ? ` ngày ${formatDateVN(dailyFilterDate)}` : ' trong tất cả ngày'}</p><div className="flex gap-2"><button type="button" aria-pressed={dailyFilterDate === getTodayVN()} onClick={() => setDailyFilterDate(getTodayVN())} className="rounded-lg border border-[var(--fp-border)] px-3 py-2 text-xs text-[var(--fp-accent)]">Hôm nay</button><button type="button" aria-pressed={!dailyFilterDate} onClick={() => setDailyFilterDate('')} className="rounded-lg border border-[var(--fp-border)] px-3 py-2 text-xs text-[var(--fp-text-secondary)]">Tất cả ngày</button></div></div>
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
                  aria-label="Tìm báo cáo công việc" placeholder="Tìm tên, mã hoặc nội dung…"
                  value={dailySearchQuery}
                  onChange={(e) => setDailySearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
                />
              </div>

              <div className="flex gap-4">
                <div className="relative">
                  <Calendar
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]"
                    size={18}
                  />
                  <input
                    type="date" aria-label="Lọc ngày báo cáo công việc" max={getTodayVN()}
                    value={dailyFilterDate}
                    onChange={(e) => setDailyFilterDate(e.target.value)}
                    className="pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] cursor-pointer"
                    style={{ colorScheme: 'dark' }}
                  />
                </div>
                <button
                  onClick={() => { setDailyFilterDate(''); setDailySearchQuery(''); }}
                  className="px-4 py-2 bg-[var(--fp-bg)] text-[var(--fp-text-secondary)] rounded-lg border border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  Xóa bộ lọc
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
                    <h3 className="text-lg font-medium text-[var(--fp-text-primary)] mb-2">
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
                    <h3 className="text-lg font-medium text-[var(--fp-text-primary)] mb-2">Chưa có báo cáo nào</h3>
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
                        <h3 className="text-[var(--fp-text-primary)] font-medium">
                          {report.user?.fullName || 'Không xác định'}
                        </h3>
                        <p className="text-[var(--fp-text-muted)] text-xs">
                          {report.user?.employeeCode ? report.user.employeeCode.toUpperCase() : 'Không có mã NV'}
                        </p>
                      </div>
                      <div className="ml-auto text-xs text-[var(--fp-text-secondary)] bg-[var(--fp-bg)] px-2 py-1 rounded border border-[var(--fp-border)]">
                        {formatDateVN(report.date.split('T')[0])}
                      </div>
                    </div>

                    <div className="flex-1 bg-[var(--fp-bg)] rounded-lg p-3 border border-[var(--fp-border)]">
                      <ReportContent content={report.content} />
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
