import React from 'react';
import './calm-hr.css';

const Bar = ({ width, height = 12 }: { width: string; height?: number }) => (
  <span className="calm-skeleton" style={{ width, height, display: 'block' }} />
);

/** LR-088: khung xương tab Tổng quan — 4 KPI + biểu đồ + bảng (`aria-busy`); `.animate-pulse` để motion bỏ qua. */
export function ReportSummarySkeleton() {
  return (
    <div className="hr-stack animate-pulse" role="status" aria-busy="true" aria-label="Đang tải số liệu">
      <div className="hr-kpis">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="hr-card hr-kpi"><Bar width="50%" /><Bar width="70%" height={24} /><Bar width="60%" /></div>
        ))}
      </div>
      <div className="hr-card hr-card--pad"><Bar width="40%" /><Bar width="100%" height={120} /></div>
      <div className="hr-card hr-card--pad"><Bar width="30%" /><Bar width="90%" /><Bar width="85%" /><Bar width="80%" /><Bar width="88%" /></div>
    </div>
  );
}

/** LR-120: khung xương tab Báo cáo công việc — lưới 6 thẻ (`aria-busy`). */
export function DailyReportsSkeleton() {
  return (
    <div className="hr-cards animate-pulse" role="status" aria-busy="true" aria-label="Đang tải báo cáo">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="hr-card hr-sk-card"><Bar width="50%" /><Bar width="30%" /><Bar width="95%" /><Bar width="90%" /><Bar width="60%" /></div>
      ))}
    </div>
  );
}
