'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, MoreHorizontal, X } from '@/icons';
import { useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';
import { getUserInfo, removeToken } from '@/lib/auth';
import { NAV_ITEMS, filterNavItems, isTabItemActive, type NavItemConfig } from '@/config/navItems';
import { warmRouteData } from '@/lib/routeData';
import { usePendingLeaveCount } from './usePendingLeaveCount';
import './calm-tabbar.css';

const emptySubscribe = () => () => {};

/** Tối đa 5 mục trên thanh đáy: 4 trang đầu đã lọc + "Thêm". */
export const MAX_PRIMARY_TABS = 4;

export interface CalmBottomTabBarViewProps {
  items: NavItemConfig[];
  pathname: string;
  pendingLeaveCount: number;
  isSheetOpen: boolean;
  onToggleSheet: () => void;
  onCloseSheet: () => void;
  onLogout: () => void;
}

/** Phần hiển thị thuần của tab bar mobile (Calm Enterprise · khung mobile). */
export function CalmBottomTabBarView({ items, pathname, pendingLeaveCount, isSheetOpen, onToggleSheet, onCloseSheet, onLogout }: CalmBottomTabBarViewProps) {
  const primaryTabs = items.slice(0, MAX_PRIMARY_TABS);
  const secondaryTabs = items.slice(MAX_PRIMARY_TABS);
  const hasMore = secondaryTabs.length > 0;
  const isMoreActive = secondaryTabs.some((item) => item.href === pathname);

  return (
    <>
      <nav className="calm-tabbar-wrapper" aria-label="Điều hướng dưới cùng thiết bị di động">
        <div className="calm-tabbar" role="tablist">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const isActive = isTabItemActive(item.href, pathname);
            const showBadge = item.badgeKey === 'leaves' && pendingLeaveCount > 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                role="tab"
                aria-selected={isActive}
                className={`calm-tab${isActive ? ' active' : ''}`}
                onPointerDown={() => warmRouteData(item.href)}
                onClick={onCloseSheet}
              >
                <span className="calm-tab-icon">
                  <Icon size={20} strokeWidth={isActive ? 2 : 1.5} />
                </span>
                <span className="calm-tab-label">{item.name}</span>
                {showBadge && (
                  <span className="calm-tab-badge" aria-label={`${pendingLeaveCount} đơn nghỉ phép chờ duyệt`}>
                    {pendingLeaveCount > 99 ? '99+' : pendingLeaveCount}
                  </span>
                )}
              </Link>
            );
          })}

          {hasMore && (
            <button
              type="button"
              role="tab"
              aria-selected={isMoreActive}
              aria-expanded={isSheetOpen}
              aria-haspopup="dialog"
              className={`calm-tab${isMoreActive ? ' active' : ''}`}
              onClick={onToggleSheet}
            >
              <span className="calm-tab-icon">
                <MoreHorizontal size={20} strokeWidth={isMoreActive ? 2 : 1.5} />
              </span>
              <span className="calm-tab-label">Thêm</span>
            </button>
          )}
        </div>
      </nav>

      {/* Sheet "Chức năng khác": chạm nền đóng, chọn mục đóng, không Esc (như hôm nay) */}
      {hasMore && isSheetOpen && (
        <>
          <div className="calm-sheet-backdrop" onClick={onCloseSheet} aria-hidden="true" />
          <div className="calm-sheet" role="dialog" aria-modal="true" aria-label="Danh mục chức năng mở rộng">
            <div className="calm-sheet-handle" aria-hidden="true" />
            <div className="calm-sheet-header">
              <h2 className="calm-sheet-title">Chức năng khác</h2>
              <button type="button" onClick={onCloseSheet} className="calm-sheet-close" aria-label="Đóng bảng chức năng">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="calm-sheet-grid">
              {secondaryTabs.map((item) => {
                const Icon = item.icon;
                const isActive = isTabItemActive(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`calm-sheet-item${isActive ? ' active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onPointerDown={() => warmRouteData(item.href)}
                    onClick={onCloseSheet}
                  >
                    <span className="calm-sheet-item-icon">
                      <Icon size={22} strokeWidth={isActive ? 2 : 1.5} />
                    </span>
                    <span className="calm-sheet-item-label">{item.name}</span>
                  </Link>
                );
              })}
            </div>
            <button type="button" onClick={onLogout} className="calm-sheet-logout">
              <LogOut size={18} aria-hidden="true" />
              Đăng xuất
            </button>
          </div>
        </>
      )}
    </>
  );
}

/** Tab bar mobile có trạng thái: vai trò, developer, badge đơn nghỉ phép, sheet "Thêm", đăng xuất. */
export function CalmBottomTabBar() {
  const pathname = usePathname();
  const router = useRouter();
  const isDeveloper = useDeveloperAccess();
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const userInfo = isHydrated ? getUserInfo() : null;
  const pendingLeaveCount = usePendingLeaveCount();

  const items = filterNavItems(NAV_ITEMS, userInfo?.role, isDeveloper);

  const handleLogout = () => {
    setIsSheetOpen(false);
    removeToken();
    router.push('/login');
  };

  return (
    <CalmBottomTabBarView
      items={items}
      pathname={pathname}
      pendingLeaveCount={pendingLeaveCount}
      isSheetOpen={isSheetOpen}
      onToggleSheet={() => setIsSheetOpen((prev) => !prev)}
      onCloseSheet={() => setIsSheetOpen(false)}
      onLogout={handleLogout}
    />
  );
}

export default CalmBottomTabBar;
