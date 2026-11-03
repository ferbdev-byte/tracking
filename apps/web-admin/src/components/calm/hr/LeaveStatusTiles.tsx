import React from 'react';
import './calm-hr.css';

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
  const tiles: Array<[string, number, 'PENDING' | 'APPROVED' | 'ALL']> = [
    ['Chờ xử lý', pending, 'PENDING'],
    ['Đã duyệt', approved, 'APPROVED'],
    ['Tất cả đơn', total, 'ALL'],
  ];
  return (
    <div className="hr-tiles" role="group" aria-label="Lọc nhanh theo trạng thái">
      {tiles.map(([label, count, status]) => (
        <button type="button" key={status} className="hr-tile" aria-pressed={filterStatus === status} onClick={() => onPick(status)}>
          <span className="hr-tile-label">{label}</span>
          <span className="hr-mono hr-tile-value">{loading ? '…' : count}</span>
        </button>
      ))}
    </div>
  );
}

export default LeaveStatusTiles;
