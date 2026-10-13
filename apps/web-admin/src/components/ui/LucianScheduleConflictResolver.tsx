'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { AlertCircle, CheckCircle2, ArrowRight, Undo2, CalendarClock, ShieldAlert, Loader2, Clock } from 'lucide-react';
import { authFetch } from '@/lib/auth';
import { useToast } from '@/components/providers/ToastProvider';
import './lucian-110-conflict.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/**
 * Lucian UX/UI Prompt #110 · Schedule conflict fixer
 * MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#110
 * Ported to React for FieldPulse.
 * Đã kết nối với Database và Backend API (GET shifts, PUT reschedule).
 * Ràng buộc: Thao tác tự động dời ca phải có hộp xác nhận (Confirm Dialog).
 * Không sử dụng ca mẫu giả khi DB trống.
 * Hiển thị cảnh báo nếu nhân viên chưa đăng ký giờ rảnh.
 */

interface WorkShiftItem {
  id: string;
  userId: string;
  title: string;
  startTime: string;
  endTime: string;
  hasConflict?: boolean;
  conflictShiftIds?: string[];
  user?: {
    id: string;
    username: string;
    fullName?: string;
  };
}

export function LucianScheduleConflictResolver({
  userId,
}: {
  userId?: string;
}) {
  const [fixedShift, setFixedShift] = useState<WorkShiftItem | null>(null);
  const [movingShift, setMovingShift] = useState<WorkShiftItem | null>(null);
  const [totalShiftsCount, setTotalShiftsCount] = useState<number>(0);
  const [isResolved, setIsResolved] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availabilityWarning, setAvailabilityWarning] = useState<string | null>(null);
  const [originalTimeBackup, setOriginalTimeBackup] = useState<{ start: string; end: string } | null>(null);
  const { showToast } = useToast();

  // Nạp danh sách ca thực tế từ Backend
  const fetchShifts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const now = new Date();
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay() + 1);
      startOfWeek.setHours(0, 0, 0, 0);

      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 7);

      const params = new URLSearchParams({
        from: startOfWeek.toISOString(),
        to: endOfWeek.toISOString(),
      });
      if (userId) params.append('userId', userId);

      const res = await authFetch(`${API_URL}/api/v1/admin/schedule/shifts?${params.toString()}`);
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Lỗi khi tải lịch ca');
      }

      const data = await res.json();
      const shifts: WorkShiftItem[] = data.data || [];
      setTotalShiftsCount(shifts.length);

      // Tìm các ca bị xung đột thật trong database
      const conflictShifts = shifts.filter((s) => s.hasConflict);
      if (conflictShifts.length >= 2) {
        setFixedShift(conflictShifts[0]);
        setMovingShift(conflictShifts[1]);
        setOriginalTimeBackup({
          start: conflictShifts[1].startTime,
          end: conflictShifts[1].endTime,
        });
        setIsResolved(false);
      } else {
        // KHÔNG dùng fallback ca giả: khi DB không có ca hoặc không có xung đột
        setFixedShift(null);
        setMovingShift(null);
        setOriginalTimeBackup(null);
        setIsResolved(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi kết nối máy chủ';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      if (isMounted) {
        await fetchShifts();
      }
    };
    void init();
    return () => {
      isMounted = false;
    };
  }, [fetchShifts]);

  // Tính thời gian đề xuất dời
  const computeSuggestedTimes = () => {
    if (!fixedShift || !movingShift) {
      return {
        newStartIso: new Date().toISOString(),
        newEndIso: new Date().toISOString(),
        displayStr: '--:-- – --:--',
      };
    }

    const fixedEnd = new Date(fixedShift.endTime);
    const movingDuration = new Date(movingShift.endTime).getTime() - new Date(movingShift.startTime).getTime();
    const newStart = new Date(fixedEnd);
    const newEnd = new Date(fixedEnd.getTime() + movingDuration);

    const formatHour = (d: Date) =>
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

    return {
      newStartIso: newStart.toISOString(),
      newEndIso: newEnd.toISOString(),
      displayStr: `${formatHour(newStart)} – ${formatHour(newEnd)}`,
    };
  };

  const { newStartIso, newEndIso, displayStr } = computeSuggestedTimes();

  const handleResolveClick = () => {
    if (isResolved) {
      handleUndoReschedule();
    } else {
      setShowConfirmModal(true);
    }
  };

  // Xác nhận dời ca qua API
  const handleConfirmMove = async () => {
    if (!movingShift || !movingShift.id) return;
    setSubmitting(true);
    setError(null);
    setAvailabilityWarning(null);
    try {
      const res = await authFetch(`${API_URL}/api/v1/admin/schedule/shifts/${movingShift.id}/reschedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newStartTime: newStartIso,
          newEndTime: newEndIso,
          reason: 'Tự động giải quyết xung đột ca làm trùng lấn',
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Lỗi khi dời ca');
      }

      const resData = await res.json();
      setIsResolved(true);
      setShowConfirmModal(false);

      if (resData.availabilityChecked === false) {
        const warn = resData.warning || 'Nhân viên chưa đăng ký giờ rảnh, hệ thống không kiểm tra được';
        setAvailabilityWarning(warn);
        showToast(`Đã dời ca làm việc (${warn})`, 'info', 'Cảnh báo giờ rảnh');
      } else {
        showToast('Đã dời ca làm việc thành công', 'success', 'Thành công');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi dời ca';
      setError(msg);
      showToast(msg, 'error', 'Lỗi xung đột');
    } finally {
      setSubmitting(false);
    }
  };

  // Hoàn tác ca cũ qua API
  const handleUndoReschedule = async () => {
    if (!movingShift || !originalTimeBackup || !movingShift.id) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authFetch(`${API_URL}/api/v1/admin/schedule/shifts/${movingShift.id}/reschedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newStartTime: originalTimeBackup.start,
          newEndTime: originalTimeBackup.end,
          reason: 'Điều phối viên hoàn tác về lịch ban đầu',
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Lỗi khi hoàn tác lịch');
      }

      setIsResolved(false);
      setAvailabilityWarning(null);
      showToast('Đã hoàn tác ca về lịch cũ', 'info', 'Hoàn tác');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi hoàn tác';
      setError(msg);
      showToast(msg, 'error', 'Lỗi hoàn tác');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimeOnly = (isoString?: string) => {
    if (!isoString) return '--:--';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '--:--';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <div className="u110c-container" data-clear={isResolved}>
      <div className="u110c-header">
        <div className="flex items-center gap-2">
          <CalendarClock size={16} className={isResolved ? 'text-emerald-400' : 'text-amber-400'} />
          <h4 className="font-bold text-sm text-[var(--fp-text-primary)]">
            Xử lý xung đột ca làm việc (Shift Conflict Resolver)
          </h4>
        </div>
        <span className={`u110c-status-badge ${isResolved ? 'resolved' : fixedShift ? 'conflict' : 'resolved'}`}>
          {isResolved ? (
            <>
              <CheckCircle2 size={12} /> Đã giải quyết
            </>
          ) : fixedShift ? (
            <>
              <AlertCircle size={12} /> Trùng ca
            </>
          ) : (
            <>
              <CheckCircle2 size={12} /> Không xung đột
            </>
          )}
        </span>
      </div>

      <p className="text-xs text-[var(--fp-text-muted)] mb-3">
        Kiểm tra xung đột ca làm việc thời gian thực và dời ca tự động thông qua máy chủ backend có kiểm tra giờ rảnh.
      </p>

      {error && (
        <div className="mb-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {availabilityWarning && (
        <div className="mb-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs flex items-center gap-2">
          <Clock size={14} className="shrink-0" />
          <span>{availabilityWarning}</span>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="h-40 bg-[var(--fp-bg-card)] rounded-xl flex items-center justify-center">
          <Loader2 size={24} className="animate-spin text-[var(--fp-accent)]" />
        </div>
      ) : totalShiftsCount === 0 ? (
        /* Empty State: Chưa có ca nào trong khoảng thời gian này */
        <div className="p-8 text-center flex flex-col items-center justify-center rounded-xl bg-[var(--fp-bg-card)]/50 border border-[var(--fp-border)]">
          <CalendarClock size={28} className="mb-2 text-[var(--fp-text-muted)] opacity-60" />
          <p className="text-xs font-bold text-[var(--fp-text-primary)]">
            Chưa có ca nào trong khoảng thời gian này
          </p>
          <p className="text-[11px] mt-1 text-[var(--fp-text-muted)]">
            Không tìm thấy ca làm việc nào trong tuần của nhân sự được chọn.
          </p>
        </div>
      ) : !fixedShift ? (
        /* State: Có ca nhưng không có xung đột */
        <div className="p-6 text-center flex flex-col items-center justify-center rounded-xl bg-emerald-500/5 border border-emerald-500/20">
          <CheckCircle2 size={26} className="mb-2 text-emerald-400" />
          <p className="text-xs font-bold text-emerald-400">
            Lịch làm việc đồng bộ, không có xung đột
          </p>
          <p className="text-[11px] mt-1 text-[var(--fp-text-muted)]">
            Tất cả {totalShiftsCount} ca làm việc trong tuần đều có khung giờ tách biệt rõ ràng.
          </p>
        </div>
      ) : (
        /* State: Có 2 ca xung đột cần giải quyết */
        <>
          <div className="u110c-timeline-box relative">
            <div className="u110c-ticks">
              <span>{formatTimeOnly(fixedShift.startTime)}</span>
              <span>{formatTimeOnly(movingShift?.startTime)}</span>
              <span>{formatTimeOnly(fixedShift.endTime)}</span>
              <span>{displayStr.split('–')[1]?.trim() || ''}</span>
            </div>

            {/* Khối chồng lấn cảnh báo */}
            {!isResolved && <div className="u110c-overlap" title="Xung đột trùng lấn thời gian" />}

            {/* Ca 1: Cố định */}
            <div className="u110c-event u110c-fixed">
              <span className="font-bold truncate">{fixedShift.title}</span>
              <span className="text-[10px] opacity-80">
                {formatTimeOnly(fixedShift.startTime)} – {formatTimeOnly(fixedShift.endTime)}
              </span>
            </div>

            {/* Ca 2: Di chuyển */}
            <div className={`u110c-event u110c-move ${isResolved ? 'shifted' : ''}`}>
              <span className="font-bold truncate">{movingShift?.title}</span>
              <span className="text-[10px] opacity-80">
                {isResolved
                  ? displayStr
                  : `${formatTimeOnly(movingShift?.startTime)} – ${formatTimeOnly(movingShift?.endTime)}`}
              </span>
            </div>
          </div>

          {/* Action Button */}
          <div className="mt-4 flex items-center justify-between">
            <span className="text-xs text-[var(--fp-text-muted)]">
              {isResolved ? `✓ Đã dời sang ${displayStr} (Đồng bộ DB)` : '⚠ Trùng lấn thời gian'}
            </span>

            <button
              type="button"
              onClick={handleResolveClick}
              disabled={loading || submitting}
              className={`u110c-resolve-btn ${isResolved ? 'undo' : 'resolve'} disabled:opacity-50`}
              aria-pressed={isResolved}
            >
              {submitting ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Đang xử lý...
                </>
              ) : isResolved ? (
                <>
                  <Undo2 size={13} /> Hoàn tác lịch cũ
                </>
              ) : (
                <>
                  Dời ca sang {displayStr.split('–')[0]?.trim() || 'giờ mới'} <ArrowRight size={13} />
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* Hộp xác nhận dời ca (Bắt buộc theo ràng buộc người dùng) */}
      {showConfirmModal && movingShift && (
        <div className="u110c-modal-backdrop" onClick={() => setShowConfirmModal(false)}>
          <div className="u110c-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5 text-amber-400 mb-2">
              <ShieldAlert size={20} />
              <h5 className="font-bold text-sm text-[var(--fp-text-primary)]">
                Xác nhận tự động dời ca làm việc
              </h5>
            </div>
            <p className="text-xs text-[var(--fp-text-secondary)] leading-relaxed mb-4">
              Bạn có chắc chắn muốn dời ca <strong>&ldquo;{movingShift.title}&rdquo;</strong> sang khung giờ <strong>{displayStr}</strong>?
              <br />
              <span className="text-[11px] text-[var(--fp-text-muted)] block mt-1.5">
                Máy chủ sẽ tự động kiểm tra xung đột với các ca khác và xác thực khung giờ rảnh đã đăng ký trước khi lưu thay đổi vào cơ sở dữ liệu.
              </span>
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={submitting}
                className="px-3 py-1.5 text-xs rounded-lg border border-[var(--fp-border)] text-[var(--fp-text-muted)] hover:bg-[var(--fp-bg-card)] disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmMove}
                disabled={submitting}
                className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[var(--fp-accent)] text-white hover:bg-[var(--fp-accent-hover)] transition-colors shadow-sm disabled:opacity-50 flex items-center gap-1"
              >
                {submitting ? (
                  <>
                    <Loader2 size={12} className="animate-spin" /> Đang lưu...
                  </>
                ) : (
                  'Xác nhận dời ca'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LucianScheduleConflictResolver;
