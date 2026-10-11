'use client';

import { useState, useEffect } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import { CalendarDays, Check, X, Search, Filter } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import { useToast } from '../../components/providers/ToastProvider';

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
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [searchQuery, setSearchQuery] = useState('');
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

  useEffect(() => {
    const info = getUserInfo();
    setUserInfo(info);
    if (!info) {
      window.location.href = '/login';
    } else {
      fetchLeaves();
    }
  }, []);

  useEffect(() => {
    if (!userInfo) return;
    
    const handleFocus = () => fetchLeaves(true);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') fetchLeaves(true);
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchLeaves(true);
    }, 20000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [userInfo]);

  const fetchLeaves = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await authFetch(`${API_URL}/api/v1/leaves`);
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
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Filter
  const filteredLeaves = leaves.filter(l => {
    if (filterStatus !== 'ALL' && l.status !== filterStatus) return false;
    
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = l.user?.fullName?.toLowerCase().includes(q);
      const matchCode = l.user?.employeeCode?.toLowerCase().includes(q);
      if (!matchName && !matchCode) return false;
    }
    
    return true;
  });

  return (
    <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg)' }}>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <CalendarDays className="text-[var(--fp-accent)]" size={28} />
              Quản lý Đơn xin phép
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1">
              Phê duyệt và theo dõi ngày nghỉ của nhân viên
            </p>
          </div>
        </div>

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
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
            />
          </div>
          
          <div className="flex gap-4">
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" size={18} />
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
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
          <div className="flex flex-col items-center justify-center py-20 text-center" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)', borderRadius: '12px' }}>
            <CalendarDays size={48} className="text-[var(--fp-text-muted)] mb-4 opacity-50" />
            {searchQuery || filterStatus !== 'ALL' ? (
              <>
                <h3 className="text-lg font-medium text-white mb-2">Không tìm thấy đơn xin phép phù hợp</h3>
                <p className="text-[var(--fp-text-secondary)] mb-4 max-w-md">
                  Không có kết quả nào khớp với bộ lọc hoặc từ khóa tìm kiếm đã chọn.
                </p>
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
              </>
            ) : (
              <>
                <h3 className="text-lg font-medium text-white mb-2">Chưa có đơn xin phép nào</h3>
                <p className="text-[var(--fp-text-secondary)] max-w-md">
                  Hiện chưa có nhân viên nào gửi yêu cầu xin nghỉ phép trong hệ thống.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg)]">
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Nhân viên</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Loại nghỉ</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thời gian</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Lý do</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Trạng thái</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fp-border)]">
                  {filteredLeaves.map((leave) => (
                    <tr key={leave.id} className="hover:bg-[var(--fp-bg-hover)] transition-colors">
                      <td className="p-4">
                        <div className="font-medium text-white">{leave.user?.fullName || 'Không xác định'}</div>
                        <div className="text-xs text-[var(--fp-text-secondary)]">{leave.user?.employeeCode}</div>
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
                                disabled={processingId !== null}
                                className={`p-1.5 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white rounded-lg transition-colors ${processingId !== null ? 'opacity-50 cursor-not-allowed' : ''}`}
                                title="Duyệt"
                              >
                                <Check size={18} />
                              </button>
                              <button
                                onClick={() => setRejectModal({ isOpen: true, leaveId: leave.id, reason: '' })}
                                disabled={processingId !== null}
                                className={`p-1.5 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-lg transition-colors ${processingId !== null ? 'opacity-50 cursor-not-allowed' : ''}`}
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

      <ConfirmModal
        open={confirmModal.isOpen}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        isDestructive={confirmModal.type === 'danger'}
      />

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
    </main>
  );
}
