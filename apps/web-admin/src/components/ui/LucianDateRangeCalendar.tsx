/* Lucian UX/UI Prompt #030 · MIT License (c) 2026 Seokwoooo · Date range calendar */
'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import './lucian-030.css';

interface LucianDateRangeCalendarProps {
  from: string; // Định dạng YYYY-MM-DD
  to: string; // Định dạng YYYY-MM-DD
  onChange: (range: { from: string; to: string }) => void;
  maxDate?: string; // Định dạng YYYY-MM-DD
  className?: string;
}

const MONTH_NAMES = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function parseDateStr(str: string): Date | null {
  if (!str) return null;
  const parts = str.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateDisplay(str: string): string {
  if (!str) return 'Chọn ngày';
  const parts = str.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return str;
}

/**
 * Lucian UX/UI #030 - Date Range Calendar
 * Lịch chọn dải ngày trực quan, định dạng đầu ra chuẩn YYYY-MM-DD.
 * Đảm bảo 100% không làm thay đổi định dạng tham số gửi lên API.
 */
export function LucianDateRangeCalendar({
  from,
  to,
  onChange,
  maxDate,
  className = '',
}: LucianDateRangeCalendarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialFrom = parseDateStr(from) || new Date();
  const [currentYear, setCurrentYear] = useState(initialFrom.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialFrom.getMonth());

  const [tempStart, setTempStart] = useState<string | null>(from);
  const [tempEnd, setTempEnd] = useState<string | null>(to);
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const handleToggleOpen = () => {
    if (!isOpen) {
      setTempStart(from);
      setTempEnd(to);
      const d = parseDateStr(from);
      if (d) {
        setCurrentYear(d.getFullYear());
        setCurrentMonth(d.getMonth());
      }
    }
    setIsOpen((prev) => !prev);
  };

  // Click outside to close; Esc đóng (LR-078 · HR-RP › popover khoảng ngày "thêm Esc")
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent | PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((prev) => prev - 1);
    } else {
      setCurrentMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((prev) => prev + 1);
    } else {
      setCurrentMonth((prev) => prev + 1);
    }
  };

  const handleDateClick = (dateStr: string) => {
    if (!tempStart || (tempStart && tempEnd)) {
      setTempStart(dateStr);
      setTempEnd(null);
    } else {
      if (dateStr < tempStart) {
        setTempEnd(tempStart);
        setTempStart(dateStr);
      } else {
        setTempEnd(dateStr);
      }
    }
  };

  const handleApply = useCallback(() => {
    if (tempStart && tempEnd) {
      onChange({ from: tempStart, to: tempEnd });
      setIsOpen(false);
    } else if (tempStart && !tempEnd) {
      onChange({ from: tempStart, to: tempStart });
      setIsOpen(false);
    }
  }, [tempStart, tempEnd, onChange]);

  // Tính các ngày trong tháng hiện tại
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const cells: Array<{ dateStr: string; day: number; disabled: boolean } | null> = [];
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(currentYear, currentMonth, d);
    const dateStr = formatDateStr(dt);
    const disabled = !!maxDate && dateStr > maxDate;
    cells.push({ dateStr, day: d, disabled });
  }

  const effectiveEnd = tempEnd || hoverDate;
  const rangeStart = tempStart && effectiveEnd ? (tempStart <= effectiveEnd ? tempStart : effectiveEnd) : tempStart;
  const rangeEnd = tempStart && effectiveEnd ? (tempStart <= effectiveEnd ? effectiveEnd : tempStart) : tempEnd;

  return (
    <div ref={containerRef} className={`u030-popover-wrapper ${className}`}>
      <button
        type="button"
        onClick={handleToggleOpen}
        className="u030-trigger-btn"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <CalendarIcon size={16} aria-hidden="true" />
        <span>
          {formatDateDisplay(from)} – {formatDateDisplay(to)}
        </span>
      </button>

      {isOpen && (
        <div className="u030" role="dialog" aria-label="Bộ chọn khoảng ngày">
          <div className="u030-pills">
            <div className={`u030-pill ${!tempEnd ? 'on' : ''}`}>
              <small>Bắt đầu</small>
              <b>{tempStart ? formatDateDisplay(tempStart) : 'Chọn ngày'}</b>
            </div>
            <div className={`u030-pill ${tempStart && !tempEnd ? 'on' : ''}`}>
              <small>Kết thúc</small>
              <b>{tempEnd ? formatDateDisplay(tempEnd) : 'Chọn ngày'}</b>
            </div>
          </div>

          <div className="u030-top">
            <span className="u030-m">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>
            <div className="u030-nav">
              <button type="button" onClick={handlePrevMonth} aria-label="Tháng trước">
                <ChevronLeft size={16} />
              </button>
              <button type="button" onClick={handleNextMonth} aria-label="Tháng sau">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="u030-wk" aria-hidden="true">
            {WEEKDAYS.map((w, idx) => (
              <span key={idx}>{w}</span>
            ))}
          </div>

          <div className="u030-grid" role="grid">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="u030-cell" />;
              }

              const isStart = cell.dateStr === rangeStart;
              const isEnd = cell.dateStr === rangeEnd;
              const isInRange =
                !!rangeStart && !!rangeEnd && cell.dateStr >= rangeStart && cell.dateStr <= rangeEnd;

              let cellClass = 'u030-cell';
              if (isInRange) cellClass += ' in';
              if (isStart) cellClass += ' s';
              if (isEnd) cellClass += ' e';

              return (
                <div key={cell.dateStr} className={cellClass} role="gridcell">
                  <button
                    type="button"
                    disabled={cell.disabled}
                    onClick={() => handleDateClick(cell.dateStr)}
                    onMouseEnter={() => {
                      if (tempStart && !tempEnd) {
                        setHoverDate(cell.dateStr);
                      }
                    }}
                    className="u030-d"
                    aria-label={cell.dateStr}
                    aria-pressed={isStart || isEnd}
                  >
                    {cell.day}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="u030-foot">
            <span className="u030-sum">
              {tempStart && tempEnd
                ? `${formatDateDisplay(tempStart)} – ${formatDateDisplay(tempEnd)}`
                : 'Nhấp để chọn khoảng ngày'}
            </span>
            <button
              type="button"
              disabled={!tempStart}
              onClick={handleApply}
              className="u030-ok"
            >
              Áp dụng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default LucianDateRangeCalendar;
