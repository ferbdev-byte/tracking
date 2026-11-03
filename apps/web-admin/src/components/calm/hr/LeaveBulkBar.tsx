import React from 'react';
import { Check, X } from 'lucide-react';
import { Chip } from '../Chip';
import './calm-hr.css';

export interface LeaveBulkBarProps {
  count: number;
  processing: boolean;
  onClear: () => void;
  onApprove: () => void;
  onReject: () => void;
}

/** LR-048: thanh hàng loạt — badge số, "Đã chọn {n} đơn chờ duyệt", "Bỏ chọn", "Duyệt ({n})", "Từ chối ({n})"; sticky đáy vùng cuộn. */
export function LeaveBulkBar({ count, processing, onClear, onApprove, onReject }: LeaveBulkBarProps) {
  if (count <= 0) return null;
  return (
    <div className="hr-bulk" role="region" aria-label="Hành động hàng loạt">
      <Chip className="hr-bulk-count" aria-hidden="true">{count}</Chip>
      <span className="hr-bulk-text">
        Đã chọn <strong>{count}</strong> đơn chờ duyệt
      </span>
      <button type="button" className="calm-btn calm-btn--sm" onClick={onClear} disabled={processing}>Bỏ chọn</button>
      <button type="button" className="calm-btn hr-btn--ok" onClick={onApprove} disabled={processing}>
        <Check size={15} aria-hidden="true" />
        {processing ? 'Đang xử lý...' : `Duyệt (${count})`}
      </button>
      <button type="button" className="calm-btn hr-btn--danger" onClick={onReject} disabled={processing}>
        <X size={15} aria-hidden="true" />
        {processing ? 'Đang xử lý...' : `Từ chối (${count})`}
      </button>
    </div>
  );
}

export default LeaveBulkBar;
