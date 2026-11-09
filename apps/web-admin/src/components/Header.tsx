'use client';

import { Search, User, Activity, Settings, HelpCircle, LogOut, Home, MonitorSmartphone } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getUserInfo, logoutCurrentSession } from '@/lib/auth';
import MySessionsDialog from './MySessionsDialog';
import { useGSAP, animateDropdownEnter } from '@/lib/motion';
import SettingsModal from './SettingsModal';
import SupportModal from './SupportModal';
import NotificationCenter from './NotificationCenter';

const ROUTE_TITLES: Record<string, string> = {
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
  '/gallery': 'Thư viện ảnh',
  '/help': 'Hướng dẫn',
  '/it-guides': 'Hướng dẫn kỹ thuật',
  '/sessions': 'Phiên đăng nhập',
  '/system-health': 'Hệ thống',
  '/reconciliation': 'Đối soát',
  '/dev': 'Dev',
};

function getRouteTitle(pathname: string): string {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  const root = `/${pathname.split('/')[1] ?? ''}`;
  return ROUTE_TITLES[root] ?? 'Bảng điều khiển';
}

export default function Header() {
  const [userInfo] = useState<{username: string, role: string} | null>(() => {
    if (typeof window !== 'undefined') {
      return getUserInfo();
    }
    return null;
  });
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();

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

  useGSAP(() => {
    if (isProfileOpen && profileRef.current) {
      const dropdown = profileRef.current.querySelector('.profile-dropdown');
      if (dropdown) animateDropdownEnter(dropdown);
    }
  }, { scope: profileRef, dependencies: [isProfileOpen] });

  return (
    <header className="sticky top-0 z-[4000] border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]/80 px-4 sm:px-6 h-16 shrink-0 flex items-center justify-between">
      {/* Left / Breadcrumb area */}
      <div className="flex items-center gap-2 shrink min-w-0">
        {pathname !== '/' && (
          <button 
            onClick={() => router.push('/')}
            className="md:hidden flex items-center justify-center w-11 h-11 -ml-2 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] rounded-xl transition-colors cursor-pointer"
            title="Về Trang chủ"
            aria-label="Về Trang chủ"
          >
            <Home size={18} strokeWidth={2.5} />
          </button>
        )}
        <div className="flex flex-col min-w-0 leading-tight">
          <span className="hidden sm:block text-[11px] font-mono font-medium tracking-[.13em] uppercase text-[var(--fp-text-muted)]">Không gian làm việc</span>
          <span className="text-sm font-semibold tracking-tight text-[var(--fp-text-primary)] truncate">{getRouteTitle(pathname)}</span>
        </div>
      </div>

      {/* Right / Actions */}
      <div className="flex items-center gap-4">
        {/* Search / Command Palette Trigger (Desktop) */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
          aria-label="Mở tìm kiếm nhanh"
          className="hidden md:flex items-center gap-2 h-10 w-60 bg-[var(--fp-bg-panel)] hover:bg-[var(--fp-bg-hover)] border border-[var(--fp-border)] hover:border-[var(--fp-border-strong)] rounded-full px-3 text-sm text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] transition-all cursor-pointer group"
          title="Tìm kiếm nhanh hoặc gõ lệnh (Ctrl+K)"
        >
          <Search size={15} className="text-[var(--fp-text-muted)] group-hover:text-[var(--fp-accent)] transition-colors shrink-0" />
          <span className="flex-1 text-left text-xs truncate">Tìm kiếm nhanh...</span>
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono font-bold text-[var(--fp-text-muted)] bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded shadow-sm">
            Ctrl K
          </kbd>
        </button>

        {/* Search Trigger (Mobile) */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
          className="md:hidden flex items-center justify-center w-11 h-11 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] rounded-xl transition-colors cursor-pointer"
          title="Tìm kiếm & Điều hướng (Ctrl+K)"
          aria-label="Mở tìm kiếm nhanh"
        >
          <Search size={18} />
        </button>

        {/* System Heartbeat (Live Status) */}
        <div
          className="relative w-9 h-9 flex items-center justify-center"
          title="Hệ thống Real-time đang hoạt động"
        >
          <Activity size={20} className="text-[var(--fp-accent)] ekg-monitor" aria-hidden="true" />
        </div>

        {/* Real-time Notification Center */}
        <NotificationCenter />

        {/* User Profile */}
        <div className="relative" ref={profileRef}>
          <button 
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            aria-haspopup="menu"
            aria-expanded={isProfileOpen}
            aria-label="Menu tài khoản"
            className="flex items-center gap-2 min-h-11 hover:bg-[var(--fp-bg-hover)] p-1 pr-3 rounded-full transition-colors cursor-pointer border border-transparent hover:border-[var(--fp-border)]"
          >
            <div className="relative">
              {userInfo?.role === 'SUPER_ADMIN' && (
                <div className="absolute -inset-1 rounded-full animate-pulse opacity-30 bg-yellow-400 blur-sm" />
              )}
              {userInfo?.role === 'IT' && (
                <div className="absolute -inset-1 rounded-full animate-pulse opacity-40 bg-blue-500 blur-sm" />
              )}
              <div className={`relative w-8 h-8 rounded-full border flex items-center justify-center overflow-hidden transition-all duration-300 ${
                userInfo?.role === 'SUPER_ADMIN' 
                  ? 'bg-gradient-to-tr from-amber-200 via-yellow-400 to-amber-500 border-yellow-300 text-yellow-900 shadow-[0_0_15px_rgba(250,204,21,0.5)]' 
                  : userInfo?.role === 'IT'
                  ? 'bg-gradient-to-tr from-blue-400 via-indigo-500 to-purple-600 border-indigo-400 text-white shadow-[0_0_15px_rgba(99,102,241,0.5)]'
                  : 'bg-[var(--fp-bg-panel)] border-[var(--fp-border)] text-[var(--fp-accent)]'
              }`}>
                {userInfo?.role === 'SUPER_ADMIN' ? <img src="/icons/admin-icon.png" width={16} height={16} className="drop-shadow-sm" style={{ filter: 'brightness(0) invert(1)' }} alt="Admin" /> : userInfo?.role === 'IT' ? <img src="/icons/dev-icon.png" width={16} height={16} className="drop-shadow-sm" style={{ filter: 'brightness(0) invert(1)' }} alt="Dev" /> : <User size={16} />}
              </div>
            </div>
            <div className="hidden md:flex flex-col items-start leading-tight">
              <span className={`text-sm font-bold ${
                userInfo?.role === 'SUPER_ADMIN' 
                  ? 'bg-clip-text text-transparent bg-gradient-to-r from-yellow-500 via-amber-500 to-yellow-500 bg-[length:200%_auto] animate-[pulse_3s_ease-in-out_infinite]' 
                  : userInfo?.role === 'IT'
                  ? 'bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-[length:200%_auto] animate-[pulse_3s_ease-in-out_infinite]'
                  : 'text-[var(--fp-text-primary)]'
              }`}>
                {userInfo?.username || 'Admin'}
              </span>
              <span className="text-[11px] font-mono text-[var(--fp-text-muted)] uppercase tracking-widest">
                {userInfo?.role || 'ADMIN'}
              </span>
            </div>
          </button>

          {isProfileOpen && (
            <div role="menu" aria-label="Tài khoản" className="profile-dropdown absolute top-full right-0 mt-3 w-56 bg-[var(--fp-bg-panel)]/95 border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-lg)] backdrop-blur-md overflow-hidden z-[5000]">
              <div className="p-2 space-y-1">
                <button role="menuitem" 
                  onClick={() => { setIsProfileOpen(false); setShowSettings(true); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  <Settings size={16} className="text-[var(--fp-text-secondary)]" />
                  Cài đặt hệ thống
                </button>
                <button role="menuitem" 
                  onClick={() => { setIsProfileOpen(false); setShowSupport(true); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  <HelpCircle size={16} className="text-[var(--fp-text-secondary)]" />
                  Hỗ trợ & Tài liệu
                </button>
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => { setIsProfileOpen(false); setShowSessions(true); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  <MonitorSmartphone size={16} className="text-[var(--fp-text-secondary)]" />
                  Thiết bị & phiên đăng nhập
                </button>
                <div className="h-px bg-[var(--fp-border)] my-1 mx-2" />
                <button role="menuitem" 
                  onClick={() => {
                    void logoutCurrentSession().finally(() => { window.location.href = '/login'; });
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  <LogOut size={16} />
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      
      <MySessionsDialog open={showSessions} onClose={() => setShowSessions(false)} />
      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} />
      <SupportModal open={showSupport} onClose={() => setShowSupport(false)} />
    </header>
  );
}
