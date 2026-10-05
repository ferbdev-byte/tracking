'use client';

import { Bell, Search, User, Activity, Clock, Zap, Wrench, Shield, Sparkles, Crown, Terminal, Settings, HelpCircle, LogOut, Home } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { changelog, NEW_COUNT, type ChangelogEntry } from '@/data/changelog';
import { getUserInfo } from '@/lib/auth';
import SettingsModal from './SettingsModal';
import SupportModal from './SupportModal';

const TYPE_CONFIG: Record<ChangelogEntry['type'], {
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  borderColor: string;
  label: string;
}> = {
  feature: {
    icon: <Sparkles size={15} strokeWidth={2.5} />,
    color: 'text-blue-400',
    bgColor: 'rgba(59,130,246,0.12)',
    borderColor: 'rgba(59,130,246,0.3)',
    label: 'Tính năng mới',
  },
  fix: {
    icon: <Wrench size={15} strokeWidth={2.5} />,
    color: 'text-emerald-400',
    bgColor: 'rgba(52,211,153,0.12)',
    borderColor: 'rgba(52,211,153,0.3)',
    label: 'Sửa lỗi',
  },
  improvement: {
    icon: <Zap size={15} strokeWidth={2.5} />,
    color: 'text-amber-400',
    bgColor: 'rgba(251,191,36,0.12)',
    borderColor: 'rgba(251,191,36,0.3)',
    label: 'Cải tiến',
  },
  security: {
    icon: <Shield size={15} strokeWidth={2.5} />,
    color: 'text-red-400',
    bgColor: 'rgba(248,113,113,0.12)',
    borderColor: 'rgba(248,113,113,0.3)',
    label: 'Bảo mật',
  },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 60) return `${mins} phút trước`;
  if (hours < 24) return `${hours} giờ trước`;
  return `${days} ngày trước`;
}

export default function Header() {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [markedRead, setMarkedRead] = useState(false);
  const [userInfo, setUserInfo] = useState<{username: string, role: string} | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setUserInfo(getUserInfo());
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleActivityFeed = () => {
    window.dispatchEvent(new CustomEvent('toggle-activity-feed'));
  };

  const unreadCount = markedRead ? 0 : NEW_COUNT;

  return (
    <header className="sticky top-0 z-[4000] border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]/80 px-4 backdrop-blur-md sm:px-6 h-16 shrink-0 flex items-center justify-between">
      {/* Left / Breadcrumb area */}
      <div className="flex items-center gap-2 shrink min-w-0">
        {pathname !== '/' && (
          <button 
            onClick={() => router.push('/')}
            className="md:hidden p-2 -ml-2 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] rounded-xl transition-all"
            title="Về Trang chủ"
          >
            <Home size={18} strokeWidth={2.5} />
          </button>
        )}
        <div className="px-2 py-1 rounded-md bg-[var(--fp-border)]/50 text-[var(--fp-text-muted)] text-[11px] sm:text-[13px] font-mono font-medium flex items-center whitespace-nowrap overflow-hidden text-ellipsis">
          <span className="hidden sm:inline">BẢNG ĐIỀU KHIỂN</span>
          <span className="hidden sm:inline mx-2">/</span>
          <span>TRỰC TUYẾN</span>
        </div>
      </div>

      {/* Right / Actions */}
      <div className="flex items-center gap-4">
        {/* Search */}
        <div className="hidden md:flex relative group">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] group-focus-within:text-[var(--fp-accent)] transition-colors" />
          <input
            type="text"
            placeholder="Tìm kiếm..."
            className="h-9 w-64 bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-full pl-9 pr-4 text-sm text-[var(--fp-text-primary)] placeholder-[var(--fp-text-muted)] focus:outline-none focus:border-[var(--fp-accent)] focus:ring-1 focus:ring-[var(--fp-accent)] transition-all"
          />
        </div>

        {/* System Heartbeat (Live Status) */}
        <div
          className="relative w-9 h-9 flex items-center justify-center"
          title="Hệ thống Real-time đang hoạt động"
        >
          <Activity size={20} className="text-[var(--fp-accent)] ekg-monitor" />
        </div>

        {/* Notifications / Changelog */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              isNotifOpen ? 'bg-[var(--fp-accent)] text-white' : 'hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)]'
            }`}
            title="Cập nhật hệ thống"
          >
            <Bell size={18} className={unreadCount > 0 ? "animate-fp-bell-ring text-[var(--fp-text-primary)]" : ""} />
            {unreadCount > 0 && (
              <>
                <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[var(--fp-accent)] ring-2 ring-[var(--fp-bg-base)] z-10" />
                <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[var(--fp-accent)] animate-ping opacity-75" />
              </>
            )}
          </button>

          {/* Dropdown Panel */}
          {isNotifOpen && (
            <div className="fixed left-4 right-4 top-[72px] sm:absolute sm:top-full sm:left-auto sm:right-0 sm:mt-3 sm:w-[360px] bg-[var(--fp-bg-panel)]/95 border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-lg)] backdrop-blur-md overflow-hidden animate-fp-fade-up z-[5000]">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--fp-border)]">
                <div>
                  <h3 className="font-bold text-[var(--fp-text-primary)] text-[14px]">Cập nhật hệ thống</h3>
                  <p className="text-[11px] text-[var(--fp-text-muted)] mt-0.5">Lịch sử các phiên bản mới nhất</p>
                </div>
                {unreadCount > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--fp-accent)]/20 text-[var(--fp-accent)]">
                    {unreadCount} mới
                  </span>
                )}
              </div>

              {/* Changelog entries */}
              <div className="max-h-[380px] overflow-y-auto">
                {/* System Alert (Budget Lock) */}
                <div className="flex items-start gap-3 px-4 py-3.5 border-b border-[var(--fp-border)] bg-[rgba(248,113,113,0.05)] hover:bg-[rgba(248,113,113,0.1)] transition-all relative">
                  <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-red-500" />
                  <div className="mt-0.5 p-2 rounded-lg shrink-0 text-red-500" style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.3)' }}>
                    <Shield size={15} strokeWidth={2.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-bold text-red-500 truncate">System Features Temporarily Restricted</p>
                    </div>
                    <p className="text-[12px] text-[var(--fp-text-secondary)] mt-0.5 leading-relaxed">
                      Some features are currently restricted based on the system configuration. New account creation and GPS Tracking are temporarily unavailable while the system is undergoing operational configuration adjustments.
                    </p>
                  </div>
                </div>

                {changelog.map((entry, idx) => {
                  const cfg = TYPE_CONFIG[entry.type];
                  const isNew = !markedRead && idx < NEW_COUNT;
                  return (
                    <div
                      key={entry.version}
                      className="flex items-start gap-3 px-4 py-3.5 border-b border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-all relative"
                    >
                      {/* New indicator */}
                      {isNew && (
                        <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-[var(--fp-accent)]" />
                      )}

                      {/* Icon */}
                      <div
                        className={`mt-0.5 p-2 rounded-lg shrink-0 ${cfg.color}`}
                        style={{ background: cfg.bgColor, border: `1px solid ${cfg.borderColor}` }}
                      >
                        {cfg.icon}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-[var(--fp-text-primary)] truncate">{entry.title}</p>
                          <span
                            className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded ${cfg.color}`}
                            style={{ background: cfg.bgColor }}
                          >
                            v{entry.version}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--fp-text-secondary)] mt-0.5 leading-relaxed">{entry.description}</p>
                        <p className="text-[11px] text-[var(--fp-text-muted)] mt-1.5 flex items-center gap-1.5 font-mono">
                          <Clock size={11} />
                          {timeAgo(entry.date)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="p-3 bg-[var(--fp-bg-base)]/80 backdrop-blur-md border-t border-[var(--fp-border)] text-center">
                <button
                  onClick={() => setMarkedRead(true)}
                  className="text-[12px] font-bold text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] transition-colors uppercase tracking-widest"
                >
                  Đánh dấu đã đọc tất cả
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="relative" ref={profileRef}>
          <button 
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex items-center gap-2 hover:bg-[var(--fp-bg-hover)] p-1 pr-3 rounded-full transition-colors border border-transparent hover:border-[var(--fp-border)]"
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
              <span className="text-[10px] font-mono text-[var(--fp-text-muted)] uppercase tracking-widest">
                {userInfo?.role || 'ADMIN'}
              </span>
            </div>
          </button>

          {isProfileOpen && (
            <div className="absolute top-full right-0 mt-3 w-56 bg-[var(--fp-bg-panel)]/95 border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-lg)] backdrop-blur-md overflow-hidden animate-fp-fade-up z-[5000]">
              <div className="p-2 space-y-1">
                <button 
                  onClick={() => { setIsProfileOpen(false); setShowSettings(true); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  <Settings size={16} className="text-[var(--fp-text-secondary)]" />
                  Cài đặt hệ thống
                </button>
                <button 
                  onClick={() => { setIsProfileOpen(false); setShowSupport(true); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-hover)] transition-colors"
                >
                  <HelpCircle size={16} className="text-[var(--fp-text-secondary)]" />
                  Hỗ trợ & Tài liệu
                </button>
                <div className="h-px bg-[var(--fp-border)] my-1 mx-2" />
                <button 
                  onClick={() => {
                    localStorage.removeItem('token');
                    window.location.href = '/login';
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-500/10 transition-colors"
                >
                  <LogOut size={16} />
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      
      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} />
      <SupportModal open={showSupport} onClose={() => setShowSupport(false)} />
    </header>
  );
}
