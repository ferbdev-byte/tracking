'use client';

import { X, BookOpen, Mail, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { BRANDING } from '@/config/branding';
import '@/components/calm/dialogs/calm-dialogs.css';

/** Nội dung modal Hỗ trợ (SH-200…203) — thuần, test được; container bọc portal + backdrop. */
export function SupportModalView({ onClose, supportEmail }: { onClose: () => void; supportEmail: string }) {
  const hasSupportEmail = Boolean(supportEmail && supportEmail.trim().length > 0);

  return (
    <div className="calm-dlg calm-dlg--md" role="dialog" aria-modal="true" aria-labelledby="support-modal-title">
      {/* Header */}
      <div className="calm-dlg-h">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 id="support-modal-title" className="calm-dlg-title">Hỗ trợ & Tài liệu</h2>
          <span className="calm-dlg-sub">Trung tâm trợ giúp {BRANDING.name}</span>
        </div>
        <button type="button" onClick={onClose} className="calm-dlg-x" aria-label="Đóng hỗ trợ">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {/* Body */}
      <div className="calm-dlg-b">
        {/* Tài liệu nội bộ (SH-201: link /help, đóng modal — không gate vai trò, giữ nguyên) */}
        <Link href="/help" onClick={onClose} className="calm-dlg-card">
          <span className="calm-dlg-icon calm-dlg-icon--info" aria-hidden="true"><BookOpen size={18} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="calm-dlg-strong">Tài liệu hướng dẫn nội bộ</span>
            <span className="calm-dlg-muted" style={{ display: 'block' }}>Xem cẩm nang sử dụng chi tiết từng màn hình: Geofence, đối soát, chấm công, xuất Excel và quy tắc tính giờ.</span>
          </span>
        </Link>

        {/* Phiên bản hệ thống (SH-202) */}
        <div className="calm-dlg-card calm-dlg-card--row">
          <span className="calm-dlg-icon" aria-hidden="true"><ShieldCheck size={18} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="calm-dlg-strong">Hệ thống {BRANDING.name}</span>
            <span className="calm-dlg-muted" style={{ display: 'block' }}>
              Phiên bản: <span className="calm-dlg-mono" style={{ color: 'var(--calm-ink)' }}>v{BRANDING.version}</span> · Múi giờ: <span style={{ color: 'var(--calm-ink)', fontWeight: 600 }}>Asia/Ho_Chi_Minh</span>
            </span>
            <span className="calm-dlg-muted" style={{ display: 'block' }}>Nền tảng giám sát hiện trường & định vị nhân viên doanh nghiệp.</span>
          </span>
        </div>

        {/* Kênh hỗ trợ (SH-203): chỉ khi NEXT_PUBLIC_SUPPORT_EMAIL khác rỗng */}
        {hasSupportEmail && (
          <a href={`mailto:${supportEmail}`} className="calm-dlg-card">
            <span className="calm-dlg-icon calm-dlg-icon--ok" aria-hidden="true"><Mail size={18} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="calm-dlg-strong">Kênh Hỗ trợ Kỹ thuật</span>
              <span className="calm-dlg-muted" style={{ display: 'block' }}>Gửi phản hồi sự cố hoặc yêu cầu hỗ trợ trực tiếp tới đội ngũ kỹ thuật của tổ chức.</span>
              <span style={{ display: 'block', color: 'var(--calm-navy)', fontWeight: 600, marginTop: 2 }}>{supportEmail}</span>
            </span>
          </a>
        )}
      </div>
    </div>
  );
}

/** Modal Hỗ trợ & Tài liệu (SH-200): X + nền đóng; không Esc. Portal → body, tự mang class fp-calm để đọc token sáng. */
export default function SupportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fp-calm calm-dlg-root">
      <div className="calm-dlg-backdrop" onClick={onClose} aria-hidden="true" />
      <SupportModalView onClose={onClose} supportEmail={BRANDING.supportEmail} />
    </div>,
    document.body
  );
}
