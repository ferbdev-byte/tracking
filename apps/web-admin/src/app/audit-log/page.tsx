'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch, getUserInfo } from '@/lib/auth';
import {
  History,
  Search,
  Filter,
  RotateCcw,
  Calendar,
  AlertCircle,
  Info,
  ChevronRight,
  User,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import AuditLogDetailDrawer, {
  AuditLogItem,
  ACTION_CONFIG,
  formatDateTimeVN
} from '@/components/AuditLogDetailDrawer';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface AccountOption {
  id: string;
  username: string;
  fullName?: string | null;
  role?: string;
}

function getActionOptionsByRole(role?: string): Array<{ value: string; label: string }> {
  const isIt = role === 'IT';
  const isSuperAdmin = role === 'SUPER_ADMIN';

  const options: Array<{ value: string; label: string }> = [
    { value: 'ALL', label: 'Tất cả hành động' }
  ];

  // Quản lý tài khoản: SUPER_ADMIN và IT
  if (isIt || isSuperAdmin) {
    options.push(
      { value: 'USER_CREATE', label: 'Tạo tài khoản' },
      { value: 'USER_LOCK', label: 'Khóa tài khoản' },
      { value: 'USER_UNLOCK', label: 'Mở khóa tài khoản' },
      { value: 'USER_ROLE_CHANGE', label: 'Đổi vai trò' }
    );

    // Đặt lại mật khẩu: CHỈ IT được thấy
    if (isIt) {
      options.push({ value: 'USER_PASSWORD_RESET', label: 'Đặt lại mật khẩu' });
    }

    options.push({ value: 'USER_DELETE', label: 'Xóa tài khoản' });
  }

  // Nghiệp vụ: IT, SUPER_ADMIN, ADMIN đều được thấy
  options.push(
    { value: 'LEAVE_APPROVE', label: 'Duyệt đơn nghỉ phép' },
    { value: 'LEAVE_REJECT', label: 'Từ chối đơn nghỉ phép' },
    { value: 'LEAVE_BULK_APPROVED', label: 'Duyệt hàng loạt đơn' },
    { value: 'LEAVE_BULK_REJECTED', label: 'Từ chối hàng loạt đơn' },
    { value: 'GEOFENCE_CREATE', label: 'Tạo vùng chấm công' },
    { value: 'GEOFENCE_UPDATE', label: 'Cập nhật vùng chấm công' },
    { value: 'GEOFENCE_DELETE', label: 'Xóa vùng chấm công' }
  );

  return options;
}

export default function AuditLogPage() {
  const router = useRouter();
  const [userInfo, setUserInfo] = useState<{ username: string; role: string } | null>(null);

  // Filter states
  const [datePreset, setDatePreset] = useState<'today' | '7days' | '30days' | 'custom'>('7days');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [selectedAction, setSelectedAction] = useState<string>('ALL');
  const [selectedActorId, setSelectedActorId] = useState<string>('ALL');

  // Accounts list for filter
  const [accounts, setAccounts] = useState<AccountOption[]>([]);

  // Logs & Pagination states
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Drawer detail state
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Calculate default dates for presets in local / VN time
  const applyPreset = useCallback((preset: 'today' | '7days' | '30days' | 'custom') => {
    setDatePreset(preset);
    const now = new Date();
    const formatDate = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const to = formatDate(now);
    if (preset === 'today') {
      setFromDate(to);
      setToDate(to);
    } else if (preset === '7days') {
      const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      setFromDate(formatDate(from));
      setToDate(to);
    } else if (preset === '30days') {
      const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      setFromDate(formatDate(from));
      setToDate(to);
    }
  }, []);

  // Check auth and initial preset
  useEffect(() => {
    const user = getUserInfo();
    if (!user) {
      router.push('/login');
      return;
    }
    if (!['ADMIN', 'SUPER_ADMIN', 'IT'].includes(user.role)) {
      router.push('/');
      return;
    }
    setUserInfo(user);
    applyPreset('7days');
  }, [router, applyPreset]);

  // Fetch accounts for filter dropdown
  useEffect(() => {
    async function loadAccounts() {
      try {
        const res = await authFetch(`${API_URL}/api/v1/admin/accounts`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setAccounts(
              data.map((u: any) => ({
                id: u.id,
                username: u.username,
                fullName: u.fullName,
                role: u.role
              }))
            );
          }
        }
      } catch {
        // Ignore silent accounts failure
      }
    }
    loadAccounts();
  }, []);

  // Fetch audit logs
  const fetchLogs = useCallback(
    async (cursor?: string | null, isAppend = false) => {
      if (!fromDate || !toDate) return;

      // Validate 90 days range on client side before sending
      const fDate = new Date(fromDate);
      const tDate = new Date(toDate);
      if (!isNaN(fDate.getTime()) && !isNaN(tDate.getTime())) {
        const diffDays = (tDate.getTime() - fDate.getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > 90) {
          setServerError('Khoảng thời gian tra cứu không được vượt quá 90 ngày. Vui lòng chọn lại.');
          setLoading(false);
          setLoadingMore(false);
          return;
        }
      }

      if (isAppend) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setServerError(null);

      try {
        const params = new URLSearchParams();
        params.set('from', fromDate);
        params.set('to', toDate);
        params.set('limit', '20');
        if (selectedAction !== 'ALL') {
          params.set('action', selectedAction);
        }
        if (selectedActorId !== 'ALL') {
          params.set('actorId', selectedActorId);
        }
        if (cursor) {
          params.set('cursor', cursor);
        }

        const res = await authFetch(`${API_URL}/api/v1/admin/audit-logs?${params.toString()}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Yêu cầu thất bại (${res.status})`);
        }

        const json = await res.json();
        const items: AuditLogItem[] = json.data || [];
        const pagination = json.pagination || {};

        if (isAppend) {
          setLogs((prev) => [...prev, ...items]);
        } else {
          setLogs(items);
        }

        setNextCursor(pagination.nextCursor || null);
        setHasMore(Boolean(pagination.hasMore));
      } catch (err: any) {
        console.error('[audit-log] Fetch error:', err);
        setServerError(err.message || 'Không thể tải nhật ký thao tác');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [fromDate, toDate, selectedAction, selectedActorId]
  );

  // Trigger initial query whenever filters change
  useEffect(() => {
    if (fromDate && toDate) {
      fetchLogs(null, false);
    }
  }, [fromDate, toDate, selectedAction, selectedActorId, fetchLogs]);

  // Load more items
  const handleLoadMore = () => {
    if (nextCursor && !loadingMore) {
      fetchLogs(nextCursor, true);
    }
  };

  // Reset filters
  const handleResetFilters = () => {
    setSelectedAction('ALL');
    setSelectedActorId('ALL');
    applyPreset('7days');
  };

  const handleRowClick = (log: AuditLogItem) => {
    setSelectedLog(log);
    setIsDrawerOpen(true);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20 shadow-sm">
              <History size={24} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
                Nhật ký thao tác (Audit Log)
              </h1>
              <p className="text-xs sm:text-sm text-[var(--fp-text-muted)]">
                Theo dõi và tra cứu toàn bộ hoạt động quản trị trong tổ chức
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => fetchLogs(null, false)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] bg-[var(--fp-bg-panel)] hover:bg-[var(--fp-bg-hover)] border border-[var(--fp-border)] transition-all shadow-sm disabled:opacity-50"
        >
          <RotateCcw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Role Notice Banner (IT không ghi chú; SUPER_ADMIN/ADMIN có ghi chú bản rút gọn) */}
      {userInfo && userInfo.role !== 'IT' && (
        <div className="p-4 rounded-2xl border border-blue-500/20 bg-blue-500/5 flex items-start gap-3">
          <Info size={18} className="text-blue-500 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[var(--fp-text-primary)] leading-relaxed">
            <span className="font-semibold text-blue-500">Lưu ý:</span> Bạn đang xem bản rút gọn.
          </div>
        </div>
      )}

      {/* Server Error Alert */}
      {serverError && (
        <div className="p-4 rounded-2xl border border-red-500/20 bg-red-500/5 flex items-start gap-3">
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs sm:text-sm text-red-500 font-medium">
            {serverError}
          </div>
          <button
            onClick={() => setServerError(null)}
            className="text-xs text-red-400 hover:text-red-600 font-semibold underline"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Filter Card */}
      <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--fp-border)]/60">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--fp-text-muted)] uppercase tracking-wider">
            <Filter size={14} />
            <span>Bộ lọc tra cứu</span>
          </div>

          {/* Date Presets */}
          <div className="inline-flex p-1 rounded-xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] text-xs">
            <button
              onClick={() => applyPreset('today')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                datePreset === 'today'
                  ? 'bg-[var(--fp-bg-panel)] text-[var(--fp-accent)] shadow-sm font-semibold'
                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
              }`}
            >
              Hôm nay
            </button>
            <button
              onClick={() => applyPreset('7days')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                datePreset === '7days'
                  ? 'bg-[var(--fp-bg-panel)] text-[var(--fp-accent)] shadow-sm font-semibold'
                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
              }`}
            >
              7 ngày qua
            </button>
            <button
              onClick={() => applyPreset('30days')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                datePreset === '30days'
                  ? 'bg-[var(--fp-bg-panel)] text-[var(--fp-accent)] shadow-sm font-semibold'
                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
              }`}
            >
              30 ngày qua
            </button>
            <button
              onClick={() => setDatePreset('custom')}
              className={`px-3 py-1 rounded-lg font-medium transition-all ${
                datePreset === 'custom'
                  ? 'bg-[var(--fp-bg-panel)] text-[var(--fp-accent)] shadow-sm font-semibold'
                  : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
              }`}
            >
              Tùy chọn
            </button>
          </div>
        </div>

        {/* Filter Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* From Date */}
          <div>
            <label className="block text-xs font-medium text-[var(--fp-text-muted)] mb-1">
              Từ ngày (Giờ VN)
            </label>
            <div className="relative">
              <Calendar
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] pointer-events-none"
              />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setDatePreset('custom');
                }}
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-xs text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] focus:ring-1 focus:ring-[var(--fp-accent)] transition-all font-mono"
              />
            </div>
          </div>

          {/* To Date */}
          <div>
            <label className="block text-xs font-medium text-[var(--fp-text-muted)] mb-1">
              Đến ngày (Tối đa 90 ngày)
            </label>
            <div className="relative">
              <Calendar
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] pointer-events-none"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setDatePreset('custom');
                }}
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-xs text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] focus:ring-1 focus:ring-[var(--fp-accent)] transition-all font-mono"
              />
            </div>
          </div>

          {/* Action Filter */}
          <div>
            <label className="block text-xs font-medium text-[var(--fp-text-muted)] mb-1">
              Loại thao tác
            </label>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-xs text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] focus:ring-1 focus:ring-[var(--fp-accent)] transition-all"
            >
              {getActionOptionsByRole(userInfo?.role).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Actor Filter */}
          <div>
            <label className="block text-xs font-medium text-[var(--fp-text-muted)] mb-1">
              Người thực hiện
            </label>
            <div className="relative">
              <select
                value={selectedActorId}
                onChange={(e) => setSelectedActorId(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-xs text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] focus:ring-1 focus:ring-[var(--fp-accent)] transition-all"
              >
                <option value="ALL">Tất cả người thực hiện</option>
                {accounts
                  .filter((acc) => {
                    // SUPER_ADMIN và ADMIN: ẩn tài khoản IT khỏi dropdown
                    if (userInfo?.role === 'IT') return true;
                    return acc.role !== 'IT';
                  })
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.fullName ? `${acc.fullName} (@${acc.username})` : `@${acc.username}`}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>

        {/* Clear Filters Link */}
        {(selectedAction !== 'ALL' || selectedActorId !== 'ALL' || datePreset !== '7days') && (
          <div className="flex justify-end pt-1">
            <button
              onClick={handleResetFilters}
              className="text-xs text-[var(--fp-accent)] hover:underline font-medium"
            >
              Xóa tất cả bộ lọc
            </button>
          </div>
        )}
      </div>

      {/* Main Table Card */}
      <div className="rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--fp-bg-base)] text-[var(--fp-text-muted)] uppercase tracking-wider font-semibold border-b border-[var(--fp-border)]">
              <tr>
                <th className="py-3 px-4 w-44">Thời gian</th>
                <th className="py-3 px-4 w-52">Người thực hiện</th>
                <th className="py-3 px-4 w-48">Hành động</th>
                <th className="py-3 px-4">Đối tượng</th>
                <th className="py-3 px-4 w-32">Địa chỉ IP</th>
                <th className="py-3 px-4 w-24 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fp-border)]">
              {loading ? (
                // Skeleton Rows
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} className="animate-pulse">
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[var(--fp-border)]/60 rounded w-28" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-[var(--fp-border)]/60" />
                        <div className="h-4 bg-[var(--fp-border)]/60 rounded w-24" />
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-5 bg-[var(--fp-border)]/60 rounded-full w-28" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[var(--fp-border)]/60 rounded w-36" />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="h-4 bg-[var(--fp-border)]/60 rounded w-20" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="h-6 bg-[var(--fp-border)]/60 rounded w-12 ml-auto" />
                    </td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                // Empty State
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="p-3.5 rounded-full bg-[var(--fp-border)]/40 text-[var(--fp-text-muted)]">
                        <Search size={28} />
                      </div>
                      <div className="text-sm font-semibold text-[var(--fp-text-primary)]">
                        Không tìm thấy nhật ký thao tác
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] max-w-sm">
                        Không có sự kiện ghi nhận nào khớp với khoảng thời gian hoặc bộ lọc đã chọn.
                      </p>
                      <button
                        onClick={handleResetFilters}
                        className="mt-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--fp-accent)] text-white hover:opacity-90 transition-opacity"
                      >
                        Đặt lại bộ lọc
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                // Real Data Rows
                logs.map((log) => {
                  const actionCfg = ACTION_CONFIG[log.action] || {
                    label: log.action,
                    color: 'text-[var(--fp-text-muted)]',
                    badgeClass: 'bg-[var(--fp-border)]/50 text-[var(--fp-text-muted)] border-[var(--fp-border)]'
                  };

                  return (
                    <tr
                      key={log.id}
                      onClick={() => handleRowClick(log)}
                      className="hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer group"
                    >
                      {/* Timestamp */}
                      <td className="py-3.5 px-4 font-mono text-[var(--fp-text-muted)] whitespace-nowrap">
                        {formatDateTimeVN(log.timestamp)}
                      </td>

                      {/* Actor */}
                      <td className="py-3.5 px-4">
                        {log.actor ? (
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] flex items-center justify-center font-bold text-[10px] overflow-hidden border border-[var(--fp-accent)]/20 shrink-0">
                              {log.actor.avatarUrl ? (
                                <img src={log.actor.avatarUrl} alt="avatar" className="w-full h-full object-cover" />
                              ) : (
                                (log.actor.fullName || log.actor.username || 'U')[0].toUpperCase()
                              )}
                            </div>
                            <span className="font-medium text-[var(--fp-text-primary)] truncate max-w-[140px]" title={log.actor.fullName || log.actor.username}>
                              {log.actor.fullName || log.actor.username}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[var(--fp-text-muted)] italic">Hệ thống</span>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${actionCfg.badgeClass}`}
                        >
                          {actionCfg.label}
                        </span>
                      </td>

                      {/* Resource */}
                      <td className="py-3.5 px-4 text-[var(--fp-text-muted)] truncate max-w-xs">
                        <span className="font-medium text-[var(--fp-text-primary)] mr-1">
                          {log.resourceType}
                        </span>
                        {log.resourceId && (
                          <code className="text-[10px] font-mono bg-[var(--fp-bg-base)] px-1.5 py-0.5 rounded border border-[var(--fp-border)]">
                            {log.resourceId.slice(0, 8)}...
                          </code>
                        )}
                      </td>

                      {/* IP Address */}
                      <td className="py-3.5 px-4 font-mono text-[var(--fp-text-muted)] whitespace-nowrap">
                        {log.ipAddress || '—'}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRowClick(log);
                          }}
                          className="inline-flex items-center gap-1 text-[var(--fp-accent)] hover:underline font-medium text-xs group-hover:translate-x-0.5 transition-transform"
                        >
                          <span>Xem</span>
                          <ChevronRight size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Load More Button Section */}
        {hasMore && !loading && (
          <div className="p-4 border-t border-[var(--fp-border)] bg-[var(--fp-bg-base)]/50 flex justify-center">
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-[var(--fp-text-primary)] bg-[var(--fp-bg-panel)] hover:bg-[var(--fp-bg-hover)] border border-[var(--fp-border)] transition-all shadow-sm disabled:opacity-50"
            >
              {loadingMore ? (
                <>
                  <Loader2 size={14} className="animate-spin text-[var(--fp-accent)]" />
                  <span>Đang tải thêm...</span>
                </>
              ) : (
                <span>Xem thêm các thao tác cũ hơn</span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Slide-over Drawer for Log Detail */}
      <AuditLogDetailDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        log={selectedLog}
      />
    </div>
  );
}
