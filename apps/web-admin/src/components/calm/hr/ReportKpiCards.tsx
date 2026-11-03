import React from 'react';
import './calm-hr.css';

export interface ReportOverview {
  totalWorkHours: number;
  lateCount: number;
  onTimeRate: number;
  totalOvertimeHours: number;
  approvedLeaveDays: number;
  unauthorizedLeaveDays: number;
  forgotEndShiftDays: number;
}

const hours = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** LR-090…093: bốn thẻ KPI (câu chữ giữ nguyên, kể cả "lần" trên thẻ / "ngày" trong bảng — LR-B11). */
export function ReportKpiCards({ overview }: { overview: ReportOverview }) {
  return (
    <div data-fp-motion="cards" className="hr-kpis">
      <div className="hr-card hr-kpi">
        <span className="hr-note">Tổng giờ làm việc</span>
        <span className="hr-mono hr-kpi-value">{hours(overview.totalWorkHours)} <span className="hr-kpi-unit">giờ</span></span>
        <span className="hr-note">Cần kiểm tra kết thúc ca: <strong style={{ color: 'var(--calm-warning-text)' }}>{overview.forgotEndShiftDays}</strong> lần</span>
      </div>
      <div className="hr-card hr-kpi">
        <span className="hr-note">Tỷ lệ đúng giờ</span>
        <span className="hr-mono hr-kpi-value">{overview.onTimeRate}%</span>
        <span className="hr-note">Số lượt đi trễ: <strong style={{ color: 'var(--calm-danger-text)' }}>{overview.lateCount}</strong> lượt</span>
      </div>
      <div className="hr-card hr-kpi">
        <span className="hr-note">Tổng giờ tăng ca (OT)</span>
        <span className="hr-mono hr-kpi-value">{hours(overview.totalOvertimeHours)} <span className="hr-kpi-unit">giờ</span></span>
        <span className="hr-note">Tăng ca ngoài khung giờ hành chính</span>
      </div>
      <div className="hr-card hr-kpi">
        <span className="hr-note">Nghỉ phép &amp; Vắng mặt</span>
        <span className="hr-mono hr-kpi-value">{overview.approvedLeaveDays} <span className="hr-kpi-unit">ngày phép</span></span>
        <span className="hr-note">Vắng chưa có phép ghi nhận: <strong style={{ color: 'var(--calm-danger-text)' }}>{overview.unauthorizedLeaveDays}</strong> ngày</span>
      </div>
    </div>
  );
}

export default ReportKpiCards;
