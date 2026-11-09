import React from 'react';
import './calm-hr.css';
import '../accent';
import { Timer, BadgeCheck, Moon, CalendarOff } from 'lucide-react';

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
      <div className="hr-card hr-kpi calm-acc calm-acc-tile" data-accent="blue">
        <span className="calm-acc-icon" aria-hidden="true"><Timer size={18} /></span>
        <span className="hr-note">Tổng giờ làm việc</span>
        <span className="hr-mono hr-kpi-value calm-acc-value">{hours(overview.totalWorkHours)} <span className="hr-kpi-unit">giờ</span></span>
        <span className="hr-note">Cần kiểm tra kết thúc ca: <strong style={{ color: 'var(--calm-warning-text)' }}>{overview.forgotEndShiftDays}</strong> lần</span>
      </div>
      <div className="hr-card hr-kpi calm-acc calm-acc-tile" data-accent="green">
        <span className="calm-acc-icon" aria-hidden="true"><BadgeCheck size={18} /></span>
        <span className="hr-note">Tỷ lệ đúng giờ</span>
        <span className="hr-mono hr-kpi-value calm-acc-value">{overview.onTimeRate}%</span>
        <span className="hr-note">Số lượt đi trễ: <strong style={{ color: 'var(--calm-danger-text)' }}>{overview.lateCount}</strong> lượt</span>
      </div>
      <div className="hr-card hr-kpi calm-acc calm-acc-tile" data-accent="amber">
        <span className="calm-acc-icon" aria-hidden="true"><Moon size={18} /></span>
        <span className="hr-note">Tổng giờ tăng ca (OT)</span>
        <span className="hr-mono hr-kpi-value calm-acc-value">{hours(overview.totalOvertimeHours)} <span className="hr-kpi-unit">giờ</span></span>
        <span className="hr-note">Tăng ca ngoài khung giờ hành chính</span>
      </div>
      <div className="hr-card hr-kpi calm-acc calm-acc-tile" data-accent="violet">
        <span className="calm-acc-icon" aria-hidden="true"><CalendarOff size={18} /></span>
        <span className="hr-note">Nghỉ phép &amp; Vắng mặt</span>
        <span className="hr-mono hr-kpi-value calm-acc-value">{overview.approvedLeaveDays} <span className="hr-kpi-unit">ngày phép</span></span>
        <span className="hr-note">Vắng chưa có phép ghi nhận: <strong style={{ color: 'var(--calm-danger-text)' }}>{overview.unauthorizedLeaveDays}</strong> ngày</span>
      </div>
    </div>
  );
}

export default ReportKpiCards;
