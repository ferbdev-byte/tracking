'use client';
import { useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';

import React, { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  User,
  SunMoon,
  RefreshCw,
  Bell,
  LogOut,
} from '@/icons';
import { getUserInfo, removeToken } from '@/lib/auth';
import { operationalFetch, invalidateOperationalCache } from '@/lib/operationalCache';
import { useToast } from '@/components/providers/ToastProvider';
import { NAV_ITEMS, filterNavItems, getPaletteNavItems } from '@/config/navItems';
import '../ui/lucian-046.css';

interface EmployeeMinimal {
  id: number;
  name?: string;
  fullName?: string;
  username?: string;
  code?: string;
  employeeCode?: string;
  departmentName?: string;
  department?: { name?: string };
}

export interface CommandItem {
  id: string;
  category: 'NAVIGATION' | 'EMPLOYEES' | 'ACTIONS';
  title: string;
  subtitle?: string;
  icon: React.ElementType;
  keywords?: string[];
  action: () => void;
}

const emptySubscribe = () => () => {};

/** Lọc substring không phân biệt hoa thường trên title, subtitle, keywords (SH-104) — thuần, test được. */
export function filterCommands(allCommands: CommandItem[], searchQuery: string): CommandItem[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return allCommands;
  return allCommands.filter((item) => {
    if (item.title.toLowerCase().includes(q)) return true;
    if (item.subtitle && item.subtitle.toLowerCase().includes(q)) return true;
    if (item.keywords?.some((k) => k.includes(q))) return true;
    return false;
  });
}

/** Phân nhóm hiển thị: Điều hướng trang · Nhân viên hiện trường (tối đa 10) · Hành động an toàn. */
export function groupCommands(filteredCommands: CommandItem[]) {
  const nav = filteredCommands.filter((c) => c.category === 'NAVIGATION');
  const emp = filteredCommands.filter((c) => c.category === 'EMPLOYEES').slice(0, 10);
  const act = filteredCommands.filter((c) => c.category === 'ACTIONS');
  return { nav, emp, act };
}

export interface CommandPaletteViewProps {
  searchQuery: string;
  onQueryChange: (value: string) => void;
  onInputKeyDown?: (e: React.KeyboardEvent) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  listRef?: React.Ref<HTMLDivElement>;
  grouped: { nav: CommandItem[]; emp: CommandItem[]; act: CommandItem[] };
  /** Tổng số lệnh sau lọc (0 → trạng thái rỗng). */
  resultCount: number;
  selectedIndex: number;
  onHoverIndex?: (index: number) => void;
  onClose: () => void;
}

const GROUP_TITLES = {
  nav: 'Điều hướng trang',
  emp: 'Nhân viên hiện trường',
  act: 'Hành động an toàn',
} as const;

/**
 * Phần hiển thị thuần của bảng lệnh (Calm Enterprise · ShellDialogs › Bảng lệnh Ctrl+K).
 * Dialog `aria-label="Thanh tìm kiếm và điều hướng nhanh"`, ô tìm + ESC, 3 nhóm, trạng thái rỗng, footer phím tắt.
 */
export function CommandPaletteView({
  searchQuery,
  onQueryChange,
  onInputKeyDown,
  inputRef,
  listRef,
  grouped,
  resultCount,
  selectedIndex,
  onHoverIndex,
  onClose,
}: CommandPaletteViewProps) {
  let flatCounter = -1;
  const renderGroup = (key: 'nav' | 'emp' | 'act') => {
    const items = grouped[key];
    if (items.length === 0) return null;
    return (
      <div key={key} role="group" aria-label={GROUP_TITLES[key]}>
        <div className="u046-group-title">{GROUP_TITLES[key]}</div>
        {items.map((item) => {
          flatCounter++;
          const currIndex = flatCounter;
          const isSelected = currIndex === selectedIndex;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`u046-item ${isSelected ? 'selected' : ''}${key === 'emp' ? ' u046-item--emp' : ''}`}
              onClick={item.action}
              onMouseEnter={() => onHoverIndex?.(currIndex)}
            >
              <span className="u046-item-icon" aria-hidden="true">
                <Icon size={16} />
              </span>
              <div className="u046-item-content">
                <div className="u046-item-title">{item.title}</div>
                {item.subtitle && <div className="u046-item-desc">{item.subtitle}</div>}
              </div>
              <span className="u046-kbd u046-enter-hint" aria-hidden="true">↵</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="u046-backdrop" onClick={onClose} role="presentation">
      <div
        className="u046-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Thanh tìm kiếm và điều hướng nhanh"
      >
        {/* Ô tìm kiếm */}
        <div className="u046-search-box">
          <Search size={18} className="u046-search-icon" aria-hidden="true" />
          <label htmlFor="u046-query" className="u046-sr-only">Tìm chức năng, nhân viên hoặc hành động</label>
          <input
            id="u046-query"
            ref={inputRef}
            type="text"
            className="u046-input"
            value={searchQuery}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Tìm chức năng, nhân viên hoặc hành động... (Esc để đóng)"
            aria-autocomplete="list"
            autoComplete="off"
          />
          <span className="u046-kbd u046-shortcut-badge" aria-hidden="true">ESC</span>
        </div>

        {/* Danh sách kết quả */}
        <div className="u046-list" ref={listRef} role="listbox" aria-label="Kết quả">
          {resultCount === 0 ? (
            <div className="u046-empty">Không tìm thấy kết quả phù hợp cho &quot;{searchQuery}&quot;</div>
          ) : (
            <>
              {renderGroup('nav')}
              {renderGroup('emp')}
              {renderGroup('act')}
            </>
          )}
        </div>

        {/* Footer phím tắt */}
        <div className="u046-footer">
          <div className="u046-footer-hints">
            <span><span className="u046-kbd u046-hint-key" aria-hidden="true">↑</span><span className="u046-kbd u046-hint-key" aria-hidden="true">↓</span> Chọn mục</span>
            <span><span className="u046-kbd u046-hint-key" aria-hidden="true">↵</span> Mở</span>
            <span><span className="u046-kbd u046-hint-key" aria-hidden="true">Esc</span> Đóng</span>
          </div>
          <span className="u046-footer-brand">Bảo Long Scrap Hub Quick Command</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Bảng lệnh (SH-100…122) — kích hoạt Ctrl+K / Cmd+K hoặc sự kiện `open-command-palette`.
 * Giữ nguyên tắc an toàn: CHỈ có Điều hướng, Tìm kiếm nhân viên và Hành động an toàn.
 * KHÔNG bao gồm các hành động xóa, duyệt, hoặc thu hồi. Mọi lệnh / hành vi giữ nguyên; giao diện qua `CommandPaletteView`.
 */
export function LucianCommandPalette() {
  const router = useRouter();
  const isDeveloper = useDeveloperAccess();
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [employees, setEmployees] = useState<EmployeeMinimal[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const userInfo = isHydrated ? getUserInfo() : null;

  const openPalette = useCallback(() => {
    setSearchQuery('');
    setSelectedIndex(0);
    setIsOpen(true);
  }, []);

  // Lắng nghe phím tắt Ctrl+K / Cmd+K và custom event
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => {
          if (!prev) {
            setSearchQuery('');
            setSelectedIndex(0);
            return true;
          }
          return false;
        });
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-command-palette', openPalette);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-command-palette', openPalette);
    };
  }, [isOpen, openPalette]);

  // Focus input và load danh sách nhân viên khi mở palette
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => inputRef.current?.focus(), 50);

    let active = true;
    operationalFetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/v1/employees`, undefined, 30000)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list: EmployeeMinimal[] = Array.isArray(data) ? data : data.data || [];
        setEmployees(list);
      })
      .catch(() => {});

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen]);

  // Toggle Theme Sáng / Tối
  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    const isDark = root.classList.contains('dark');
    if (isDark) {
      root.classList.remove('dark');
      try {
        localStorage.setItem('fp_theme', 'light');
      } catch {}
      showToast('Đã chuyển sang giao diện Sáng');
    } else {
      root.classList.add('dark');
      try {
        localStorage.setItem('fp_theme', 'dark');
      } catch {}
      showToast('Đã chuyển sang giao diện Tối');
    }
    setIsOpen(false);
  }, [showToast]);

  // Làm mới dữ liệu toàn hệ thống
  const handleRefreshData = useCallback(() => {
    invalidateOperationalCache();
    window.dispatchEvent(new CustomEvent('refresh-data'));
    window.dispatchEvent(new CustomEvent('leaves-updated'));
    showToast('Đang làm mới dữ liệu toàn hệ thống...');
    setIsOpen(false);
  }, [showToast]);

  // Mở chuông thông báo
  const handleOpenNotifications = useCallback(() => {
    window.dispatchEvent(new CustomEvent('open-notifications-dropdown'));
    setIsOpen(false);
  }, []);

  // Đăng xuất an toàn
  const handleLogout = useCallback(() => {
    setIsOpen(false);
    removeToken();
    router.push('/login');
  }, [router]);

  // Xây dựng danh sách mục lệnh
  const allCommands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    // 1. Nhóm Điều hướng — dùng chung NAV_ITEMS (src/config/navItems.ts): cùng quy tắc vai trò với rail / tab bar,
    //    giữ id / tiêu đề / mô tả / thứ tự lệnh của bảng lệnh hôm nay (SH-105…SH-117)
    for (const c of getPaletteNavItems(filterNavItems(NAV_ITEMS, userInfo?.role, isDeveloper))) {
      items.push({
        id: c.palette.id,
        category: 'NAVIGATION',
        title: c.palette.title,
        subtitle: c.palette.subtitle,
        icon: c.palette.icon ?? c.icon,
        keywords: [c.palette.title.toLowerCase(), c.href.replace('/', '')],
        action: () => {
          setIsOpen(false);
          router.push(c.href);
        },
      });
    }

    // 2. Nhóm Tìm kiếm Nhân viên nhanh
    for (const emp of employees) {
      const empName = emp.name || emp.fullName || emp.username || 'Nhân viên';
      const empCode = (emp.code || emp.employeeCode || `ID-${emp.id}`).toUpperCase();
      const deptName = emp.departmentName || emp.department?.name || '';
      items.push({
        id: `emp-${emp.id}`,
        category: 'EMPLOYEES',
        title: `${empName} (${empCode})`,
        subtitle: deptName ? `Phòng ban: ${deptName}` : 'Xem vị trí & lịch sử nhân viên',
        icon: User,
        keywords: [empName.toLowerCase(), empCode.toLowerCase(), deptName.toLowerCase()],
        action: () => {
          setIsOpen(false);
          if (window.location.pathname !== '/') {
            router.push('/');
          }
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('select-dashboard-employee', { detail: { id: emp.id } }));
          }, 150);
        },
      });
    }

    // 3. Nhóm Hành động An toàn
    items.push({
      id: 'action-theme',
      category: 'ACTIONS',
      title: 'Đổi giao diện Sáng / Tối',
      subtitle: 'Chuyển đổi theme Light / Dark Mode',
      icon: SunMoon,
      keywords: ['theme', 'dark', 'light', 'sang', 'toi'],
      action: handleToggleTheme,
    });

    items.push({
      id: 'action-refresh',
      category: 'ACTIONS',
      title: 'Làm mới dữ liệu',
      subtitle: 'Tải lại toàn bộ dữ liệu mới nhất từ máy chủ',
      icon: RefreshCw,
      keywords: ['refresh', 'lam moi', 'reload', 'sync'],
      action: handleRefreshData,
    });

    items.push({
      id: 'action-notifications',
      category: 'ACTIONS',
      title: 'Xem thông báo mới',
      subtitle: 'Mở trung tâm thông báo và cảnh báo',
      icon: Bell,
      keywords: ['thong bao', 'notification', 'chuong', 'tin nhan'],
      action: handleOpenNotifications,
    });

    items.push({
      id: 'action-logout',
      category: 'ACTIONS',
      title: 'Đăng xuất tài khoản',
      subtitle: 'Thoát phiên làm việc an toàn',
      icon: LogOut,
      keywords: ['dang xuat', 'logout', 'thoat'],
      action: handleLogout,
    });

    return items;
  }, [isDeveloper, userInfo, employees, router, handleToggleTheme, handleRefreshData, handleOpenNotifications, handleLogout]);

  // Lọc theo từ khóa tìm kiếm
  const filteredCommands = useMemo(() => filterCommands(allCommands, searchQuery), [allCommands, searchQuery]);

  // Điều khiển phím mũi tên và Enter
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1 < filteredCommands.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : filteredCommands.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        filteredCommands[selectedIndex].action();
      }
    }
  };

  // Cuộn item được chọn vào vùng nhìn thấy
  useEffect(() => {
    if (!listRef.current) return;
    const selectedEl = listRef.current.querySelector('.u046-item.selected') as HTMLElement | null;
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  // Phân nhóm hiển thị
  const grouped = useMemo(() => groupCommands(filteredCommands), [filteredCommands]);

  if (!isOpen) return null;

  return (
    <CommandPaletteView
      searchQuery={searchQuery}
      onQueryChange={(value) => {
        setSearchQuery(value);
        setSelectedIndex(0);
      }}
      onInputKeyDown={handleInputKeyDown}
      inputRef={inputRef}
      listRef={listRef}
      grouped={grouped}
      resultCount={filteredCommands.length}
      selectedIndex={selectedIndex}
      onHoverIndex={setSelectedIndex}
      onClose={() => setIsOpen(false)}
    />
  );
}

export default LucianCommandPalette;
