'use client';

import React, { useState, useCallback } from 'react';
import { Calendar, Clock, RotateCcw, Info } from 'lucide-react';
import './lucian-109-avail.css';

/**
 * Lucian UX/UI Prompt #109 · Weekly availability painter
 * MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#109
 * Ported to React for FieldPulse.
 * Lưu ý: Chế độ hiển thị tương tác (Client-side) do Backend chưa có schema/API lưu giờ rảnh theo tuần.
 */

const DAYS = [
  { key: 'Mon', label: 'T2' },
  { key: 'Tue', label: 'T3' },
  { key: 'Wed', label: 'T4' },
  { key: 'Thu', label: 'T5' },
  { key: 'Fri', label: 'T6' },
];

const HOURS = [8, 9, 10, 11, 13, 14, 15, 16]; // Các khung giờ làm việc thực tế

export function LucianWeeklyAvailability({
  employeeName = 'Nhân sự hiện trường',
  readOnly = false,
}: {
  employeeName?: string;
  readOnly?: boolean;
}) {
  const [selectedSlots, setSelectedSlots] = useState<Set<number>>(() => new Set([1, 2, 7, 8, 13]));
  const [isDragging, setIsDragging] = useState(false);
  const [paintMode, setPaintMode] = useState(true);

  const toggleSlot = useCallback((index: number, mode?: boolean) => {
    setSelectedSlots((prev) => {
      const next = new Set(prev);
      const shouldAdd = mode !== undefined ? mode : !next.has(index);
      if (shouldAdd) {
        next.add(index);
      } else {
        next.delete(index);
      }
      return next;
    });
  }, []);

  const handlePointerDown = (index: number) => {
    if (readOnly) return;
    setIsDragging(true);
    const newMode = !selectedSlots.has(index);
    setPaintMode(newMode);
    toggleSlot(index, newMode);
  };

  const handlePointerEnter = (index: number) => {
    if (!isDragging || readOnly) return;
    toggleSlot(index, paintMode);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleClear = () => {
    if (readOnly) return;
    setSelectedSlots(new Set());
  };

  return (
    <div
      className="u109-container"
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      <div className="u109-header">
        <div>
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-[var(--fp-accent)]" />
            <h4 className="font-bold text-sm text-[var(--fp-text-primary)]">
              Đăng ký giờ sẵn sàng làm việc ({employeeName})
            </h4>
          </div>
          <p className="text-xs text-[var(--fp-text-muted)] mt-0.5">
            Nhấn hoặc kéo chuột qua các ô để chọn khung giờ rảnh trong tuần
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!readOnly && selectedSlots.size > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="flex items-center gap-1 text-xs text-[var(--fp-text-muted)] hover:text-rose-400 px-2 py-1 rounded transition-colors"
              title="Xóa toàn bộ (Esc)"
            >
              <RotateCcw size={12} /> Đặt lại
            </button>
          )}
          <span className="u109-badge-hours flex items-center gap-1">
            <Clock size={12} /> Tổng: {selectedSlots.size} giờ
          </span>
        </div>
      </div>

      {/* Grid */}
      <div className="u109-grid-wrapper">
        <div className="u109-grid">
          {/* Header ngày */}
          <div className="u109-cell-header" />
          {DAYS.map((d) => (
            <div key={d.key} className="u109-cell-header text-center">
              {d.label}
            </div>
          ))}

          {/* Các hàng giờ */}
          {HOURS.map((hour, r) => (
            <React.Fragment key={hour}>
              <div className="u109-cell-time">{hour}:00</div>
              {DAYS.map((d, c) => {
                const index = r * DAYS.length + c;
                const isSelected = selectedSlots.has(index);
                return (
                  <button
                    key={d.key}
                    type="button"
                    disabled={readOnly}
                    onPointerDown={() => handlePointerDown(index)}
                    onPointerEnter={() => handlePointerEnter(index)}
                    className={`u109-slot ${isSelected ? 'selected' : ''}`}
                    aria-label={`${d.label} lúc ${hour}:00`}
                    aria-pressed={isSelected}
                  >
                    {isSelected ? '✓' : ''}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="u109-footer-note flex items-center gap-1.5 text-[11px] text-[var(--fp-text-muted)] mt-2">
        <Info size={13} className="shrink-0" />
        <span>Chế độ hiển thị thử nghiệm (Client State). Hệ thống backend hiện chưa có API lưu lịch theo tuần.</span>
      </div>
    </div>
  );
}

export default LucianWeeklyAvailability;
