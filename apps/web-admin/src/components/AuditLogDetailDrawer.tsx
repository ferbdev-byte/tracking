'use client';

import { useState } from 'react';
import { X, Copy, Check, Shield, User, Clock, Globe, Database, FileText } from 'lucide-react';

export interface AuditLogItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  timestamp: string;
  ipAddress?: string | null;
  metadata?: any;
  summary?: string;
  actor?: {
    id: string;
    username: string;
    fullName?: string | null;
    role: string;
    avatarUrl?: string | null;
  } | null;
}

export const ACTION_CONFIG: Record<string, { label: string; color: string; badgeClass: string }> = {
  USER_CREATE: {
    label: 'Tạo tài khoản',
    color: 'text-blue-500',
    badgeClass: 'bg-blue-500/10 text-blue-500 border-blue-500/20'
  },
  USER_DELETE: {
    label: 'Xóa tài khoản',
    color: 'text-red-500',
    badgeClass: 'bg-red-500/10 text-red-500 border-red-500/20'
  },
  USER_LOCK: {
    label: 'Khóa tài khoản',
    color: 'text-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-500 border-amber-500/20'
  },
  USER_UNLOCK: {
    label: 'Mở khóa tài khoản',
    color: 'text-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
  },
  USER_ROLE_CHANGE: {
    label: 'Đổi vai trò',
    color: 'text-purple-500',
    badgeClass: 'bg-purple-500/10 text-purple-500 border-purple-500/20'
  },
  USER_PASSWORD_RESET: {
    label: 'Đặt lại mật khẩu',
    color: 'text-orange-500',
    badgeClass: 'bg-orange-500/10 text-orange-500 border-orange-500/20'
  },
  LEAVE_APPROVE: {
    label: 'Duyệt đơn nghỉ phép',
    color: 'text-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
  },
  LEAVE_REJECT: {
    label: 'Từ chối đơn nghỉ phép',
    color: 'text-rose-500',
    badgeClass: 'bg-rose-500/10 text-rose-500 border-rose-500/20'
  },
  LEAVE_BULK_APPROVED: {
    label: 'Duyệt hàng loạt đơn',
    color: 'text-emerald-500',
    badgeClass: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
  },
  LEAVE_BULK_REJECTED: {
    label: 'Từ chối hàng loạt đơn',
    color: 'text-rose-500',
    badgeClass: 'bg-rose-500/10 text-rose-500 border-rose-500/20'
  },
  GEOFENCE_CREATE: {
    label: 'Tạo vùng chấm công',
    color: 'text-cyan-500',
    badgeClass: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20'
  },
  GEOFENCE_UPDATE: {
    label: 'Cập nhật vùng chấm công',
    color: 'text-cyan-500',
    badgeClass: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20'
  },
  GEOFENCE_DELETE: {
    label: 'Xóa vùng chấm công',
    color: 'text-red-500',
    badgeClass: 'bg-red-500/10 text-red-500 border-red-500/20'
  }
};

export function formatDateTimeVN(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(d);
  } catch {
    return isoString;
  }
}

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  log: AuditLogItem | null;
}

export default function AuditLogDetailDrawer({ isOpen, onClose, log }: DrawerProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !log) return null;

  const actionInfo = ACTION_CONFIG[log.action] || {
    label: log.action,
    color: 'text-[var(--fp-text-muted)]',
    badgeClass: 'bg-[var(--fp-border)]/50 text-[var(--fp-text-muted)] border-[var(--fp-border)]'
  };

  const metadataString =
    typeof log.metadata === 'object' && log.metadata !== null
      ? JSON.stringify(log.metadata, null, 2)
      : String(log.metadata || '');

  const handleCopy = () => {
    navigator.clipboard.writeText(metadataString || log.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md md:max-w-lg bg-[var(--fp-bg-panel)] border-l border-[var(--fp-border)] shadow-2xl flex flex-col">
          {/* Header */}
          <div className="p-5 border-b border-[var(--fp-border)] flex items-center justify-between bg-[var(--fp-bg-base)]/50">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)]">
                <FileText size={20} />
              </div>
              <div>
                <h3 className="font-semibold text-[var(--fp-text-primary)] text-base">
                  Chi tiết nhật ký thao tác
                </h3>
                <p className="text-xs text-[var(--fp-text-muted)] font-mono">
                  ID: {log.id}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Action Banner */}
            <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] flex items-center justify-between">
              <div>
                <span className="text-xs text-[var(--fp-text-muted)] block mb-1">
                  Hành động thực hiện
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${actionInfo.badgeClass}`}
                >
                  {actionInfo.label}
                </span>
              </div>
              <div className="text-right">
                <span className="text-xs text-[var(--fp-text-muted)] block mb-1">
                  Mã sự kiện
                </span>
                <code className="text-xs font-mono font-medium text-[var(--fp-text-primary)]">
                  {log.action}
                </code>
              </div>
            </div>

            {/* Summary Banner (Hiển thị tóm tắt thân thiện) */}
            {log.summary && (
              <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                <span className="text-xs text-[var(--fp-text-muted)] block mb-1 font-semibold uppercase tracking-wider">
                  Tóm tắt thao tác
                </span>
                <div className="text-sm font-medium text-[var(--fp-text-primary)]">
                  {log.summary}
                </div>
              </div>
            )}

            {/* General Information Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                <div className="flex items-center gap-2 text-[var(--fp-text-muted)] text-xs mb-1">
                  <Clock size={14} />
                  <span>Thời gian (Giờ VN)</span>
                </div>
                <div className="text-sm font-medium text-[var(--fp-text-primary)] font-mono">
                  {formatDateTimeVN(log.timestamp)}
                </div>
              </div>

              {/* IP Address - Chỉ hiển thị khi có dữ liệu (IT) */}
              {log.ipAddress && (
                <div className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                  <div className="flex items-center gap-2 text-[var(--fp-text-muted)] text-xs mb-1">
                    <Globe size={14} />
                    <span>Địa chỉ IP</span>
                  </div>
                  <div className="text-sm font-medium text-[var(--fp-text-primary)] font-mono">
                    {log.ipAddress}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                <div className="flex items-center gap-2 text-[var(--fp-text-muted)] text-xs mb-1">
                  <Database size={14} />
                  <span>Loại tài nguyên</span>
                </div>
                <div className="text-sm font-medium text-[var(--fp-text-primary)]">
                  {log.resourceType}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                <div className="flex items-center gap-2 text-[var(--fp-text-muted)] text-xs mb-1">
                  <Shield size={14} />
                  <span>Mã đối tượng</span>
                </div>
                <div className="text-xs font-mono text-[var(--fp-text-primary)] truncate" title={log.resourceId || 'N/A'}>
                  {log.resourceId || 'N/A'}
                </div>
              </div>
            </div>

            {/* Actor Details */}
            <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--fp-text-muted)] uppercase tracking-wider mb-3">
                <User size={14} />
                <span>Người thực hiện</span>
              </div>
              {log.actor ? (
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] flex items-center justify-center font-bold text-sm border border-[var(--fp-accent)]/20 overflow-hidden">
                    {log.actor.avatarUrl ? (
                      <img src={log.actor.avatarUrl} alt="avatar" className="w-full h-full object-cover" />
                    ) : (
                      (log.actor.fullName || log.actor.username || 'U')[0].toUpperCase()
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--fp-text-primary)]">
                      {log.actor.fullName || log.actor.username}
                    </div>
                    <div className="text-xs text-[var(--fp-text-muted)] flex items-center gap-2">
                      <span>@{log.actor.username}</span>
                      <span>•</span>
                      <span className="font-mono">{log.actor.role}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-[var(--fp-text-muted)]">
                  Hệ thống hoặc người dùng đã bị xóa
                </div>
              )}
            </div>

            {/* Metadata Section - Chỉ hiển thị khi có dữ liệu thô (IT) */}
            {log.metadata && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
                    Dữ liệu chi tiết (Metadata JSON)
                  </span>
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] border border-[var(--fp-border)] transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check size={12} className="text-emerald-500" />
                        <span className="text-emerald-500">Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Sao chép JSON</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="relative">
                  <pre className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-xs font-mono text-[var(--fp-text-primary)] overflow-x-auto max-h-72 leading-relaxed">
                    {metadataString}
                  </pre>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-[var(--fp-border)] bg-[var(--fp-bg-base)]/50 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-[var(--fp-bg-panel)] hover:bg-[var(--fp-bg-hover)] border border-[var(--fp-border)] text-[var(--fp-text-primary)] transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
