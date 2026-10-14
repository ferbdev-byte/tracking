/* Lucian UX/UI Prompt #031 · MIT License (c) 2026 Seokwoooo · Custom select listbox */
'use client';

import React, { useState, useRef, useEffect, useId, useCallback } from 'react';
import './lucian-031.css';

export interface SelectOption {
  value: string;
  label: string;
}

interface LucianCustomSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

/**
 * Lucian UX/UI #031 - Custom Select Listbox
 * Dropdown chọn danh mục tuỳ biến với hiệu ứng mở mượt mà,
 * dấu check sinh động và hỗ trợ bàn phím toàn diện (WAI-ARIA listbox).
 */
export function LucianCustomSelect({
  options,
  value,
  onChange,
  placeholder = 'Chọn một mục...',
  className = '',
  ariaLabel = 'Chọn danh mục',
}: LucianCustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;

  const selectedOption = options.find((o) => o.value === value);

  const close = useCallback((refocus = true) => {
    setIsOpen(false);
    if (refocus) {
      buttonRef.current?.focus();
    }
  }, []);

  const open = useCallback(() => {
    setIsOpen(true);
    const selIdx = options.findIndex((o) => o.value === value);
    setActiveIndex(selIdx >= 0 ? selIdx : 0);
  }, [options, value]);

  // Click outside listener
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        close(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen, close]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(options.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < options.length) {
        onChange(options[activeIndex].value);
        close(true);
      }
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      close(true);
    }
  };

  return (
    <div
      ref={rootRef}
      className={`u031-select-root ${isOpen ? 'is-open' : ''} ${className}`}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={buttonRef}
        type="button"
        className="u031-btn"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => (isOpen ? close(true) : open())}
      >
        <span className="u031-v">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg className="u031-car" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M4.5 7l4.5 4.5L13.5 7" />
        </svg>
      </button>

      <ul
        ref={listRef}
        id={listId}
        className={`u031-list ${isOpen ? 'is-open' : ''}`}
        role="listbox"
        tabIndex={-1}
        aria-label={ariaLabel}
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isActive = idx === activeIndex;

          return (
            <li
              key={opt.value}
              id={`${baseId}-opt-${idx}`}
              role="option"
              aria-selected={isSelected}
              className={`u031-o ${isActive ? 'is-active' : ''}`}
              onPointerMove={() => setActiveIndex(idx)}
              onClick={() => {
                onChange(opt.value);
                close(true);
              }}
            >
              <span>{opt.label}</span>
              <svg className="u031-ck" viewBox="0 0 18 18" aria-hidden="true">
                <path d="M4 9.5l3.5 3.5L14 6" />
              </svg>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default LucianCustomSelect;
