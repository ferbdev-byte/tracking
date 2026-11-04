// Lucian UX/UI Prompt #071 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#071
'use client';

import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import './lucian-071.css';

export interface UndoActionPayload {
  id?: string;
  message: string;
  durationMs?: number;
  onCommit: () => void | Promise<void>;
  onUndo?: () => void;
}

interface UndoContextType {
  triggerUndo: (payload: UndoActionPayload) => void;
  cancelPending: () => void;
}

const UndoContext = createContext<UndoContextType | undefined>(undefined);

export function UndoSnackbarProvider({ children }: { children: React.ReactNode }) {
  const [activeAction, setActiveAction] = useState<UndoActionPayload | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const isPaused = useRef(false);
  const undoBtnRef = useRef<HTMLButtonElement>(null);
  const actionRef = useRef<UndoActionPayload | null>(null);

  // Keep ref up to date
  useEffect(() => {
    actionRef.current = activeAction;
  }, [activeAction]);

  const triggerUndo = useCallback((payload: UndoActionPayload) => {
    // If there was an existing action in flight, commit it immediately before taking the new one
    if (actionRef.current) {
      actionRef.current.onCommit();
    }

    setActiveAction(payload);
    setIsOpen(true);
  }, []);

  const cancelPending = useCallback(() => {
    setActiveAction(null);
    setIsOpen(false);
  }, []);

  const handleUndoClick = useCallback(() => {
    if (actionRef.current?.onUndo) {
      actionRef.current.onUndo();
    }
    // Cancel the pending commit
    actionRef.current = null;
    setActiveAction(null);
    setIsOpen(false);
  }, []);

  // Countdown timer loop with requestAnimationFrame
  useEffect(() => {
    if (!activeAction || !isOpen) return;

    const totalDuration = activeAction.durationMs || 5000;
    let remaining = totalDuration;
    let lastTime = performance.now();
    let animId: number;

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      if (!isPaused.current) {
        remaining -= dt;
      }

      if (undoBtnRef.current) {
        const ratio = Math.max(0, remaining / totalDuration);
        undoBtnRef.current.style.setProperty('--left', ratio.toFixed(3));
      }

      if (remaining <= 0) {
        // Countdown expired without undo: Commit the real API call!
        const actionToCommit = actionRef.current;
        setIsOpen(false);
        setActiveAction(null);
        if (actionToCommit) {
          actionToCommit.onCommit();
        }
        return;
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [activeAction, isOpen]);

  return (
    <UndoContext.Provider value={{ triggerUndo, cancelPending }}>
      {children}
      {(isOpen || activeAction) && (
        <div className="fp-calm u071-snack-host" aria-live="polite">
          <div
            className={`u071-snack ${isOpen ? 'is-open' : ''}`}
            role="status"
            onPointerEnter={() => {
              isPaused.current = true;
            }}
            onPointerLeave={() => {
              isPaused.current = false;
            }}
            onFocus={() => {
              isPaused.current = true;
            }}
            onBlur={() => {
              isPaused.current = false;
            }}
          >
            <p className="u071-snack-msg">
              {activeAction?.message || 'Đã thực hiện thao tác'}
            </p>
            <button
              ref={undoBtnRef}
              className="u071-undo-btn"
              type="button"
              onClick={handleUndoClick}
              aria-label="Hoàn tác thao tác"
            >
              <svg viewBox="0 0 22 22" aria-hidden="true">
                <circle className="t" cx="11" cy="11" r="8.5" />
                <circle className="p" cx="11" cy="11" r="8.5" pathLength="100" />
              </svg>
              Hoàn tác
            </button>
          </div>
        </div>
      )}
    </UndoContext.Provider>
  );
}

export function useUndoAction() {
  const ctx = useContext(UndoContext);
  if (!ctx) {
    throw new Error('useUndoAction must be used within UndoSnackbarProvider');
  }
  return ctx;
}
