'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, LogOut, Search } from '@/icons';
import { useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';
import { getUserInfo, removeToken } from '@/lib/auth';
import { BRANDING } from '@/config/branding';
import HubMark from '@/components/brand/HubMark';
import GfxQualitySwitch from '@/components/three/GfxQualitySwitch';
import { NAV_ITEMS, filterNavItems, groupNavItems, isRailItemActive, type NavItemConfig } from '@/config/navItems';
import { warmRouteData } from '@/lib/routeData';
import { getServerSideRailExpanded, readSideRailExpanded, subscribeSideRail, toggleSideRailExpanded } from './railState';
import { usePendingLeaveCount } from './usePendingLeaveCount';
import { getMonogram } from './monogram';
import { roleLabel } from './roleLabel';
import './calm-rail.css';

const emptySubscribe = () => () => {};

export interface CalmRailUser {
  username: string;
  role: string;
}

export interface CalmRailViewProps {
  items: NavItemConfig[];
  pathname: string;
  isWide: boolean;
  pendingLeaveCount: number;
  user: CalmRailUser | null;
  onToggle: () => void;
  onLogout: () => void;
  /** Nút chất lượng 3D (GfxQualitySwitch) — truyền vào để phần hiển thị thuần có thể test. */
  gfxSlot?: React.ReactNode;
}

/**
 * Phần hiển thị thuần của rail desktop (Calm Enterprise · AppRail).
 * 240 px mở rộng / 76 px thu gọn; ô tìm kiếm nhanh (Ctrl K) ngay dưới logo; nhóm Hiện trường · Tài chính · Nhân sự · Tổ chức ·
 * Hệ thống · Nhà phát triển; thẻ tài khoản ở chân.
 */
export function CalmRailView({ items, pathname, isWide, pendingLeaveCount, user, onToggle, onLogout, gfxSlot }: CalmRailViewProps) {
  const groups = groupNavItems(items);
  const username = user?.username || 'Admin';
  const role = user?.role || 'ADMIN';
  const toggleLabel = isWide ? 'Thu gọn menu điều hướng' : 'Mở rộng menu điều hướng';
  const isAccountant = user?.role === 'ACCOUNTANT';

  return (
    <aside className={`calm-rail ${isWide ? 'expanded' : 'collapsed'}`} aria-label="Điều hướng chính Side Rail">
      {/* Logo / thương hiệu → Bảng điều khiển (ACCOUNTANT → Kế toán) */}
      <div className="calm-rail-head">
        <Link href={isAccountant ? '/accounting' : '/'} className="calm-rail-brand" title={BRANDING.name} aria-label={`${BRANDING.name}, về ${isAccountant ? 'Kế toán' : 'Bảng điều khiển'}`}>
          <span className="calm-rail-mono" aria-hidden="true"><HubMark size={20} /></span>
          <span className="calm-rail-brand-title">{BRANDING.name}</span>
        </Link>
      </div>

      {/* Tìm kiếm nhanh (cùng sự kiện với Ctrl K và nút tìm kiếm của header điện thoại) */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
        className="calm-rail-search"
        aria-label="Mở tìm kiếm nhanh"
        title="Tìm kiếm nhanh hoặc gõ lệnh (Ctrl+K)"
      >
        <Search size={16} aria-hidden="true" />
        <span className="calm-rail-label">Tìm kiếm</span>
        <kbd className="calm-rail-kbd">Ctrl K</kbd>
      </button>

      {/* Danh sách điều hướng theo nhóm */}
      <nav className="calm-rail-nav" aria-label="Menu chính">
        {groups.map((group) => (
          <div key={group.group} className="calm-rail-group">
            <div className="calm-rail-group-title">{group.group}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = isRailItemActive(item.href, pathname);
              const showBadge = item.badgeKey === 'leaves' && pendingLeaveCount > 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onMouseEnter={() => warmRouteData(item.href)}
                  onFocus={() => warmRouteData(item.href)}
                  onPointerDown={() => warmRouteData(item.href)}
                  onClick={() => warmRouteData(item.href)}
                  className={`calm-rail-item${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  title={isWide ? undefined : item.name}
                >
                  <span className="calm-rail-icon">
                    <Icon size={20} strokeWidth={isActive ? 2 : 1.5} />
                  </span>
                  <span className="calm-rail-label">{item.name}</span>
                  {showBadge && (
                    <span className="calm-rail-badge" aria-label={`${pendingLeaveCount} đơn nghỉ phép chờ duyệt`}>
                      {pendingLeaveCount > 99 ? '99+' : pendingLeaveCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Chất lượng đồ hoạ 3D (SH-076) */}
      <div className="calm-rail-gfx">{gfxSlot}</div>

      {/* Thu gọn / Mở rộng (SH-075) — nằm trong rail, ngay trên footer */}
      <div className="calm-rail-toggle-section">
        <button
          type="button"
          onClick={onToggle}
          className="calm-rail-item calm-rail-toggle"
          aria-expanded={isWide}
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          <span className="calm-rail-icon">
            <ChevronLeft size={20} strokeWidth={1.5} className="calm-rail-toggle-icon" />
          </span>
          <span className="calm-rail-label">Thu gọn</span>
        </button>
      </div>

      {/* Footer tài khoản + Đăng xuất (SH-077: chỉ xoá token cục bộ, như hôm nay) */}
      <div className="calm-rail-footer" title={`${username} · ${role}`}>
        <span className="calm-rail-avatar" aria-hidden="true">{getMonogram(username)}</span>
        <div className="calm-rail-user">
          <div className="calm-rail-user-name">{username}</div>
          <div className="calm-rail-user-role">{roleLabel(role)}</div>
        </div>
        <button type="button" onClick={onLogout} className="calm-rail-logout" title="Đăng xuất" aria-label="Đăng xuất">
          <LogOut size={16} aria-hidden="true" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

/** Rail desktop có trạng thái: vai trò, developer, thu gọn (localStorage), badge đơn nghỉ phép, đăng xuất. */
export function CalmRail() {
  const pathname = usePathname();
  const router = useRouter();
  const isDeveloper = useDeveloperAccess();

  // Thu gọn/mở rộng: localStorage `fp_siderail_expanded` + sự kiện `storage` / `fp-siderail-toggle` (không cascading render)
  const isWide = useSyncExternalStore(subscribeSideRail, readSideRailExpanded, getServerSideRailExpanded);
  const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const userInfo = isHydrated ? getUserInfo() : null;
  const pendingLeaveCount = usePendingLeaveCount();

  const items = filterNavItems(NAV_ITEMS, userInfo?.role, isDeveloper);

  const handleLogout = () => {
    removeToken();
    router.push('/login');
  };

  return (
    <CalmRailView
      items={items}
      pathname={pathname}
      isWide={isWide}
      pendingLeaveCount={pendingLeaveCount}
      user={userInfo}
      onToggle={() => toggleSideRailExpanded(isWide)}
      onLogout={handleLogout}
      gfxSlot={<GfxQualitySwitch compact isWide={isWide} />}
    />
  );
}

export default CalmRail;
