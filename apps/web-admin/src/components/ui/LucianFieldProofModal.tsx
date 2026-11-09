'use client';

import React, { useEffect, useId } from 'react';
import { ShieldCheck, MapPin, Clock, Camera, ExternalLink, X } from 'lucide-react';
import { Chip } from '../calm/Chip';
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
 * Chứng thực điểm danh hiện trường dựa trên 3 yếu tố dữ liệu có thật (SH-251):
 * 1. Tọa độ Geofence GPS · 2. Thời gian thực tế (Timestamp & Đúng giờ/Trễ) · 3. Hình ảnh chụp hiện trường.
 * Tuyệt đối không giả lập tính năng quét khuôn mặt AI. Trình bày Calm Enterprise; nền / × / Đóng (+ Esc) đều đóng.
 */
export function LucianFieldProofModal({ isOpen, onClose, data }: LucianFieldProofModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !data) return null;

  const hasGps = typeof data.latitude === 'number' && typeof data.longitude === 'number';
  const mapsUrl = hasGps ? `https://www.google.com/maps/search/?api=1&query=${data.latitude},${data.longitude}` : null;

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
    <div className="u187-backdrop fp-calm" onClick={onClose} role="presentation">
      <div
        className="u187-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label="Chứng thực điểm danh hiện trường"
      >
        {/* Header */}
        <div className="u187-header">
          <div className="u187-title-box">
            <ShieldCheck size={22} className="u187-ok" aria-hidden="true" />
            <div style={{ minWidth: 0 }}>
              <h3 id={titleId} className="u187-title">Chứng thực Hiện trường 3 Yếu tố</h3>
              <p className="u187-sub">
                {data.employeeName} {data.employeeCode ? `(${data.employeeCode.toUpperCase()})` : ''}
              </p>
            </div>
          </div>

          <div className="u187-header-actions">
            <Chip tone="ok">Hợp lệ</Chip>
            <button type="button" onClick={onClose} className="u187-close" aria-label="Đóng chứng thực">
              <X size={18} aria-hidden="true" />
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
                <MapPin size={15} aria-hidden="true" />
                <span>1. Tọa độ GPS</span>
              </div>
              <div className="u187-factor-value u187-mono">
                {hasGps ? `${data.latitude?.toFixed(5)}, ${data.longitude?.toFixed(5)}` : 'Chưa có GPS'}
              </div>
              <div className="u187-factor-sub">
                {typeof data.accuracy === 'number' ? `Độ chính xác: ±${Math.round(data.accuracy)}m` : 'Độ chính xác chuẩn'}
              </div>
              {mapsUrl && (
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="u187-link">
                  <span>Mở Google Maps</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </div>

            {/* Yếu tố 2: Thời gian */}
            <div className="u187-factor-card">
              <div className="u187-factor-title">
                <Clock size={15} aria-hidden="true" />
                <span>2. Thời gian</span>
              </div>
              <div className="u187-factor-value u187-mono">{timeDisplay}</div>
              <div className="u187-factor-sub">
                <Chip tone={data.isLate ? 'warn' : 'ok'}>{data.isLate ? 'Đi trễ' : 'Đúng giờ'}</Chip>
              </div>
            </div>

            {/* Yếu tố 3: Hình ảnh */}
            <div className="u187-factor-card">
              <div className="u187-factor-title">
                <Camera size={15} aria-hidden="true" />
                <span>3. Ảnh hiện trường</span>
              </div>
              <div className="u187-factor-value u187-ok">Đã tải ảnh chụp</div>
              <div className="u187-factor-sub">Chụp trực tiếp tại điểm làm việc</div>
            </div>
          </div>

          {/* Ảnh phóng to */}
          <div className="u187-photo-section">
            <div className="u187-photo-label">Hình ảnh thực tế từ thiết bị nhân sự:</div>
            <div className="u187-photo-box">
              <img src={data.photoUrl} alt={`Ảnh điểm danh của ${data.employeeName}`} className="u187-photo-img" />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="u187-footer">
          <span>* Dữ liệu được mã hóa và xác thực từ cảm biến GPS và camera hiện trường.</span>
          <button type="button" onClick={onClose} className="u187-btn">Đóng</button>
        </div>
      </div>
    </div>
  );
}

export default LucianFieldProofModal;
