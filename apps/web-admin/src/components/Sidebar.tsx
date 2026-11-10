'use client';
import { useDeveloperAccess } from './providers/DeveloperAccessProvider';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect, useCallback } from 'react';
import { getUserInfo, authFetch, canViewHelp } from '../lib/auth';
import { operationalFetch } from '../lib/operationalCache';
import { useVisibilityInterval } from '../hooks/useVisibilityInterval';
import { LayoutDashboard, ClipboardList, Users, Building2, LogOut, Radar, Image as ImageIcon, CalendarDays, BarChart2, BookOpen, History, Wallet, Globe, Activity, ShieldAlert } from 'lucide-react';
import { BRANDING } from '@/config/branding';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const navItems = [
  { name: 'Bảng điều khiển', href: '/', icon: LayoutDashboard },
  { name: 'Kế toán nội bộ', href: '/accounting', icon: Wallet, roles: ['ACCOUNTANT', 'SUPER_ADMIN'] },
  { name: 'Website', href: '/website', icon: Globe, roles: ['SUPER_ADMIN'] },
  { name: 'Công & Lương', href: '/timesheets', icon: ClipboardList },
  { name: 'Đơn nghỉ phép', href: '/leaves', icon: CalendarDays, roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'], badgeKey: 'leaves' },
  { name: 'Báo cáo', href: '/reports', icon: BarChart2, roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'] },
  { name: 'Phòng ban & Đội nhóm', href: '/organization', icon: Building2, roles: ['SUPER_ADMIN', 'ADMIN'] },
  { name: 'Tài khoản', href: '/accounts', icon: Users, roles: ['SUPER_ADMIN', 'ADMIN'] },
  { name: 'Nhật ký', href: '/audit-log', icon: History, roles: ['IT', 'SUPER_ADMIN', 'ADMIN'] },
  { name: 'Dev', href: '/dev', icon: Activity, devOnly: true },
  { name: 'Hệ thống', href: '/system-health', icon: Activity, roles: ['IT'], devOnly: true },
  { name: 'Phiên đăng nhập', href: '/sessions', icon: ShieldAlert, roles: ['IT'], devOnly: true },
  { name: 'Thư viện ảnh', href: '/gallery', icon: ImageIcon },
  { name: 'Hướng dẫn', href: '/help', icon: BookOpen, roles: ['SUPER_ADMIN', 'IT'] },
];


export default function Sidebar() {
  const pathname = usePathname();
  const isDeveloper = useDeveloperAccess();
  const [userInfo, setUserInfo] = useState<{username: string, role: string} | null>(null);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);

  const fetchPendingLeaves = useCallback(async (maxAgeMs?: number) => {
    try {
      const res = await operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAgeMs);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.data || [];
        const count = list.filter((l: any) => l.status === 'PENDING').length;
        setPendingLeaveCount(count);
      }
    } catch {
      // Ignore background network error
    }
  }, []);

  useEffect(() => {
    setUserInfo(getUserInfo());
    fetchPendingLeaves();

    const handleLeavesUpdated = () => {
      fetchPendingLeaves(0);
    };
    window.addEventListener('leaves-updated', handleLeavesUpdated);
    return () => window.removeEventListener('leaves-updated', handleLeavesUpdated);
  }, [fetchPendingLeaves]);

  useVisibilityInterval((isPeriodic) => fetchPendingLeaves(isPeriodic ? 10000 : undefined), 60000);

  const visibleNavItems = navItems.filter(item => {
    if (item.devOnly && !isDeveloper) return false;
    if (item.href === '/help') {
      return canViewHelp(userInfo?.role);
    }
    if (!item.roles) return true;
    if (!userInfo) return false;
    return item.roles.includes(userInfo.role);
  });

  return (
    <aside
      style={{ background: 'var(--fp-sidebar-bg)' }}
      className="w-full h-16 md:h-full md:w-[240px] flex flex-row md:flex-col z-[3000] relative shrink-0 shadow-[4px_0_24px_rgba(0,0,0,0.6)] order-first md:order-none border-t md:border-t-0 md:border-r border-[var(--fp-border)]"
      aria-label="Điều hướng chính"
    >
      {/* Logo — Desktop only */}
      <div
        className="hidden md:flex h-[72px] items-center px-6 shrink-0"
        style={{ borderBottom: '1px solid var(--fp-border)' }}
      >
        <div className="flex items-center gap-3 w-full">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center relative shrink-0 overflow-hidden"
            style={{
              boxShadow: '0 4px 14px var(--fp-accent-glow), 0 0 0 1px rgba(255,255,255,0.1)',
            }}
          >
            <img src="/icons/app-192.png" alt={`${BRANDING.name} Logo`} className="w-full h-full object-cover" />
          </div>
          <span className="font-bold text-lg text-white tracking-tight">{BRANDING.name}</span>
        </div>
      </div>

      {/* Navigation */}
      <nav
        className="flex-1 flex flex-row md:flex-col justify-around md:justify-start items-center md:items-stretch overflow-x-auto md:overflow-y-auto px-2 md:py-6 md:px-4 md:gap-1.5"
        aria-label="Menu chính"
      >
        {visibleNavItems.map((item) => {
          const isActive = item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const badgeCount = item.badgeKey === 'leaves' ? pendingLeaveCount : 0;

          return (
            <Link
              key={item.name}
              href={item.href}
              aria-label={item.name}
              aria-current={isActive ? 'page' : undefined}
              className={`flex items-center justify-between min-h-11 min-w-11 p-3 md:px-3.5 md:py-2.5 rounded-xl transition-colors duration-150 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--fp-accent)] ${
                isActive
                  ? 'bg-[var(--fp-accent-subtle)] text-[#ffba91] border border-[var(--fp-accent-border)] shadow-[inset_3px_0_#fa7d41]'
                  : 'border border-transparent text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <item.icon
                  size={18}
                  className="shrink-0"
                  strokeWidth={isActive ? 2.5 : 2}
                  aria-hidden="true"
                />
                <span className="min-w-0 font-medium text-sm truncate hidden md:block">
                  {item.name}
                </span>
              </div>

              {badgeCount > 0 && (
                <span className="hidden md:inline-flex items-center justify-center px-1.5 py-0.5 text-[11px] font-bold tabular-nums rounded-full bg-rose-600 text-white shrink-0 shadow-sm motion-safe:animate-pulse">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>


      {/* Logout */}
      <div
        className="p-2 md:p-4 shrink-0 flex items-center md:items-stretch md:border-t border-l md:border-l-0 border-[var(--fp-border)]"
      >
        <button
          onClick={() => {
            import('../lib/auth').then(async ({ logoutCurrentSession }) => {
              await logoutCurrentSession();
              window.location.href = '/login';
            });
          }}
          aria-label="Đăng xuất"
          className="w-full min-h-11 min-w-11 flex items-center justify-center md:justify-start gap-3 p-3 md:px-3.5 md:py-2.5 rounded-xl cursor-pointer text-[var(--fp-text-muted)] hover:bg-[var(--fp-offline-bg)] hover:text-[var(--fp-offline)] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--fp-offline)]"
        >
          <LogOut size={18} strokeWidth={2} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 font-medium text-sm truncate hidden md:block">
            Đăng xuất
          </span>
        </button>
      </div>
    </aside>
  );
}
