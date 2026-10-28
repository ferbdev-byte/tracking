'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import { operationalFetch, peekOperationalCache } from '../../lib/operationalCache';
import { useVisibilityInterval } from '../../hooks/useVisibilityInterval';
import { CalendarDays, Check, X, Search, Filter } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import { useToast } from '../../components/providers/ToastProvider';
import { useGSAP, animateStagger } from '../../lib/motion';
import LeaveCalendar from '@/components/LeaveCalendar';
import { leavesOnDay, approvedPeople } from '@/lib/leaveCalendar';
import EmptyState3D from '../../components/ui/EmptyState3D';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface LeaveRequest {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
  rejectReason?: string;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    employeeCode: string;
  };
}

const LEAVE_TYPES: Record<string, string> = {
  'SICK': 'Nghỉ ốm',
  'ANNUAL': 'Nghỉ phép năm',
  'UNPAID': 'Nghỉ không lương',
  'OTHER': 'Khác'
};

const LEAVE_STATUS: Record<string, { label: string; colorClass: string }> = {
  'PENDING': { label: 'Chờ duyệt', colorClass: 'bg-amber-500/10 text-amber-500' },
  'APPROVED': { label: 'Đã duyệt', colorClass: 'bg-emerald-500/10 text-emerald-500' },
  'REJECTED': { label: 'Từ chối', colorClass: 'bg-red-500/10 text-red-500' },
  'CANCELLED': { label: 'Đã hủy', colorClass: 'bg-gray-500/10 text-gray-500' }
};

export default function LeavesPage() {
  const leavesUrl = `${API_URL}/api/v1/leaves`;
  // SWR: Đọc dữ liệu cache đồng bộ để hiển thị ngay, revalidate nền
  const cachedLeaves = peekOperationalCache<LeaveRequest[] | { data?: LeaveRequest[] }>(leavesUrl);
  const initialLeaves = cachedLeaves ? (Array.isArray(cachedLeaves) ? cachedLeaves : cachedLeaves.data || []) : [];

  const [leaves, setLeaves] = useState<LeaveRequest[]>(initialLeaves);
  const [loading, setLoading] = useState(!cachedLeaves);
  const [error, setError] = useState('');
  
  const [searchQuery, setSearchQuery] = useState('');
  const [leaveView, setLeaveView] = useState<'queue' | 'calendar'>('queue');
  const [selectedDay, setSelectedDay] = useState('');
  const [focusedRequest, setFocusedRequest] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7));
  const [filterStatus, setFilterStatus] = useState('PENDING'); // Default to PENDING
  const [userInfo, setUserInfo] = useState<{username: string, role: string} | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const { showToast } = useToast();

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    type: 'danger' | 'warning' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'info'
  });

  const [rejectModal, setRejectModal] = useState<{
    isOpen: boolean;
    leaveId: string;
    reason: string;
  }>({ isOpen: false, leaveId: '', reason: '' });

  // Bulk action states
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkRejectModal, setBulkRejectModal] = useState<{
    isOpen: boolean;
    reason: string;
  }>({ isOpen: false, reason: '' });

  useEffect(() => {
    const openRecord = (event: Event) => {
      const value = (event as CustomEvent).detail;
      if (typeof value !== 'string') return;
      const target = new URL(value, window.location.origin);
      if (target.pathname !== '/leaves') return;
      setFocusedRequest(target.searchParams.get('request') || ''); setFilterStatus('ALL'); setSearchQuery(''); setSelectedDay(''); setSelectedIds(new Set());
    };
    window.addEventListener('notification-open-record', openRecord);
    return () => window.removeEventListener('notification-open-record', openRecord);
  }, []);

  const hasInitialCacheRef = useRef(!!cachedLeaves);
  useEffect(() => {
    const request = new URLSearchParams(window.location.search).get('request');
    if (request) { setFocusedRequest(request); setFilterStatus('ALL'); }
    const info = getUserInfo();
    setUserInfo(info);
    if (!info) {
      window.location.href = '/login';
    } else {
      // SWR: revalidate ngầm nếu đã có cache để tránh chớp spinner
      fetchLeaves(hasInitialCacheRef.current);
    }
  }, []);

  // Polling tự động với Page Visibility (maxAgeMs = 10s khi poll định kỳ, undefined khi quay lại tab)
  useVisibilityInterval((isPeriodic) => fetchLeaves(true, isPeriodic ? 10000 : undefined), 20000, {
    enabled: !!userInfo,
  });

  const fetchLeaves = async (silent = false, maxAgeMs?: number) => {
    try {
      if (!silent) setLoading(true);
      const res = await operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAgeMs);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`[${res.status}] ${text || res.statusText}`);
      }
      const json = await res.json();
      setLeaves(json.data || []);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Lỗi kết nối API');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận duyệt',
      message: 'Bạn có chắc chắn muốn duyệt đơn xin phép này?',
      type: 'info',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        setProcessingId(id);
        try {
          const res = await authFetch(`${API_URL}/api/v1/leaves/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: 'APPROVED' })
          });
          if (!res.ok) {
            if (res.status === 400 || res.status === 409) {
              showToast('Đơn này đã được xử lý trước đó', 'error');
              fetchLeaves();
              return;
            }
            const err = await res.json();
            throw new Error(err.error || 'Failed to approve');
          }
          showToast('Đã duyệt đơn thành công', 'success');
          setLeaves(prev => prev.map(l => l.id === id ? { ...l, status: 'APPROVED' } : l));
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('leaves-updated'));
        } catch (err: any) {
          showToast(err.message, 'error');
        } finally {
          setProcessingId(null);
        }
      }
    });
  };

  const submitReject = async () => {
    if (!rejectModal.reason.trim()) {
      showToast('Bắt buộc nhập lý do từ chối', 'error');
      return;
    }
    
    setProcessingId(rejectModal.leaveId);
    try {
      const res = await authFetch(`${API_URL}/api/v1/leaves/${rejectModal.leaveId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'REJECTED', rejectReason: rejectModal.reason })
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 409) {
          showToast('Đơn này đã được xử lý trước đó', 'error');
          setRejectModal({ isOpen: false, leaveId: '', reason: '' });
          fetchLeaves();
          return;
        }
        const err = await res.json();
        throw new Error(err.error || 'Failed to reject');
      }
      setRejectModal({ isOpen: false, leaveId: '', reason: '' });
      showToast('Đã từ chối đơn', 'success');
      setLeaves(prev => prev.map(l => l.id === rejectModal.leaveId ? { ...l, status: 'REJECTED', rejectReason: rejectModal.reason } : l));
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('leaves-updated'));
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Filter
  const filteredLeaves = useMemo(() => {
    return leaves.filter(l => {
      if (focusedRequest && l.id !== focusedRequest) return false;
      if (selectedDay && !leavesOnDay([l], selectedDay).length) return false;
      if (filterStatus !== 'ALL' && l.status !== filterStatus) return false;
      
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchName = l.user?.fullName?.toLowerCase().includes(q);
        const matchCode = l.user?.employeeCode?.toLowerCase().includes(q);
        if (!matchName && !matchCode) return false;
      }
      
      return true;
    });
  }, [leaves, filterStatus, searchQuery, selectedDay, focusedRequest]);

  // Pending leaves available for bulk selection within current filter view
  const pendingFilteredLeaves = useMemo(() => {
    return filteredLeaves.filter(l => l.status === 'PENDING');
  }, [filteredLeaves]);

  const allPendingSelected = pendingFilteredLeaves.length > 0 && pendingFilteredLeaves.every(l => selectedIds.has(l.id));
  const somePendingSelected = pendingFilteredLeaves.some(l => selectedIds.has(l.id)) && !allPendingSelected;

  const handleToggleSelectRow = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (allPendingSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        pendingFilteredLeaves.forEach(l => next.delete(l.id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        pendingFilteredLeaves.forEach(l => next.add(l.id));
        return next;
      });
    }
  };

  const handleBulkApprove = () => {
    if (selectedIds.size === 0) return;
    setConfirmModal({
      isOpen: true,
      title: 'Xác nhận duyệt hàng loạt',
      message: `Bạn có chắc chắn muốn duyệt ${selectedIds.size} đơn xin phép đã chọn?`,
      type: 'info',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        await executeBulkDecision('APPROVED');
      }
    });
  };

  const executeBulkDecision = async (status: 'APPROVED' | 'REJECTED', reason?: string) => {
    const idsToProcess = Array.from(selectedIds);
    if (idsToProcess.length === 0) return;

    setBulkProcessing(true);
    try {
      const res = await authFetch(`${API_URL}/api/v1/leaves/bulk-decision`, {
        method: 'POST',
        body: JSON.stringify({
          ids: idsToProcess,
          status,
          rejectReason: reason
        })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Lỗi khi xử lý hàng loạt');
      }

      const json = await res.json();
      const result = json.data || {};
      const successIds: string[] = result.successIds || [];
      const errors: Array<{ id: string; reason: string }> = result.errors || [];

      // Update local state based on actual successIds
      if (successIds.length > 0) {
        const successSet = new Set(successIds);
        setLeaves(prev =>
          prev.map(l =>
            successSet.has(l.id)
              ? { ...l, status, rejectReason: status === 'REJECTED' ? (reason || undefined) : undefined }
              : l
          )
        );
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('leaves-updated'));
      }

      // Deselect successfully processed ids
      setSelectedIds(prev => {
        const next = new Set(prev);
        successIds.forEach(id => next.delete(id));
        return next;
      });

      // Notification feedback
      if (errors.length === 0) {
        showToast(`Đã ${status === 'APPROVED' ? 'duyệt' : 'từ chối'} thành công ${successIds.length} đơn`, 'success');
      } else if (successIds.length === 0) {
        const firstReason = errors[0]?.reason || 'Không thể xử lý đơn';
        showToast(`Thất bại: ${firstReason} (${errors.length} đơn lỗi)`, 'error');
        fetchLeaves(true);
      } else {
        showToast(`Đã xử lý ${successIds.length}/${idsToProcess.length} đơn. ${errors.length} đơn lỗi (vui lòng kiểm tra lại)`, 'info');
        fetchLeaves(true);
      }

      setBulkRejectModal({ isOpen: false, reason: '' });
    } catch (err: any) {
      showToast(err.message || 'Lỗi xử lý hàng loạt', 'error');
    } finally {
      setBulkProcessing(false);
    }
  };

  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const hasAnimatedLeavesRef = useRef<boolean>(false);

  useGSAP(() => {
    if (!hasAnimatedLeavesRef.current && !loading && leaves.length > 0 && tableBodyRef.current) {
      hasAnimatedLeavesRef.current = true;
      if (leaves.length < 30) {
        animateStagger('.leave-table-row', { duration: 0.25 }, 0.02);
      }
    }
  }, { scope: tableBodyRef, dependencies: [loading, leaves.length > 0] });

  return (
    <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg)' }}>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <CalendarDays className="text-[var(--fp-accent)]" size={28} />
              Đơn nghỉ phép
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1">
              Xử lý đơn đang chờ, kiểm tra lịch nghỉ và theo dõi kết quả duyệt.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {[['Chờ xử lý', leaves.filter(l => l.status === 'PENDING').length, 'PENDING'], ['Đã duyệt', leaves.filter(l => l.status === 'APPROVED').length, 'APPROVED'], ['Tất cả đơn', leaves.length, 'ALL']].map(([label, count, status]) => <button type="button" key={status} onClick={() => { setFilterStatus(String(status)); setSelectedDay(''); setSelectedIds(new Set()); }} className="text-left p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)]"><span className="text-sm text-[var(--fp-text-secondary)]">{label}</span><strong className="block text-2xl text-white mt-1">{loading ? '…' : count}</strong></button>)}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Chế độ xem đơn nghỉ">
          <button type="button" aria-pressed={leaveView === 'queue'} onClick={() => { setLeaveView('queue'); setSelectedDay(''); setFilterStatus('PENDING'); setSelectedIds(new Set()); }} className="px-4 py-2 rounded-lg border border-[var(--fp-border)] aria-pressed:bg-orange-500/20">Danh sách đơn</button>
          <button type="button" aria-pressed={leaveView === 'calendar'} onClick={() => { setLeaveView('calendar'); setFilterStatus('ALL'); setSelectedIds(new Set()); }} className="px-4 py-2 rounded-lg border border-[var(--fp-border)] aria-pressed:bg-orange-500/20">Lịch nghỉ</button>
        </div>
        {leaveView === 'calendar' && !loading && <LeaveCalendar leaves={leaves} month={calendarMonth} onMonth={month => { setCalendarMonth(month); setSelectedDay(''); setSelectedIds(new Set()); }} day={selectedDay} onDay={day => { setSelectedDay(day); setFilterStatus('ALL'); setSelectedIds(new Set()); }} />}
        {selectedDay && <div className="text-sm flex gap-4 items-center">Đơn trong ngày {selectedDay} · {approvedPeople(leaves, selectedDay)} người đã được duyệt nghỉ <button type="button" className="text-orange-400 underline" onClick={() => { setSelectedDay(''); setSelectedIds(new Set()); }}>Bỏ lọc ngày</button></div>}
        {focusedRequest && <p className="text-sm p-3 rounded-xl border border-orange-500/30">Đang xem đơn được mở từ thông báo. <button type="button" className="text-orange-400 underline" onClick={() => setFocusedRequest('')}>Xem tất cả đơn</button></p>}
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500">
            {error}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-4 p-4 rounded-xl" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" size={18} />
            <input
              type="text"
              placeholder="Tìm tên, mã nhân viên..."
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setSelectedIds(new Set()); }}
              className="w-full pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
            />
          </div>
          
          <div className="flex gap-4">
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" size={18} />
              <select
                value={filterStatus}
                onChange={e => { setFilterStatus(e.target.value); setSelectedIds(new Set()); }}
                className="pl-10 pr-8 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] appearance-none cursor-pointer"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING">Chờ duyệt</option>
                <option value="APPROVED">Đã duyệt</option>
                <option value="REJECTED">Từ chối</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="overflow-hidden rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)] animate-pulse">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg)]">
                    <th className="p-4 w-12 text-center">
                      <div className="h-4 w-4 bg-slate-200 dark:bg-slate-700/60 rounded mx-auto" />
                    </th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Nhân viên</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Loại nghỉ</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thời gian</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Lý do</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Trạng thái</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fp-border)]">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <tr key={i} className="h-16">
                      <td className="p-4 w-12 text-center">
                        <div className="h-4 w-4 bg-slate-200 dark:bg-slate-700/60 rounded mx-auto" />
                      </td>
                      <td className="p-4">
                        <div className="space-y-1.5">
                          <div className="h-4 w-32 bg-slate-200 dark:bg-slate-700/60 rounded" />
                          <div className="h-3 w-16 bg-slate-200 dark:bg-slate-700/40 rounded" />
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="h-4 w-20 bg-slate-200 dark:bg-slate-700/60 rounded" />
                      </td>
                      <td className="p-4">
                        <div className="space-y-1.5">
                          <div className="h-3 w-28 bg-slate-200 dark:bg-slate-700/60 rounded" />
                          <div className="h-3 w-28 bg-slate-200 dark:bg-slate-700/40 rounded" />
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="h-4 w-40 bg-slate-200 dark:bg-slate-700/60 rounded" />
                      </td>
                      <td className="p-4">
                        <div className="h-6 w-20 bg-slate-200 dark:bg-slate-700/50 rounded-full" />
                      </td>
                      <td className="p-4">
                        <div className="flex gap-2">
                          <div className="h-8 w-8 bg-slate-200 dark:bg-slate-700/50 rounded-lg" />
                          <div className="h-8 w-8 bg-slate-200 dark:bg-slate-700/50 rounded-lg" />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : filteredLeaves.length === 0 ? (
          <div className="py-12" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)', borderRadius: '12px' }}>
            {searchQuery || filterStatus !== 'ALL' ? (
              <EmptyState3D
                illustration="/illustrations/SpaceCrate-Metal-H-L-Stone100.svg"
                illustrationHeight={140}
                icon={<CalendarDays size={26} />}
                title="Không tìm thấy đơn xin phép phù hợp"
                description="Không có kết quả nào khớp với bộ lọc hoặc từ khóa tìm kiếm đã chọn."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterStatus('ALL');
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-[var(--fp-bg)] text-[var(--fp-accent)] border border-[var(--fp-border)] rounded-lg hover:border-[var(--fp-accent)] transition-colors"
                  >
                    Xóa bộ lọc
                  </button>
                }
              />
            ) : (
              <EmptyState3D
                illustration="/illustrations/SpaceCrate-Metal-H-L-Stone100.svg"
                illustrationHeight={140}
                icon={<CalendarDays size={26} />}
                title="Chưa có đơn xin phép nào"
                description="Hiện chưa có nhân viên nào gửi yêu cầu xin nghỉ phép trong hệ thống."
              />
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg)]">
                    <th className="p-4 w-12 text-center">
                      <input
                        type="checkbox"
                        checked={allPendingSelected}
                        ref={el => {
                          if (el) el.indeterminate = somePendingSelected;
                        }}
                        onChange={handleToggleSelectAll}
                        disabled={pendingFilteredLeaves.length === 0 || bulkProcessing}
                        className="w-4 h-4 rounded border-[var(--fp-border)] bg-[var(--fp-bg)] text-[var(--fp-accent)] focus:ring-[var(--fp-accent)] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Chọn tất cả đơn chờ duyệt đang hiển thị"
                      />
                    </th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Nhân viên</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Loại nghỉ</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thời gian</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Lý do</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Trạng thái</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thao tác</th>
                  </tr>
                </thead>
                <tbody ref={tableBodyRef} className="divide-y divide-[var(--fp-border)]">
                  {filteredLeaves.map((leave) => (
                    <tr key={leave.id} className="leave-table-row hover:bg-[var(--fp-bg-hover)] transition-colors">
                      <td className="p-4 w-12 text-center">
                        {leave.status === 'PENDING' ? (
                          <input
                            type="checkbox"
                            checked={selectedIds.has(leave.id)}
                            onChange={() => handleToggleSelectRow(leave.id)}
                            disabled={bulkProcessing || processingId === leave.id}
                            className="w-4 h-4 rounded border-[var(--fp-border)] bg-[var(--fp-bg)] text-[var(--fp-accent)] focus:ring-[var(--fp-accent)] cursor-pointer"
                            title={`Chọn đơn của ${leave.user?.fullName || 'nhân viên'}`}
                          />
                        ) : (
                          <span className="text-xs text-[var(--fp-text-muted)] opacity-30 select-none">—</span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-white">{leave.user?.fullName || 'Không xác định'}</div>
                        <div className="text-xs text-[var(--fp-text-secondary)]">{leave.user?.employeeCode?.toUpperCase()}</div>
                      </td>
                      <td className="p-4">
                        <span className="text-sm text-white">{LEAVE_TYPES[leave.type] || leave.type}</span>
                      </td>
                      <td className="p-4">
                        <div className="text-sm text-white">Từ: {leave.startDate.split('T')[0]}</div>
                        <div className="text-sm text-white">Đến: {leave.endDate.split('T')[0]}</div>
                      </td>
                      <td className="p-4">
                        <div className="text-sm text-white max-w-[200px] truncate" title={leave.reason}>
                          {leave.reason}
                        </div>
                        {leave.status === 'REJECTED' && leave.rejectReason && (
                          <div className="text-xs text-red-400 mt-1" title={leave.rejectReason}>
                            Từ chối: {leave.rejectReason}
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${LEAVE_STATUS[leave.status]?.colorClass || 'bg-gray-500/10 text-gray-500'}`}>
                          {LEAVE_STATUS[leave.status]?.label || leave.status}
                        </span>
                      </td>
                      <td className="p-4">
                        {leave.status === 'PENDING' && (
                          processingId === leave.id ? (
                            <span className="text-sm text-[var(--fp-text-secondary)] italic">Đang xử lý...</span>
                          ) : (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleApprove(leave.id)}
                                disabled={processingId !== null || bulkProcessing}
                                className={`p-1.5 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white rounded-lg transition-colors ${processingId !== null || bulkProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
                                title="Duyệt"
                              >
                                <Check size={18} />
                              </button>
                              <button
                                onClick={() => setRejectModal({ isOpen: true, leaveId: leave.id, reason: '' })}
                                disabled={processingId !== null || bulkProcessing}
                                className={`p-1.5 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-lg transition-colors ${processingId !== null || bulkProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
                                title="Từ chối"
                              >
                                <X size={18} />
                              </button>
                            </div>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[3000] w-[95%] max-w-2xl bg-[var(--fp-surface)]/95 backdrop-blur-md border border-[var(--fp-accent)]/50 shadow-2xl rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 animate-fp-fade-up">
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--fp-accent)] text-xs font-bold text-white shadow-sm">
              {selectedIds.size}
            </span>
            <span className="text-sm font-semibold text-white">
              Đã chọn <span className="text-[var(--fp-accent)] font-bold">{selectedIds.size}</span> đơn chờ duyệt
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              disabled={bulkProcessing}
              className="text-xs text-[var(--fp-text-muted)] hover:text-white underline transition-colors ml-1 disabled:opacity-50"
            >
              Bỏ chọn
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBulkApprove}
              disabled={bulkProcessing}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check size={15} />
              {bulkProcessing ? 'Đang xử lý...' : `Duyệt (${selectedIds.size})`}
            </button>
            <button
              type="button"
              onClick={() => setBulkRejectModal({ isOpen: true, reason: '' })}
              disabled={bulkProcessing}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-600/20 flex items-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <X size={15} />
              {bulkProcessing ? 'Đang xử lý...' : `Từ chối (${selectedIds.size})`}
            </button>
          </div>
        </div>
      )}

      {/* Single Approve Modal */}
      <ConfirmModal
        open={confirmModal.isOpen}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        isDestructive={confirmModal.type === 'danger'}
      />

      {/* Single Reject Modal */}
      {rejectModal.isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[var(--fp-surface)] border border-[var(--fp-border)] rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-4">Từ chối đơn xin phép</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--fp-text-secondary)] mb-1">
                  Lý do từ chối <span className="text-red-500">*</span>
                </label>
                <textarea
                  className="w-full bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-white focus:outline-none focus:border-red-500 transition-colors h-24 resize-none"
                  placeholder="Nhập lý do bắt buộc..."
                  value={rejectModal.reason}
                  onChange={(e) => setRejectModal(prev => ({ ...prev, reason: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setRejectModal({ isOpen: false, leaveId: '', reason: '' })}
                className="px-4 py-2 rounded-xl text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
              >
                Hủy
              </button>
              <button
                onClick={submitReject}
                disabled={processingId !== null}
                className={`px-4 py-2 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors ${processingId !== null ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {processingId !== null ? 'Đang xử lý...' : 'Từ chối'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Reject Modal */}
      {bulkRejectModal.isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[var(--fp-surface)] border border-[var(--fp-border)] rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
              <X size={20} className="text-rose-500" />
              Từ chối hàng loạt ({selectedIds.size} đơn)
            </h3>
            
            <div className="p-3 mb-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 font-medium leading-relaxed">
              ⚠️ Lưu ý: Lý do này sẽ áp dụng cho tất cả <strong className="text-white underline">{selectedIds.size} đơn</strong> xin phép đã chọn.
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--fp-text-secondary)] mb-1">
                  Lý do từ chối chung <span className="text-red-500">*</span>
                </label>
                <textarea
                  className="w-full bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-xl px-4 py-3 text-white focus:outline-none focus:border-red-500 transition-colors h-24 resize-none"
                  placeholder="Nhập lý do bắt buộc áp dụng chung..."
                  value={bulkRejectModal.reason}
                  onChange={(e) => setBulkRejectModal(prev => ({ ...prev, reason: e.target.value }))}
                />
              </div>
            </div>
            
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setBulkRejectModal({ isOpen: false, reason: '' })}
                disabled={bulkProcessing}
                className="px-4 py-2 rounded-xl text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] transition-colors disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                onClick={() => executeBulkDecision('REJECTED', bulkRejectModal.reason)}
                disabled={bulkProcessing || !bulkRejectModal.reason.trim()}
                className={`px-4 py-2 rounded-xl bg-rose-600 text-white font-medium hover:bg-rose-500 transition-colors ${bulkProcessing || !bulkRejectModal.reason.trim() ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {bulkProcessing ? 'Đang xử lý...' : `Xác nhận từ chối (${selectedIds.size})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
