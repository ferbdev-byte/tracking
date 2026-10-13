'use client';

import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ArrowRight, Undo2, CalendarClock, ShieldAlert } from 'lucide-react';
import './lucian-110-conflict.css';

/**
 * Lucian UX/UI Prompt #110 · Schedule conflict fixer
 * MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#110
 * Ported to React for FieldPulse.
 * Ràng buộc: Thao tác tự động dời ca phải có hộp xác nhận (Confirm Modal).
 * Lưu ý: Chế độ hiển thị tương tác (Client State) do Backend chưa có API dời ca thực tế.
 */

interface LucianScheduleConflictResolverProps {
  fixedShiftTitle?: string;
  fixedShiftTime?: string;
  movingShiftTitle?: string;
  originalTime?: string;
  suggestedTime?: string;
}

export function LucianScheduleConflictResolver({
  fixedShiftTitle = 'Ca kiểm tra trạm BTS (Cố định)',
  fixedShiftTime = '14:00 – 15:00',
  movingShiftTitle = 'Ca bảo trì cáp quang',
  originalTime = '14:30 – 15:30',
  suggestedTime = '15:00 – 16:00',
}: LucianScheduleConflictResolverProps) {
  const [isResolved, setIsResolved] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const handleResolveClick = () => {
    if (isResolved) {
      // Hoàn tác về ban đầu
      setIsResolved(false);
    } else {
      // Yêu cầu xác nhận trước khi dời ca
      setShowConfirmModal(true);
    }
  };

  const handleConfirmMove = () => {
    setIsResolved(true);
    setShowConfirmModal(false);
  };

  return (
    <div className="u110c-container" data-clear={isResolved}>
      <div className="u110c-header">
        <div className="flex items-center gap-2">
          <CalendarClock size={16} className="text-amber-400" />
          <h4 className="font-bold text-sm text-[var(--fp-text-primary)]">
            Phát hiện xung đột ca làm việc (Trùng 30 phút)
          </h4>
        </div>
        <span className={`u110c-status-badge ${isResolved ? 'resolved' : 'conflict'}`}>
          {isResolved ? (
            <>
              <CheckCircle2 size={12} /> Đã giải quyết
            </>
          ) : (
            <>
              <AlertCircle size={12} /> Trùng ca
            </>
          )}
        </span>
      </div>

      <p className="text-xs text-[var(--fp-text-muted)] mb-3">
        Hai ca hiện trường của cùng nhân sự bị chồng lấn thời gian. Dời ca sau sang khung giờ trống liền kề để đảm bảo an toàn vận hành.
      </p>

      {/* Timeline Graphic (110) */}
      <div className="u110c-timeline-box">
        <div className="u110c-ticks">
          <span>14:00</span>
          <span>14:30</span>
          <span>15:00</span>
          <span>15:30</span>
          <span>16:00</span>
        </div>

        {/* Khối chồng lấn cảnh báo */}
        {!isResolved && <div className="u110c-overlap" title="Xung đột trùng lấn 30 phút" />}

        {/* Ca 1: Cố định */}
        <div className="u110c-event u110c-fixed">
          <span className="font-bold truncate">{fixedShiftTitle}</span>
          <span className="text-[10px] opacity-80">{fixedShiftTime}</span>
        </div>

        {/* Ca 2: Di chuyển */}
        <div className={`u110c-event u110c-move ${isResolved ? 'shifted' : ''}`}>
          <span className="font-bold truncate">{movingShiftTitle}</span>
          <span className="text-[10px] opacity-80">
            {isResolved ? suggestedTime : originalTime}
          </span>
        </div>
      </div>

      {/* Action Button */}
      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-[var(--fp-text-muted)]">
          {isResolved ? '✓ Đã dời sang 15:00–16:00 (Hợp lệ)' : '⚠ Trùng từ 14:30 đến 15:00'}
        </span>

        <button
          type="button"
          onClick={handleResolveClick}
          className={`u110c-resolve-btn ${isResolved ? 'undo' : 'resolve'}`}
          aria-pressed={isResolved}
        >
          {isResolved ? (
            <>
              <Undo2 size={13} /> Hoàn tác lịch cũ
            </>
          ) : (
            <>
              Dời ca sang 15:00 <ArrowRight size={13} />
            </>
          )}
        </button>
      </div>

      {/* Hộp xác nhận dời ca (Bắt buộc theo ràng buộc người dùng) */}
      {showConfirmModal && (
        <div className="u110c-modal-backdrop" onClick={() => setShowConfirmModal(false)}>
          <div className="u110c-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5 text-amber-400 mb-2">
              <ShieldAlert size={20} />
              <h5 className="font-bold text-sm text-[var(--fp-text-primary)]">
                Xác nhận tự động dời ca làm việc
              </h5>
            </div>
            <p className="text-xs text-[var(--fp-text-secondary)] leading-relaxed mb-4">
              Bạn có chắc chắn muốn dời ca <strong>&ldquo;{movingShiftTitle}&rdquo;</strong> từ khung giờ <strong>{originalTime}</strong> sang <strong>{suggestedTime}</strong>?
              <br />
              <span className="text-[11px] text-[var(--fp-text-muted)] block mt-1">
                Lưu ý: Thao tác này sẽ áp dụng ngay trên giao diện điều phối ca trực tiếp.
              </span>
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-[var(--fp-border)] text-[var(--fp-text-muted)] hover:bg-[var(--fp-bg-card)]"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmMove}
                className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[var(--fp-accent)] text-white hover:bg-[var(--fp-accent-hover)] transition-colors shadow-sm"
              >
                Xác nhận dời ca
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default LucianScheduleConflictResolver;
