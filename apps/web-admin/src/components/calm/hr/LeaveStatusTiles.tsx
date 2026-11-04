import React from 'react';
import { Clock3, CheckCircle2, Layers } from 'lucide-react';
import './calm-hr.css';
import '../accent';

export interface LeaveStatusTilesProps {
  pending: number;
  approved: number;
  total: number;
  loading: boolean;
  /** Trạng thái lọc hiện tại ('PENDING' | 'APPROVED' | 'ALL' | …). */
  filterStatus: string;
  onPick: (status: 'PENDING' | 'APPROVED' | 'ALL') => void;
}

/** LR-006…008: ba thẻ "Chờ xử lý / Đã duyệt / Tất cả đơn" đếm trên toàn danh sách (`…` khi tải), bấm → lọc trạng thái. */
export function LeaveStatusTiles({ pending, approved, total, loading, filterStatus, onPick }: LeaveStatusTilesProps) {
  const tiles = [
    ['Chờ xử lý', pending, 'PENDING', 'amber', Clock3],
    ['Đã duyệt', approved, 'APPROVED', 'green', CheckCircle2],
    ['Tất cả đơn', total, 'ALL', 'blue', Layers],
  ] as const;
  return (
    <div className="hr-tiles" role="group" aria-label="Lọc nhanh theo trạng thái">
      {tiles.map(([label, count, status, accent, Icon]) => (
        <button type="button" key={status} className="hr-tile calm-acc calm-acc-tile" data-accent={accent} aria-pressed={filterStatus === status} onClick={() => onPick(status)}>
          <span className="calm-acc-icon" aria-hidden="true"><Icon size={18} /></span>
          <span className="hr-tile-label">{label}</span>
          <span className="hr-mono hr-tile-value calm-acc-value">{loading ? '…' : count}</span>
        </button>
      ))}
    </div>
  );
}

export default LeaveStatusTiles;
