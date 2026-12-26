'use client';

import React from 'react';
import { Check, X } from '@/icons';
import { Drawer } from '../Drawer';
import { Chip } from '../Chip';
import { initialOf, isoDay, leaveStatusLabel, leaveStatusTone, leaveTypeLabel, type LeaveRequest } from './hrShared';
import './calm-hr.css';

export interface LeaveDetailDrawerProps {
  leave: LeaveRequest | null;
  onClose: () => void;
  busy: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

/**
 * Drawer "Chi tiết đơn" (TARGET-IA nguyên tắc 3; artboard Leaves › panel): mở từ ô Nhân viên, hiện đủ lý do,
 * Duyệt / Từ chối dùng lại đúng handler và modal của bảng (LR-038 "mở từ cột Thao tác và từ drawer").
 * Chỉ đọc dữ liệu đã tải, không gọi API mới.
 */
export function LeaveDetailDrawer({ leave, onClose, busy, onApprove, onReject }: LeaveDetailDrawerProps) {
  if (!leave) return null;
  const name = leave.user?.fullName || 'Không xác định';
  const isPending = leave.status === 'PENDING';
  const isRecorded = leave.status === 'APPROVED'; // B247: new requests are recorded at once; the manager may still reject
  return (
    <Drawer open onClose={onClose} title="Chi tiết đơn" closeLabel="Đóng chi tiết đơn" width={440}
      footer={isPending || isRecorded ? (
        <>
          {isPending && (
            <button type="button" className="calm-btn calm-btn--primary" onClick={() => onApprove(leave.id)} disabled={busy}>
              <Check size={16} aria-hidden="true" />Duyệt
            </button>
          )}
          <button type="button" className="calm-btn hr-btn--danger" onClick={() => onReject(leave.id)} disabled={busy}>
            <X size={16} aria-hidden="true" />Từ chối…
          </button>
        </>
      ) : undefined}
    >
      <div className="hr-stack">
        <div className="hr-row">
          <span className="hr-avatar" aria-hidden="true">{initialOf(leave.user?.fullName)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{name}</div>
            <div className="hr-note">{leave.user?.employeeCode?.toUpperCase()}</div>
          </div>
          <Chip tone={leaveStatusTone(leave.status)}>{leaveStatusLabel(leave.status)}</Chip>
        </div>
        <div className="hr-kv">
          <div><span className="hr-lbl">Loại nghỉ</span><span>{leaveTypeLabel(leave.type)}</span></div>
          <div><span className="hr-lbl">Trạng thái</span><span>{leaveStatusLabel(leave.status)}</span></div>
          <div><span className="hr-lbl">Từ ngày</span><span>{isoDay(leave.startDate)}</span></div>
          <div><span className="hr-lbl">Đến ngày</span><span>{isoDay(leave.endDate)}</span></div>
        </div>
        <div>
          <span className="hr-lbl">Lý do</span>
          <div className="hr-pre">{leave.reason}</div>
        </div>
        {leave.status === 'REJECTED' && leave.rejectReason && (
          <div className="hr-banner" style={{ color: 'var(--calm-danger-text)' }}><span className="hr-banner-text"><strong>Từ chối:</strong> {leave.rejectReason}</span></div>
        )}
        {!isPending && !isRecorded && (
          <div className="hr-banner"><span className="hr-banner-text">Đơn đã ở trạng thái cuối — không thu hồi, sửa hay mở lại. &quot;Đã hủy&quot; do nhân viên tự hủy trên di động khi còn chờ duyệt.</span></div>
        )}
      </div>
    </Drawer>
  );
}

export default LeaveDetailDrawer;
