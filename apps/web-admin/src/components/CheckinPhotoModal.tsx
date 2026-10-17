'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Image as ImageIcon, AlertCircle, RefreshCw, Loader2 } from 'lucide-react';
import { authFetch } from '../lib/auth';
import Image from 'next/image';
import { useGSAP, animateModalEnter, gsap, isReducedMotion } from '../lib/motion';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface CheckinPhotoModalProps {
  checkinId: string | null;
  open: boolean;
  onClose: () => void;
}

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

  if (!open) return null;

  return (
    <div 
      ref={modalContainerRef}
      className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[3000] p-4"
    >
      <div className="modal-card bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200/60 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-white shrink-0">
          <h3 className="text-lg font-black text-slate-800 tracking-tight flex items-center gap-2">
            <ImageIcon size={20} className="text-blue-500" /> 
            Ảnh Check-in
          </h3>
          <button 
            onClick={onClose} 
            className="text-slate-400 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 p-2 rounded-xl transition-colors"
          >
            <X size={20} strokeWidth={2.5} />
          </button>
        </div>
        
        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 p-6 flex flex-col items-center justify-center min-h-[300px]">
          
          {loading && (
            <div className="flex flex-col items-center justify-center text-slate-400 gap-3">
              <Loader2 size={32} className="animate-spin text-blue-500" />
              <p className="text-sm font-medium">Đang tải ảnh...</p>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center justify-center text-center max-w-sm">
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center text-red-500 mb-4 border-4 border-white shadow-sm">
                <AlertCircle size={32} />
              </div>
              <h4 className="text-base font-bold text-slate-800 mb-2">Lỗi tải ảnh</h4>
              <p className="text-sm text-slate-500 mb-6">{error}</p>
              <button 
                onClick={fetchPhotoUrl}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl font-bold transition-colors text-sm shadow-md"
              >
                <RefreshCw size={16} /> Thử tải lại
              </button>
            </div>
          )}

          {!loading && !error && photoUrl && (
            <div className="relative w-full h-full flex items-center justify-center rounded-xl overflow-hidden bg-black/5">
              {!imageError ? (
                <div className="relative w-full h-[60vh]">
                  <Image 
                    src={photoUrl} 
                    alt="Check-in" 
                    fill
                    className="object-contain rounded-lg shadow-sm"
                    sizes="(max-width: 768px) 100vw, 800px"
                    onError={() => setImageError(true)}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center p-8 bg-white rounded-2xl shadow-sm border border-slate-200">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 mb-4 border-4 border-white shadow-sm">
                    <ImageIcon size={32} />
                  </div>
                  <p className="text-sm font-bold text-slate-700">Ảnh không khả dụng hoặc đã bị xóa.</p>
                  <p className="text-xs text-slate-400 mt-1">Liên kết có thể đã hết hạn hoặc ảnh không tồn tại.</p>
                </div>
              )}
            </div>
          )}
          
        </div>
      </div>
    </div>
  );
}
