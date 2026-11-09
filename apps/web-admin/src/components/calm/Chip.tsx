import React from 'react';
import './calm-primitives.css';

export type ChipTone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';

export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
  children: React.ReactNode;
}

/** Chip trạng thái nhỏ (StatusChip): chỉ màu nhạt + chữ, không bao giờ là màu lớn. */
export function Chip({ tone = 'mute', className = '', children, ...rest }: ChipProps) {
  return (
    <span className={`calm-chip calm-chip--${tone}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </span>
  );
}

export default Chip;
