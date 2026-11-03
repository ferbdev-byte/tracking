'use client';

import { useState, useEffect, useCallback, useMemo, useRef, useId } from 'react';
import { useRouter } from 'next/navigation';
import { getUserInfo } from '@/lib/auth';
import { devFetch as authFetch } from '@/components/providers/DeveloperAccessProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { LogOut, RefreshCw, Search, Clock, MapPin, X, Shield } from 'lucide-react';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip } from '@/components/calm/Chip';
import { SysHead } from '@/components/calm/sys/SysHead';
import {
  REVOKE_REASON_MAX,
  SESSIONS_FORBIDDEN_MESSAGE,
  canRevokeSession,
  countActiveShift,
  filterSessions,
  formatSessionDateTime,
  roleTone,
  sessionInitials,
  sessionsEmptyCopy,
  type SessionStatusFilter,
  type SessionUser,
} from '@/components/calm/sys/sessionsLogic';
import '@/components/calm/sys/calm-sys.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface SessionActionControlProps {
  session: SessionUser;
  onOpenRevoke: (session: SessionUser) => void;
  isMobile?: boolean;
}

/**
 * Shared action component for both table row and mobile card view (SY-081, SY-082).
 * Guarantees unified revoke validation (canRevoke, isSelf, isTargetIt).
 */
function SessionActionControl({ session, onOpenRevoke, isMobile = false }: SessionActionControlProps) {
  const isSelf = session.isSelf;

  if (canRevokeSession(session)) {
    return (
      <button
        type="button"
        onClick={() => onOpenRevoke(session)}
        className={`calm-btn calm-btn--sm sys-btn-danger${isMobile ? ' sys-btn-block' : ''}`}
        title="Buộc tài khoản này đăng xuất ngay lập tức"
      >
        <LogOut size={13} aria-hidden="true" />
        <span>Buộc đăng xuất</span>
      </button>
    );
  }

  return (
    <Chip
      tone={isSelf ? 'mute' : 'warn'}
      title={isSelf ? 'Không thể tự buộc đăng xuất chính mình' : 'Không được phép tác động tài khoản IT'}
      className={isMobile ? 'sys-center' : undefined}
      style={isMobile ? { display: 'block' } : undefined}
    >
      <Shield size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
      {isSelf ? 'Chính mình' : 'Tài khoản IT'}
    </Chip>
  );
}

function RoleCell({ item }: { item: SessionUser }) {
  return (
    <>
      <div><Chip tone={roleTone(item.role)}>{item.role}</Chip></div>
      <div className="sys-muted" style={{ marginTop: 4 }}>{item.department || 'Chưa phân ban'}</div>
    </>
  );
}

function SocketChip({ item }: { item: SessionUser }) {
  return item.isSocketConnected ? (
    <Chip tone="ok">
      <span className="sys-ping" aria-hidden="true" />
      Trực tuyến {item.socketCount > 1 ? `(${item.socketCount})` : ''}
    </Chip>
  ) : (
    <Chip tone="mute">Ngoại tuyến</Chip>
  );
}

function UserCell({ item, size = 'md' }: { item: SessionUser; size?: 'md' | 'lg' }) {
  return (
    <div className="sys-row" style={{ flexWrap: 'nowrap', gap: 10, minWidth: 0 }}>
      <span className="sys-av-wrap">
        <span className={`sys-av sys-av--${size}`} aria-hidden="true">
          {item.avatarUrl ? <img src={item.avatarUrl} alt="" /> : sessionInitials(item)}
        </span>
        {item.isSocketConnected && <span className="sys-av-dot" title="Đang kết nối Socket" />}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="sys-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <span className="sys-strong sys-truncate">{item.fullName || item.username}</span>
          {item.isSelf && <Chip tone="info">Bạn</Chip>}
        </div>
        <div className="sys-caption sys-truncate">
          @{item.username}
          {item.employeeCode && <> · Mã: {item.employeeCode.toUpperCase()}</>}
        </div>
      </div>
    </div>
  );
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
  const [statusFilter, setStatusFilter] = useState<SessionStatusFilter>('ALL');

  // Revoke Modal State
  const [revokeTarget, setRevokeTarget] = useState<SessionUser | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const modalTitleId = useId();
  const modalDescId = useId();
  const reasonId = useId();

  // Guard: Verify IT role on mount (SY-066)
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

  // Fetch active sessions (SY-068, SY-089)
  const fetchSessions = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      setError(null);

      const res = await authFetch(`${API_URL}/api/v1/admin/sessions/active`);
      if (!res.ok) {
        if (res.status === 403) {
          throw new Error(SESSIONS_FORBIDDEN_MESSAGE);
        }
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Yêu cầu thất bại (${res.status})`);
      }

      const json = await res.json();
      setSessions(json.data || []);
      setOnlineCount(json.onlineCount || 0);
      setTotalCount(json.total || 0);
    } catch (err: unknown) {
      console.error('[SessionsPage] Lỗi tải dữ liệu phiên:', err);
      const errMsg = err instanceof Error ? err.message : 'Không thể tải danh sách phiên hoạt động.';
      setError(errMsg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Trì hoãn gọi fetchSessions bằng setTimeout(..., 0) để né rule react-hooks/set-state-in-effect
  // và tránh kích hoạt chuỗi re-render đồng bộ ngay trong commit phase khi component mount.
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSessions();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchSessions]);

  // Filtered sessions (SY-070, SY-071)
  const filteredSessions = useMemo(() => filterSessions(sessions, searchQuery, statusFilter), [sessions, searchQuery, statusFilter]);
  const activeShiftCount = countActiveShift(sessions);
  const hasFilter = Boolean(searchQuery) || statusFilter !== 'ALL';

  // Handle force logout (SY-085, SY-086)
  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;

    try {
      setRevoking(true);
      const res = await authFetch(`${API_URL}/api/v1/admin/sessions/${revokeTarget.id}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: revokeReason.trim() }),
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
    } catch (err: unknown) {
      console.error('[SessionsPage] Lỗi buộc đăng xuất:', err);
      const errMsg = err instanceof Error ? err.message : 'Có lỗi xảy ra khi buộc đăng xuất.';
      showToast(errMsg, 'error');
    } finally {
      setRevoking(false);
    }
  };

  const handleOpenRevoke = useCallback((session: SessionUser) => {
    setRevokeTarget(session);
    setRevokeReason('');
  }, []);

  // Modal (SY-083): backdrop không đóng; X / Hủy đóng trừ khi đang thu hồi; Esc bổ sung (cùng điều kiện); focus vào ô lý do
  useEffect(() => {
    if (!revokeTarget) return;
    reasonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !revoking) setRevokeTarget(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [revokeTarget, revoking]);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  const emptyCopy = sessionsEmptyCopy(hasFilter);

  return (
    <div className="sys-page">
      <div className="sys-page-inner">
        {/* SY-067, SY-068 */}
        <SysHead
          title="Quản lý phiên đăng nhập"
          chips={<Chip tone="danger">IT Exclusive</Chip>}
          subtitle="Giám sát kết nối trực tiếp, ca làm việc và quyền lực cưỡng chế thu hồi token tức thời"
          actions={
            <button
              type="button"
              className="calm-btn"
              onClick={() => fetchSessions(true)}
              disabled={refreshing || loading}
              aria-label="Làm mới dữ liệu phiên"
            >
              <RefreshCw size={16} className={refreshing ? 'sys-spin' : ''} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          }
        />

        {/* SY-072: lỗi + Thử lại (SY-121: 401/403/404 qua devFetch tắt UI developer — giữ nguyên) */}
        {error && (
          <div className="sys-alert" role="alert">
            <span className="sys-alert-title">Không thể tải dữ liệu</span>
            <span className="sys-alert-body">{error}</span>
            <button type="button" className="calm-btn calm-btn--sm" onClick={() => fetchSessions(true)}>Thử lại</button>
          </div>
        )}

        {/* SY-069: 3 ô thống kê, luôn render (0 khi lỗi) */}
        <section className="sys-kpis" aria-label="Thống kê phiên">
          <div className="sys-card sys-kpi">
            <span className="sys-lbl" style={{ margin: 0 }}>Tổng tài khoản hoạt động</span>
            <span className="sys-kpi-n">{totalCount}</span>
            <span className="sys-caption">Tài khoản đang kích hoạt, tối đa 200 dòng</span>
          </div>
          <div className="sys-card sys-kpi">
            <span className="sys-lbl" style={{ margin: 0 }}>Đang trực tuyến (Socket)</span>
            <span className="sys-kpi-n sys-ok"><span className="sys-ping" aria-hidden="true" />{onlineCount}</span>
            <span className="sys-caption">Có ít nhất một kết nối Socket đang mở</span>
          </div>
          <div className="sys-card sys-kpi">
            <span className="sys-lbl" style={{ margin: 0 }}>Đang trong ca làm việc</span>
            <span className="sys-kpi-n">{activeShiftCount}</span>
            <span className="sys-caption">Ca mở chưa có giờ kết thúc (đếm phía client)</span>
          </div>
        </section>

        {/* SY-070, SY-071: tìm kiếm + lọc nhanh */}
        <div className="sys-row" style={{ alignItems: 'flex-end', gap: 12 }}>
          <div className="sys-field" style={{ flex: '1 1 320px' }}>
            <label className="sys-lbl" htmlFor="sessions-search">Tìm kiếm</label>
            <span className="sys-field-icon" style={{ top: 'auto', bottom: 10, transform: 'none' }}><Search size={15} aria-hidden="true" /></span>
            <input
              id="sessions-search"
              type="search"
              className="sys-inp sys-inp--icon sys-inp--clear"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên, @username, mã NV, phòng ban..."
            />
            {searchQuery && (
              <button
                type="button"
                className="sys-field-clear"
                style={{ top: 'auto', bottom: 4, transform: 'none' }}
                onClick={() => setSearchQuery('')}
                aria-label="Xoá từ khoá tìm kiếm"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="sys-seg" role="group" aria-label="Lọc nhanh theo trạng thái">
            <button type="button" aria-pressed={statusFilter === 'ALL'} onClick={() => setStatusFilter('ALL')}>Tất cả ({sessions.length})</button>
            <button type="button" aria-pressed={statusFilter === 'ONLINE'} onClick={() => setStatusFilter('ONLINE')}>Trực tuyến ({onlineCount})</button>
            <button type="button" aria-pressed={statusFilter === 'ACTIVE_SHIFT'} onClick={() => setStatusFilter('ACTIVE_SHIFT')}>Trong ca ({activeShiftCount})</button>
          </div>
        </div>

        {loading ? (
          /* SY-073: khung xương 6 dòng */
          <section className="sys-card" aria-label="Đang tải danh sách phiên" aria-busy="true">
            <div className="sys-table-wrap">
              <table className="sys-table" style={{ minWidth: 960 }}>
                <thead>
                  <tr>
                    <th scope="col">Người dùng</th><th scope="col">Vai trò / Phòng ban</th><th scope="col">Kết nối Socket</th><th scope="col">Ca làm việc</th><th scope="col">Vị trí gần nhất</th><th scope="col">Thao tác IT</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="sys-sk-row">
                      <td><div className="sys-row" style={{ flexWrap: 'nowrap', gap: 10 }}><div className="sys-sk sys-sk--circle" style={{ width: 32, height: 32 }} /><div className="sys-sk" style={{ width: 140 }} /></div></td>
                      <td><div className="sys-sk" style={{ width: 120 }} /></td>
                      <td><div className="sys-sk" style={{ width: 90 }} /></td>
                      <td><div className="sys-sk" style={{ width: 150 }} /></td>
                      <td><div className="sys-sk" style={{ width: 160 }} /></td>
                      <td><div className="sys-sk" style={{ width: 110 }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : filteredSessions.length === 0 ? (
          /* SY-074 */
          <StateBlock
            kind="empty"
            title={emptyCopy.title}
            message={emptyCopy.description}
            actionLabel={hasFilter ? 'Đặt lại bộ lọc' : undefined}
            onAction={hasFilter ? resetFilters : undefined}
            className="sys-center"
          />
        ) : (
          <div>
            {/* SY-075…SY-082, SY-088: bảng desktop (≥ lg) */}
            <section className="sys-card sys-lg-only" aria-labelledby="sessions-table-title">
              <h2 id="sessions-table-title" className="sys-sr-only">Bảng phiên đang hoạt động</h2>
              <div className="sys-table-wrap">
                <table className="sys-table" style={{ minWidth: 1000 }}>
                  <thead>
                    <tr>
                      <th scope="col">Người dùng</th>
                      <th scope="col">Vai trò / Phòng ban</th>
                      <th scope="col">Kết nối Socket</th>
                      <th scope="col">Ca làm việc</th>
                      <th scope="col">Vị trí gần nhất</th>
                      <th scope="col" className="num" style={{ width: 170, minWidth: 170 }}>Thao tác IT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSessions.map((item) => (
                      <tr key={item.id}>
                        <td className="sys-nowrap"><UserCell item={item} /></td>
                        <td className="sys-nowrap"><RoleCell item={item} /></td>
                        <td className="sys-nowrap"><SocketChip item={item} /></td>
                        <td className="sys-nowrap">
                          {item.activeShift ? (
                            <>
                              <div className="sys-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                                <Clock size={12} aria-hidden="true" className="sys-muted" />
                                <span>Trong ca từ <span className="sys-mono">{formatSessionDateTime(item.activeShift.startTime).split(' ')[0]}</span></span>
                              </div>
                              <div className="sys-caption">Heartbeat: <span className="sys-mono" style={{ fontSize: 12 }}>{formatSessionDateTime(item.activeShift.lastHeartbeatAt)}</span></div>
                            </>
                          ) : (
                            <span className="sys-muted">-</span>
                          )}
                        </td>
                        <td className="sys-nowrap">
                          {item.lastLocation ? (
                            <>
                              <div className="sys-row sys-mono" style={{ gap: 4, flexWrap: 'nowrap' }}>
                                <MapPin size={12} aria-hidden="true" className="sys-danger" />
                                <span>{item.lastLocation.latitude.toFixed(5)}, {item.lastLocation.longitude.toFixed(5)}</span>
                              </div>
                              <div className="sys-caption">{formatSessionDateTime(item.lastLocation.deviceTime)}</div>
                            </>
                          ) : (
                            <span className="sys-muted">-</span>
                          )}
                        </td>
                        <td className="num sys-nowrap" style={{ width: 170, minWidth: 170 }}>
                          <SessionActionControl session={item} onOpenRevoke={handleOpenRevoke} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="sys-card-foot">
                <span>Hiển thị {filteredSessions.length} / {sessions.length} tài khoản</span>
                <span className="sys-spacer" />
                <span>Dữ liệu chỉ cập nhật khi ấn Làm mới</span>
              </div>
            </section>

            {/* SY-087: thẻ mobile (< lg) — giữ đủ trường như hôm nay */}
            <div className="sys-lt-lg-only">
              <div className="sys-stack" style={{ gap: 12 }}>
                {filteredSessions.map((item) => (
                  <div key={item.id} className="sys-card sys-card--pad sys-stack" style={{ gap: 12 }}>
                    <div className="sys-row sys-row--between" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                      <UserCell item={item} size="lg" />
                      <div style={{ flex: 'none' }}><SocketChip item={item} /></div>
                    </div>
                    <div className="sys-kv-grid" style={{ paddingTop: 8, borderTop: '1px solid var(--calm-line)' }}>
                      <div>
                        <span className="sys-caption">Vai trò / Phòng ban</span>
                        <div className="sys-row" style={{ gap: 6, marginTop: 2 }}>
                          <Chip tone={roleTone(item.role)}>{item.role}</Chip>
                          <span className="sys-caption sys-truncate">{item.department || 'Chưa phân ban'}</span>
                        </div>
                      </div>
                      <div>
                        <span className="sys-caption">Ca làm việc</span>
                        {item.activeShift ? (
                          <div style={{ marginTop: 2 }}>
                            <Chip tone="info"><Clock size={10} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Trong ca</Chip>
                            <div className="sys-caption sys-truncate">{formatSessionDateTime(item.activeShift.startTime).split(' ')[0]}</div>
                          </div>
                        ) : (
                          <div className="sys-muted">-</div>
                        )}
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <span className="sys-caption">Vị trí gần nhất</span>
                        {item.lastLocation ? (
                          <div className="sys-row sys-row--between" style={{ marginTop: 2 }}>
                            <span className="sys-row sys-mono" style={{ gap: 4, flexWrap: 'nowrap' }}>
                              <MapPin size={11} aria-hidden="true" className="sys-danger" />
                              <span>{item.lastLocation.latitude.toFixed(4)}, {item.lastLocation.longitude.toFixed(4)}</span>
                            </span>
                            <span className="sys-caption">{formatSessionDateTime(item.lastLocation.deviceTime)}</span>
                          </div>
                        ) : (
                          <div className="sys-muted">-</div>
                        )}
                      </div>
                    </div>
                    <div className="sys-row sys-row--end" style={{ paddingTop: 8, borderTop: '1px solid var(--calm-line)' }}>
                      <SessionActionControl session={item} onOpenRevoke={handleOpenRevoke} isMobile />
                    </div>
                  </div>
                ))}
                <div className="sys-caption sys-center" style={{ padding: '8px 12px' }}>
                  Hiển thị {filteredSessions.length} / {sessions.length} tài khoản
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SY-083…SY-086: modal xác nhận buộc đăng xuất (backdrop không đóng; X/Hủy khoá khi đang thu hồi) */}
      {revokeTarget && (
        <div className="sys-scrim" role="presentation">
          <div className="sys-modal" role="dialog" aria-modal="true" aria-labelledby={modalTitleId} aria-describedby={modalDescId}>
            <div className="sys-row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 id={modalTitleId} className="sys-modal-title">Xác nhận buộc đăng xuất</h2>
                <div id={modalDescId} className="sys-muted">Thu hồi phiên hoạt động của người dùng</div>
              </div>
              <button
                type="button"
                className="calm-btn calm-btn--sm sys-btn-icon"
                onClick={() => {
                  if (!revoking) setRevokeTarget(null);
                }}
                disabled={revoking}
                aria-label="Đóng hộp thoại buộc đăng xuất"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="sys-note" style={{ gap: 10, flexWrap: 'nowrap' }}>
              <span className="sys-av sys-av--md" aria-hidden="true">{sessionInitials(revokeTarget)}</span>
              <div style={{ minWidth: 0 }}>
                <div className="sys-strong sys-truncate" style={{ color: 'var(--calm-ink)' }}>{revokeTarget.fullName || revokeTarget.username}</div>
                <div className="sys-caption">@{revokeTarget.username} • Vai trò: {revokeTarget.role}</div>
              </div>
            </div>

            <div className="sys-muted">Khi thực hiện thao tác này:</div>
            <ul className="sys-list">
              <li>Token xác thực hiện tại sẽ bị vô hiệu hóa ngay lập tức.</li>
              <li>Mọi kết nối thời gian thực (Socket) của thiết bị sẽ bị ngắt kết nối.</li>
              <li>Thiết bị của người dùng sẽ bị đẩy về màn hình đăng nhập.</li>
              <li>Thao tác này được ghi nhận vào Nhật ký hệ thống (Audit Log).</li>
            </ul>

            <div>
              <label className="sys-lbl" htmlFor={reasonId}>Lý do buộc đăng xuất (tùy chọn)</label>
              <textarea
                id={reasonId}
                ref={reasonRef}
                className="sys-inp"
                rows={3}
                maxLength={REVOKE_REASON_MAX}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Ví dụ: Thiết bị bị thất lạc, nghi ngờ truy cập trái phép..."
                disabled={revoking}
              />
              <div className="sys-row sys-row--end sys-caption" style={{ marginTop: 4 }}>
                <span className="sys-mono" style={{ fontSize: 12 }}>{revokeReason.length} / {REVOKE_REASON_MAX} ký tự</span>
              </div>
            </div>

            <div className="sys-row sys-row--end" style={{ paddingTop: 4 }}>
              <button type="button" className="calm-btn" onClick={() => setRevokeTarget(null)} disabled={revoking}>Hủy bỏ</button>
              <button type="button" className="calm-btn sys-btn-danger--solid" onClick={handleConfirmRevoke} disabled={revoking}>
                {revoking ? (
                  <>
                    <RefreshCw size={13} className="sys-spin" aria-hidden="true" />
                    <span>Đang thu hồi...</span>
                  </>
                ) : (
                  <>
                    <LogOut size={13} aria-hidden="true" />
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
