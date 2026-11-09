'use client';

import { LucianCodeCopyWidget, LucianInlineCopyPill } from './ui/LucianCodeCopyWidget';
import { Drawer } from './calm/Drawer';
import { Chip } from './calm/Chip';
import { actionPresentation, actorInitial, formatDateTimeVN, metadataToString, type AuditLogItem } from './calm/sys/auditLogic';
import './calm/sys/calm-sys.css';

export type { AuditLogItem } from './calm/sys/auditLogic';
export { ACTION_CONFIG, formatDateTimeVN } from './calm/sys/auditLogic';

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  log: AuditLogItem | null;
}

/**
 * Drawer "Chi tiết nhật ký thao tác" (SY-040…SY-049) trên primitive Calm `Drawer`:
 * role="dialog" aria-modal, Esc / nền / nút × / nút chân "Đóng" đều đóng, trả focus (bổ sung so với hôm nay; hành vi dữ liệu không đổi).
 */
export default function AuditLogDetailDrawer({ isOpen, onClose, log }: DrawerProps) {
  if (!isOpen || !log) return null;

  const actionInfo = actionPresentation(log.action);
  const metadataString = metadataToString(log.metadata);

  return (
    <Drawer
      open={isOpen}
      onClose={onClose}
      title="Chi tiết nhật ký thao tác"
      closeLabel="Đóng chi tiết nhật ký"
      width={560}
      footer={
        <>
          <span className="sys-spacer" />
          <button type="button" className="calm-btn" onClick={onClose}>Đóng</button>
        </>
      }
    >
      <div className="sys-stack sys-stack--lg">
        {/* Log ID (SY-041): pill sao chép → toast "Đã chép: Log ID: …" / "Không thể sao chép" */}
        <div className="sys-row">
          <LucianInlineCopyPill text={log.id} displayLabel={`Log ID: ${log.id}`} tooltip="Sao chép Log ID" />
        </div>

        {/* Hành động + mã sự kiện (SY-042) */}
        <div className="sys-note" style={{ gap: 12 }}>
          <div style={{ flex: '1 1 160px', minWidth: 0 }}>
            <div className="sys-lbl">Hành động thực hiện</div>
            <Chip tone={actionInfo.tone}>{actionInfo.label}</Chip>
          </div>
          <div style={{ flex: '1 1 160px', minWidth: 0 }}>
            <div className="sys-lbl">Mã sự kiện</div>
            <code className="sys-code">{log.action}</code>
          </div>
        </div>

        {/* Tóm tắt (SY-043): ẩn khi rỗng */}
        {log.summary && (
          <div className="sys-kv">
            <span className="sys-kv-k">Tóm tắt thao tác</span>
            <span className="sys-strong">{log.summary}</span>
          </div>
        )}

        {/* Thẻ thông tin (SY-044…SY-047) */}
        <div className="sys-kv-grid">
          <div className="sys-kv">
            <span className="sys-kv-k">Thời gian (Giờ VN)</span>
            <span className="sys-mono">{formatDateTimeVN(log.timestamp)}</span>
          </div>
          {log.ipAddress && (
            <div className="sys-kv">
              <span className="sys-kv-k">Địa chỉ IP</span>
              <span><LucianInlineCopyPill text={log.ipAddress} /></span>
            </div>
          )}
          <div className="sys-kv">
            <span className="sys-kv-k">Loại tài nguyên</span>
            <span>{log.resourceType}</span>
          </div>
          <div className="sys-kv">
            <span className="sys-kv-k">Mã đối tượng</span>
            <span className="sys-truncate" title={log.resourceId || 'N/A'}>
              {log.resourceId ? <LucianInlineCopyPill text={log.resourceId} /> : 'N/A'}
            </span>
          </div>
        </div>

        {/* Người thực hiện (SY-048): cột User.role */}
        <div className="sys-kv">
          <span className="sys-kv-k">Người thực hiện</span>
          {log.actor ? (
            <div className="sys-row" style={{ gap: 10 }}>
              <span className="sys-av sys-av--lg" aria-hidden="true">
                {log.actor.avatarUrl ? <img src={log.actor.avatarUrl} alt="" /> : actorInitial(log.actor)}
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="sys-strong">{log.actor.fullName || log.actor.username}</div>
                <div className="sys-caption">@{log.actor.username} • <span className="sys-mono" style={{ fontSize: 13 }}>{log.actor.role}</span></div>
              </div>
            </div>
          ) : (
            <span className="sys-muted sys-italic">Hệ thống hoặc người dùng đã bị xóa</span>
          )}
        </div>

        {/* Metadata (SY-049): chỉ khi có; "Sao chép mã" → "Đã chép!" */}
        {log.metadata && (
          <div className="sys-stack">
            <LucianCodeCopyWidget code={metadataString} language="json" title="Dữ liệu chi tiết (Metadata JSON)" />
            <div className="sys-caption">Khoá nhạy cảm (password/token/secret/cookie…) đã bị máy chủ loại; JSON dài bị cắt ở 2048 byte "...[truncated]".</div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
