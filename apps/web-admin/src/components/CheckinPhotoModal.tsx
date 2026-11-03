'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Image as ImageIcon, AlertCircle, RefreshCw, Loader2 } from 'lucide-react';
import { authFetch } from '../lib/auth';
import Image from 'next/image';
import { useGSAP, animateModalEnter, gsap, isReducedMotion } from '../lib/motion';
import { CalmDialog } from './calm/dashboard/CalmDialog';
import './calm/dashboard/calm-dashboard.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface CheckinPhotoModalProps {
  checkinId: string | null;
  open: boolean;
  onClose: () => void;
}

/** DB-240/241 · modal "Ảnh Check-in" dùng chung cho feed, drawer và trang nhân viên. */
export default function CheckinPhotoModal({ checkinId, open, onClose }: CheckinPhotoModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const modalContainerRef = useRef<HTMLDivElement>(null);

  const fetchPhotoUrl = async () => {
    if (!checkinId) return;

    setLoading(true);
    setError(null);
    setPhotoUrl(null);
    setImageError(false);

    try {
      const res = await authFetch(`${API_URL}/api/v1/files/checkins/${checkinId}/url`);

      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Ảnh không khả dụng hoặc đã bị xóa.');
        } else if (res.status === 403) {
          throw new Error('Bạn không có quyền xem ảnh này.');
        }
        throw new Error('Không thể tải ảnh. Vui lòng thử lại sau.');
      }

      const data = await res.json();
      if (data.success && data.url) {
        setPhotoUrl(data.url.startsWith('/') ? `${API_URL}${data.url}` : data.url);
      } else {
        throw new Error('Dữ liệu trả về không hợp lệ.');
      }
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && checkinId) {
      fetchPhotoUrl();
    } else {
      // Clean up when closed
      setPhotoUrl(null);
      setError(null);
      setImageError(false);
    }
  }, [open, checkinId]);

  useGSAP(() => {
    if (open && modalContainerRef.current) {
      const card = modalContainerRef.current.querySelector('.modal-card');
      if (card) animateModalEnter(card);
      if (isReducedMotion()) {
        gsap.set(modalContainerRef.current, { autoAlpha: 1, clearProps: 'opacity,visibility' });
      } else {
        gsap.fromTo(
          modalContainerRef.current,
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.2, ease: 'power2.out', overwrite: 'auto', clearProps: 'opacity,visibility' }
        );
      }
    }
  }, { scope: modalContainerRef, dependencies: [open] });

  return (
    <CalmDialog
      open={open}
      onClose={onClose}
      title={<><ImageIcon size={20} aria-hidden="true" style={{ color: 'var(--calm-navy)' }} /> Ảnh Check-in</>}
      closeLabel="Đóng ảnh check-in"
      width={720}
      panelClassName="modal-card"
      containerRef={modalContainerRef}
    >
      {loading && (
        <div className="calm-photo-center" role="status" aria-busy="true">
          <Loader2 size={32} className="animate-spin" aria-hidden="true" style={{ color: 'var(--calm-navy)' }} />
          <p style={{ margin: 0, fontWeight: 500 }}>Đang tải ảnh...</p>
        </div>
      )}

      {!loading && error && (
        <div className="calm-card calm-photo-center" role="alert" style={{ borderColor: 'var(--calm-danger-text)', padding: 16 }}>
          <AlertCircle size={28} aria-hidden="true" style={{ color: 'var(--calm-danger-text)' }} />
          <h3 style={{ margin: 0, fontSize: 16, lineHeight: '24px', fontWeight: 600, color: 'var(--calm-danger-text)' }}>Lỗi tải ảnh</h3>
          <p style={{ margin: 0 }}>{error}</p>
          <button
            type="button"
            onClick={fetchPhotoUrl}
            className="calm-btn"
          >
            <RefreshCw size={16} aria-hidden="true" /> Thử tải lại
          </button>
        </div>
      )}

      {!loading && !error && photoUrl && (
        !imageError ? (
          <div className="calm-photo-box">
            <Image
              src={photoUrl}
              alt="Check-in"
              fill
              className="object-contain"
              sizes="(max-width: 768px) 100vw, 800px"
              onError={() => setImageError(true)}
            />
          </div>
        ) : (
          <div className="calm-card calm-photo-center" style={{ padding: 24 }}>
            <ImageIcon size={28} aria-hidden="true" />
            <p style={{ margin: 0, fontWeight: 600, color: 'var(--calm-ink)' }}>Ảnh không khả dụng hoặc đã bị xóa.</p>
            <p className="calm-small" style={{ margin: 0 }}>Liên kết có thể đã hết hạn hoặc ảnh không tồn tại.</p>
          </div>
        )
      )}
    </CalmDialog>
  );
}
