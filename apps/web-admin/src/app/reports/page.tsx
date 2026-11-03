'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import ReportReviewTable from '../../components/reports/ReportReviewTable';
import ReportGuide from '../../components/reports/ReportGuide';
import { matchesReportPeriod, reportSearchText, reportPresetDates, readReportSummary } from '../../lib/reportReview';
import { getUserInfo, canViewPayroll } from '../../lib/auth';
import { operationalFetch, peekOperationalCache } from '../../lib/operationalCache';
import { useVisibilityInterval } from '../../hooks/useVisibilityInterval';
import {
  Calendar,
  Search,
  TrendingUp,
  RotateCw,
  FileSpreadsheet,
  Users,
  Building2,
  Layers,
  FileText,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useToast } from '../../components/providers/ToastProvider';
import { LucianPeriodSegmented } from '../../components/ui/LucianPeriodSegmented';
import { LucianDateRangeCalendar } from '../../components/ui/LucianDateRangeCalendar';
import { StateBlock } from '@/components/calm/StateBlock';
import { ReportTabs } from '@/components/calm/hr/ReportTabs';
import { ReportKpiCards } from '@/components/calm/hr/ReportKpiCards';
import { ReportSummarySkeleton, DailyReportsSkeleton } from '@/components/calm/hr/ReportSkeletons';
import { DailyReportCard, type DailyReport } from '@/components/calm/hr/DailyReportCard';
import { forbiddenMessage, formatDateVN, getTodayVN, isForbiddenMessage } from '@/components/calm/hr/hrShared';
import '@/components/calm/hr/calm-hr.css';
const PeriodTrendsBarChart = dynamic(
  () => import('../../components/reports/PeriodTrendsBarChart'),
  {
    ssr: false,
    loading: () => (
      <div className="hr-trend-placeholder animate-pulse">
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

/**
 * Tính khoảng ngày theo Preset (theo giờ Việt Nam)
 */
function getPresetDates(preset: PresetType) { return reportPresetDates(preset, getTodayVN()); }

const GROUP_LABEL: Record<GroupByType, string> = { user: 'nhân viên', team: 'đội nhóm', department: 'phòng ban' };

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
  const [summaryForbidden, setSummaryForbidden] = useState<boolean>(false);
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
  const motionScope = useRef<HTMLElement>(null);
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
        setSummaryForbidden(false);
        setSummaryLoading(false);
        return;
      }

      const currentSummaryUrl = `${API_URL}/api/v1/admin/reports/summary?from=${fromDate}&to=${toDate}&groupBy=${groupBy}`;
      let status = 0;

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
          status = res.status;
          const errJson = await res.json().catch(() => null);
          throw new Error(errJson?.error || `[${res.status}] ${res.statusText}`);
        }

        const json = await res.json();
        if (request !== summaryRequest.current) return;
        const data = readReportSummary(json);
        if (!matchesReportPeriod(data?.meta, fromDate, toDate, groupBy)) throw new Error('Dữ liệu chưa khớp kỳ đang chọn. Vui lòng tải lại.');
        setSummaryData(data);
        setSummaryForbidden(false);
        if (isRefresh) {
          showToast('Đã làm mới dữ liệu báo cáo!', 'success');
        }
      } catch (err: any) {
        if (request === summaryRequest.current) { setSummaryData(null); setSummaryError(err.message || 'Lỗi kết nối khi tải báo cáo tổng hợp'); setSummaryForbidden(status === 403); }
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

  const dailyForbidden = !!dailyError && isForbiddenMessage(dailyError);
  const today = getTodayVN();

  return (
    <main ref={motionScope} data-fp-motion-scope className="hr-page">
      {/* HEADER */}
      <div className="hr-head">
        <div className="hr-head-text">
          <h1 className="hr-title">Báo cáo</h1>
          <p className="hr-sub">Xem tổng quan theo kỳ và nội dung nhân viên gửi. Đây là nơi tra cứu; kiểm tra công và lập lương tại Công &amp; Lương.</p>
        </div>
        {canViewPayroll(userInfo?.role) && <Link href={`/timesheets?month=${fromDate.slice(0, 7)}&tab=review`} className="calm-btn">Công &amp; Lương tháng {Number(fromDate.slice(5, 7))} →</Link>}
      </div>

      {/* TAB SWITCHER + HƯỚNG DẪN */}
      <div className="hr-row hr-row--between">
        <ReportTabs<TabType>
          tabs={[
            { id: 'summary', label: 'Tổng quan hoạt động', icon: TrendingUp },
            { id: 'daily', label: 'Báo cáo công việc', icon: FileText },
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
          ariaLabel="Chọn chế độ báo cáo"
        />
        <ReportGuide section={activeTab} />
      </div>
      <p className="hr-note">{activeTab === 'summary' ? 'Chọn kỳ → xem tổng quan → lọc trường hợp cần kiểm tra. Đối chiếu và lập lương tại Công & Lương.' : 'Đọc nội dung công việc nhân viên đã gửi. Tìm theo tên, mã hoặc nội dung báo cáo.'}</p>

      {/* ════════════════════════════════════════════════════════
          NỘI DUNG TAB 1: TỔNG HỢP TUẦN / THÁNG
          ════════════════════════════════════════════════════════ */}
      {activeTab === 'summary' && (
        <div className="hr-stack" style={{ gap: 20 }}>
          {/* TOOLBAR CONTROLS: PRESET, DATE PICKER, GROUP BY, ACTIONS */}
          <section className="hr-card hr-card--pad" aria-label="Chọn kỳ báo cáo">
            <div className="hr-row">
              <span style={{ fontWeight: 600, flex: '0 0 auto' }}>1. Chọn kỳ báo cáo</span>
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
                maxDate={today}
                onChange={({ from: nextFrom, to: nextTo }) => {
                  setPreset('custom');
                  setFromDate(nextFrom);
                  setToDate(nextTo);
                }}
              />
            </div>

            <div className="hr-row">
              <span style={{ fontWeight: 600, flex: '0 0 auto' }}>2. Xem theo</span>
              {/* GROUP BY SELECTOR */}
              <div className="hr-seg" role="group" aria-label="Phân nhóm báo cáo">
                <button type="button" aria-pressed={groupBy === 'user'} onClick={() => setGroupBy('user')}><Users size={14} aria-hidden="true" />Nhân viên</button>
                <button type="button" aria-pressed={groupBy === 'team'} onClick={() => setGroupBy('team')}><Layers size={14} aria-hidden="true" />Đội nhóm</button>
                <button type="button" aria-pressed={groupBy === 'department'} onClick={() => setGroupBy('department')}><Building2 size={14} aria-hidden="true" />Phòng ban</button>
              </div>
              <span className="hr-spacer" />
              {/* REFRESH BUTTON */}
              <button
                type="button"
                className="hr-ibtn"
                onClick={() => fetchSummary(true)}
                disabled={summaryLoading}
                aria-label="Làm mới báo cáo" title="Lấy số liệu mới nhất"
              >
                <RotateCw size={16} className={summaryLoading ? 'animate-spin' : ''} aria-hidden="true" />
              </button>
              {/* EXPORT EXCEL BUTTON */}
              <button
                type="button"
                className="calm-btn"
                onClick={handleExportExcel}
                disabled={isExporting || summaryLoading || !summaryData || !summaryMatches}
              >
                <FileSpreadsheet size={16} aria-hidden="true" />
                {isExporting ? 'Đang xuất…' : 'Xuất Excel toàn kỳ'}
              </button>
            </div>
          </section>

          <div className="hr-row hr-row--between">
            <p style={{ margin: 0 }}>Kỳ đang xem: <strong>{formatDateVN(fromDate)} – {formatDateVN(toDate)}</strong> · Theo {GROUP_LABEL[groupBy]}</p>
            <p className="hr-note">{summaryLoading ? 'Đang tải số liệu…' : summaryMatches && summaryData ? `Cập nhật lúc ${new Date(summaryData.meta.generatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : ''}</p>
          </div>

          {/* ERROR / FORBIDDEN */}
          {summaryError && (
            summaryForbidden ? (
              <StateBlock
                kind="forbidden"
                title="Không có quyền xem báo cáo"
                role={userInfo?.role}
                message={forbiddenMessage('báo cáo', userInfo?.role, summaryError)}
                className="max-w-2xl"
              />
            ) : (
              <StateBlock kind="error" title="Không thể tải báo cáo" message={summaryError} onAction={() => fetchSummary()} />
            )
          )}

          {/* NOTES BANNER */}
          {summaryData?.notes && summaryData.notes.length > 0 && (
            <div className="hr-banner hr-banner--info hr-banner--column">
              <div style={{ fontWeight: 600 }}>Lưu ý khi đọc báo cáo:</div>
              <ul>
                {summaryData.notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* SKELETON KHI TẢI DỮ LIỆU */}
          {summaryError ? null : summaryLoading || (!!summaryData && !summaryMatches) ? (
            <ReportSummarySkeleton />
          ) : !summaryData || summaryData.breakdown.length === 0 ? (
            /* EMPTY STATE */
            <StateBlock
              kind="empty"
              title="Không có dữ liệu trong khoảng thời gian này"
              message={`Từ ngày ${formatDateVN(fromDate)} đến ${formatDateVN(toDate)} chưa ghi nhận dữ liệu chấm công hoặc nghỉ phép nào trong phạm vi quản lý của bạn.`}
              actionLabel="Xem dữ liệu tháng này"
              onAction={() => handlePresetChange('this_month')}
            />
          ) : (
            /* DỮ LIỆU ĐẦY ĐỦ */
            <div className="hr-stack" style={{ gap: 20 }}>
              {/* 4 THẺ TỔNG QUAN */}
              <ReportKpiCards overview={summaryData.overview} />

              <ReportReviewTable rows={summaryData.breakdown} groupBy={groupBy} />
              <details className="hr-card hr-card--pad hr-details hr-details--card" onToggle={event => setShowTrends(event.currentTarget.open)}>
                <summary>Xem xu hướng theo ngày</summary>
                {showTrends && (
                  <div className="hr-stack">
                    {/* BIỂU ĐỒ RECHARTS (GIỜ LÀM & TĂNG CA THEO NGÀY) */}
                    <div className="hr-row hr-row--between" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <h3 className="hr-h3">Biểu đồ xu hướng giờ làm việc &amp; Tăng ca</h3>
                        <p className="hr-note">Tổng hợp toàn bộ nhân sự theo từng ngày trong giai đoạn từ {formatDateVN(fromDate)} đến {formatDateVN(toDate)}</p>
                      </div>
                      <div className="hr-legend" aria-label="Chú giải">
                        <span><span className="hr-swatch hr-swatch--work" aria-hidden="true" />Giờ làm việc</span>
                        <span><span className="hr-swatch hr-swatch--ot" aria-hidden="true" />Tăng ca (OT)</span>
                      </div>
                    </div>
                    <PeriodTrendsBarChart dailyTrends={summaryData.dailyTrends} />
                  </div>
                )}
              </details>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          NỘI DUNG TAB 2: NHẬT KÝ BÁO CÁO NGÀY (CŨ)
          ════════════════════════════════════════════════════════ */}
      {activeTab === 'daily' && (
        <div className="hr-stack" style={{ gap: 20 }}>
          {focusedReport && (
            <div className="hr-banner hr-banner--info">
              <span className="hr-banner-text">Đang xem báo cáo được mở từ thông báo.</span>
              <button type="button" className="hr-link" onClick={() => setFocusedReport('')}>Xem tất cả báo cáo</button>
            </div>
          )}

          <div className="hr-row">
            <div className="hr-seg" role="group" aria-label="Lọc ngày nhanh">
              <button type="button" aria-pressed={dailyFilterDate === today} onClick={() => setDailyFilterDate(today)}>Hôm nay</button>
              <button type="button" aria-pressed={!dailyFilterDate} onClick={() => setDailyFilterDate('')}>Tất cả ngày</button>
            </div>
            <label className="hr-search" style={{ flexBasis: 240 }}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm báo cáo công việc" placeholder="Tìm tên, mã hoặc nội dung…"
                value={dailySearchQuery}
                onChange={(e) => setDailySearchQuery(e.target.value)}
              />
            </label>
            <label className="hr-field">
              <Calendar size={16} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />
              <input
                type="date" aria-label="Lọc ngày báo cáo công việc" max={today}
                className="hr-input"
                value={dailyFilterDate}
                onChange={(e) => setDailyFilterDate(e.target.value)}
              />
            </label>
            <button type="button" className="calm-btn" onClick={() => { setDailyFilterDate(''); setDailySearchQuery(''); }}>
              Xóa bộ lọc
            </button>
          </div>

          <div className="hr-row hr-row--between">
            <p role="status" style={{ margin: 0 }}>Đang hiển thị {filteredDailyReports.length} báo cáo{dailyFilterDate ? ` ngày ${formatDateVN(dailyFilterDate)}` : ' trong tất cả ngày'}</p>
            <p className="hr-note">Tự làm mới mỗi 20 s khi tab mở</p>
          </div>

          {dailyError && (
            dailyForbidden ? (
              <StateBlock
                kind="forbidden"
                title="Không có quyền xem báo cáo"
                role={userInfo?.role}
                message={forbiddenMessage('báo cáo công việc', userInfo?.role, dailyError)}
                className="max-w-2xl"
              />
            ) : (
              <StateBlock kind="error" title="Không thể tải báo cáo công việc" message={<code>{dailyError}</code>} onAction={() => fetchDailyReports()} />
            )
          )}

          {dailyLoading ? (
            <DailyReportsSkeleton />
          ) : filteredDailyReports.length === 0 ? (
            dailySearchQuery || dailyFilterDate ? (
              <StateBlock
                kind="empty"
                title="Không tìm thấy báo cáo phù hợp"
                message={`Không có báo cáo nào khớp với ngày ${dailyFilterDate ? `"${dailyFilterDate}"` : ''} hoặc từ khóa tìm kiếm đã chọn.`}
                actionLabel="Xem tất cả báo cáo"
                onAction={() => {
                  setDailyFilterDate('');
                  setDailySearchQuery('');
                }}
              />
            ) : (
              <StateBlock
                kind="empty"
                title="Chưa có báo cáo nào"
                message="Hiện chưa có nhân sự nào gửi báo cáo công việc trên hệ thống."
              />
            )
          ) : (
            <div className="hr-cards">
              {filteredDailyReports.map((report) => (
                <DailyReportCard key={report.id} report={report} />
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
