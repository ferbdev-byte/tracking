'use client';

import React, { useId, useRef } from 'react';
import './org.css';

export interface ButtonTabItem<T extends string = string> {
  id: T;
  label: string;
  /** Số đếm hiển thị trong ngoặc, ví dụ "Cấu trúc (3)". */
  count?: number;
  icon?: React.ElementType;
}

export interface ButtonTabsProps<T extends string = string> {
  tabs: ButtonTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  /** Tiền tố id cho tab/panel (mặc định useId). Panel dùng `tabPanelProps(prefix, id)`. */
  idPrefix?: string;
}

export const tabPanelProps = (prefix: string, id: string) => ({
  id: `${prefix}-panel-${id}`,
  role: 'tabpanel' as const,
  'aria-labelledby': `${prefix}-tab-${id}`,
});

/**
 * Tablist đổi panel TẠI CHỖ (state nội bộ, không đổi URL — khác `SubTabs`). WAI-ARIA tabs:
 * `role="tablist"` > `role="tab"` (`aria-selected`, roving tabindex, ←/→/Home/End) — cùng chuẩn với LucianSlidingTabs hôm nay.
 */
export function ButtonTabs<T extends string = string>({ tabs, activeTab, onChange, ariaLabel, idPrefix }: ButtonTabsProps<T>) {
  const autoId = useId();
  const prefix = idPrefix ?? autoId;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next === -1) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className="calm-org-tabs">
      {tabs.map((tab, index) => {
        const selected = tab.id === activeTab;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`${prefix}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${prefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            <span>
              {tab.label}
              {typeof tab.count === 'number' ? ` (${tab.count})` : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default ButtonTabs;
