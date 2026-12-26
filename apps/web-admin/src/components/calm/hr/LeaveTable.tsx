import React from 'react';
import { Check, X } from '@/icons';
import { Chip } from '../Chip';
import { isoDay, leaveStatusLabel, leaveStatusTone, leaveTypeLabel, type LeaveRequest } from './hrShared';
import './calm-hr.css';

const COLUMNS = ['Nhân viên', 'Loại nghỉ', 'Thời gian', 'Lý do', 'Trạng thái', 'Thao tác'];

function Head({ check }: { check: React.ReactNode }) {
  return (
    <thead>
      <tr>
        <th scope="col" className="hr-table-check">{check}</th>
        {COLUMNS.map((col) => (
          <th scope="col" key={col}>{col}</th>
        ))}
      </tr>
    </thead>
  );
}

/** LR-024: khung xương 5 dòng × 6 cột; `.animate-pulse` để `useSurfaceMotion` bỏ qua. */
export function LeaveTableSkeleton() {
  const widths = ['60%', '70%', '80%', '90%', '50%', '40%'];
  return (
    <div className="hr-card hr-table-wrap animate-pulse" aria-label="Đang tải danh sách đơn" aria-busy="true" role="status">
      <table className="hr-table hr-table--leaves">
        <Head check={<span className="calm-skeleton" style={{ width: 16, display: 'block', margin: '0 auto' }} />} />
        <tbody>
          {[1, 2, 3, 4, 5].map((i) => (
            <tr key={i} className="hr-sk-row">
              <td className="hr-table-check"><span className="calm-skeleton" style={{ width: 16, display: 'block', margin: '0 auto' }} /></td>
              {widths.map((w, j) => (
                <td key={j}><span className="calm-skeleton" style={{ width: w, display: 'block' }} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export interface LeaveTableProps {
  leaves: LeaveRequest[];
  selectedIds: Set<string>;
  allPendingSelected: boolean;
  somePendingSelected: boolean;
  hasPending: boolean;
  bulkProcessing: boolean;
  processingId: string | null;
  onToggleSelectAll: () => void;
  onToggleSelectRow: (id: string) => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onOpen: (id: string) => void;
}

/**
 * LR-027…037: bảng đơn (checkbox · Nhân viên · Loại nghỉ · Thời gian · Lý do · Trạng thái · Thao tác),
 * không sắp xếp/lọc cột/phân trang; bảng rộng trong hộp `overflow-x:auto` (LR-H17).
 */
export function LeaveTable({ leaves, selectedIds, allPendingSelected, somePendingSelected, hasPending, bulkProcessing, processingId, onToggleSelectAll, onToggleSelectRow, onApprove, onReject, onOpen }: LeaveTableProps) {
  const busy = processingId !== null || bulkProcessing;
  return (
    <div className="hr-card hr-table-wrap">
      <table className="hr-table hr-table--leaves">
        <Head
          check={
            <input
              type="checkbox"
              checked={allPendingSelected}
              ref={(el) => {
                if (el) el.indeterminate = somePendingSelected;
              }}
              onChange={onToggleSelectAll}
              disabled={!hasPending || bulkProcessing}
              title="Chọn tất cả đơn chờ duyệt đang hiển thị"
              aria-label="Chọn tất cả đơn chờ duyệt đang hiển thị"
            />
          }
        />
        <tbody>
          {leaves.map((leave) => {
            const name = leave.user?.fullName || 'Không xác định';
            const isPending = leave.status === 'PENDING';
            return (
              <tr key={leave.id} className="leave-table-row">
                <td className="hr-table-check">
                  {isPending ? (
                    <input
                      type="checkbox"
                      checked={selectedIds.has(leave.id)}
                      onChange={() => onToggleSelectRow(leave.id)}
                      disabled={bulkProcessing || processingId === leave.id}
                      title={`Chọn đơn của ${leave.user?.fullName || 'nhân viên'}`}
                      aria-label={`Chọn đơn của ${leave.user?.fullName || 'nhân viên'}`}
                    />
                  ) : (
                    <span className="hr-note" aria-hidden="true">—</span>
                  )}
                </td>
                <td>
                  <button type="button" className="hr-rowbtn" onClick={() => onOpen(leave.id)} aria-label={`Mở chi tiết đơn của ${name}`}>
                    <span className="hr-rowbtn-title">{name}</span>
                    <span className="hr-note">{leave.user?.employeeCode?.toUpperCase()}</span>
                  </button>
                </td>
                <td className="hr-nowrap">{leaveTypeLabel(leave.type)}</td>
                <td className="hr-nowrap">
                  <span style={{ display: 'block' }}>Từ: {isoDay(leave.startDate)}</span>
                  <span style={{ display: 'block' }}>Đến: {isoDay(leave.endDate)}</span>
                </td>
                <td>
                  <span className="hr-ell" title={leave.reason}>{leave.reason}</span>
                  {leave.status === 'REJECTED' && leave.rejectReason && (
                    <span className="hr-ell hr-reject-line" title={leave.rejectReason}>Từ chối: {leave.rejectReason}</span>
                  )}
                </td>
                <td>
                  <Chip tone={leaveStatusTone(leave.status)}>{leaveStatusLabel(leave.status)}</Chip>
                </td>
                <td className="hr-nowrap">
                  {(isPending || leave.status === 'APPROVED') && (
                    processingId === leave.id ? (
                      <span className="hr-processing">Đang xử lý...</span>
                    ) : (
                      <span style={{ display: 'inline-flex', gap: 6 }}>
                        {isPending && (
                          <button type="button" className="hr-ibtn hr-ibtn--ok" onClick={() => onApprove(leave.id)} disabled={busy} title="Duyệt" aria-label={`Duyệt đơn của ${name}`}>
                            <Check size={16} aria-hidden="true" /> Duyệt
                          </button>
                        )}
                        <button type="button" className="hr-ibtn hr-ibtn--danger" onClick={() => onReject(leave.id)} disabled={busy} title="Từ chối" aria-label={`Từ chối đơn của ${name}`}>
                          <X size={16} aria-hidden="true" /> Từ chối
                        </button>
                      </span>
                    )
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default LeaveTable;
