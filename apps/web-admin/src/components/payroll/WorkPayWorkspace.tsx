"use client";
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useEffect, useMemo, useState, useSyncExternalStore, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, Banknote, ArrowRight, Download, RefreshCw } from 'lucide-react';
import { authFetch, getUserInfo, canViewPayroll } from '@/lib/auth';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import type { TimesheetExportData, TimesheetDetailItem } from '@/lib/timesheetExporter';
import { monthRange, reviewReasons, resolveWorkPayTab } from '@/lib/workPayReview';
import styles from './WorkPayWorkspace.module.css';
import PayrollGuide from './PayrollGuide';

const PayrollPeriods = dynamic(() => import('./PayrollPeriods'), { loading: () => <p>Đang mở các kỳ lương…</p> });
const DailyReconciliation = dynamic(() => import('./DailyReconciliation'));
const emptySubscribe = () => () => {};
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
type Tab = 'month' | 'review' | 'payroll';
const tabs = [{ id: 'payroll', label: 'Lương từ Excel', icon: Banknote }, { id: 'month', label: 'Chấm công từ app', icon: CalendarDays }] as const;

export default function WorkPayWorkspace({ initialTab = 'month' }: { initialTab?: Tab }) {
  const params = useSearchParams();
  const router = useRouter();
  const proposedMonth = params.get('month') || params.get('date')?.slice(0, 7) || '';
  const month = monthRange(proposedMonth) ? proposedMonth : getTodayDateStringGMT7().slice(0, 7);
  const range = monthRange(month)!;
  const queryTab = params.get('tab');
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const tab: Tab = resolveWorkPayTab(queryTab, initialTab, hydrated && canViewPayroll(getUserInfo()?.role));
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
  const itemCount = tab === 'review' ? review.length : rows.length;
  const pageCount = Math.max(1, Math.ceil(itemCount / 30));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * 30;
  const exportData = async () => {
    if (!data || exporting) return;
    setExporting(true);
    try {
      const { downloadTimesheetExcel } = await import('@/lib/timesheetExporter');
      await downloadTimesheetExcel(data, `Cong-he-thong-${month}.xlsx`);
    } catch { setError('Không xuất được Excel. Vui lòng thử lại.'); }
    finally { setExporting(false); }
  };

  return <main ref={motionScope} data-fp-motion-scope className={styles.workspace}>
    <header className={styles.heading}>
      <div><span className={styles.eyebrow}>QUẢN LÝ CÔNG VÀ LƯƠNG</span><h1>Công & Lương</h1><p>Lương từ Excel: tính và gửi phiếu. Chấm công từ app: chỉ đối chiếu giờ vào/ra và cảnh báo.</p></div>
      <label className={styles.month}>Kỳ làm việc<input aria-label="Kỳ làm việc" type="month" min="2000-01" max="2100-12" value={month} onInput={event => changeContext(event.currentTarget.value, tab)} /></label>
    </header>
    <nav className={styles.tabs} aria-label="Khu vực Công và Lương">{tabs.map(item => <button key={item.id} type="button" aria-current={(item.id === 'month' ? tab !== 'payroll' : tab === 'payroll') ? 'page' : undefined} onClick={() => changeContext(month, item.id)}><item.icon size={19} />{item.label}</button>)}</nav>
    {hydrated && <PayrollGuide key={tab} section={tab} />}
    {tab === 'payroll' ? <PayrollPeriods key={month} month={month} /> : <>
      <div className={styles.subnav} aria-label="Chế độ kiểm tra chấm công"><button type="button" aria-pressed={tab === 'month' && !dayColumns} onClick={() => { setDayColumns(false); changeContext(month, 'month'); }}>Tổng hợp nhân viên</button><button type="button" aria-pressed={tab === 'month' && dayColumns} onClick={() => { setDayColumns(true); changeContext(month, 'month'); }}>Chi tiết từng ngày</button><button type="button" aria-pressed={tab === 'review'} onClick={() => changeContext(month, 'review')}>Cần xác nhận {data ? `(${data.details.filter(day => reviewReasons(day).length > 0).length})` : ''}</button></div>
      <p className={styles.source}>Đây là giờ vào/ra và giờ làm do app ghi nhận, dùng để đối chiếu khi cần. Không tự thay thế file Excel đã được công ty duyệt để tính lương.</p>
      <details className={styles.source}><summary>Công hệ thống · chưa phải bảng Excel / lương đã duyệt</summary><p>Gồm ca làm, nghỉ phép và chính sách công do server tổng hợp; chưa phải bảng công Excel đã duyệt hay số tiền lương. Không có GPS không đồng nghĩa với nghỉ làm; thời gian riêng tư không dùng để trừ công.</p><Link href={`/timesheets?month=${month}&tab=payroll`}>Mở kỳ Excel / phiếu lương <ArrowRight size={16} /></Link></details>
      <div className={styles.toolbar}><label>Tìm nhân viên<input type="search" placeholder="Tên, mã NV, phòng ban…" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} /></label><button type="button" onClick={() => setReload(value => value + 1)}><RefreshCw size={16} /> Tải lại</button><button type="button" disabled={!data || exporting} onClick={exportData}><Download size={16} />{exporting ? 'Đang xuất…' : 'Xuất công hệ thống toàn kỳ'}</button></div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {!data && !error && <p role="status">Đang tổng hợp công tháng {month}…</p>}
      {data && <>
        <div className={styles.summary}><span><strong>{data.summary.length}</strong> nhân viên</span><span><strong>{data.details.filter(day => reviewReasons(day).length > 0).length}</strong> ngày cần xác nhận</span><span>{tab === 'month' && dayColumns ? 'Đơn vị trong ô: giờ làm · Bấm ô để xem chi tiết' : 'Chọn nhân viên hoặc mục cần xác nhận để xem bằng chứng.'}</span></div>
        {tab === 'month' && !dayColumns ? <div className={styles.tableWrap}><table><caption>Tổng hợp ghi nhận từ app tháng {month} · chưa phải công Excel đã duyệt</caption><thead><tr><th>Nhân viên</th><th>Ngày công hệ thống</th><th>Tổng giờ</th><th>Giờ tăng ca</th><th>Cần xác nhận</th><th>Thao tác</th></tr></thead><tbody>{rows.slice(pageStart, pageStart + 30).map(person => <tr key={person.userId}><th scope="row">{person.fullName}<small>{person.employeeCode} · {person.department || 'Chưa có phòng ban'}</small></th><td>{person.totalWorkDays}</td><td>{person.totalWorkHours}</td><td>{person.totalOvertimeHours}</td><td>{person.lateCount + person.forgotEndShiftDays} dấu hiệu</td><td><button type="button" onClick={() => { setSearch(person.employeeCode || person.fullName); setDayColumns(true); setPage(0); }}>Xem từng ngày →</button></td></tr>)}</tbody></table>{rows.length === 0 && <p className={styles.empty}>Không có nhân viên phù hợp với kỳ hoặc tìm kiếm.</p>}</div> : tab === 'month' ? <div className={styles.tableWrap}><table><caption>Bảng công hệ thống tháng {month} — kéo ngang để xem các ngày</caption><thead><tr><th scope="col">Nhân viên</th>{Array.from({ length: range.days }, (_, index) => <th scope="col" key={index}>{index + 1}</th>)}<th scope="col">Tổng giờ</th></tr></thead><tbody>{rows.slice(pageStart, pageStart + 30).map(person => <tr key={person.userId}><th scope="row">{person.fullName}<small>{person.employeeCode} · {person.department || 'Chưa có phòng ban'}</small></th>{Array.from({ length: range.days }, (_, index) => {
          const date = `${month}-${String(index + 1).padStart(2, '0')}`;
          const day = days.get(`${person.userId}:${date}`);
          return <td key={date}>{day ? <button type="button" className={reviewReasons(day).length ? styles.flagged : ''} aria-label={`${person.fullName}, ngày ${index + 1}, ${day.workHours} giờ${reviewReasons(day).length ? ', cần kiểm tra' : ''}`} onClick={() => setSelected(day)}>{day.workHours}{reviewReasons(day).length > 0 && <small>•</small>}</button> : <span title="Chưa có ghi nhận trong dữ liệu trả về">—</span>}</td>;
        })}<td>{person.totalWorkHours}</td></tr>)}</tbody></table>{rows.length === 0 && <p className={styles.empty}>Không có nhân viên phù hợp. Thử bỏ tìm kiếm hoặc chọn kỳ khác.</p>}</div> : <section className={styles.reviewList}><h2>Các ngày cần xác nhận</h2><p>Đối chiếu trước khi kế toán nhập hoặc chốt công. Các cảnh báo dưới đây chưa tự thay đổi công, lương.</p>{review.length === 0 ? <p className={styles.empty}>Không có cảnh báo đi trễ / quên kết thúc ca trong dữ liệu đang xem. Điều này chưa thay cho việc duyệt công.</p> : review.slice(pageStart, pageStart + 30).map(day => <button type="button" key={`${day.userId}:${day.date}`} onClick={() => setSelected(day)}><span><strong>{day.fullName}</strong><small>{day.date.split('-').reverse().join('/')} · {day.workHours} giờ ghi nhận</small></span><span>{reviewReasons(day).join(' · ')}</span><ArrowRight size={18} /></button>)}<button type="button" onClick={() => setDaily(value => !value)}>{daily ? 'Đóng tra cứu ca từng ngày' : 'Tra cứu ca / số lần check-in từng ngày'}</button>{daily && <DailyReconciliation key={month} initialDate={params.get('date')?.startsWith(month) ? params.get('date')! : range.start} />}</section>}
        {itemCount > 30 && <nav className={styles.pagination} aria-label="Phân trang dữ liệu công"><span>{pageStart + 1}–{Math.min(pageStart + 30, itemCount)} / {itemCount} {tab === 'month' ? 'nhân viên' : 'ngày cần kiểm tra'}</span><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trước</button><button type="button" disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)}>Tiếp</button></nav>}
        <p className={styles.footnote}>— Chưa có ghi nhận · • Cần kiểm tra · Lương, tăng ca và khoản thưởng vẫn cần người có quyền duyệt.</p>
      </>}
    </>}
    {selected && selected.date.startsWith(month) && <DayDetail day={selected} onClose={() => setSelected(null)} />}
  </main>;
}

function DayDetail({ day, onClose }: { day: TimesheetDetailItem; onClose: () => void }) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useEffect(() => { if (dialog && !dialog.open) dialog.showModal(); }, [dialog]);
  return <dialog ref={setDialog} onCancel={onClose} onClose={onClose} className={styles.detail} aria-labelledby="work-day-title"><header><div><span className={styles.eyebrow}>CHI TIẾT CÔNG HỆ THỐNG</span><h2 id="work-day-title">{day.fullName}</h2><p>{day.date.split('-').reverse().join('/')}</p></div><button autoFocus type="button" aria-label="Đóng chi tiết ngày công" onClick={onClose}>×</button></header><dl>{[['Vào ca', day.checkinTime || 'Chưa ghi nhận'], ['Kết thúc', day.checkoutTime || 'Chưa ghi nhận'], ['Giờ làm', `${day.workHours} giờ`], ['Giờ tăng ca ghi nhận', `${day.overtimeHours} giờ — chưa phải tiền tăng ca`], ['Địa điểm', day.locationName || 'Chưa ghi nhận'], ['Xin phép', day.leaveType || 'Không có dữ liệu'], ['Cần kiểm tra', reviewReasons(day).join(' · ') || 'Không có cờ cảnh báo'], ['Ghi chú server', day.statusNote || 'Không có']].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p>Chỉ xem bằng chứng. Không tự duyệt, sửa công hoặc ghi đè dữ liệu Excel.</p><Link href={`/employees/${encodeURIComponent(day.userId)}?date=${day.date}`}>Xem lộ trình & check-in ngày này <ArrowRight size={16} /></Link></dialog>;
}
