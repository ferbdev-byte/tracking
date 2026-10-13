'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch, getUserInfo } from '@/lib/auth';
import { useToast } from '@/components/providers/ToastProvider';
import {
  ShieldAlert,
  Radio,
  LogOut,
  RefreshCw,
  Search,
  Users,
  Clock,
  MapPin,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  X,
  Filter,
  Shield,
  Briefcase,
  Smartphone
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface SessionUser {
  id: string;
  username: string;
  fullName: string | null;
  employeeCode: string | null;
  role: string;
  department: string | null;
  avatarUrl: string | null;
  sessionsRevokedAt: string | null;
  isSocketConnected: boolean;
  socketCount: number;
  activeShift: {
    id: string;
    startTime: string;
    lastHeartbeatAt: string | null;
  } | null;
  lastLocation: {
    deviceTime: string;
    latitude: number;
    longitude: number;
  } | null;
  isSelf: boolean;
  isTargetIt: boolean;
}

export default function SessionsPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionUser[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'ACTIVE_SHIFT'>('ALL');

  // Revoke Modal State
  const [revokeTarget, setRevokeTarget] = useState<SessionUser | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  // Guard: Verify IT role on mount
  useEffect(() => {
    const user = getUserInfo();
    if (!user) {
      router.push('/login');
      return;
    }
    if (user.role !== 'IT') {
      router.push('/');
    }
  }, [router]);

  // Fetch active sessions
  const fetchSessions = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      setError(null);

      const res = await authFetch(`${API_URL}/api/v1/admin/sessions/active`);
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error('Bạn không có quyền truy cập trang Quản lý phiên (Chỉ dành cho vai trò IT).');
        }
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Yêu cầu thất bại (${res.status})`);
      }

      const json = await res.json();
      setSessions(json.data || []);
      setOnlineCount(json.onlineCount || 0);
      setTotalCount(json.total || 0);
    } catch (err: any) {
      console.error('[SessionsPage] Lỗi tải dữ liệu phiên:', err);
      setError(err.message || 'Không thể tải danh sách phiên hoạt động.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Filtered sessions
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      // Search filter
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        s.username.toLowerCase().includes(q) ||
        (s.fullName && s.fullName.toLowerCase().includes(q)) ||
        (s.employeeCode && s.employeeCode.toLowerCase().includes(q)) ||
        (s.department && s.department.toLowerCase().includes(q)) ||
        s.role.toLowerCase().includes(q);

      if (!matchSearch) return false;

      // Status filter
      if (statusFilter === 'ONLINE') {
        return s.isSocketConnected;
      }
      if (statusFilter === 'ACTIVE_SHIFT') {
        return !!s.activeShift;
      }
      return true;
    });
  }, [sessions, searchQuery, statusFilter]);

  // Handle force logout
  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;

    try {
      setRevoking(true);
      const res = await authFetch(`${API_URL}/api/v1/admin/sessions/${revokeTarget.id}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: revokeReason.trim() })
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(json.error || `Thất bại khi thu hồi phiên (${res.status})`);
      }

      showToast(`Đã buộc đăng xuất tài khoản @${revokeTarget.username} thành công.`, 'success');
      setRevokeTarget(null);
      setRevokeReason('');

      // Refresh list
      await fetchSessions(false);
    } catch (err: any) {
      console.error('[SessionsPage] Lỗi buộc đăng xuất:', err);
      showToast(err.message || 'Có lỗi xảy ra khi buộc đăng xuất.', 'error');
    } finally {
      setRevoking(false);
    }
  };

  const formatDateTime = (dateStr?: string | null) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '-';
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
        ' ' + d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    } catch {
      return '-';
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--fp-bg-main)] text-[var(--fp-text-primary)]">
      {/* Header */}
      <header className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-wrap items-center justify-between gap-4 shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 shadow-inner">
            <ShieldAlert size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[var(--fp-text-primary)]">
                Quản lý phiên đăng nhập
              </h1>
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                IT Exclusive
              </span>
            </div>
            <p className="text-xs text-[var(--fp-text-muted)] mt-0.5">
              Giám sát kết nối trực tiếp, ca làm việc và quyền lực cưỡng chế thu hồi token tức thời
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchSessions(true)}
            disabled={refreshing || loading}
            aria-label="Làm mới dữ liệu phiên"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--fp-border)] bg-[var(--fp-bg-main)] hover:bg-[var(--fp-border)]/50 active:scale-95 transition-all text-[var(--fp-text-primary)] disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-[var(--fp-accent)]' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* Stats Counter Bar */}
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 border-b border-[var(--fp-border)] bg-[var(--fp-bg-main)]/60">
        <div className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-[var(--fp-border)]/40 flex items-center justify-center text-[var(--fp-text-primary)]">
            <Users size={18} />
          </div>
          <div>
            <div className="text-xs text-[var(--fp-text-muted)]">Tổng tài khoản hoạt động</div>
            <div className="text-lg font-bold text-[var(--fp-text-primary)]">{totalCount}</div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <Radio size={18} className="animate-pulse" />
          </div>
          <div>
            <div className="text-xs text-emerald-400/80">Đang trực tuyến (Socket)</div>
            <div className="text-lg font-bold text-emerald-400">{onlineCount}</div>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-sky-500/20 bg-sky-500/5 flex items-center gap-3 shadow-sm">
          <div className="w-9 h-9 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center">
            <Briefcase size={18} />
          </div>
          <div>
            <div className="text-xs text-sky-400/80">Đang trong ca làm việc</div>
            <div className="text-lg font-bold text-sky-400">
              {sessions.filter((s) => !!s.activeShift).length}
            </div>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="px-4 sm:px-6 py-3 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-wrap items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên, @username, mã NV, phòng ban..."
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-main)] text-[var(--fp-text-primary)] placeholder-[var(--fp-text-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--fp-accent)]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--fp-bg-main)] border border-[var(--fp-border)] overflow-x-auto max-w-full">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              statusFilter === 'ALL'
                ? 'bg-[var(--fp-bg-panel)] text-[var(--fp-text-primary)] shadow-sm'
                : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
            }`}
          >
            Tất cả ({sessions.length})
          </button>
          <button
            onClick={() => setStatusFilter('ONLINE')}
            className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              statusFilter === 'ONLINE'
                ? 'bg-emerald-500/15 text-emerald-400 shadow-sm border border-emerald-500/30'
                : 'text-[var(--fp-text-muted)] hover:text-emerald-400'
            }`}
          >
            Trực tuyến ({onlineCount})
          </button>
          <button
            onClick={() => setStatusFilter('ACTIVE_SHIFT')}
            className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              statusFilter === 'ACTIVE_SHIFT'
                ? 'bg-sky-500/15 text-sky-400 shadow-sm border border-sky-500/30'
                : 'text-[var(--fp-text-muted)] hover:text-sky-400'
            }`}
          >
            Trong ca ({sessions.filter((s) => !!s.activeShift).length})
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 rounded-xl border border-red-500/30 bg-red-500/10 flex items-start justify-between gap-3 animate-fp-fade-up">
            <div className="flex items-start gap-3">
              <AlertCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-red-400">Không thể tải dữ liệu</h4>
                <p className="text-xs text-red-300/80 mt-0.5">{error}</p>
              </div>
            </div>
            <button
              onClick={() => fetchSessions(true)}
              className="px-3 py-1 rounded-lg text-xs font-medium bg-red-500/20 text-red-300 hover:bg-red-500/30 transition-all shrink-0"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] animate-pulse flex items-center px-4 justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[var(--fp-border)]/60" />
                  <div className="space-y-1.5">
                    <div className="w-32 h-3.5 rounded bg-[var(--fp-border)]/60" />
                    <div className="w-20 h-2.5 rounded bg-[var(--fp-border)]/40" />
                  </div>
                </div>
                <div className="w-24 h-4 rounded bg-[var(--fp-border)]/50 hidden sm:block" />
                <div className="w-24 h-4 rounded bg-[var(--fp-border)]/50 hidden md:block" />
                <div className="w-20 h-8 rounded-lg bg-[var(--fp-border)]/50" />
              </div>
            ))}
          </div>
        ) : filteredSessions.length === 0 ? (
          /* Empty State */
          <div className="p-12 text-center rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-col items-center justify-center my-6">
            <div className="w-14 h-14 rounded-2xl bg-[var(--fp-border)]/30 flex items-center justify-center text-[var(--fp-text-muted)] mb-3">
              <Users size={28} />
            </div>
            <h3 className="text-sm font-semibold text-[var(--fp-text-primary)]">
              {searchQuery || statusFilter !== 'ALL'
                ? 'Không tìm thấy người dùng phù hợp'
                : 'Chưa có phiên làm việc nào'}
            </h3>
            <p className="text-xs text-[var(--fp-text-muted)] max-w-sm mt-1">
              {searchQuery || statusFilter !== 'ALL'
                ? 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc để hiển thị kết quả.'
                : 'Danh sách các tài khoản trong tổ chức sẽ xuất hiện tại đây.'}
            </p>
            {(searchQuery || statusFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="mt-4 px-3.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--fp-border)] bg-[var(--fp-bg-main)] hover:bg-[var(--fp-border)]/50 transition-all text-[var(--fp-text-primary)]"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          /* Sessions Table / Cards */
          <div>
            {/* Desktop / Tablet Table View (>= md) */}
            <div className="hidden md:block rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg-main)] text-[var(--fp-text-muted)] text-[11px] uppercase tracking-wider font-semibold">
                      <th className="py-3 px-4 whitespace-nowrap">Người dùng</th>
                      <th className="py-3 px-4 whitespace-nowrap">Vai trò / Phòng ban</th>
                      <th className="py-3 px-4 whitespace-nowrap">Kết nối Socket</th>
                      <th className="py-3 px-4 whitespace-nowrap">Ca làm việc</th>
                      <th className="py-3 px-4 whitespace-nowrap">Vị trí gần nhất</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap w-[170px] min-w-[170px]">Thao tác IT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--fp-border)] text-xs">
                    {filteredSessions.map((item) => {
                      const isSelf = item.isSelf;
                      const isTargetIt = item.isTargetIt;
                      const canRevoke = !isSelf && !isTargetIt;

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[var(--fp-border)]/20 transition-colors group"
                        >
                          {/* User Identity */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="relative shrink-0">
                                {item.avatarUrl ? (
                                  <img
                                    src={item.avatarUrl}
                                    alt={item.username}
                                    className="w-9 h-9 rounded-full object-cover border border-[var(--fp-border)]"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-[var(--fp-border)]/60 flex items-center justify-center font-bold text-xs text-[var(--fp-text-primary)]">
                                    {(item.fullName || item.username).slice(0, 2).toUpperCase()}
                                  </div>
                                )}
                                {item.isSocketConnected && (
                                  <span
                                    className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--fp-bg-panel)]"
                                    title="Đang kết nối Socket"
                                  />
                                )}
                              </div>
                              <div>
                                <div className="font-semibold text-[var(--fp-text-primary)] flex items-center gap-1.5">
                                  <span>{item.fullName || item.username}</span>
                                  {isSelf && (
                                    <span className="px-1.5 py-0.2 rounded text-[10px] bg-sky-500/20 text-sky-400 font-normal">
                                      Bạn
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[var(--fp-text-muted)] flex items-center gap-1.5 mt-0.5">
                                  <span>@{item.username}</span>
                                  {item.employeeCode && (
                                    <>
                                      <span>•</span>
                                      <span>Mã: {item.employeeCode}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Role & Department */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="space-y-1">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap ${
                                  item.role === 'IT'
                                    ? 'bg-red-500/15 text-red-400 border-red-500/30'
                                    : item.role === 'SUPER_ADMIN'
                                    ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                                    : item.role === 'ADMIN'
                                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                    : item.role === 'MANAGER'
                                    ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                                    : 'bg-[var(--fp-border)]/40 text-[var(--fp-text-muted)] border-transparent'
                                }`}
                              >
                                {item.role}
                              </span>
                              <div className="text-[11px] text-[var(--fp-text-muted)] whitespace-nowrap">
                                {item.department || 'Chưa phân ban'}
                              </div>
                            </div>
                          </td>

                          {/* Socket Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {item.isSocketConnected ? (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                                <span>Trực tuyến {item.socketCount > 1 ? `(${item.socketCount})` : ''}</span>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] text-[var(--fp-text-muted)] bg-[var(--fp-border)]/30 whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fp-text-muted)]/50" />
                                <span>Ngoại tuyến</span>
                              </div>
                            )}
                          </td>

                          {/* Shift / Attendance */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {item.activeShift ? (
                              <div className="space-y-1">
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-sky-500/15 text-sky-400 border border-sky-500/30 whitespace-nowrap">
                                  <Clock size={11} />
                                  <span>Trong ca từ {formatDateTime(item.activeShift.startTime).split(' ')[0]}</span>
                                </div>
                                <div className="text-[10px] text-[var(--fp-text-muted)] flex items-center gap-1 whitespace-nowrap">
                                  <Radio size={10} className="text-sky-400" />
                                  <span>
                                    Heartbeat: {formatDateTime(item.activeShift.lastHeartbeatAt)}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-[var(--fp-text-muted)] text-xs">-</span>
                            )}
                          </td>

                          {/* Last Location */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {item.lastLocation ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--fp-text-primary)] whitespace-nowrap">
                                  <MapPin size={12} className="text-red-400 shrink-0" />
                                  <span>{item.lastLocation.latitude.toFixed(5)}, {item.lastLocation.longitude.toFixed(5)}</span>
                                </div>
                                <div className="text-[10px] text-[var(--fp-text-muted)] whitespace-nowrap">
                                  {formatDateTime(item.lastLocation.deviceTime)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[var(--fp-text-muted)] text-xs">-</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap w-[170px] min-w-[170px]">
                            {canRevoke ? (
                              <button
                                onClick={() => {
                                  setRevokeTarget(item);
                                  setRevokeReason('');
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 hover:border-red-500/30 active:scale-95 transition-all shadow-sm whitespace-nowrap"
                                title="Buộc tài khoản này đăng xuất ngay lập tức"
                              >
                                <LogOut size={13} />
                                <span>Buộc đăng xuất</span>
                              </button>
                            ) : (
                              <div
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] text-[var(--fp-text-muted)] bg-[var(--fp-border)]/20 cursor-not-allowed border border-transparent whitespace-nowrap"
                                title={
                                  isSelf
                                    ? 'Không thể tự buộc đăng xuất chính mình'
                                    : 'Không được phép tác động tài khoản IT'
                                }
                              >
                                <Shield size={11} />
                                <span>{isSelf ? 'Chính mình' : 'Tài khoản IT'}</span>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table Footer Summary */}
              <div className="px-4 py-3 border-t border-[var(--fp-border)] bg-[var(--fp-bg-main)] text-[11px] text-[var(--fp-text-muted)] flex items-center justify-between">
                <span>Hiển thị {filteredSessions.length} / {sessions.length} tài khoản</span>
                <span>Cập nhật tự động khi ấn Làm mới</span>
              </div>
            </div>

            {/* Mobile Cards View (< md) */}
            <div className="block md:hidden space-y-3">
              {filteredSessions.map((item) => {
                const isSelf = item.isSelf;
                const isTargetIt = item.isTargetIt;
                const canRevoke = !isSelf && !isTargetIt;

                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] space-y-3 shadow-sm"
                  >
                    {/* Header: User & Socket Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {item.avatarUrl ? (
                            <img
                              src={item.avatarUrl}
                              alt={item.username}
                              className="w-10 h-10 rounded-full object-cover border border-[var(--fp-border)]"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[var(--fp-border)]/60 flex items-center justify-center font-bold text-xs text-[var(--fp-text-primary)]">
                              {(item.fullName || item.username).slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          {item.isSocketConnected && (
                            <span
                              className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[var(--fp-bg-panel)]"
                              title="Đang kết nối Socket"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[var(--fp-text-primary)] flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{item.fullName || item.username}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] bg-sky-500/20 text-sky-400 font-normal shrink-0">
                                Bạn
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--fp-text-muted)] flex items-center gap-1.5 mt-0.5 truncate">
                            <span>@{item.username}</span>
                            {item.employeeCode && (
                              <>
                                <span>•</span>
                                <span>Mã: {item.employeeCode}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Socket Status Badge */}
                      <div className="shrink-0">
                        {item.isSocketConnected ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                            <span>Trực tuyến {item.socketCount > 1 ? `(${item.socketCount})` : ''}</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] text-[var(--fp-text-muted)] bg-[var(--fp-border)]/30 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--fp-text-muted)]/50" />
                            <span>Ngoại tuyến</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Meta Details */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[var(--fp-border)]/50">
                      <div>
                        <span className="text-[10px] text-[var(--fp-text-muted)] uppercase tracking-wider block">
                          Vai trò / Phòng ban
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                              item.role === 'IT'
                                ? 'bg-red-500/15 text-red-400 border-red-500/30'
                                : item.role === 'SUPER_ADMIN'
                                ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                                : item.role === 'ADMIN'
                                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                : item.role === 'MANAGER'
                                ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                                : 'bg-[var(--fp-border)]/40 text-[var(--fp-text-muted)] border-transparent'
                            }`}
                          >
                            {item.role}
                          </span>
                          <span className="text-[11px] text-[var(--fp-text-muted)] truncate">
                            {item.department || 'Chưa phân ban'}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-[var(--fp-text-muted)] uppercase tracking-wider block">
                          Ca làm việc
                        </span>
                        {item.activeShift ? (
                          <div className="mt-0.5">
                            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-500/15 text-sky-400 border border-sky-500/30 whitespace-nowrap">
                              <Clock size={10} />
                              <span>Trong ca</span>
                            </div>
                            <div className="text-[10px] text-[var(--fp-text-muted)] mt-0.5 truncate">
                              {formatDateTime(item.activeShift.startTime).split(' ')[0]}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--fp-text-muted)] text-[11px] mt-0.5 block">-</span>
                        )}
                      </div>

                      <div className="col-span-2">
                        <span className="text-[10px] text-[var(--fp-text-muted)] uppercase tracking-wider block">
                          Vị trí gần nhất
                        </span>
                        {item.lastLocation ? (
                          <div className="flex items-center justify-between text-[11px] mt-0.5 text-[var(--fp-text-muted)]">
                            <span className="flex items-center gap-1 font-medium text-[var(--fp-text-primary)]">
                              <MapPin size={11} className="text-red-400 shrink-0" />
                              <span>
                                {item.lastLocation.latitude.toFixed(4)}, {item.lastLocation.longitude.toFixed(4)}
                              </span>
                            </span>
                            <span className="text-[10px]">
                              {formatDateTime(item.lastLocation.deviceTime)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[var(--fp-text-muted)] text-[11px] mt-0.5 block">-</span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="pt-2 border-t border-[var(--fp-border)]/50 flex items-center justify-end">
                      {canRevoke ? (
                        <button
                          onClick={() => {
                            setRevokeTarget(item);
                            setRevokeReason('');
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 hover:border-red-500/30 active:scale-95 transition-all shadow-sm whitespace-nowrap"
                          title="Buộc tài khoản này đăng xuất ngay lập tức"
                        >
                          <LogOut size={13} />
                          <span>Buộc đăng xuất</span>
                        </button>
                      ) : (
                        <div
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] text-[var(--fp-text-muted)] bg-[var(--fp-border)]/20 cursor-not-allowed border border-transparent whitespace-nowrap"
                        >
                          <Shield size={11} />
                          <span>{isSelf ? 'Chính mình' : 'Tài khoản IT'}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Mobile Summary */}
              <div className="px-3 py-2 text-center text-[11px] text-[var(--fp-text-muted)]">
                Hiển thị {filteredSessions.length} / {sessions.length} tài khoản
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fp-fade-up">
          <div className="w-full max-w-md rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] p-6 shadow-2xl relative space-y-4">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
                  <AlertTriangle size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--fp-text-primary)]">
                    Xác nhận buộc đăng xuất
                  </h3>
                  <p className="text-xs text-[var(--fp-text-muted)]">
                    Thu hồi phiên hoạt động của người dùng
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!revoking) setRevokeTarget(null);
                }}
                disabled={revoking}
                className="text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] transition-colors p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Target info card */}
            <div className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-main)] flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center font-bold text-xs text-red-400">
                {(revokeTarget.fullName || revokeTarget.username).slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-xs text-[var(--fp-text-primary)] truncate">
                  {revokeTarget.fullName || revokeTarget.username}
                </div>
                <div className="text-[11px] text-[var(--fp-text-muted)]">
                  @{revokeTarget.username} • Vai trò: {revokeTarget.role}
                </div>
              </div>
            </div>

            {/* Warning Message */}
            <div className="text-xs text-[var(--fp-text-muted)] space-y-1.5">
              <p>
                Khi thực hiện thao tác này:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-red-300/90">
                <li>Token xác thực hiện tại sẽ bị vô hiệu hóa ngay lập tức.</li>
                <li>Mọi kết nối thời gian thực (Socket) của thiết bị sẽ bị ngắt kết nối.</li>
                <li>Thiết bị của người dùng sẽ bị đẩy về màn hình đăng nhập.</li>
                <li>Thao tác này được ghi nhận vào Nhật ký hệ thống (Audit Log).</li>
              </ul>
            </div>

            {/* Reason input */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--fp-text-primary)] flex items-center justify-between">
                <span>Lý do buộc đăng xuất (tùy chọn)</span>
                <span className="text-[10px] text-[var(--fp-text-muted)] font-normal">
                  {revokeReason.length} / 200 ký tự
                </span>
              </label>
              <input
                type="text"
                maxLength={200}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Ví dụ: Thiết bị bị thất lạc, nghi ngờ truy cập trái phép..."
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-main)] text-[var(--fp-text-primary)] placeholder-[var(--fp-text-muted)] focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                disabled={revoking}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--fp-border)] bg-[var(--fp-bg-main)] hover:bg-[var(--fp-border)]/40 transition-all text-[var(--fp-text-primary)]"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmRevoke}
                disabled={revoking}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 active:scale-95 text-white transition-all shadow-md shadow-red-600/30 disabled:opacity-50"
              >
                {revoking ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Đang thu hồi...</span>
                  </>
                ) : (
                  <>
                    <LogOut size={13} />
                    <span>Xác nhận thu hồi</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
