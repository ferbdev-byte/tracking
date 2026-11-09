"use client";
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import React, { useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, Banknote, ArrowRight, Download, RefreshCw, Users, AlertTriangle } from 'lucide-react';
import { authFetch, getUserInfo, canViewPayroll } from '@/lib/auth';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import type { TimesheetExportData, TimesheetDetailItem } from '@/lib/timesheetExporter';
import { monthRange, reviewReasons, resolveWorkPayTab } from '@/lib/workPayReview';
import { StateBlock } from '@/components/calm/StateBlock';
import { Drawer } from '@/components/calm/Drawer';
import { Chip } from '@/components/calm/Chip';
import '@/components/calm/payroll/calm-payroll.css';
import PayrollGuide from './PayrollGuide';
import { WORK_PAY_TABS, REVIEW_COLOUR, type Colour } from './workPayTabs';

const PayrollPeriods = dynamic(() => import('./PayrollPeriods'), { loading: () => <p role="status" className="py-status">Đang mở các kỳ lương…</p> });
const DailyReconciliation = dynamic(() => import('./DailyReconciliation'));
const emptySubscribe = () => () => {};
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
type Tab = 'month' | 'review' | 'payroll';
const tabs = [{ id: 'month', label: 'Kiểm tra chấm công', icon: CalendarDays }, { id: 'payroll', label: 'Lập & gửi lương', icon: Banknote }] as const;
const PAGE_SIZE = 30;
const formatDay = (date: string) => date.split('-').reverse().join('/');
const colourStyle = (c: Colour) => ({ '--tab-color': c.color, '--tab-tint': c.tint } as React.CSSProperties);

export default function WorkPayWorkspace({ initialTab = 'month' }: { initialTab?: Tab }) {
  const params = useSearchParams();
  const router = useRouter();
  const proposedMonth = params.get('month') || params.get('date')?.slice(0, 7) || '';
  const month = monthRange(proposedMonth) ? proposedMonth : getTodayDateStringGMT7().slice(0, 7);
  const range = monthRange(month)!;
  const queryTab = params.get('tab');
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const role = hydrated ? getUserInfo()?.role : undefined;
  // ACCOUNTANT không dùng Kiểm tra chấm công (máy chủ trả rỗng): luôn ở tab lương.
  const accountant = role === 'ACCOUNTANT';
  const tab: Tab = accountant ? 'payroll' : resolveWorkPayTab(queryTab, initialTab, canViewPayroll(role));
  const [dayColumns, setDayColumns] = useState(false);
  const [loaded, setLoaded] = useState<{ month: string; data: TimesheetExportData } | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<TimesheetDetailItem | null>(null);
  const [daily, setDaily] = useState(false);
  const [exporting, setExporting] = useState(false);
  const data = loaded?.month === month ? loaded.data : null;
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !!data, tab);
  const changeContext = (nextMonth: string, nextTab: Tab) => {
    if (!monthRange(nextMonth)) return;
    setSelected(null);
    setPage(0);
    setDaily(false);
    router.replace(`/timesheets?month=${nextMonth}&tab=${nextTab}`, { scroll: false });
  };

  useEffect(() => {
    if (accountant && queryTab !== 'payroll' && initialTab !== 'payroll') router.replace(`/payroll?month=${month}`, { scroll: false });
  }, [accountant, queryTab, initialTab, month, router]);

  useEffect(() => {
    if (!hydrated || tab === 'payroll') return;
    let active = true;
    setError('');
    setLoaded(null);
    const query = new URLSearchParams({ startDate: range.start, endDate: range.end });
    void (async () => {
      try {
        const response = await authFetch(`${API_URL}/api/v1/admin/timesheet-range?${query}`);
        if (!response.ok) throw new Error(response.status === 403 ? 'Tài khoản chưa có quyền xem dữ liệu công từ app (reports.view). Quyền lương được kiểm tra riêng.' : 'Không tải được bảng công. Vui lòng thử lại.');
        const result: TimesheetExportData = await response.json();
        if (!Array.isArray(result?.summary) || !Array.isArray(result.details) || result.meta?.startDate !== range.start || result.meta?.endDate !== range.end) throw new Error('Dữ liệu trả về không khớp kỳ đã chọn. Vui lòng tải lại.');
        if (active) setLoaded({ month, data: result });
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải dữ liệu.');
      }
    })();
    return () => { active = false; };
  }, [hydrated, month, range.start, range.end, reload, tab === 'payroll']);

  const rows = useMemo(() => data?.summary.filter(person => `${person.fullName} ${person.employeeCode} ${person.department}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi').trim())) || [], [data, search]);
  const days = useMemo(() => new Map(data?.details.map(day => [`${day.userId}:${day.date}`, day])), [data]);
  const visibleUsers = useMemo(() => new Set(rows.map(person => person.userId)), [rows]);
  const review = data?.details.filter(day => reviewReasons(day).length > 0 && visibleUsers.has(day.userId)) || [];
  const reviewDayCount = data ? data.details.filter(day => reviewReasons(day).length > 0).length : 0;
  const itemCount = tab === 'review' ? review.length : rows.length;
  const pageCount = Math.max(1, Math.ceil(itemCount / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * PAGE_SIZE;
  const exportData = async () => {
    if (!data || exporting) return;
    setExporting(true);
    try {
      const { downloadTimesheetExcel } = await import('@/lib/timesheetExporter');
      await downloadTimesheetExcel(data, `Cong-he-thong-${month}.xlsx`);
    } catch { setError('Không xuất được Excel. Vui lòng thử lại.'); }
    finally { setExporting(false); }
  };

  // Thẻ khu vực (link có aria-current); click thường được chặn để giữ đúng hợp đồng
  // changeContext (router.replace, bỏ ?date, reset chọn/trang/tra cứu) — Ctrl/Cmd/chuột giữa vẫn mở tab mới.
  const activeTabId: Tab = tab === 'payroll' ? 'payroll' : 'month';
  const tabHref = (id: Tab) => `/timesheets?month=${month}&tab=${id}`;
  const subTabItems = tabs.filter(item => item.id === 'payroll' ? canViewPayroll(role) : !accountant).map(item => ({ id: item.id, href: tabHref(item.id), label: item.label, icon: item.icon }));
  const onTabClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as HTMLElement).closest('a');
    if (!anchor) return;
    const next = new URL(anchor.getAttribute('href') || '', 'http://local').searchParams.get('tab');
    if (next !== 'month' && next !== 'payroll') return;
    event.preventDefault();
    changeContext(month, next);
  };

  const reviewTitle = tab === 'month' && dayColumns ? 'Chi tiết từng ngày' : tab === 'month' ? 'Tổng hợp nhân viên' : 'Cần xác nhận';

  return <main ref={motionScope} data-fp-motion-scope className="py-ws">
    <header className="py-head">
      <div className="py-head-text">
        <span className="py-eyebrow">Quản lý công và lương</span>
        <h1 className="py-h1">Công & Lương</h1>
        <p className="py-intro" style={{ margin: '4px 0 0' }}>Chọn tháng trước. Lập lương từ Excel hoặc kiểm tra ghi nhận từ app ở khu riêng.</p>
      </div>
      <div className="py-head-side">
        <label className="py-field" style={{ flex: '0 0 auto' }}>
          <span className="py-lbl">Kỳ làm việc</span>
          <input className="py-inp" aria-label="Kỳ làm việc" type="month" min="2000-01" max="2100-12" value={month} onInput={event => changeContext(event.currentTarget.value, tab)} />
        </label>
        {hydrated && <PayrollGuide key={tab} section={tab} />}
      </div>
    </header>

    {/* The two areas as colour cards (07/11/2026): icon, name, one line on what it is for; links keep ?month & ?tab as before */}
    <div onClickCapture={onTabClick}>
      <nav aria-label="Khu vực Công và Lương" className="py-nav">
        {subTabItems.map(item => {
          const Icon = item.icon;
          const flagged = item.id === 'month' && data && reviewDayCount > 0 ? reviewDayCount : 0;
          return <Link key={item.id} href={item.href} aria-current={item.id === activeTabId ? 'page' : undefined} className="py-nav-tab" style={colourStyle(WORK_PAY_TABS[item.id])}>
            <span className="py-nav-icon" aria-hidden="true"><Icon size={20} /></span>
            <span className="py-nav-text">
              <span className="py-nav-label">{item.label}{flagged > 0 && <span className="py-nav-count" style={colourStyle(REVIEW_COLOUR)}>{flagged} ngày cần xem</span>}</span>
              <span className="py-nav-hint">{WORK_PAY_TABS[item.id].hint}</span>
            </span>
          </Link>;
        })}
      </nav>
    </div>

    <div className="py-area" key={activeTabId} style={colourStyle(WORK_PAY_TABS[activeTabId])}>
    {tab === 'payroll' ? <PayrollPeriods key={month} month={month} /> : <>
      <details className="py-card py-card--pad py-details">
        <summary>Công hệ thống · chưa phải bảng Excel / lương đã duyệt</summary>
        <p>Gồm ca làm, nghỉ phép và chính sách công do server tổng hợp; chưa phải bảng công Excel đã duyệt hay số tiền lương. Không có GPS không đồng nghĩa với nghỉ làm; thời gian riêng tư không dùng để trừ công.</p>
        <p><Link className="py-link" href={`/timesheets?month=${month}&tab=payroll`}>Mở kỳ Excel / phiếu lương <ArrowRight size={16} aria-hidden="true" /></Link></p>
      </details>

      <div className="py-row">
        <div className="py-seg" role="group" aria-label="Chế độ kiểm tra chấm công">
          <button type="button" aria-pressed={tab === 'month' && !dayColumns} onClick={() => { setDayColumns(false); changeContext(month, 'month'); }}>Tổng hợp nhân viên</button>
          <button type="button" aria-pressed={tab === 'month' && dayColumns} onClick={() => { setDayColumns(true); changeContext(month, 'month'); }}>Chi tiết từng ngày</button>
          <button type="button" aria-pressed={tab === 'review'} className="py-seg-review" style={colourStyle(REVIEW_COLOUR)} onClick={() => changeContext(month, 'review')}>Cần xác nhận {data ? `(${reviewDayCount})` : ''}</button>
        </div>
        <label className="py-field" style={{ flex: '1 1 220px', maxWidth: 360 }}>
          <span className="py-lbl">Tìm nhân viên</span>
          <input className="py-inp" type="search" placeholder="Tên, mã NV, phòng ban…" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
        </label>
        <span className="py-grow" />
        <button type="button" className="calm-btn" onClick={() => setReload(value => value + 1)}><RefreshCw size={16} aria-hidden="true" /> Tải lại</button>
        <button type="button" className="calm-btn" disabled={!data || exporting} aria-busy={exporting} onClick={exportData}><Download size={16} aria-hidden="true" />{exporting ? 'Đang xuất…' : 'Xuất công hệ thống toàn kỳ'}</button>
      </div>

      {error && (error.includes('reports.view')
        ? <div role="alert"><StateBlock kind="forbidden" title="Không có quyền xem công từ app" message={error} actionLabel="Về Bảng điều khiển" actionHref="/" /></div>
        : <StateBlock kind="error" title={error} actionLabel="Thử lại" onAction={() => setReload(value => value + 1)} />)}
      {!data && !error && <StateBlock kind="loading" title={`Đang tổng hợp công tháng ${month}…`} lines={6} />}
      {data && <>
        <div className="py-card py-card--pad py-row" style={{ gap: '12px 24px', alignItems: 'baseline' }}>
          <span className="py-pill" data-accent="blue"><Users size={16} aria-hidden="true" /><strong className="py-amt">{data.summary.length}</strong> nhân viên</span>
          <span className="py-pill" data-accent={reviewDayCount > 0 ? 'amber' : 'green'}><AlertTriangle size={16} aria-hidden="true" /><strong className="py-amt">{reviewDayCount}</strong> ngày cần xác nhận</span>
          <span className="py-muted" style={{ flex: '1 1 240px' }}>{tab === 'month' && dayColumns ? 'Đơn vị trong ô: giờ làm · Bấm ô để xem chi tiết' : 'Chọn nhân viên hoặc mục cần xác nhận để xem bằng chứng.'}</span>
        </div>

        {tab === 'month' && !dayColumns ? <section key="summary" className="py-card py-enter" aria-labelledby="py-sum-title">
          <div className="py-card-head"><h2 id="py-sum-title" className="py-h2">Tổng hợp ghi nhận từ app tháng {month}</h2><span className="py-note">· chưa phải công Excel đã duyệt</span></div>
          <div className="py-table-wrap">
            <table className="py-table" style={{ minWidth: 720 }}>
              <thead><tr><th scope="col">Nhân viên</th><th scope="col" className="py-r">Ngày công hệ thống</th><th scope="col" className="py-r">Tổng giờ</th><th scope="col" className="py-r">Giờ tăng ca</th><th scope="col" className="py-r">Cần xác nhận</th><th scope="col">Thao tác</th></tr></thead>
              <tbody>{rows.slice(pageStart, pageStart + PAGE_SIZE).map(person => {
                const signals = person.lateCount + person.forgotEndShiftDays;
                return <tr key={person.userId}>
                  <th scope="row" style={{ background: 'transparent', color: 'inherit', fontSize: 14, fontWeight: 600, borderTop: '1px solid var(--calm-line)', padding: '10px 16px' }}>{person.fullName}<span className="py-sub">{person.employeeCode} · {person.department || 'Chưa có phòng ban'}</span></th>
                  <td className="py-r py-amt">{person.totalWorkDays}</td>
                  <td className="py-r py-amt">{person.totalWorkHours}</td>
                  <td className="py-r py-amt">{person.totalOvertimeHours}</td>
                  <td className="py-r"><Chip tone={signals > 0 ? 'warn' : 'mute'}>{signals} dấu hiệu</Chip></td>
                  <td><button type="button" className="calm-btn calm-btn--sm" onClick={() => { setSearch(person.employeeCode || person.fullName); setDayColumns(true); setPage(0); }}>Xem từng ngày →</button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          {rows.length === 0 && <p className="py-empty">Không có nhân viên phù hợp với kỳ hoặc tìm kiếm.</p>}
        </section> : tab === 'month' ? <section key="days" className="py-card py-enter" aria-labelledby="py-grid-title">
          <div className="py-card-head"><h2 id="py-grid-title" className="py-h2">Bảng công hệ thống tháng {month}</h2><span className="py-note">— kéo ngang để xem các ngày · cột Nhân viên và đầu bảng ghim</span></div>
          <div className="py-grid">
            <table className="py-table">
              <thead><tr><th scope="col">Nhân viên</th>{Array.from({ length: range.days }, (_, index) => <th scope="col" key={index}>{index + 1}</th>)}<th scope="col">Tổng giờ</th></tr></thead>
              <tbody>{rows.slice(pageStart, pageStart + PAGE_SIZE).map(person => <tr key={person.userId}>
                <th scope="row" style={{ fontSize: 14, fontWeight: 600, color: 'inherit', whiteSpace: 'nowrap' }}>{person.fullName}<span className="py-sub" style={{ whiteSpace: 'nowrap' }}>{person.employeeCode} · {person.department || 'Chưa có phòng ban'}</span></th>
                {Array.from({ length: range.days }, (_, index) => {
                  const date = `${month}-${String(index + 1).padStart(2, '0')}`;
                  const day = days.get(`${person.userId}:${date}`);
                  const flagged = day ? reviewReasons(day).length > 0 : false;
                  return <td key={date}>{day ? <button type="button" className={`py-cell${flagged ? ' py-cell--flag' : ''}`} aria-label={`${person.fullName}, ngày ${index + 1}, ${day.workHours} giờ${flagged ? ', cần kiểm tra' : ''}`} onClick={() => setSelected(day)}>{day.workHours}{flagged && <small aria-hidden="true">•</small>}</button> : <span className="py-none" title="Chưa có ghi nhận trong dữ liệu trả về">—</span>}</td>;
                })}
                <td className="py-amt">{person.totalWorkHours}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {rows.length === 0 && <p className="py-empty">Không có nhân viên phù hợp. Thử bỏ tìm kiếm hoặc chọn kỳ khác.</p>}
        </section> : <section key="review" className="py-card py-enter py-card--review" style={colourStyle(REVIEW_COLOUR)} aria-labelledby="py-review-title">
          <div className="py-card-head py-card-head--top">
            <div style={{ flex: '1 1 320px', minWidth: 0 }}><h2 id="py-review-title" className="py-h2">Các ngày cần xác nhận</h2><p className="py-muted" style={{ margin: 0 }}>Đối chiếu trước khi kế toán nhập hoặc chốt công. Các cảnh báo dưới đây chưa tự thay đổi công, lương.</p></div>
            <button type="button" className="calm-btn" aria-expanded={daily} onClick={() => setDaily(value => !value)}>{daily ? 'Đóng tra cứu ca từng ngày' : 'Tra cứu ca / số lần check-in từng ngày'}</button>
          </div>
          {daily && <div style={{ margin: '0 16px 12px' }} className="py-card py-card--dashed"><DailyReconciliation key={month} initialDate={params.get('date')?.startsWith(month) ? params.get('date')! : range.start} /></div>}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {review.length === 0 ? <p className="py-empty">Không có cảnh báo đi trễ / quên kết thúc ca trong dữ liệu đang xem. Điều này chưa thay cho việc duyệt công.</p> : review.slice(pageStart, pageStart + PAGE_SIZE).map(day => <button type="button" className="py-rowlink" key={`${day.userId}:${day.date}`} aria-label={`Mở chi tiết: ${day.fullName}, ${formatDay(day.date)}`} onClick={() => setSelected(day)}>
              <span><span className="py-strong" style={{ display: 'block' }}>{day.fullName}</span><span className="py-sub">{formatDay(day.date)} · {day.workHours} giờ ghi nhận</span></span>
              <Chip tone="warn">{reviewReasons(day).join(' · ')}</Chip>
              <ArrowRight size={18} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />
            </button>)}
          </div>
        </section>}

        {itemCount > PAGE_SIZE && <nav className="py-pagination" aria-label="Phân trang dữ liệu công">
          <span>{pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, itemCount)} / {itemCount} {tab === 'month' ? 'nhân viên' : 'ngày cần kiểm tra'}</span>
          <div><button type="button" className="calm-btn calm-btn--sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trước</button><button type="button" className="calm-btn calm-btn--sm" disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)}>Tiếp</button></div>
        </nav>}
        <p className="py-muted" style={{ margin: 0, borderTop: '1px solid var(--calm-line)', paddingTop: 12 }}>— Chưa có ghi nhận · • Cần kiểm tra · Lương, tăng ca và khoản thưởng vẫn cần người có quyền duyệt.</p>
      </>}
    </>}
    </div>
    {selected && selected.date.startsWith(month) && <DayDetail day={selected} onClose={() => setSelected(null)} />}
  </main>;
}

/** Drawer phải (desktop) / sheet đáy (mobile) "Chi tiết công hệ thống" — thay <dialog> cũ, nội dung y nguyên (PY-035 ĐỔI CHỖ). */
function DayDetail({ day, onClose }: { day: TimesheetDetailItem; onClose: () => void }) {
  const reasons = reviewReasons(day);
  const fields: [string, string][] = [
    ['Vào ca', day.checkinTime || 'Chưa ghi nhận'],
    ['Kết thúc', day.checkoutTime || 'Chưa ghi nhận'],
    ['Giờ làm', `${day.workHours} giờ`],
    ['Giờ tăng ca ghi nhận', `${day.overtimeHours} giờ — chưa phải tiền tăng ca`],
    ['Địa điểm', day.locationName || 'Chưa ghi nhận'],
    ['Xin phép', day.leaveType || 'Không có dữ liệu'],
    ['Cần kiểm tra', reasons.join(' · ') || 'Không có cờ cảnh báo'],
    ['Ghi chú server', day.statusNote || 'Không có'],
  ];
  return <Drawer open onClose={onClose} title={`${day.fullName} · ngày ${formatDay(day.date)}`} closeLabel="Đóng chi tiết ngày công" width={540}
    footer={<>
      <Link className="calm-btn calm-btn--primary" href={`/employees/${encodeURIComponent(day.userId)}?date=${day.date}`}>Xem lộ trình & check-in ngày này <ArrowRight size={16} aria-hidden="true" /></Link>
      <button type="button" className="calm-btn" onClick={onClose}>Đóng</button>
    </>}>
    <div className="py-stack">
      <span className="py-eyebrow">Chi tiết công hệ thống</span>
      <div className="py-chips"><Chip tone={reasons.length ? 'warn' : 'ok'}>{reasons.length ? 'Cần kiểm tra' : 'Không có cờ cảnh báo'}</Chip></div>
      <dl className="py-kv">{fields.map(([label, value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{value}</dd></React.Fragment>)}</dl>
      <p className="py-card py-card--pad py-card--sunken py-muted" style={{ margin: 0 }}>Chỉ xem bằng chứng. Không tự duyệt, sửa công hoặc ghi đè dữ liệu Excel.</p>
    </div>
  </Drawer>;
}
