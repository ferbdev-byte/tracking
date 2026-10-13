// Lucian UX/UI Prompt #085 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#085
'use client';

import React, { useRef, useState } from 'react';
import './lucian-085.css';

interface LucianPullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
  pullThreshold?: number;
}

export function LucianPullToRefresh({
  onRefresh,
  disabled = false,
  children,
  className = '',
  pullThreshold = 70,
}: LucianPullToRefreshProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const vpRef = useRef<HTMLDivElement>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isReleased, setIsReleased] = useState(false);

  const touchState = useRef<{
    startY: number;
    isPulling: boolean;
  }>({
    startY: 0,
    isPulling: false,
  });

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || isRefreshing) return;
    const vp = vpRef.current;
    if (!vp) return;

    // Only initiate pull when scroll is strictly at the very top
    if (vp.scrollTop <= 0) {
      touchState.current.startY = e.touches[0].clientY;
      touchState.current.isPulling = true;
      setIsReleased(false);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchState.current.isPulling || disabled || isRefreshing) return;
    const vp = vpRef.current;
    if (!vp) return;

    if (vp.scrollTop > 0) {
      touchState.current.isPulling = false;
      setPullDistance(0);
      return;
    }

    const currentY = e.touches[0].clientY;
    const rawDelta = Math.max(0, currentY - touchState.current.startY);

    if (rawDelta > 0) {
      // Rubber-band resistance curve
      const pull = 110 * (1 - Math.exp(-rawDelta / 130));
      setPullDistance(pull);
      setIsReady(pull >= pullThreshold);

      if (containerRef.current) {
        containerRef.current.style.setProperty('--pull', pull.toFixed(1));
      }
    }
  };

  const handleTouchEnd = async () => {
    if (!touchState.current.isPulling || isRefreshing) return;
    touchState.current.isPulling = false;
    setIsReleased(true);

    if (pullDistance >= pullThreshold) {
      setIsRefreshing(true);
      setPullDistance(pullThreshold);
      if (containerRef.current) {
        containerRef.current.style.setProperty('--pull', `${pullThreshold}`);
      }

      try {
        await onRefresh();
      } finally {
        setIsRefreshing(false);
        setIsReady(false);
        setPullDistance(0);
        if (containerRef.current) {
          containerRef.current.style.setProperty('--pull', '0');
        }
      }
    } else {
      setIsReady(false);
      setPullDistance(0);
      if (containerRef.current) {
        containerRef.current.style.setProperty('--pull', '0');
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={`ux u085-container ${isReady ? 'is-ready' : ''} ${
        isRefreshing ? 'is-load' : ''
      } ${isReleased ? 'rel' : ''} ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Indicator Circle */}
      <span className="u085-ind" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8" pathLength="100" />
          <path d="M12 1.6l3.4 2.6L12 6.8z" />
        </svg>
      </span>

      {/* Helper text */}
      <span className="u085-msg" aria-hidden="true">
        {isRefreshing
          ? 'Đang cập nhật dữ liệu...'
          : isReady
          ? 'Thả ra để làm mới'
          : 'Kéo xuống để làm mới'}
      </span>

      {/* Scrollable Viewport */}
      <div ref={vpRef} className="u085-vp">
        <div className="u085-content">{children}</div>
      </div>
    </div>
  );
}
