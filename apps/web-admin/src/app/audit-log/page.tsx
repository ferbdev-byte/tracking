'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch, getUserInfo } from '@/lib/auth';
import { RotateCcw, ChevronRight, Loader2 } from 'lucide-react';
import AuditLogDetailDrawer from '@/components/AuditLogDetailDrawer';
import { LucianAuditTableSkeleton } from '@/components/ui/LucianBloomSkeleton';
import LucianEmptySearchState from '@/components/ui/LucianEmptySearchState';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip } from '@/components/calm/Chip';
import { SysHead } from '@/components/calm/sys/SysHead';
import VisualGuide from '@/components/guide/VisualGuide';
import {
  AUDIT_ALLOWED_ROLES,
  RANGE_ERROR_MESSAGE,
  actionPresentation,
  actorInitial,
  actorOptionLabel,
  bannerScopeByRole,
  buildAuditQuery,
  buildFilterSuggestions,
  canViewAuditLog,
  exceedsMaxRange,
  filterActorAccounts,
  formatDateTimeVN,
  getActionOptionsByRole,
  hasActiveFilters,
  presetRange,
  type AccountOption,
  type AuditLogItem,
  type DatePreset,
} from '@/components/calm/sys/auditLogic';
import '@/components/calm/sys/calm-sys.css';
import { accentFor } from '@/components/calm/accent';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// SY-H-02: import giữ nguyên như hôm nay (không render) — mô hình chip SY-025 vẫn ĐANG HỎNG.
void LucianEmptySearchState;

const PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7days', label: '7 ngày qua' },
  { value: '30days', label: '30 ngày qua' },
  { value: 'custom', label: 'Tùy chọn' },
];

export default function AuditLogPage() {
  const router = useRouter();
  const [userInfo, setUserInfo] = useState<{ username: string; role: string } | null>(null);
  const [deniedRole, setDeniedRole] = useState<string | null>(null);

  // Filter states
  const [datePreset, setDatePreset] = useState<DatePreset>('7days');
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
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !loading, 'audit');
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Drawer detail state
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Calculate default dates for presets in local / VN time (SY-016…019)
  const applyPreset = useCallback((preset: DatePreset) => {
    setDatePreset(preset);
    const range = presetRange(preset, new Date());
    if (range) {
      setFromDate(range.from);
      setToDate(range.to);
    }
  }, []);

  // Check auth and initial preset (SY-010): không có user → /login; vai trò ngoài danh sách → chặn render + về /
  useEffect(() => {
    const user = getUserInfo();
    if (!user) {
      router.push('/login');
      return;
    }
    if (!canViewAuditLog(user.role)) {
      setDeniedRole(user.role);
      router.push('/');
      return;
    }
    setUserInfo(user);
    applyPreset('7days');
  }, [router, applyPreset]);

  // Fetch accounts for filter dropdown (SY-023, SY-EP-15): lỗi nạp bị nuốt im lặng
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
                role: u.role,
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

  // Fetch audit logs (SY-027)
  const fetchLogs = useCallback(
    async (cursor?: string | null, isAppend = false) => {
      if (!fromDate || !toDate) return;

      // Validate 90 days range on client side before sending (SY-026)
      if (exceedsMaxRange(fromDate, toDate)) {
        setServerError(RANGE_ERROR_MESSAGE);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      if (isAppend) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setServerError(null);

      try {
        const params = buildAuditQuery({ fromDate, toDate, selectedAction, selectedActorId, cursor });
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

  // Trigger initial query whenever filters change (SY-028)
  useEffect(() => {
    if (fromDate && toDate) {
      fetchLogs(null, false);
    }
  }, [fromDate, toDate, selectedAction, selectedActorId, fetchLogs]);

  // Load more items (SY-034)
  const handleLoadMore = () => {
    if (nextCursor && !loadingMore) {
      fetchLogs(nextCursor, true);
    }
  };

  // Reset filters (SY-024)
  const handleResetFilters = () => {
    setSelectedAction('ALL');
    setSelectedActorId('ALL');
    applyPreset('7days');
  };

  // SY-025 (ĐANG HỎNG, giữ nguyên): tính bằng useMemo nhưng KHÔNG render
  const auditFilterSuggestions = useMemo(
    () =>
      buildFilterSuggestions({
        selectedAction,
        selectedActorId,
        datePreset,
        fromDate,
        toDate,
        role: userInfo?.role,
        accounts,
        onClearAction: () => setSelectedAction('ALL'),
        onClearActor: () => setSelectedActorId('ALL'),
        onResetDate: () => applyPreset('7days'),
      }),
    [selectedAction, selectedActorId, datePreset, fromDate, toDate, userInfo, accounts, applyPreset]
  );
  void auditFilterSuggestions;

  const handleRowClick = (log: AuditLogItem) => {
    setSelectedLog(log);
    setIsDrawerOpen(true);
  };

  const filtersActive = hasActiveFilters(selectedAction, selectedActorId, datePreset);
  const actionOptions = getActionOptionsByRole(userInfo?.role);
  const actorOptions = filterActorAccounts(accounts, userInfo?.role);

  // SY-010: vai trò ngoài ADMIN / SUPER_ADMIN / IT → trạng thái "Không có quyền" chặn render (đang chuyển về Bảng điều khiển)
  if (deniedRole) {
    return (
      <div className="sys-page">
        <div className="sys-page-inner" style={{ maxWidth: 640 }}>
          <StateBlock
            kind="forbidden"
            message={`Bạn không có quyền truy cập nhật ký thao tác. Vai trò ${deniedRole} không được xem mục này. Chỉ ${AUDIT_ALLOWED_ROLES.join(', ')}.`}
            actionLabel="Về Bảng điều khiển"
            actionHref="/"
          />
        </div>
      </div>
    );
  }

  return (
    <div ref={motionScope} data-fp-motion-scope className="sys-page">
      <div className="sys-page-inner">
        {/* SY-011, SY-012 */}
        <SysHead
          title="Nhật ký thao tác (Audit Log)"
          subtitle="Theo dõi và tra cứu toàn bộ hoạt động quản trị trong tổ chức"
          actions={
            <>
            <VisualGuide area="audit" />
            <button
              type="button"
              className="calm-btn"
              onClick={() => fetchLogs(null, false)}
              disabled={loading}
              aria-label="Làm mới, tải lại trang 1 với bộ lọc hiện tại"
            >
              <RotateCcw size={16} className={loading ? 'sys-spin' : ''} aria-hidden="true" />
              <span>{loading ? 'Đang tải…' : 'Làm mới'}</span>
            </button>
            </>
          }
        />

        {/* SY-013: IT không ghi chú; SUPER_ADMIN/ADMIN thấy bản rút gọn (câu phạm vi theo vai trò, logic không đổi) */}
        {userInfo && userInfo.role !== 'IT' && (
          <div className="sys-alert sys-alert--warn" role="status">
            <span className="sys-alert-title">Lưu ý: Bạn đang xem bản rút gọn.</span>
            <span className="sys-alert-body">{bannerScopeByRole(userInfo.role)}</span>
          </div>
        )}

        {/* SY-014: lỗi server / 90 ngày; dữ liệu cũ vẫn hiện; "Làm mới" là thử lại */}
        {serverError && (
          <div className="sys-alert" role="alert">
            <span className="sys-alert-title">Không thể tải nhật ký thao tác</span>
            <span className="sys-alert-body">{serverError}</span>
            <button type="button" className="calm-btn calm-btn--sm" onClick={() => setServerError(null)}>Đóng</button>
          </div>
        )}

        {/* SY-015…SY-024: Bộ lọc tra cứu */}
        <section className="sys-card sys-card--pad sys-stack" aria-labelledby="audit-filter-title" style={{ gap: 12 }}>
          <div className="sys-row sys-row--between">
            <h2 id="audit-filter-title" className="sys-card-title">Bộ lọc tra cứu</h2>
            <div className="sys-seg" role="group" aria-label="Khoảng ngày nhanh">
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={datePreset === p.value}
                  onClick={() => (p.value === 'custom' ? setDatePreset('custom') : applyPreset(p.value))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div data-fp-motion="cards" className="sys-filters">
            <div>
              <label className="sys-lbl" htmlFor="audit-from">Từ ngày (Giờ VN)</label>
              <input
                id="audit-from"
                type="date"
                className="sys-inp sys-inp--mono"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setDatePreset('custom');
                }}
              />
            </div>
            <div>
              <label className="sys-lbl" htmlFor="audit-to">Đến ngày (Tối đa 90 ngày)</label>
              <input
                id="audit-to"
                type="date"
                className="sys-inp sys-inp--mono"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setDatePreset('custom');
                }}
              />
            </div>
            <div>
              <label className="sys-lbl" htmlFor="audit-action">Loại thao tác</label>
              <select
                id="audit-action"
                className="sys-inp"
                aria-label="Lọc theo loại thao tác"
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value)}
              >
                {actionOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sys-lbl" htmlFor="audit-actor">Người thực hiện</label>
              <select
                id="audit-actor"
                className="sys-inp"
                aria-label="Lọc theo người thực hiện"
                value={selectedActorId}
                onChange={(e) => setSelectedActorId(e.target.value)}
              >
                <option value="ALL">Tất cả người thực hiện</option>
                {actorOptions.map((acc) => (
                  <option key={acc.id} value={acc.id}>{actorOptionLabel(acc)}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="sys-row">
            <span className="sys-caption">Mặc định khi mở: 7 ngày qua. Đổi bộ lọc tự tải lại trang 1; không tự làm mới.</span>
            <span className="sys-spacer" />
            {filtersActive && (
              <button type="button" className="sys-linkbtn" onClick={handleResetFilters}>Xóa tất cả bộ lọc</button>
            )}
          </div>
        </section>

        {/* SY-029…SY-039: bảng (cuộn ngang) · SY-032 khung xương · SY-033 trống · SY-034 trang kế */}
        {!loading && logs.length === 0 ? (
          <StateBlock
            kind="empty"
            title="Không tìm thấy nhật ký thao tác"
            message="Không có sự kiện ghi nhận nào khớp với khoảng thời gian hoặc bộ lọc đã chọn."
            actionLabel={filtersActive ? 'Xóa tất cả bộ lọc' : undefined}
            onAction={filtersActive ? handleResetFilters : undefined}
            className="sys-center"
          />
        ) : (
          <section className="sys-card" aria-labelledby="audit-table-title" aria-busy={loading || undefined}>
            <h2 id="audit-table-title" className="sys-sr-only">Bảng nhật ký thao tác</h2>
            <>
              <div className="sys-table-wrap">
                <table className="sys-table" style={{ minWidth: 960 }}>
                  <thead>
                    <tr>
                      <th scope="col">Thời gian</th>
                      <th scope="col">Người thực hiện</th>
                      <th scope="col">Hành động</th>
                      <th scope="col">Đối tượng</th>
                      <th scope="col">Địa chỉ IP</th>
                      <th scope="col" className="num">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <LucianAuditTableSkeleton rows={6} />
                    ) : (
                      logs.map((log) => {
                        const actionCfg = actionPresentation(log.action);
                        const when = formatDateTimeVN(log.timestamp);
                        const selected = isDrawerOpen && selectedLog?.id === log.id;
                        return (
                          <tr
                            key={log.id}
                            onClick={() => handleRowClick(log)}
                            className={`is-clickable${selected ? ' is-selected' : ''}`}
                          >
                            <td className="sys-nowrap">
                              <button
                                type="button"
                                className="sys-rowbtn sys-mono"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRowClick(log);
                                }}
                                aria-label={`Mở chi tiết bản ghi ${log.action} lúc ${when}`}
                              >
                                {when}
                              </button>
                            </td>
                            <td className="sys-nowrap">
                              {log.actor ? (
                                <span className="sys-row" style={{ flexWrap: 'nowrap' }}>
                                  <span className="sys-av calm-acc calm-acc-avatar" data-accent={accentFor(log.actor.username || log.actor.fullName)} aria-hidden="true">
                                    {log.actor.avatarUrl ? <img src={log.actor.avatarUrl} alt="" /> : actorInitial(log.actor)}
                                  </span>
                                  <span className="sys-truncate sys-strong" style={{ maxWidth: 140 }} title={log.actor.fullName || log.actor.username}>
                                    {log.actor.fullName || log.actor.username}
                                  </span>
                                </span>
                              ) : (
                                <span className="sys-muted sys-italic">Hệ thống</span>
                              )}
                            </td>
                            <td className="sys-nowrap">
                              <Chip tone={actionCfg.tone}>{actionCfg.label}</Chip>
                            </td>
                            <td className="sys-truncate" style={{ maxWidth: 280 }}>
                              <span className="sys-strong">{log.resourceType}</span>{' '}
                              {log.resourceId && <code className="sys-code">{log.resourceId.slice(0, 8)}...</code>}
                            </td>
                            <td className="sys-nowrap sys-mono sys-muted">{log.ipAddress || '—'}</td>
                            <td className="num sys-nowrap">
                              <button
                                type="button"
                                className="calm-btn calm-btn--sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRowClick(log);
                                }}
                                aria-label={`Xem chi tiết bản ghi ${log.action}`}
                              >
                                <span>Xem</span>
                                <ChevronRight size={14} aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {!loading && (
                <div className="sys-card-foot">
                  <span>
                    Hiện {logs.length} bản ghi trong khoảng {fromDate} → {toDate} · 20 dòng/trang (con trỏ theo thời gian, mới nhất trước)
                  </span>
                  <span className="sys-spacer" />
                  {hasMore ? (
                    <button type="button" className="calm-btn" onClick={handleLoadMore} disabled={loadingMore}>
                      {loadingMore ? (
                        <>
                          <Loader2 size={14} className="sys-spin" aria-hidden="true" />
                          <span>Đang tải thêm...</span>
                        </>
                      ) : (
                        <span>Xem thêm các thao tác cũ hơn</span>
                      )}
                    </button>
                  ) : (
                    <span>Đã hiện hết trong khoảng đã chọn</span>
                  )}
                </div>
              )}
            </>
          </section>
        )}

        {/* SY-040…SY-049: Drawer chi tiết */}
        <AuditLogDetailDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} log={selectedLog} />
      </div>
    </div>
  );
}
