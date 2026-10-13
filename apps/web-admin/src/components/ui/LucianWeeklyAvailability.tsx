'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Clock, RotateCcw, Save, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { authFetch } from '@/lib/auth';
import { useToast } from '@/components/providers/ToastProvider';
import './lucian-109-avail.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/**
 * Lucian UX/UI Prompt #109 · Weekly availability painter
 * MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#109
 * Ported to React for FieldPulse.
 * Đã kết nối với Database và Backend API (GET/PUT /api/v1/admin/schedule/availability).
 */

const DAYS = [
  { key: 'Mon', label: 'T2', dayOfWeek: 1 },
  { key: 'Tue', label: 'T3', dayOfWeek: 2 },
  { key: 'Wed', label: 'T4', dayOfWeek: 3 },
  { key: 'Thu', label: 'T5', dayOfWeek: 4 },
  { key: 'Fri', label: 'T6', dayOfWeek: 5 },
];

const HOURS = [8, 9, 10, 11, 13, 14, 15, 16]; // Các khung giờ làm việc thực tế

interface LucianWeeklyAvailabilityProps {
  userId?: string;
  employeeName?: string;
  readOnly?: boolean;
}

export function LucianWeeklyAvailability({
  userId,
  employeeName = 'Nhân sự hiện trường',
  readOnly = false,
}: LucianWeeklyAvailabilityProps) {
  const [selectedSlots, setSelectedSlots] = useState<Set<number>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [paintMode, setPaintMode] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const { showToast } = useToast();

  // Helper chuyển đổi slot index sang (dayOfWeek, startMinute, endMinute)
  const indexToSlotData = (index: number) => {
    const r = Math.floor(index / DAYS.length);
    const c = index % DAYS.length;
    const dayOfWeek = DAYS[c].dayOfWeek;
    const hour = HOURS[r];
    return {
      dayOfWeek,
      startMinute: hour * 60,
      endMinute: (hour + 1) * 60,
    };
  };

  // Helper chuyển đổi (dayOfWeek, startMinute) sang slot index
  const slotDataToIndex = (dayOfWeek: number, startMinute: number): number | null => {
    const dayCol = DAYS.findIndex((d) => d.dayOfWeek === dayOfWeek);
    const hour = Math.floor(startMinute / 60);
    const hourRow = HOURS.indexOf(hour);
    if (dayCol !== -1 && hourRow !== -1) {
      return hourRow * DAYS.length + dayCol;
    }
    return null;
  };

  // Tải dữ liệu giờ rảnh từ Database
  useEffect(() => {
    let isMounted = true;
    const fetchAvailability = async () => {
      setLoading(true);
      setError(null);
      try {
        const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
        const res = await authFetch(`${API_URL}/api/v1/admin/schedule/availability${query}`);
        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || 'Lỗi khi tải giờ sẵn sàng làm việc');
        }
        const data = await res.json();
        if (isMounted) {
          const loadedSlots = new Set<number>();
          if (Array.isArray(data.slots)) {
            data.slots.forEach((s: { dayOfWeek: number; startMinute: number }) => {
              const idx = slotDataToIndex(s.dayOfWeek, s.startMinute);
              if (idx !== null) loadedSlots.add(idx);
            });
          }
          setSelectedSlots(loadedSlots);
          setHasChanges(false);
        }
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : 'Lỗi kết nối máy chủ';
          setError(msg);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchAvailability();
    return () => {
      isMounted = false;
    };
  }, [userId]);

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
    setHasChanges(true);
  }, []);

  const handlePointerDown = (index: number) => {
    if (readOnly || loading || saving) return;
    setIsDragging(true);
    const newMode = !selectedSlots.has(index);
    setPaintMode(newMode);
    toggleSlot(index, newMode);
  };

  const handlePointerEnter = (index: number) => {
    if (!isDragging || readOnly || loading || saving) return;
    toggleSlot(index, paintMode);
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || readOnly || loading || saving) return;
    // Hỗ trợ cảm ứng kéo/vuốt tay (touch dragging) trên thiết bị di động
    const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const slotBtn = target?.closest('[data-slot-index]') as HTMLElement | null;
    if (slotBtn) {
      const idx = Number(slotBtn.getAttribute('data-slot-index'));
      if (!Number.isNaN(idx)) {
        toggleSlot(idx, paintMode);
      }
    }
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleClear = () => {
    if (readOnly || loading || saving) return;
    setSelectedSlots(new Set());
    setHasChanges(true);
  };

  // Lưu giờ rảnh lên server
  const handleSave = async () => {
    if (readOnly || saving) return;
    setSaving(true);
    setError(null);
    try {
      const payloadSlots = Array.from(selectedSlots).map(indexToSlotData);
      const res = await authFetch(`${API_URL}/api/v1/admin/schedule/availability`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userId || undefined,
          slots: payloadSlots,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Lỗi khi lưu giờ sẵn sàng làm việc');
      }

      setHasChanges(false);
      showToast('Đã lưu giờ sẵn sàng làm việc vào hệ thống', 'success', 'Thành công');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi lưu dữ liệu';
      setError(msg);
      showToast(msg, 'error', 'Lỗi lưu dữ liệu');
    } finally {
      setSaving(false);
    }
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
              disabled={loading || saving}
              className="flex items-center gap-1 text-xs text-[var(--fp-text-muted)] hover:text-rose-400 px-2 py-1 rounded transition-colors disabled:opacity-50"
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

      {error && (
        <div className="mb-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Grid */}
      <div className="u109-grid-wrapper relative">
        {loading && (
          <div className="absolute inset-0 bg-[var(--fp-bg-panel)]/80 backdrop-blur-sm z-10 flex items-center justify-center rounded-xl">
            <Loader2 size={24} className="animate-spin text-[var(--fp-accent)]" />
          </div>
        )}

        <div className="u109-grid" onPointerMove={handleGridPointerMove}>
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
                    data-slot-index={index}
                    disabled={readOnly || loading || saving}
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

      {/* Footer controls & Save button */}
      {!readOnly && (
        <div className="mt-3 pt-3 border-t border-[var(--fp-border)] flex items-center justify-between">
          <span className="text-[11px] text-[var(--fp-text-muted)] flex items-center gap-1">
            {hasChanges ? (
              <span className="text-amber-400">● Có thay đổi chưa lưu</span>
            ) : (
              <span className="text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={12} /> Đã đồng bộ máy chủ
              </span>
            )}
          </span>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !hasChanges}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[var(--fp-accent)] hover:bg-[var(--fp-accent-hover)] text-white transition-all disabled:opacity-50 disabled:hover:bg-[var(--fp-accent)] shadow-sm"
          >
            {saving ? (
              <>
                <Loader2 size={13} className="animate-spin" /> Đang lưu...
              </>
            ) : (
              <>
                <Save size={13} /> Lưu giờ rảnh
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export default LucianWeeklyAvailability;
