import React from 'react';
import './calm-sys.css';

export interface SysHeadProps {
  title: React.ReactNode;
  /** Chip / nhãn cạnh tiêu đề. */
  chips?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** `h1` mặc định; trang có tiêu đề riêng ở header khung thì vẫn giữ h1 trong trang như hôm nay. */
  as?: 'h1' | 'h2';
  id?: string;
}

/** Đầu trang Calm Enterprise (mảng SYS): tiêu đề 24/32 + chip + phụ đề, hành động bên phải, xuống dòng khi hẹp. */
export function SysHead({ title, chips, subtitle, actions, as = 'h1', id }: SysHeadProps) {
  const Tag = as;
  return (
    <header className="sys-head">
      <div className="sys-head-main">
        <div className="sys-head-row">
          <Tag id={id} className="sys-title">{title}</Tag>
          {chips}
        </div>
        {subtitle && <p className="sys-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="sys-head-actions">{actions}</div>}
    </header>
  );
}

export default SysHead;
