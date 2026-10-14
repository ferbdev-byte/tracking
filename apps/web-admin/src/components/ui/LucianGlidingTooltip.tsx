/* Lucian UX/UI Prompt #076 · MIT License (c) 2026 Seokwoooo · Gliding Tooltip */
'use client';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import './lucian-076.css';

interface LucianTooltipProps {
  content: string;
  shortcut?: string;
  side?: 'top' | 'bottom';
  children: React.ReactElement;
  className?: string;
}

/**
 * Lucian UX/UI #076 - Gliding Tooltip
 * Tooltip lướt mượt mà, hỗ trợ cả rê chuột (hover) và điều hướng bằng bàn phím (focus-visible).
 * Tự động căn chỉnh tọa độ, đóng khi nhấn phím Escape.
 */
export function LucianTooltip({
  content,
  shortcut,
  side = 'top',
  children,
  className = '',
}: LucianTooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState<{ x: number; y: number; ax: number; below: boolean }>({
    x: 0,
    y: 0,
    ax: 16,
    below: side === 'bottom',
  });

  const triggerRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || !tipRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tipRect = tipRef.current.getBoundingClientRect();

    const below = side === 'bottom';
    const centerX = triggerRect.left + triggerRect.width / 2;
    const rawX = centerX - tipRect.width / 2;
    const clampedX = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, rawX));
    const rawY = below ? triggerRect.bottom + 8 : triggerRect.top - tipRect.height - 8;
    const arrowX = centerX - clampedX;

    setCoords({
      x: clampedX,
      y: rawY,
      ax: Math.max(6, Math.min(tipRect.width - 6, arrowX)),
      below,
    });
  }, [side]);

  const show = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    updatePosition();
    setIsVisible(true);
  }, [updatePosition]);

  const hide = useCallback((immediate = false) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (immediate) {
      setIsVisible(false);
    } else {
      timeoutRef.current = setTimeout(() => {
        setIsVisible(false);
      }, 100);
    }
  }, []);

  useEffect(() => {
    if (isVisible) {
      updatePosition();
      const handleScrollOrResize = () => updatePosition();
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') hide(true);
      };

      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        window.removeEventListener('scroll', handleScrollOrResize, true);
        window.removeEventListener('resize', handleScrollOrResize);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isVisible, updatePosition, hide]);

  // Clone children to inject aria and event handlers safely
  return (
    <>
      <span
        ref={triggerRef}
        className="inline-flex"
        aria-describedby={isVisible ? tooltipId : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') show();
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') hide();
        }}
        onFocus={() => show()}
        onBlur={() => hide(true)}
      >
        {children}
      </span>
      <div
        ref={tipRef}
        id={tooltipId}
        role="tooltip"
        aria-hidden={!isVisible}
        className={`u076-tip ${isVisible ? 'on glide' : ''} ${coords.below ? 'below' : 'above'} ${className}`}
        style={
          {
            position: 'fixed',
            '--x': `${coords.x}px`,
            '--y': `${coords.y}px`,
          } as React.CSSProperties
        }
      >
        <div className="u076-box">
          <span>{content}</span>
          {shortcut && <kbd>{shortcut}</kbd>}
        </div>
        <i
          className="u076-arr"
          style={{ '--ax': `${coords.ax}px` } as React.CSSProperties}
          aria-hidden="true"
        />
      </div>
    </>
  );
}
