// Lucian UX/UI Prompt #070 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#070
'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import './lucian-070.css';

export type LucianToastType = 'success' | 'error' | 'info' | 'loading';

export interface LucianToastItem {
  id: string;
  type: LucianToastType;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface LucianStackingToastProps {
  toasts: LucianToastItem[];
  onDismiss: (id: string) => void;
}

interface ToastRuntimeState {
  el: HTMLDivElement | null;
  left: number;
  totalDur: number;
}

/** Màu viền trái / icon theo loại (Calm: success xanh lục, error đỏ, info navy, loading xám điều khiển). */
export const TYPE_CONFIG: Record<
  LucianToastType,
  {
    colorVar: string;
    icon: React.ReactNode;
    defaultTitle: string;
  }
> = {
  success: {
    colorVar: 'var(--calm-success-text, #0F6B45)',
    icon: (
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M4 9.4l3.2 3.2L14 5.6" />
      </svg>
    ),
    defaultTitle: 'Thành công',
  },
  error: {
    colorVar: 'var(--calm-danger-text, #A8261F)',
    icon: (
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M9 5v5M9 13h.01" />
      </svg>
    ),
    defaultTitle: 'Đã xảy ra lỗi',
  },
  info: {
    colorVar: 'var(--calm-navy, #1B2F5B)',
    icon: (
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="M3.5 4.5h11v7h-6l-3 2.5v-2.5h-2z" />
      </svg>
    ),
    defaultTitle: 'Thông báo',
  },
  loading: {
    colorVar: 'var(--calm-border-control, #8A94A3)',
    icon: <i aria-hidden="true" />,
    defaultTitle: 'Đang xử lý...',
  },
};

export default function LucianStackingToast({ toasts, onDismiss }: LucianStackingToastProps) {
  const [isOpen, setIsOpen] = useState(false);
  const zoneRef = useRef<HTMLDivElement>(null);
  const runtimeMap = useRef<Map<string, ToastRuntimeState>>(new Map());

  // Track dragging per toast
  const dragInfo = useRef<{
    activeId: string | null;
    startX: number;
    deltaX: number;
    pointerId: number;
  }>({
    activeId: null,
    startX: 0,
    deltaX: 0,
    pointerId: -1,
  });

  // Maintain runtime duration for each toast
  useEffect(() => {
    toasts.forEach((t) => {
      if (!runtimeMap.current.has(t.id)) {
        const dur = t.type === 'loading' ? Infinity : t.durationMs || 4500;
        runtimeMap.current.set(t.id, {
          el: null,
          left: dur,
          totalDur: dur,
        });
      }
    });

    // Cleanup old items
    const currentIds = new Set(toasts.map((t) => t.id));
    for (const [id] of runtimeMap.current.entries()) {
      if (!currentIds.has(id)) {
        runtimeMap.current.delete(id);
      }
    }
  }, [toasts]);

  // Main animation frame timer loop
  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      if (!isOpen) {
        // Only tick the top toast or all active toasts
        toasts.forEach((toast, idx) => {
          const state = runtimeMap.current.get(toast.id);
          if (!state || state.left === Infinity) return;

          // Only the front toast counts down, or all countdown when closed
          if (idx === 0) {
            state.left -= dt;
            if (state.el) {
              const fraction = Math.max(0, state.left / state.totalDur);
              state.el.style.setProperty('--left', fraction.toFixed(3));
            }

            if (state.left <= 0) {
              onDismiss(toast.id);
            }
          }
        });
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [toasts, isOpen, onDismiss]);

  // Pointer swipe handlers
  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    toastId: string,
    el: HTMLDivElement
  ) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragInfo.current = {
      activeId: toastId,
      startX: e.clientX,
      deltaX: 0,
      pointerId: e.pointerId,
    };
    el.setPointerCapture(e.pointerId);
    el.classList.add('drag');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>, el: HTMLDivElement) => {
    if (dragInfo.current.activeId === null) return;
    const dx = e.clientX - dragInfo.current.startX;
    dragInfo.current.deltaX = dx;
    el.style.setProperty('--dx', `${dx}px`);
    el.style.setProperty('--o', `${Math.max(0.2, 1 - Math.abs(dx) / 260)}`);
  };

  const handlePointerEnd = (
    toastId: string,
    el: HTMLDivElement
  ) => {
    if (dragInfo.current.activeId !== toastId) return;
    const dx = dragInfo.current.deltaX;
    dragInfo.current.activeId = null;
    el.classList.remove('drag');

    if (Math.abs(dx) > 90) {
      el.classList.add('leave', 'side');
      el.style.setProperty('--dir', dx > 0 ? '1' : '-1');
      setTimeout(() => onDismiss(toastId), 350);
    } else {
      el.style.setProperty('--dx', '0px');
      el.style.setProperty('--o', '1');
    }
  };

  const registerToastRef = useCallback(
    (id: string, node: HTMLDivElement | null) => {
      const state = runtimeMap.current.get(id);
      if (state) {
        state.el = node;
      }
    },
    []
  );

  if (toasts.length === 0) return null;

  return (
    <div
      ref={zoneRef}
      className="fp-calm u070-zone"
      role="region"
      aria-label="Thông báo hệ thống"
      tabIndex={-1}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setIsOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setIsOpen(false);
      }}
      onFocus={() => setIsOpen(true)}
      onBlur={(e) => {
        if (zoneRef.current && !zoneRef.current.contains(e.relatedTarget as Node)) {
          setIsOpen(false);
        }
      }}
    >
      {toasts.map((toast, i) => {
        const config = TYPE_CONFIG[toast.type] || TYPE_CONFIG.info;
        const isBack = !isOpen && i > 0;
        const yOffset = isOpen ? -(i * 76) : -(i * 14);
        const scale = isOpen ? 1 : Math.max(0.7, 1 - i * 0.06);
        const opacity = !isOpen && i > 3 ? 0 : 1;
        const zIndex = 50 - i;

        return (
          <div
            key={toast.id}
            ref={(node) => registerToastRef(toast.id, node)}
            className={`u070-t ${isBack ? 'back' : ''}`}
            role={toast.type === 'error' ? 'alert' : 'status'}
            style={
              {
                '--c': config.colorVar,
                '--y': `${yOffset}px`,
                '--s': scale,
                '--o': opacity,
                zIndex,
              } as React.CSSProperties
            }
            onPointerDown={(e) => {
              const target = e.currentTarget as HTMLDivElement;
              handlePointerDown(e, toast.id, target);
            }}
            onPointerMove={(e) => {
              const target = e.currentTarget as HTMLDivElement;
              handlePointerMove(e, target);
            }}
            onPointerUp={(e) => {
              const target = e.currentTarget as HTMLDivElement;
              handlePointerEnd(toast.id, target);
            }}
            onPointerCancel={(e) => {
              const target = e.currentTarget as HTMLDivElement;
              handlePointerEnd(toast.id, target);
            }}
          >
            <span className="u070-ic" aria-hidden="true">
              {config.icon}
            </span>

            <div className="u070-tx">
              <b>{toast.title || config.defaultTitle}</b>
              <small title={toast.message}>{toast.message}</small>
            </div>

            {toast.actionLabel && (
              <button
                type="button"
                className="u070-act"
                onClick={(e) => {
                  e.stopPropagation();
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
              >
                {toast.actionLabel}
              </button>
            )}

            <button
              type="button"
              className="u070-x"
              aria-label="Đóng thông báo"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(toast.id);
              }}
            >
              <svg viewBox="0 0 14 14" aria-hidden="true">
                <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
              </svg>
            </button>

            {toast.type !== 'loading' && <span className="u070-bar" aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}
