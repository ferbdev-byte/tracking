'use client';
import { useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  Building2,
  CalendarDays,
  BarChart2,
  BookOpen,
  History,
  Activity,
  ShieldAlert,
  Image as ImageIcon,
  ChevronLeft,
  User as UserIcon,
  LogOut,
  Banknote,
  FileSpreadsheet,
} from 'lucide-react';
import { getUserInfo, canViewHelp, removeToken } from '@/lib/auth';
import { operationalFetch } from '@/lib/operationalCache';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { BRANDING } from '@/config/branding';
import GfxQualitySwitch from '@/components/three/GfxQualitySwitch';
import { useGSAP, animateStagger, gsap } from '@/lib/motion';
import '../ui/lucian-040.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface NavItemConfig {
  name: string;
  href: string;
  icon: React.ElementType;
  roles?: string[];
  badgeKey?: string;
  devOnly?: boolean;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { name: 'Bảng điều khiển', href: '/', icon: LayoutDashboard },
  { name: 'Công & Lương', href: '/timesheets', icon: ClipboardList },
  { name: 'Không gian Kế toán', href: '/accounting', icon: Banknote, roles: ['ACCOUNTANT', 'SUPER_ADMIN'] },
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

const emptySubscribe = () => () => {};

/**
 * Lucian UX/UI 040 - Desktop Side Rail Navigation
 * Thanh điều hướng trượt linh hoạt (thu gọn 74px / mở rộng 240px)
 * Tuân thủ 100% quyền truy cập theo vai trò (Role-based access)
 */
export function LucianSideRail() {
  const pathname = usePathname();
  const isDeveloper = useDeveloperAccess();
  const router = useRouter();
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);
  const [hoveredItem, setHoveredItem] = useState<{ name: string; top: number } | null>(null);

  // Lưu và đọc trạng thái thu gọn an toàn qua useSyncExternalStore (không gây cascading render)
  const isWide = useSyncExternalStore(
    (cb) => {
      window.addEventListener('storage', cb);
      window.addEventListener('fp-siderail-toggle', cb);
      return () => {
        window.removeEventListener('storage', cb);
        window.removeEventListener('fp-siderail-toggle', cb);
      };
    },
    () => {
      try {
        const v = localStorage.getItem('fp_siderail_expanded');
        return v !== null ? v === 'true' : true;
      } catch {
        return true;
      }
    },
    () => true
  );

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const toggleWide = () => {
    try {
      localStorage.setItem('fp_siderail_expanded', String(!isWide));
      window.dispatchEvent(new Event('fp-siderail-toggle'));
    } catch {
      // Ignore localStorage errors
    }
  };

  const userInfo = isHydrated ? getUserInfo() : null;

  // Lắng nghe cập nhật số đơn xin phép chờ duyệt bất đồng bộ
  useEffect(() => {
    let active = true;

    const loadLeaves = (maxAge?: number) => {
      void operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAge)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data) return;
          const list: Array<{ status?: string }> = Array.isArray(data) ? data : data.data || [];
          const count = list.filter((l) => l.status === 'PENDING').length;
          setPendingLeaveCount(count);
        })
        .catch(() => {});
    };

    loadLeaves(10000);

    const handleLeavesUpdated = () => loadLeaves(0);
    window.addEventListener('leaves-updated', handleLeavesUpdated);

    return () => {
      active = false;
      window.removeEventListener('leaves-updated', handleLeavesUpdated);
    };
  }, []);

  useVisibilityInterval((isPeriodic) => {
    void operationalFetch(`${API_URL}/api/v1/leaves`, undefined, isPeriodic ? 10000 : undefined)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const list: Array<{ status?: string }> = Array.isArray(data) ? data : data.data || [];
        setPendingLeaveCount(list.filter((l) => l.status === 'PENDING').length);
      })
      .catch(() => {});
  }, 60000);

  // Lọc mục menu theo vai trò tài khoản (Role-based access)
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.devOnly && !isDeveloper) return false;
    if (item.href === '/help') {
      return canViewHelp(userInfo?.role);
    }
    if (!item.roles) return true;
    if (!userInfo) return false;
    return item.roles.includes(userInfo.role);
  });

  const handleMouseEnter = (e: React.MouseEvent<HTMLElement>, name: string) => {
    if (!isWide) {
      const rect = e.currentTarget.getBoundingClientRect();
      setHoveredItem({ name, top: rect.top + rect.height / 2 });
    }
  };

  const handleMouseLeave = () => {
    setHoveredItem(null);
  };

  const handleLogout = () => {
    removeToken();
    router.push('/login');
  };

  const navListRef = React.useRef<HTMLElement>(null);
  const hasAnimatedNavRef = React.useRef<boolean>(false);

  useGSAP(() => {
    if (!hasAnimatedNavRef.current && visibleNavItems.length > 0 && navListRef.current) {
      hasAnimatedNavRef.current = true;
      animateStagger('.u040-nav-item', { duration: 0.35 }, 0.03);
    }
  }, { scope: navListRef, dependencies: [visibleNavItems.length > 0] });

  useGSAP((_context, contextSafe) => {
    const nav = navListRef.current;
    if (!nav || !contextSafe) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const pill = nav.querySelector('.fp-nav-active');
      const icon = nav.querySelector('[aria-current="page"] .u040-nav-icon');
      if (pill) gsap.fromTo(pill, { scaleX: 0.94, opacity: 0.65 }, { scaleX: 1, opacity: 1, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' });
      if (icon) gsap.fromTo(icon, { y: 2 }, { y: 0, duration: 0.22, ease: 'power2.out', clearProps: 'transform' });
      const hover = contextSafe((event: PointerEvent) => {
        const item = event.target instanceof Element ? event.target.closest('.u040-nav-item') : null;
        if (!item || (event.relatedTarget instanceof Node && item.contains(event.relatedTarget))) return;
        const target = item.querySelector('.u040-nav-icon');
        if (target) gsap.to(target, { x: event.type === 'pointerover' ? 2 : 0, duration: 0.14, ease: 'power2.out', overwrite: 'auto', ...(event.type === 'pointerout' ? { clearProps: 'transform' } : {}) });
      });
      nav.addEventListener('pointerover', hover); nav.addEventListener('pointerout', hover);
      return () => { nav.removeEventListener('pointerover', hover); nav.removeEventListener('pointerout', hover); };

    });
    return () => media.revert();
  }, { scope: navListRef, dependencies: [pathname, visibleNavItems.length, isWide], revertOnUpdate: true });

  return (
    <aside
      className={`hidden md:flex u040-rail-container ${isWide ? 'expanded' : 'collapsed'}`}
      aria-label="Điều hướng chính Side Rail"
    >
      {/* Header & Logo */}
      <div className="u040-head">
        <Link href="/" className="u040-brand" title={BRANDING.name}>
          <div className="u040-logo-box">
            <img src="/icons/app-192.png" alt={`${BRANDING.name} Logo`} className="u040-logo-img" />
          </div>
          <span className="u040-brand-title">{BRANDING.name}</span>
        </Link>
      </div>

      {/* Navigation List */}
      <nav className="u040-nav-list" ref={navListRef} aria-label="Menu chính">
        {visibleNavItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.href === '/timesheets' && (pathname.startsWith('/payroll') || pathname === '/reconciliation'));
          const showBadge = item.badgeKey === 'leaves' && pendingLeaveCount > 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`u040-nav-item relative ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onMouseEnter={(e) => handleMouseEnter(e, item.name)}
              onMouseLeave={handleMouseLeave}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="fp-nav-active absolute inset-0 rounded-xl bg-[var(--fp-accent-subtle)] border border-[var(--fp-accent-border)] shadow-[inset_3px_0_#fa7d41] z-0"
                />
              )}
              <span className="u040-nav-icon relative z-10">
                <IconComponent size={20} strokeWidth={isActive ? 2.2 : 1.8} />
              </span>
              <span className="u040-nav-label relative z-10">{item.name}</span>

              {showBadge && (
                <span
                  className="u040-badge relative z-10"
                  aria-label={`${pendingLeaveCount} đơn nghỉ phép chờ duyệt`}
                >
                  {pendingLeaveCount > 99 ? '99+' : pendingLeaveCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Floating Tooltip khi thu gọn */}
      {!isWide && hoveredItem && (
        <div
          className="u040-tooltip"
          style={{ top: `${hoveredItem.top}px`, transform: 'translateY(-50%)' }}
          role="tooltip"
        >
          {hoveredItem.name}
        </div>
      )}

      {/* Hàng nút Toggle bên trong sidebar - phía trên footer */}
      <div className="u040-toggle-section">
        <button
          type="button"
          onClick={toggleWide}
          className="u040-nav-item u040-toggle-item"
          aria-expanded={isWide}
          aria-label={isWide ? 'Thu gọn menu điều hướng' : 'Mở rộng menu điều hướng'}
          title={isWide ? 'Thu gọn menu điều hướng' : 'Mở rộng menu điều hướng'}
          onMouseEnter={(e) => handleMouseEnter(e, isWide ? 'Thu gọn' : 'Mở rộng')}
          onMouseLeave={handleMouseLeave}
        >
          <span className="u040-nav-icon">
            <ChevronLeft size={20} strokeWidth={1.8} className="u040-toggle-icon" />
          </span>
          <span className="u040-nav-label">Thu gọn</span>
        </button>
      </div>

      {/* 3D Quality Switch Popover Button */}
      <div className="px-3 pb-2">
        <GfxQualitySwitch compact isWide={isWide} />
      </div>


      {/* Footer Profile & Logout */}
      <div className="u040-footer">
        <div className="u040-avatar" title={userInfo?.username || 'Admin'}>
          <UserIcon size={18} />
        </div>
        <div className="u040-user-info">
          <div className="u040-user-name">{userInfo?.username || 'Admin'}</div>
          <div className="u040-user-role">{userInfo?.role || 'ADMIN'}</div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="u040-logout-btn flex items-center justify-center w-11 h-11 -mr-2 rounded-lg cursor-pointer text-[var(--fp-text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors ml-auto shrink-0"
          title="Đăng xuất"
          aria-label="Đăng xuất"
        >
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}

export default LucianSideRail;
