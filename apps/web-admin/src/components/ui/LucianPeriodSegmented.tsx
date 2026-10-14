/* Lucian UX/UI Prompt #047 · MIT License (c) 2026 Seokwoooo · Period segmented control */
'use client';

import React, { useRef, useState, useEffect, useId, useCallback } from 'react';
import './lucian-047.css';

export interface PeriodOption<T extends string = string> {
  id: T;
  label: string;
}

interface LucianPeriodSegmentedProps<T extends string = string> {
  options: readonly PeriodOption<T>[] | PeriodOption<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  ariaLabel?: string;
}

/**
 * Lucian UX/UI #047 - Period Segmented Control
 * Bộ chọn chu kỳ thời gian (ngày / tuần / tháng / quý / tùy chọn)
 * với con trượt kéo dãn linh hoạt theo chiều di chuyển.
 * Hỗ trợ WAI-ARIA radiogroup và điều hướng bàn phím đầy đủ.
 */
export function LucianPeriodSegmented<T extends string = string>({
  options,
  value,
  onChange,
  className = '',
  ariaLabel = 'Chọn khoảng thời gian',
}: LucianPeriodSegmentedProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [knobStyle, setKnobStyle] = useState<{ l: number; r: number; ready: boolean }>({
    l: 3,
    r: 3,
    ready: false,
  });
  const [direction, setDirection] = useState<'go-r' | 'go-l' | ''>('');
  const prevIndexRef = useRef<number>(-1);
  const baseId = useId();

  const currentIndex = Math.max(
    0,
    options.findIndex((opt) => opt.id === value)
  );

  const updateKnob = useCallback(() => {
    const btn = buttonRefs.current[currentIndex];
    const container = containerRef.current;
    if (btn && container) {
      const l = btn.offsetLeft;
      const r = container.clientWidth - btn.offsetLeft - btn.offsetWidth;
      setKnobStyle({ l, r, ready: true });
    }
  }, [currentIndex]);

  useEffect(() => {
    if (prevIndexRef.current !== -1 && prevIndexRef.current !== currentIndex) {
      setDirection(currentIndex > prevIndexRef.current ? 'go-r' : 'go-l');
    }
    prevIndexRef.current = currentIndex;
    updateKnob();
  }, [currentIndex, updateKnob]);

  useEffect(() => {
    window.addEventListener('resize', updateKnob);
    return () => window.removeEventListener('resize', updateKnob);
  }, [updateKnob]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (index + 1) % options.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = options.length - 1;
    }

    if (nextIndex !== -1) {
      e.preventDefault();
      const nextOpt = options[nextIndex];
      onChange(nextOpt.id);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className={`u047-seg ${direction} ${className}`}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      <span
        className="u047-knob"
        aria-hidden="true"
        style={
          {
            '--l': `${knobStyle.l}px`,
            '--r': `${knobStyle.r}px`,
            opacity: knobStyle.ready ? 1 : 0,
          } as React.CSSProperties
        }
      />
      {options.map((opt, idx) => {
        const isChecked = opt.id === value;

        return (
          <button
            key={opt.id}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            id={`${baseId}-opt-${opt.id}`}
            type="button"
            role="radio"
            aria-checked={isChecked}
            tabIndex={isChecked ? 0 : -1}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className="u047-opt"
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export default LucianPeriodSegmented;
