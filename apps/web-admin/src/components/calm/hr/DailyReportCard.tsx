'use client';

import React, { useState } from 'react';
import { Chip } from '../Chip';
import { formatDateVN, initialOf } from './hrShared';
import './calm-hr.css';

export interface DailyReport {
  id: string;
  userId: string;
  organizationId: string;
  date: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    fullName: string;
    employeeCode: string;
  };
}

/** LR-124 / LR-H11: nội dung cắt 5 dòng; "Đọc báo cáo đầy đủ" / "Thu gọn báo cáo" (`aria-expanded`) chỉ khi > 360 ký tự. */
export function ReportContent({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <p className={expanded ? 'hr-pre' : 'hr-clamp'} style={{ margin: 0 }}>{content}</p>
      {content.length > 360 && (
        <div>
          <button type="button" className="calm-btn calm-btn--sm" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Thu gọn báo cáo' : 'Đọc báo cáo đầy đủ'}
          </button>
        </div>
      )}
    </>
  );
}

/** LR-123…125: thẻ báo cáo — avatar chữ cái, tên (fallback "Không xác định"), mã viết hoa / "Không có mã NV", chip ngày, chân thẻ "Cập nhật:" (múi giờ trình duyệt — LR-C15 giữ). */
export function DailyReportCard({ report }: { report: DailyReport }) {
  const name = report.user?.fullName || 'Không xác định';
  const dateText = formatDateVN(report.date.split('T')[0]);
  return (
    <article className="hr-card hr-report-card" aria-label={`Báo cáo của ${name} ngày ${dateText}`}>
      <div className="hr-report-head">
        <span className="hr-avatar" aria-hidden="true">{initialOf(report.user?.fullName)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hr-report-name">{name}</div>
          <div className="hr-note">{report.user?.employeeCode ? report.user.employeeCode.toUpperCase() : 'Không có mã NV'}</div>
        </div>
        <Chip tone="info">{dateText}</Chip>
      </div>
      <ReportContent content={report.content} />
      <div className="hr-note hr-report-foot">Cập nhật: {new Date(report.updatedAt).toLocaleString('vi-VN')}</div>
    </article>
  );
}

export default DailyReportCard;
