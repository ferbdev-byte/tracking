'use client';

import React, { useEffect, useRef, useState } from 'react';
import { roleLabel } from './roleLabel';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, HelpCircle, Home, LogOut, MonitorSmartphone, Search, Settings, ShieldCheck } from '@/icons';
import { getUserInfo, logoutCurrentSession } from '@/lib/auth';
import NotificationCenter from '@/components/NotificationCenter';
import MySessionsDialog from '@/components/MySessionsDialog';
import TwoFactorDialog from '@/components/TwoFactorDialog';
import SettingsModal from '@/components/SettingsModal';
import SupportModal from '@/components/SupportModal';
import { getMonogram } from './monogram';
import { NAV_ITEMS, isRailItemActive } from '@/config/navItems';
import './calm-header.css';

/** Tiêu đề route (SH-052) — giữ nguyên bảng của Header.tsx; `/accounting/*` rơi về "Kế toán nội bộ". */
export const ROUTE_TITLES: Record<string, string> = {
  '/': 'Bảng điều khiển',
  '/accounting': 'Kế toán nội bộ',
  '/timesheets': 'Công & Lương',
  '/payroll': 'Công & Lương',
  '/leaves': 'Đơn nghỉ phép',
  '/reports': 'Báo cáo',
  '/organization': 'Phòng ban & Đội nhóm',
  '/accounts': 'Tài khoản',
  '/employees': 'Nhân viên',
  '/audit-log': 'Nhật ký',
  '/website': 'Website',
  '/gallery': 'Thư viện ảnh',
  '/contracts': 'Hồ sơ và hợp đồng',
  '/help': 'Hướng dẫn',
  '/it-guides': 'Hướng dẫn kỹ thuật',
  '/sessions': 'Phiên đăng nhập',
  '/system-health': 'Hệ thống',
  '/reconciliation': 'Đối soát',
  '/dev': 'Dev',
};

export function getRouteTitle(pathname: string): string {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  const root = `/${pathname.split('/')[1] ?? ''}`;
  return ROUTE_TITLES[root] ?? 'Bảng điều khiển';
}

export type AccountMenuAction = 'settings' | 'support' | 'sessions' | 'twofactor' | 'logout';

export const ACCOUNT_MENU_ITEMS: Array<{ action: AccountMenuAction; label: string; icon: React.ElementType }> = [
  { action: 'settings', label: 'Cài đặt hệ thống', icon: Settings },
  { action: 'support', label: 'Hỗ trợ & Tài liệu', icon: HelpCircle },
  { action: 'sessions', label: 'Thiết bị & phiên đăng nhập', icon: MonitorSmartphone },
  { action: 'twofactor', label: 'Mã hai lớp khi đăng nhập', icon: ShieldCheck },
  { action: 'logout', label: 'Đăng xuất', icon: LogOut },
];

/** Màu avatar theo vai trò (thay ảnh admin-icon.png / dev-icon.png bằng ô màu theo prototype). */
export function getRoleAvatarTone(role: string | undefined | null): 'super' | 'it' | 'default' {
  if (role === 'SUPER_ADMIN') return 'super';
  if (role === 'IT') return 'it';
  return 'default';
}

/** Menu tài khoản 4 mục (SH-058…SH-061), thuần — đóng/mở do CalmHeader điều khiển. */
export function CalmAccountMenu({ open, onSelect }: { open: boolean; onSelect: (action: AccountMenuAction) => void }) {
  if (!open) return null;
  return (
    <div role="menu" aria-label="Tài khoản" className="calm-account-menu">
      {ACCOUNT_MENU_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.action}
            type="button"
            role="menuitem"
            onClick={() => onSelect(item.action)}
            className={`calm-account-menu-item${item.action === 'logout' ? ' danger' : ''}`}
          >
            <Icon size={16} aria-hidden="true" />
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Header (Calm Enterprise · PageHeader): tiêu đề route, tìm kiếm nhanh (desktop + mobile), chỉ báo real-time,
 * trung tâm thông báo (giữ nguyên NotificationCenter), menu tài khoản. Dính trên cùng, z-index 4000.
 */
export function CalmHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [userInfo, setUserInfo] = useState<{ username: string; role: string } | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [showTwoFactor, setShowTwoFactor] = useState(false);
  // Máy chủ gắn totpReminder khi SUPER_ADMIN, ACCOUNTANT đăng nhập mà chưa bật mã hai lớp: nhắc, không chặn
  const [remindTotp, setRemindTotp] = useState(false);
  useEffect(() => { setRemindTotp(sessionStorage.getItem('nhac-ma-hai-lop') === '1'); }, []);
  const profileRef = useRef<HTMLDivElement>(null);

  // Đọc một lần sau khi mount (như Header.tsx hôm nay: không phản ứng đổi tài khoản)
  useEffect(() => {
    setUserInfo(getUserInfo());
  }, []);

  useEffect(() => {
    if (!isProfileOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsProfileOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isProfileOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMenuSelect = (action: AccountMenuAction) => {
    setIsProfileOpen(false);
    if (action === 'settings') setShowSettings(true);
    else if (action === 'support') setShowSupport(true);
    else if (action === 'sessions') setShowSessions(true);
    else if (action === 'twofactor') setShowTwoFactor(true);
    else if (action === 'logout') {
      // Đường duy nhất thu hồi phiên máy chủ (SH-061)
      void logoutCurrentSession().finally(() => { window.location.href = '/login'; });
    }
  };

  const username = userInfo?.username || 'Admin';
  const role = userInfo?.role || 'ADMIN';
  const tone = getRoleAvatarTone(userInfo?.role);
  const homeHref = userInfo?.role === 'ACCOUNTANT' ? '/accounting' : '/';
  // Biểu tượng của mục menu đang mở, đặt cạnh tiêu đề (cùng biểu tượng với menu trái)
  const SectionIcon = NAV_ITEMS.find((item) => isRailItemActive(item.href, pathname))?.icon;

  return (
    <header className="calm-header">
      {/* Trái: Về Trang chủ (mobile) + tiêu đề */}
      <div className="calm-header-left">
        {pathname !== homeHref && (
          <button
            type="button"
            onClick={() => router.push(homeHref)}
            className="calm-header-iconbtn calm-only-mobile"
            title="Về Trang chủ"
            aria-label="Về Trang chủ"
          >
            <Home size={20} aria-hidden="true" />
          </button>
        )}
        {SectionIcon && (
          <span className="calm-header-section-icon calm-only-desktop" aria-hidden="true">
            <SectionIcon size={18} strokeWidth={1.75} />
          </span>
        )}
        <div className="calm-header-titles">
          <h1 className="calm-header-title">{getRouteTitle(pathname)}</h1>
        </div>
      </div>

      {/* Phải: tìm kiếm, real-time, thông báo, tài khoản */}
      <div className="calm-header-actions">
        {/* Tìm kiếm nhanh trên máy tính nằm ở menu trái (CalmRail); điện thoại giữ nút biểu tượng ở đây */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
          className="calm-header-iconbtn calm-only-mobile"
          title="Tìm kiếm & Điều hướng (Ctrl+K)"
          aria-label="Mở tìm kiếm nhanh"
        >
          <Search size={20} aria-hidden="true" />
        </button>

        {/* Chỉ báo real-time: tĩnh như hôm nay (SH-055, chưa gắn isConnected) */}
        <span className="calm-header-live" title="Hệ thống Real-time đang hoạt động" role="img" aria-label="Real-time đang hoạt động">
          <Activity size={20} className="ekg-monitor" aria-hidden="true" />
        </span>

        <NotificationCenter />

        <div className="calm-header-account" ref={profileRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={isProfileOpen}
            aria-label="Menu tài khoản"
            className="calm-header-accountbtn"
            title={`${username} · ${roleLabel(role)}`}
          >
            <span className={`calm-avatar calm-avatar--${tone}`} aria-hidden="true">{getMonogram(username)}</span>
            <span className="calm-header-user">
              <span className="calm-header-user-name">{username}</span>
              <span className="calm-header-user-role">{roleLabel(role)}</span>
            </span>
          </button>
          <CalmAccountMenu open={isProfileOpen} onSelect={handleMenuSelect} />
        </div>
      </div>

      <MySessionsDialog open={showSessions} onClose={() => setShowSessions(false)} />
      <TwoFactorDialog open={showTwoFactor} onClose={() => { setShowTwoFactor(false); setRemindTotp(false); }} />
      {/* B121: rendered on <body>; inside the header it was clipped and never seen */}
      {remindTotp && !showTwoFactor && createPortal(
        <div role="status" className="fp-calm" style={{ position: 'fixed', left: 16, right: 16, bottom: 16, zIndex: 60, maxWidth: 560, margin: '0 auto', padding: '12px 16px',
          fontSize: 16, lineHeight: '24px', background: 'var(--calm-surface, #fff)', border: '1px solid var(--calm-border, #d4d4d8)', borderRadius: 12,
          boxShadow: '0 4px 16px rgba(0,0,0,.12)', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ flex: '1 1 240px' }}>Tài khoản của bạn nên bật mã hai lớp để giữ an toàn. Chưa bật vẫn dùng bình thường.</span>
          <button type="button" className="calm-dlg-btn" onClick={() => setShowTwoFactor(true)}>Bật ngay</button>
          <button type="button" className="calm-dlg-btn calm-dlg-btn--sm" onClick={() => { sessionStorage.removeItem('nhac-ma-hai-lop'); setRemindTotp(false); }}>Để sau</button>
        </div>,
        document.body,
      )}
      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} />
      <SupportModal open={showSupport} onClose={() => setShowSupport(false)} />
    </header>
  );
}

export default CalmHeader;
