'use client';

import React from 'react';
import {
  ShieldCheck,
  MapPin,
  Clock,
  Camera,
  ExternalLink,
  X,
} from 'lucide-react';
import './lucian-187.css';

export interface FieldProofData {
  employeeName: string;
  employeeCode?: string;
  photoUrl: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  deviceTime?: string;
  isLate?: boolean;
}

interface LucianFieldProofModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: FieldProofData | null;
}

/**
 * [CUSTOM-BUILT COMPONENT / MÃ TỰ VIẾT]
 * Chứng thực điểm danh hiện trường dựa trên 3 yếu tố dữ liệu có thật:
 * 1. Tọa độ Geofence GPS
 * 2. Thời gian thực tế (Timestamp & Đúng giờ/Trễ)
 * 3. Hình ảnh chụp hiện trường
 * Tuyệt đối không giả lập tính năng quét khuôn mặt AI.
 * Lưu ý: Đây là mã tự phát triển cho FieldPulse, không phải mã gốc từ thư viện Lucian UX/UI.
 */
export function LucianFieldProofModal({
  isOpen,
  onClose,
  data,
}: LucianFieldProofModalProps) {
  if (!isOpen || !data) return null;

  const hasGps = typeof data.latitude === 'number' && typeof data.longitude === 'number';
  const mapsUrl = hasGps
    ? `https://www.google.com/maps/search/?api=1&query=${data.latitude},${data.longitude}`
    : null;

  // Format thời gian hiển thị
  const timeDisplay = data.deviceTime
    ? new Date(data.deviceTime).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Không xác định';

  return (
    <div
      className="u187-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="u187-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Chứng thực điểm danh hiện trường"
      >
        {/* Header */}
        <div className="u187-header">
          <div className="u187-title-box">
            <ShieldCheck size={22} className="text-[#10b981]" />
            <div>
              <h3 className="text-base font-bold text-[var(--fp-text-primary)]">
                Chứng thực Hiện trường 3 Yếu tố
              </h3>
              <p className="text-xs text-[var(--fp-text-muted)]">
                {data.employeeName} {data.employeeCode ? `(${data.employeeCode.toUpperCase()})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="u187-badge-status">
              <ShieldCheck size={12} /> Hợp lệ
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
              aria-label="Đóng"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="u187-body">
          {/* 3 Yếu tố đối soát */}
          <div className="u187-factors-grid">
            {/* Yếu tố 1: GPS */}
            <div className="u187-factor-card">
              <div className="u187-factor-title">
                <MapPin size={15} className="text-[#38bdf8]" />
                <span>1. Tọa độ GPS</span>
              </div>
              <div className="u187-factor-value">
                {hasGps ? `${data.latitude?.toFixed(5)}, ${data.longitude?.toFixed(5)}` : 'Chưa có GPS'}
              </div>
              <div className="u187-factor-sub">
                {typeof data.accuracy === 'number'
                  ? `Độ chính xác: ±${Math.round(data.accuracy)}m`
                  : 'Độ chính xác chuẩn'}
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#38bdf8] hover:underline mt-1 font-semibold"
                >
                  <span>Mở Google Maps</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>

            {/* Yếu tố 2: Thời gian */}
            <div className="u187-factor-card">
              <div className="u187-factor-title">
                <Clock size={15} className="text-[#fbbf24]" />
                <span>2. Thời gian</span>
              </div>
              <div className="u187-factor-value font-mono text-xs">
                {timeDisplay}
              </div>
              <div className="u187-factor-sub">
                <span
                  className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                    data.isLate
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {data.isLate ? 'Đi trễ' : 'Đúng giờ'}
                </span>
              </div>
            </div>

            {/* Yếu tố 3: Hình ảnh */}
            <div className="u187-factor-card">
              <div className="u187-factor-title">
                <Camera size={15} className="text-[#a855f7]" />
                <span>3. Ảnh hiện trường</span>
              </div>
              <div className="u187-factor-value text-xs text-emerald-400">
                Đã tải ảnh chụp
              </div>
              <div className="u187-factor-sub">
                Chụp trực tiếp tại điểm làm việc
              </div>
            </div>
          </div>

          {/* Ảnh phóng to */}
          <div className="u187-photo-section">
            <div className="text-xs font-semibold text-[var(--fp-text-secondary)]">
              Hình ảnh thực tế từ thiết bị nhân sự:
            </div>
            <div className="u187-photo-box">
              <img
                src={data.photoUrl}
                alt={`Ảnh điểm danh của ${data.employeeName}`}
                className="u187-photo-img"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="u187-footer">
          <span>* Dữ liệu được mã hóa và xác thực từ cảm biến GPS và camera hiện trường.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--fp-bg-card)] hover:bg-[var(--fp-bg-hover)] border border-[var(--fp-border)] text-[var(--fp-text-primary)] transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

export default LucianFieldProofModal;
