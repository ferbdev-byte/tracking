/* Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · Sliding pill tabs */
'use client';

import React, { useRef, useState, useEffect, useId, useCallback } from 'react';
import './lucian-039.css';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  badge?: string | number;
  icon?: React.ElementType;
}

interface LucianSlidingTabsProps<T extends string = string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  className?: string;
  ariaLabel?: string;
}

/**
 * Lucian UX/UI #039 - Sliding Pill Tabs
 * Thanh tab dạng con nhộng (pill) với con trượt màu cam lướt mềm mại qua các tab.
 * Hỗ trợ điều hướng bằng phím Mũi tên Trái / Phải, Home, End và đầy đủ chuẩn WAI-ARIA tablist.
 */
export function LucianSlidingTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  className = '',
  ariaLabel = 'Điều hướng danh mục',
}: LucianSlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [indicatorStyle, setIndicatorStyle] = useState<{ x: number; w: number; isReady: boolean }>({
    x: 4,
    w: 80,
    isReady: false,
  });
  const baseId = useId();

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );

  const updateIndicator = useCallback(() => {
    const activeEl = tabRefs.current[activeIndex];
    const container = containerRef.current;
    if (activeEl && container) {
      setIndicatorStyle({
        x: activeEl.offsetLeft,
        w: activeEl.offsetWidth,
        isReady: true,
      });
    }
  }, [activeIndex]);

  useEffect(() => {
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [updateIndicator]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== -1) {
      e.preventDefault();
      const nextTab = tabs[nextIndex];
      onChange(nextTab.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className={`u039-tabs-wrapper ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      <span
        className="u039-pill-indicator"
        aria-hidden="true"
        style={
          {
            '--x': `${indicatorStyle.x}px`,
            '--w': `${indicatorStyle.w}px`,
            opacity: indicatorStyle.isReady ? 1 : 0,
          } as React.CSSProperties
        }
      />
      {tabs.map((tab, idx) => {
        const isSelected = tab.id === activeTab;
        const IconComp = tab.icon;

        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className="u039-tab-btn"
          >
            {IconComp && <IconComp size={15} strokeWidth={isSelected ? 2.3 : 1.8} />}
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && (
              <span className="u039-badge">{tab.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default LucianSlidingTabs;
