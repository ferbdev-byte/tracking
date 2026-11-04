'use client';

import React, { useId, useRef } from 'react';
import './calm-hr.css';

export interface ReportTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ElementType;
}

export interface ReportTabsProps<T extends string = string> {
  tabs: ReportTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}

/**
 * LR-068 / LR-H16: thanh tab tại chỗ (state, URL không cập nhật) — `role="tablist"`, `role="tab" aria-selected`,
 * tabIndex quay vòng, phím ←/→/Home/End đổi tab (cùng hành vi LucianSlidingTabs hôm nay).
 */
export function ReportTabs<T extends string = string>({ tabs, activeTab, onChange, ariaLabel }: ReportTabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next !== -1) {
      e.preventDefault();
      onChange(tabs[next].id);
      refs.current[next]?.focus();
    }
  };
  return (
    <div className="hr-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab, idx) => {
        const selected = tab.id === activeTab;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            ref={(el) => { refs.current[idx] = el; }}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default ReportTabs;
