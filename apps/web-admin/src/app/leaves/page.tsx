'use client';
import VisualGuide from '@/components/guide/VisualGuide';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useMemo, useRef } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import { operationalFetch, peekOperationalCache } from '../../lib/operationalCache';
import { useVisibilityInterval } from '../../hooks/useVisibilityInterval';
import { Search, AlertTriangle, X } from '@/icons';
import ConfirmModal from '../../components/ConfirmModal';
import { useToast } from '../../components/providers/ToastProvider';
import LeaveCalendar from '@/components/LeaveCalendar';
import { leavesOnDay, approvedPeople } from '@/lib/leaveCalendar';
import { StateBlock } from '@/components/calm/StateBlock';
import { LeaveStatusTiles } from '@/components/calm/hr/LeaveStatusTiles';
import { LeaveTable, LeaveTableSkeleton } from '@/components/calm/hr/LeaveTable';
import { LeaveBulkBar } from '@/components/calm/hr/LeaveBulkBar';
import { LeaveDetailDrawer } from '@/components/calm/hr/LeaveDetailDrawer';
import { HrDialog } from '@/components/calm/hr/HrDialog';
import { decideLeaves, forbiddenMessage, isForbiddenMessage, undoDecision, type LeaveRequest } from '@/components/calm/hr/hrShared';
import '@/components/calm/hr/calm-hr.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const TIME_VN = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

export default function LeavesPage() {
  const leavesUrl = `${API_URL}/api/v1/leaves`;
  // SWR: Đọc dữ liệu cache đồng bộ để hiển thị ngay, revalidate nền
  const cachedLeaves = peekOperationalCache<LeaveRequest[] | { data?: LeaveRequest[] }>(leavesUrl);
  const initialLeaves = cachedLeaves ? (Array.isArray(cachedLeaves) ? cachedLeaves : cachedLeaves.data || []) : [];

  const [leaves, setLeaves] = useState<LeaveRequest[]>(initialLeaves);
  const [loading, setLoading] = useState(!cachedLeaves);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [leaveView, setLeaveView] = useState<'queue' | 'calendar'>('queue');
  const [selectedDay, setSelectedDay] = useState('');
  const [focusedRequest, setFocusedRequest] = useState('');
  const [openId, setOpenId] = useState('');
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
      setUpdatedAt(TIME_VN.format(new Date()));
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
        // B255: đơn hiện "đã duyệt" ngay; máy chủ không nhận thì đơn trở lại như cũ và có lời báo
        const before = leaves.filter(l => l.id === id);
        setLeaves(prev => decideLeaves(prev, [id], 'APPROVED'));
        try {
          const res = await authFetch(`${API_URL}/api/v1/leaves/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: 'APPROVED' })
          });
          if (!res.ok) {
            if (res.status === 400 || res.status === 409) {
              showToast('Đơn này đã được xử lý trước đó', 'error');
              setLeaves(prev => undoDecision(prev, before, 'APPROVED'));
              fetchLeaves(true, 0);
              return;
            }
            const err = await res.json();
            throw new Error(err.error || 'Failed to approve');
          }
          showToast('Đã duyệt đơn thành công', 'success');
          setLeaves(prev => prev.map(l => l.id === id ? { ...l, status: 'APPROVED' } : l));
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('leaves-updated'));
        } catch (err: any) {
          setLeaves(prev => undoDecision(prev, before, 'APPROVED'));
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
    // B255: hộp đóng và đơn hiện "từ chối" ngay; máy chủ không nhận thì đơn trở lại như cũ, hộp mở lại với lý do đã gõ
    const before = leaves.filter(l => l.id === rejectModal.leaveId);
    setLeaves(prev => decideLeaves(prev, [rejectModal.leaveId], 'REJECTED', rejectModal.reason));
    setRejectModal({ isOpen: false, leaveId: '', reason: '' });
    try {
      const res = await authFetch(`${API_URL}/api/v1/leaves/${rejectModal.leaveId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'REJECTED', rejectReason: rejectModal.reason })
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 409) {
          showToast('Đơn này đã được xử lý trước đó', 'error');
          setLeaves(prev => undoDecision(prev, before, 'REJECTED'));
          fetchLeaves(true, 0);
          return;
        }
        const err = await res.json();
        throw new Error(err.error || 'Failed to reject');
      }
      showToast('Đã từ chối đơn', 'success');
      setLeaves(prev => prev.map(l => l.id === rejectModal.leaveId ? { ...l, status: 'REJECTED', rejectReason: rejectModal.reason } : l));
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('leaves-updated'));
    } catch (err: any) {
      setLeaves(prev => undoDecision(prev, before, 'REJECTED'));
      setRejectModal(rejectModal);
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
    // B255: các đơn đã chọn hiện quyết định ngay; đơn nào máy chủ không nhận thì trở lại như cũ
    const before = leaves.filter(l => selectedIds.has(l.id));
    setLeaves(prev => decideLeaves(prev, idsToProcess, status, reason));
    if (status === 'REJECTED') setBulkRejectModal({ isOpen: false, reason: '' });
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
      const successSet = new Set(successIds);
      const refused = before.filter(l => !successSet.has(l.id));
      if (refused.length > 0) setLeaves(prev => undoDecision(prev, refused, status));

      // Update local state based on actual successIds
      if (successIds.length > 0) {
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
      setLeaves(prev => undoDecision(prev, before, status));
      if (status === 'REJECTED') setBulkRejectModal({ isOpen: true, reason: reason || '' });
      showToast(err.message || 'Lỗi xử lý hàng loạt', 'error');
    } finally {
      setBulkProcessing(false);
    }
  };

  const motionScope = useRef<HTMLElement>(null);
  useSurfaceMotion(motionScope, !loading, 'leaves');

  const forbidden = !!error && isForbiddenMessage(error);
  const detailLeave = openId ? leaves.find(l => l.id === openId) || null : null;
  const hasFilter = !!searchQuery || filterStatus !== 'ALL';

  return (
    <main ref={motionScope} data-fp-motion-scope className="hr-page">
      <div className="hr-head">
        <div className="hr-head-text">
          <h1 className="hr-title">Đơn nghỉ phép</h1>
          <p className="hr-sub">Xử lý đơn đang chờ, kiểm tra lịch nghỉ và theo dõi kết quả duyệt.</p>
        </div>
        <div className="hr-head-side" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          <VisualGuide area="leaves" />
          <p className="hr-note">{updatedAt ? `Cập nhật lúc ${updatedAt}. ` : ''}Danh sách tự cập nhật, không cần tải lại trang.</p>
        </div>
      </div>

      {forbidden ? (
        <StateBlock
          kind="forbidden"
          title="Không có quyền xem đơn nghỉ phép"
          role={userInfo?.role}
          message={forbiddenMessage('đơn nghỉ phép', userInfo?.role, error)}
          className="max-w-2xl"
        />
      ) : (
        <>
          <LeaveStatusTiles
            pending={leaves.filter(l => l.status === 'PENDING').length}
            approved={leaves.filter(l => l.status === 'APPROVED').length}
            total={leaves.length}
            loading={loading}
            filterStatus={filterStatus}
            onPick={status => { setFilterStatus(String(status)); setSelectedDay(''); setSelectedIds(new Set()); }}
          />

          <div className="hr-row">
            <div className="hr-seg" role="group" aria-label="Chế độ xem đơn nghỉ">
              <button type="button" aria-pressed={leaveView === 'queue'} onClick={() => { setLeaveView('queue'); setSelectedDay(''); setFilterStatus('PENDING'); setSelectedIds(new Set()); }}>Danh sách đơn</button>
              <button type="button" aria-pressed={leaveView === 'calendar'} onClick={() => { setLeaveView('calendar'); setFilterStatus('ALL'); setSelectedIds(new Set()); }}>Lịch nghỉ</button>
            </div>
            <label className="hr-search">
              <Search size={16} aria-hidden="true" />
              <span className="hr-sr-only">Tìm tên, mã nhân viên</span>
              <input
                type="search"
                placeholder="Tìm tên, mã nhân viên..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSelectedIds(new Set()); }}
              />
            </label>
            <label className="hr-field hr-field--grow">
              <span className="hr-note">Trạng thái</span>
              <select
                aria-label="Lọc trạng thái đơn"
                className="hr-input hr-input--select"
                value={filterStatus}
                onChange={e => { setFilterStatus(e.target.value); setSelectedIds(new Set()); }}
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING">Chờ duyệt</option>
                <option value="APPROVED">Đã ghi</option>
                <option value="REJECTED">Từ chối</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            </label>
          </div>

          {focusedRequest && (
            <div className="hr-banner hr-banner--info">
              <span className="hr-banner-text">Đang xem đơn được mở từ thông báo.</span>
              <button type="button" className="hr-link" onClick={() => setFocusedRequest('')}>Xem tất cả đơn</button>
            </div>
          )}
          {selectedDay && (
            <div className="hr-banner hr-banner--info">
              <span className="hr-banner-text">Đơn trong ngày {selectedDay} · {approvedPeople(leaves, selectedDay)} người đã được duyệt nghỉ</span>
              <button type="button" className="hr-link" onClick={() => { setSelectedDay(''); setSelectedIds(new Set()); }}>Bỏ lọc ngày</button>
            </div>
          )}
          {error && (
            <StateBlock kind="error" title="Không thể tải danh sách đơn." message={<code>{error}</code>} onAction={() => fetchLeaves()} />
          )}

          {leaveView === 'calendar' && !loading && <LeaveCalendar leaves={leaves} month={calendarMonth} onMonth={month => { setCalendarMonth(month); setSelectedDay(''); setSelectedIds(new Set()); }} day={selectedDay} onDay={day => { setSelectedDay(day); setFilterStatus('ALL'); setSelectedIds(new Set()); }} />}

          {loading ? (
            <LeaveTableSkeleton />
          ) : filteredLeaves.length === 0 ? (
            hasFilter ? (
              <StateBlock
                kind="empty"
                title="Không tìm thấy đơn xin phép phù hợp"
                message="Không có kết quả nào khớp với bộ lọc hoặc từ khóa tìm kiếm đã chọn."
                actionLabel="Xóa bộ lọc"
                onAction={() => {
                  setSearchQuery('');
                  setFilterStatus('ALL');
                }}
              />
            ) : (
              <StateBlock
                kind="empty"
                title="Chưa có đơn xin phép nào"
                message={
                  <>
                    <svg width="72" height="56" viewBox="0 0 72 56" fill="none" stroke="var(--calm-border-control)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block', marginBottom: 8 }}><path d="M8 20h56v30H8z" /><path d="M8 20 20 6h32l12 14" /><path d="M28 30h16" /></svg>
                    Hiện chưa có nhân viên nào gửi yêu cầu xin nghỉ phép trong hệ thống.
                    <span className="hr-note" style={{ display: 'block', marginTop: 4 }}>Nhân viên tạo đơn từ ứng dụng di động; web chỉ xử lý đơn đã gửi.</span>
                  </>
                }
              />
            )
          ) : (
            <>
              <div className="hr-row hr-row--between">
                <p className="hr-note">{filteredLeaves.length} đơn đang hiển thị</p>
                <p className="hr-note">Đơn mới nhất ở trên cùng.</p>
              </div>
              <LeaveTable
                leaves={filteredLeaves}
                selectedIds={selectedIds}
                allPendingSelected={allPendingSelected}
                somePendingSelected={somePendingSelected}
                hasPending={pendingFilteredLeaves.length > 0}
                bulkProcessing={bulkProcessing}
                processingId={processingId}
                onToggleSelectAll={handleToggleSelectAll}
                onToggleSelectRow={handleToggleSelectRow}
                onApprove={handleApprove}
                onReject={id => setRejectModal({ isOpen: true, leaveId: id, reason: '' })}
                onOpen={setOpenId}
              />
            </>
          )}

          {/* Floating Bulk Action Bar */}
          <LeaveBulkBar
            count={selectedIds.size}
            processing={bulkProcessing}
            onClear={() => setSelectedIds(new Set())}
            onApprove={handleBulkApprove}
            onReject={() => setBulkRejectModal({ isOpen: true, reason: '' })}
          />
        </>
      )}

      <LeaveDetailDrawer
        leave={detailLeave}
        onClose={() => setOpenId('')}
        busy={processingId !== null || bulkProcessing}
        onApprove={handleApprove}
        onReject={id => setRejectModal({ isOpen: true, leaveId: id, reason: '' })}
      />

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
      <HrDialog
        open={rejectModal.isOpen}
        title="Từ chối đơn xin phép"
        onClose={() => setRejectModal({ isOpen: false, leaveId: '', reason: '' })}
        actions={
          <>
            <button type="button" className="calm-btn" onClick={() => setRejectModal({ isOpen: false, leaveId: '', reason: '' })}>Hủy</button>
            <button type="button" className="calm-btn hr-btn--danger" onClick={submitReject} disabled={processingId !== null}>
              {processingId !== null ? 'Đang xử lý...' : 'Từ chối'}
            </button>
          </>
        }
      >
        <label>
          <span className="hr-lbl">Lý do từ chối <span className="hr-lbl-required">*</span></span>
          <textarea
            className="hr-input"
            rows={3}
            placeholder="Nhập lý do bắt buộc..."
            value={rejectModal.reason}
            onChange={(e) => setRejectModal(prev => ({ ...prev, reason: e.target.value }))}
          />
        </label>
      </HrDialog>

      {/* Bulk Reject Modal */}
      <HrDialog
        open={bulkRejectModal.isOpen}
        title={<><X size={20} style={{ color: 'var(--calm-danger-text)' }} aria-hidden="true" />Từ chối hàng loạt ({selectedIds.size} đơn)</>}
        onClose={() => setBulkRejectModal({ isOpen: false, reason: '' })}
        actions={
          <>
            <button type="button" className="calm-btn" onClick={() => setBulkRejectModal({ isOpen: false, reason: '' })} disabled={bulkProcessing}>Hủy</button>
            <button type="button" className="calm-btn hr-btn--danger" onClick={() => executeBulkDecision('REJECTED', bulkRejectModal.reason)} disabled={bulkProcessing || !bulkRejectModal.reason.trim()}>
              {bulkProcessing ? 'Đang xử lý...' : `Xác nhận từ chối (${selectedIds.size})`}
            </button>
          </>
        }
      >
        <div className="hr-banner hr-banner--warn">
          <AlertTriangle size={16} aria-hidden="true" />
          <span className="hr-banner-text">Lưu ý: Lý do này sẽ áp dụng cho tất cả <strong>{selectedIds.size} đơn</strong> xin phép đã chọn.</span>
        </div>
        <label>
          <span className="hr-lbl">Lý do từ chối chung <span className="hr-lbl-required">*</span></span>
          <textarea
            className="hr-input"
            rows={3}
            placeholder="Nhập lý do bắt buộc áp dụng chung..."
            value={bulkRejectModal.reason}
            onChange={(e) => setBulkRejectModal(prev => ({ ...prev, reason: e.target.value }))}
          />
        </label>
      </HrDialog>
    </main>
  );
}
