import React from 'react';
import Link from 'next/link';
import { Chip } from './Chip';
import './calm-primitives.css';

export type StateBlockKind = 'loading' | 'empty' | 'error' | 'forbidden' | 'syncing';

export interface StateBlockProps {
  kind: StateBlockKind;
  /** Tiêu đề; mặc định theo loại: Đang tải / Chưa có dữ liệu / Lỗi tải dữ liệu / Không có quyền / Đang đồng bộ. */
  title?: string;
  /** Câu mô tả phạm vi (Trống), nguyên văn lỗi máy chủ (Lỗi), hoặc dòng chip (Đang đồng bộ). */
  message?: React.ReactNode;
  /** Vai trò của người xem (Không có quyền) — nêu rõ vai trò bị từ chối. */
  role?: string | null;
  /** Các vai trò được xem (Không có quyền). */
  allowedRoles?: string[];
  /** Thời điểm (Lỗi: lúc xảy ra; Đang đồng bộ: lần cuối). */
  time?: string;
  /** Chu kỳ làm mới (Đang đồng bộ), ví dụ "60 s". */
  interval?: string;
  /** Nhãn nút hành động; mặc định: Thử lại (Lỗi), Về Bảng điều khiển (Không có quyền). */
  actionLabel?: string;
  onAction?: () => void;
  /** Khi hành động là điều hướng (mặc định "/" cho Không có quyền). */
  actionHref?: string;
  /** Số thanh khung xương (Đang tải). */
  lines?: number;
  className?: string;
}

const DEFAULT_TITLE: Record<StateBlockKind, string> = {
  loading: 'Đang tải',
  empty: 'Chưa có dữ liệu',
  error: 'Lỗi tải dữ liệu',
  forbidden: 'Không có quyền',
  syncing: 'Đang đồng bộ',
};

function joinRoles(roles: string[]): string {
  if (roles.length <= 1) return roles.join('');
  return `${roles.slice(0, -1).join(', ')} và ${roles[roles.length - 1]}`;
}

/**
 * Năm trạng thái không-dữ-liệu dùng chung cho mọi vùng dữ liệu (Calm Enterprise · StateBlock):
 * Đang tải (`role="status" aria-busy`), Trống, Lỗi (`role="alert"`), Không có quyền (nêu vai trò), Đang đồng bộ (`role="status"`).
 */
export function StateBlock({ kind, title, message, role, allowedRoles, time, interval, actionLabel, onAction, actionHref, lines = 3, className = '' }: StateBlockProps) {
  const heading = title ?? DEFAULT_TITLE[kind];
  const ariaRole = kind === 'error' ? 'alert' : kind === 'loading' || kind === 'syncing' ? 'status' : undefined;
  const widths = ['70%', '90%', '50%', '80%', '60%'];

  let body: React.ReactNode = message;
  if (kind === 'forbidden' && !message) {
    body = (
      <>
        {`Vai trò ${role ?? 'hiện tại'} không được xem mục này.`}
        {allowedRoles && allowedRoles.length > 0 ? ` Chỉ ${joinRoles(allowedRoles)}.` : ''}
      </>
    );
  }
  if (kind === 'error' && time) {
    body = (
      <>
        {message}
        {message ? ' ' : ''}
        <span className="calm-state-caption">({time})</span>
      </>
    );
  }

  const label = actionLabel ?? (kind === 'error' ? 'Thử lại' : kind === 'forbidden' ? 'Về Bảng điều khiển' : undefined);
  const href = actionHref ?? (kind === 'forbidden' && !onAction ? '/' : undefined);
  const showAction = !!label && (!!onAction || !!href);

  return (
    <div className={`calm-state calm-state--${kind}${className ? ` ${className}` : ''}`} role={ariaRole} aria-busy={kind === 'loading' ? true : undefined}>
      <div className="calm-state-title">{heading}</div>
      {kind === 'loading' && (
        <div className="calm-state-skeleton" aria-hidden="true">
          {Array.from({ length: lines }).map((_, i) => (
            <div key={i} className="calm-skeleton" style={{ width: widths[i % widths.length] }} />
          ))}
        </div>
      )}
      {kind === 'syncing' ? (
        <>
          <div><Chip tone="info">{message ?? 'Đang đồng bộ…'}</Chip></div>
          {(time || interval) && (
            <div className="calm-state-caption">
              {time ? `Lần cuối ${time}` : ''}
              {time && interval ? ' · ' : ''}
              {interval ? `tự làm mới mỗi ${interval}` : ''}
            </div>
          )}
        </>
      ) : (
        body != null && body !== '' && <div className="calm-state-body">{body}</div>
      )}
      {showAction && (
        <div>
          {onAction ? (
            <button type="button" className="calm-btn calm-btn--sm" onClick={onAction}>{label}</button>
          ) : (
            <Link href={href!} className="calm-btn calm-btn--sm">{label}</Link>
          )}
        </div>
      )}
    </div>
  );
}

export default StateBlock;
