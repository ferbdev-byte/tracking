'use client';

import React from 'react';
import { RefreshCw, X } from '@/icons';
import type { ChangelogItem } from '@/content/changelog';
import { noticeAction, noticeGroup, type NoticeGroup } from '@/lib/notificationFeed';
import './calm-dialogs.css';

export type NotificationSeverity = 'high' | 'medium' | 'info';

export type AppNotificationType =
  | 'LEAVE_REQUEST'
  | 'DAILY_REPORT'
  | 'LOST_HEARTBEAT'
  | 'GEOFENCE_VIOLATION'
  | 'FORGOT_END_SHIFT'
  | 'OVERTIME'
  | 'PAYROLL'
  | 'SYSTEM_MESSAGE';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  description: string;
  timestamp: string; // ISO String
  severity: NotificationSeverity;
  employeeId?: string;
  employeeName?: string;
  actionUrl: string;
}

type ChipTone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';

/** Nhãn chip loại thông báo (SH-134…141); loại lạ rơi về kiểu "Báo cáo" (SH-H13). */
export const NOTIF_CONFIG: Record<AppNotificationType, { badgeLabel: string; tone: ChipTone }> = {
  PAYROLL: { badgeLabel: 'Công & Lương', tone: 'info' },
  SYSTEM_MESSAGE: { badgeLabel: 'Hệ thống', tone: 'mute' },
  LEAVE_REQUEST: { badgeLabel: 'Đơn phép', tone: 'warn' },
  DAILY_REPORT: { badgeLabel: 'Báo cáo', tone: 'mute' },
  LOST_HEARTBEAT: { badgeLabel: 'Mất tín hiệu', tone: 'danger' },
  GEOFENCE_VIOLATION: { badgeLabel: 'Ngoài vùng', tone: 'danger' },
  FORGOT_END_SHIFT: { badgeLabel: 'Chưa chốt ca', tone: 'warn' },
  OVERTIME: { badgeLabel: 'Tăng ca', tone: 'mute' },
};

export const CHANGELOG_TYPE_LABEL: Record<ChangelogItem['type'], string> = {
  feature: 'Tính năng mới',
  fix: 'Sửa lỗi',
  improvement: 'Cải tiến',
  security: 'Bảo mật',
};

export const NOTICE_GROUP_TILES: ReadonlyArray<readonly [Exclude<NoticeGroup, 'all'>, string]> = [
  ['action', 'Cần xử lý'],
  ['payroll', 'Công & Lương'],
  ['activity', 'Hoạt động'],
  ['system', 'Hệ thống'],
];

/** Thời gian tương đối theo giờ Việt Nam (SH-151). */
export function formatRelativeTimeVN(dateInput?: string | number | Date | null, now: number = Date.now()): string {
  if (!dateInput) return 'Vừa xong';
  const timeMs = new Date(dateInput).getTime();
  if (isNaN(timeMs)) return 'Vừa xong';

  const diffSec = Math.max(0, Math.floor((now - timeMs) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;

  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timeMs));
}

/** Giờ tuyệt đối `dd/MM HH:mm` (GMT+7) cạnh giờ tương đối của hàng (SH-151). */
export function formatAbsoluteTimeVN(dateInput: string): string {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}/${get('month')} ${get('hour')}:${get('minute')}`;
}

export interface NotificationPanelProps {
  activeTab: 'notifications' | 'changelog';
  onTabChange: (tab: 'notifications' | 'changelog') => void;
  /** Số chưa đọc đã hydrate (0 trước khi hydrate). */
  unreadCount: number;
  isLoading: boolean;
  onRefresh: () => void;
  onClose: () => void;
  /** Toàn bộ feed đang có (đếm ô nhóm, bộ đếm tổng). */
  feed: AppNotification[];
  /** Feed sau lọc nhóm + Chỉ chưa đọc. */
  visible: AppNotification[];
  readIds: ReadonlySet<string>;
  group: NoticeGroup;
  onGroupChange: (group: NoticeGroup) => void;
  unreadOnly: boolean;
  onUnreadOnlyChange: (value: boolean) => void;
  lastUpdated: string;
  loadError: string;
  readSyncReady: boolean;
  readSaving: boolean;
  onItemClick: (item: AppNotification) => void;
  onMarkVisibleRead: () => void;
  changelog: ChangelogItem[];
  /** Giờ hiện tại (để test ổn định); mặc định Date.now(). */
  now?: number;
}

/**
 * Nội dung ngăn Trung tâm thông báo (Calm Enterprise · ngăn phải 540 px / sheet toàn màn mobile) — thuần, test được.
 * Container `NotificationCenter` giữ toàn bộ nguồn dữ liệu, poll, socket, đọc-state máy chủ.
 */
export function NotificationPanel({
  activeTab,
  onTabChange,
  unreadCount,
  isLoading,
  onRefresh,
  onClose,
  feed,
  visible,
  readIds,
  group,
  onGroupChange,
  unreadOnly,
  onUnreadOnlyChange,
  lastUpdated,
  loadError,
  readSyncReady,
  readSaving,
  onItemClick,
  onMarkVisibleRead,
  changelog,
  now,
}: NotificationPanelProps) {
  const latestVersion = changelog[0]?.version ?? '';
  const hasUnreadVisible = visible.some((item) => !readIds.has(item.id));
  const statusText = lastUpdated
    ? `Đã đọc không đồng nghĩa đã xử lý. Kiểm tra lúc ${new Date(lastUpdated).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.`
    : 'Đã đọc không đồng nghĩa đã xử lý. Đang kiểm tra nguồn dữ liệu…';

  return (
    <div className="calm-noti">
      <div className="calm-noti-head">
        <h2 className="calm-noti-title">Trung tâm thông báo</h2>
        {unreadCount > 0 && <span className="calm-dlg-chip calm-dlg-chip--warn">{unreadCount} chưa đọc</span>}
        <button
          type="button"
          className="calm-dlg-btn calm-dlg-btn--sm"
          onClick={onRefresh}
          disabled={isLoading}
          title="Làm mới dữ liệu"
          aria-label="Làm mới dữ liệu"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
        <button type="button" className="calm-dlg-x" onClick={onClose} aria-label="Đóng trung tâm thông báo">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="calm-noti-body">
        <div className="calm-noti-tabs" role="tablist" aria-label="Loại thông báo">
          <button type="button" role="tab" aria-selected={activeTab === 'notifications'} className="calm-noti-tab" onClick={() => onTabChange('notifications')}>
            <span>Thông báo</span>
            {unreadCount > 0 && <span className="calm-noti-dot" aria-hidden="true" />}
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'changelog'} className="calm-noti-tab" onClick={() => onTabChange('changelog')}>
            <span>Hệ thống · Cập nhật</span>
            <span className="calm-dlg-chip calm-dlg-chip--mute calm-dlg-mono">v{latestVersion}</span>
          </button>
        </div>

        {activeTab === 'notifications' && (
          <>
            <div className="calm-noti-tiles">
              {NOTICE_GROUP_TILES.map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  className="calm-noti-tile"
                  aria-pressed={group === id}
                  onClick={() => onGroupChange(group === id ? 'all' : id)}
                >
                  <span className="calm-noti-tile-name">{label}</span>
                  <span className="calm-noti-tile-count">{feed.filter((item) => noticeGroup(item.type) === id).length}</span>
                </button>
              ))}
            </div>

            <div className="calm-noti-filters">
              <button type="button" className="calm-dlg-btn calm-dlg-btn--sm" onClick={() => onGroupChange('all')}>
                {group === 'all' ? 'Tất cả nhóm' : 'Xem tất cả nhóm'}
              </button>
              <label className="calm-noti-check">
                <input type="checkbox" checked={unreadOnly} onChange={(e) => onUnreadOnlyChange(e.target.checked)} />
                Chỉ chưa đọc
              </label>
            </div>

            <p role="status" className="calm-dlg-caption" style={{ margin: 0 }}>{statusText}</p>

            {loadError && <p role="alert" className="calm-dlg-alert calm-dlg-alert--warn" style={{ margin: 0 }}>{loadError}</p>}

            {isLoading && feed.length === 0 ? (
              <div className="calm-dlg-card" role="status" aria-busy="true">
                <div className="calm-dlg-muted">Đang kiểm tra thông báo mới...</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }} aria-hidden="true">
                  <div className="calm-dlg-skeleton" style={{ width: '80%' }} />
                  <div className="calm-dlg-skeleton" style={{ width: '60%' }} />
                  <div className="calm-dlg-skeleton" style={{ width: '70%' }} />
                </div>
              </div>
            ) : visible.length === 0 ? (
              <div className="calm-dlg-card calm-dlg-empty">
                <div style={{ fontWeight: 600, color: 'var(--calm-ink)' }}>Không có thông báo trong phạm vi đang xem</div>
                <div className="calm-dlg-caption" style={{ marginTop: 4 }}>
                  Thử xem tất cả nhóm, tắt Chỉ chưa đọc hoặc Làm mới để kiểm tra lại nguồn dữ liệu.
                </div>
              </div>
            ) : (
              <ul className="calm-noti-list">
                {visible.map((item) => {
                  const cfg = NOTIF_CONFIG[item.type] || NOTIF_CONFIG.DAILY_REPORT;
                  const isRead = readIds.has(item.id);
                  const action = noticeAction(item.type);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`calm-noti-row ${isRead ? 'is-read' : 'is-unread'}`}
                        onClick={() => onItemClick(item)}
                        aria-label={`${action}: ${item.title}`}
                      >
                        <span className="calm-noti-row-dot" aria-hidden="true" />
                        <span className="calm-noti-row-main">
                          <span className="calm-noti-row-meta">
                            <span className={`calm-dlg-chip calm-dlg-chip--${cfg.tone}`}>{cfg.badgeLabel}</span>
                            <time className="calm-noti-row-time" dateTime={item.timestamp} title={new Date(item.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}>
                              {formatRelativeTimeVN(item.timestamp, now)} · {formatAbsoluteTimeVN(item.timestamp)}
                            </time>
                          </span>
                          <span className="calm-noti-row-title" style={{ display: 'block' }}>{item.title}</span>
                          <span className="calm-noti-row-desc">{item.description}</span>
                          <span className="calm-noti-row-action-inline">{action} →</span>
                        </span>
                        <span className="calm-noti-row-action">{action}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {activeTab === 'changelog' && (
          <ul className="calm-noti-log">
            {changelog.map((item, idx) => (
              <li key={item.version + item.title} className="calm-dlg-card calm-noti-log-item">
                <div className="calm-noti-log-meta">
                  <span className="calm-dlg-chip calm-dlg-chip--info calm-dlg-mono">v{item.version}</span>
                  {idx === 0 && <span className="calm-dlg-chip calm-dlg-chip--ok">Mới nhất</span>}
                  <span className="calm-dlg-chip calm-dlg-chip--mute">{CHANGELOG_TYPE_LABEL[item.type] || CHANGELOG_TYPE_LABEL.feature}</span>
                  <span className="calm-dlg-caption calm-dlg-mono">{item.releaseDate}</span>
                </div>
                <div className="calm-dlg-strong">{item.title}</div>
                <div className="calm-dlg-muted">{item.description}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="calm-noti-foot">
        {activeTab === 'notifications' ? (
          <>
            <button
              type="button"
              className="calm-dlg-btn calm-dlg-btn--sm"
              onClick={onMarkVisibleRead}
              disabled={!readSyncReady || readSaving || !hasUnreadVisible}
            >
              {readSaving ? 'Đang lưu…' : 'Đã đọc các mục đang xem'}
            </button>
            <span className="calm-dlg-caption">{visible.length}/{feed.length} mục đã tải</span>
          </>
        ) : (
          <span className="calm-dlg-caption calm-noti-foot-center">Lịch sử cập nhật hệ thống Bảo Long Scrap Hub</span>
        )}
      </div>
    </div>
  );
}

export default NotificationPanel;
