'use client';
import { useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  MoreHorizontal,
  X,
  LogOut,
} from 'lucide-react';
import { getUserInfo, canViewHelp, removeToken } from '@/lib/auth';
import { operationalFetch } from '@/lib/operationalCache';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { NAV_ITEMS, NavItemConfig } from './LucianSideRail';
import '../ui/lucian-041.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const emptySubscribe = () => () => {};

/**
 * Lucian UX/UI 041 - Mobile Bottom Tab Bar Navigation
 * Tối đa 5 mục trên thanh đáy (4 trang chính + nút "Thêm" mở Sheet).
 * Bảo lưu toàn diện quyền truy cập theo vai trò (Role-based access).
 */
export function LucianBottomTabBar() {
  const pathname = usePathname();
  const isDeveloper = useDeveloperAccess();
  const router = useRouter();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const userInfo = isHydrated ? getUserInfo() : null;

  // Lấy số đơn nghỉ phép chờ duyệt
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

  // Lọc mục theo quyền của người dùng hiện tại
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.devOnly && !isDeveloper) return false;
    if (item.href === '/help') {
      return canViewHelp(userInfo?.role);
    }
    if (!item.roles) return true;
    if (!userInfo) return false;
    return item.roles.includes(userInfo.role);
  });

  // Tối đa 5 mục trên thanh đáy: 4 mục đầu tiên + Nút "Thêm"
  const MAX_PRIMARY_TABS = 4;
  const primaryTabs: NavItemConfig[] = visibleNavItems.slice(0, MAX_PRIMARY_TABS);
  const secondaryTabs: NavItemConfig[] = visibleNavItems.slice(MAX_PRIMARY_TABS);

  const isMoreActive = secondaryTabs.some((item) => item.href === pathname);

  const handleLogout = () => {
    setIsSheetOpen(false);
    removeToken();
    router.push('/login');
  };

  return (
    <>
      <nav
        className="md:hidden u041-tabbar-wrapper"
        aria-label="Điều hướng dưới cùng thiết bị di động"
      >
        <div className="u041-tabbar" role="tablist">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || (item.href === '/timesheets' && (pathname.startsWith('/payroll') || pathname === '/reconciliation'));
            const showBadge = item.badgeKey === 'leaves' && pendingLeaveCount > 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                role="tab"
                aria-selected={isActive}
                className={`u041-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setIsSheetOpen(false)}
              >
                {isActive && <div className="u041-active-pill" />}
                <div className="u041-icon-box">
                  <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
                  {showBadge && (
                    <span
                      className="u041-badge"
                      aria-label={`${pendingLeaveCount} đơn nghỉ phép`}
                    >
                      {pendingLeaveCount > 99 ? '99+' : pendingLeaveCount}
                    </span>
                  )}
                </div>
                <span className="u041-tab-label">{item.name}</span>
              </Link>
            );
          })}

          {/* Nút Thêm (More) - Luôn đảm bảo tổng số mục không vượt quá 5 */}
          {secondaryTabs.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={isMoreActive}
              aria-expanded={isSheetOpen}
              aria-haspopup="dialog"
              className={`u041-tab-btn ${isMoreActive ? 'active' : ''}`}
              onClick={() => setIsSheetOpen((prev) => !prev)}
            >
              {isMoreActive && <div className="u041-active-pill" />}
              <div className="u041-icon-box">
                <MoreHorizontal size={20} strokeWidth={isMoreActive ? 2.2 : 1.8} />
              </div>
              <span className="u041-tab-label">Thêm</span>
            </button>
          )}
        </div>
      </nav>

      {/* Sheet "Thêm" khi mở rộng */}
      {isSheetOpen && (
        <>
          <div
            className="md:hidden u041-sheet-backdrop"
            onClick={() => setIsSheetOpen(false)}
            aria-hidden="true"
          />
          <div
            className="md:hidden u041-sheet-content"
            role="dialog"
            aria-modal="true"
            aria-label="Danh mục chức năng mở rộng"
          >
            <div className="u041-sheet-handle" />
            <div className="u041-sheet-header">
              <span className="u041-sheet-title">Chức năng khác</span>
              <button
                type="button"
                onClick={() => setIsSheetOpen(false)}
                className="p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-card)] transition-colors"
                aria-label="Đóng bảng chức năng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="u041-sheet-grid">
              {secondaryTabs.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || (item.href === '/timesheets' && (pathname.startsWith('/payroll') || pathname === '/reconciliation'));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`u041-sheet-item ${isActive ? 'active' : ''}`}
                    onClick={() => setIsSheetOpen(false)}
                  >
                    <Icon size={22} strokeWidth={isActive ? 2.2 : 1.8} />
                    <span className="u041-sheet-item-label">{item.name}</span>
                  </Link>
                );
              })}

              {/* Nút Đăng xuất an toàn trên Mobile */}
              <button
                type="button"
                onClick={handleLogout}
                className="u041-sheet-item text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/10"
              >
                <LogOut size={22} />
                <span className="u041-sheet-item-label text-rose-400 font-bold">Đăng xuất</span>
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export default LucianBottomTabBar;
