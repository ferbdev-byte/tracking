'use client';
import { useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';

import React, { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  BarChart2,
  Building2,
  Users,
  History,
  Activity,
  ShieldAlert,
  Image as ImageIcon,
  BookOpen,
  User,
  SunMoon,
  RefreshCw,
  Bell,
  LogOut,
  CornerDownLeft,
} from 'lucide-react';
import { getUserInfo, canViewHelp, removeToken } from '@/lib/auth';
import { operationalFetch, invalidateOperationalCache } from '@/lib/operationalCache';
import { useToast } from '@/components/providers/ToastProvider';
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

interface CommandItem {
  id: string;
  category: 'NAVIGATION' | 'EMPLOYEES' | 'ACTIONS';
  title: string;
  subtitle?: string;
  icon: React.ElementType;
  keywords?: string[];
  action: () => void;
}

const emptySubscribe = () => () => {};

/**
 * Lucian UX/UI 046 - Command Palette
 * Kích hoạt bằng phím tắt Ctrl+K / Cmd+K
 * Giữ nguyên tắc an toàn: CHỈ có Điều hướng, Tìm kiếm nhân viên và Hành động an toàn.
 * KHÔNG bao gồm các hành động xóa, duyệt, hoặc thu hồi.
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

    // 1. Nhóm Điều hướng (Lọc theo vai trò)
    const navConfigs = [
      { id: 'nav-dashboard', title: 'Bảng điều khiển', subtitle: 'Tổng quan giám sát GPS và chấm công', href: '/', icon: LayoutDashboard },
      { id: 'nav-reconciliation', title: 'Công & Lương', subtitle: 'Bảng công tháng, cần kiểm tra và phát hành lương', href: '/timesheets', icon: ClipboardList },
      { id: 'nav-accounting', title: 'Không gian Kế toán', subtitle: 'Thu chi, tạm ứng, công nợ và đối soát ngân hàng', href: '/accounting', icon: ClipboardList, roles: ['ACCOUNTANT', 'SUPER_ADMIN', 'IT'] },
      { id: 'nav-leaves', title: 'Đơn nghỉ phép', subtitle: 'Quản lý đơn xin nghỉ phép nhân viên', href: '/leaves', icon: CalendarDays, roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'] },
      { id: 'nav-reports', title: 'Báo cáo', subtitle: 'Thống kê tổng hợp chấm công và chuyên cần', href: '/reports', icon: BarChart2, roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'] },
      { id: 'nav-org', title: 'Phòng ban & Đội nhóm', subtitle: 'Cơ cấu phòng ban và đội nhóm', href: '/organization', icon: Building2, roles: ['SUPER_ADMIN', 'ADMIN'] },
      { id: 'nav-accounts', title: 'Tài khoản', subtitle: 'Quản trị danh sách tài khoản nhân sự', href: '/accounts', icon: Users, roles: ['SUPER_ADMIN', 'ADMIN'] },
      { id: 'nav-audit', title: 'Nhật ký hệ thống', subtitle: 'Audit log kiểm toán toàn bộ thao tác', href: '/audit-log', icon: History, roles: ['IT', 'SUPER_ADMIN', 'ADMIN'] },
      { id: 'nav-dev', title: 'Dev', subtitle: 'Chẩn đoán thiết bị và hệ thống', href: '/dev', icon: Activity, devOnly: true },
      { id: 'nav-health', title: 'Hệ thống', subtitle: 'Giám sát tài nguyên máy chủ & kết nối mạng', href: '/system-health', icon: Activity, roles: ['IT'], devOnly: true },
      { id: 'nav-sessions', title: 'Phiên đăng nhập', subtitle: 'Theo dõi phiên truy cập bảo mật', href: '/sessions', icon: ShieldAlert, roles: ['IT'], devOnly: true },
      { id: 'nav-gallery', title: 'Thư viện ảnh', subtitle: 'Kho ảnh check-in hiện trường thực tế', href: '/gallery', icon: ImageIcon },
      { id: 'nav-help', title: 'Hướng dẫn sử dụng', subtitle: 'Tài liệu hướng dẫn vận hành chuẩn', href: '/help', roles: ['SUPER_ADMIN', 'IT'], icon: BookOpen },
    ];

    for (const c of navConfigs) {
      if (c.devOnly && !isDeveloper) continue;
      if (c.href === '/help' && !canViewHelp(userInfo?.role)) continue;
      if (c.roles && (!userInfo || !c.roles.includes(userInfo.role))) continue;

      items.push({
        id: c.id,
        category: 'NAVIGATION',
        title: c.title,
        subtitle: c.subtitle,
        icon: c.icon,
        keywords: [c.title.toLowerCase(), c.href.replace('/', '')],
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
  const filteredCommands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allCommands;
    return allCommands.filter((item) => {
      if (item.title.toLowerCase().includes(q)) return true;
      if (item.subtitle && item.subtitle.toLowerCase().includes(q)) return true;
      if (item.keywords?.some((k) => k.includes(q))) return true;
      return false;
    });
  }, [allCommands, searchQuery]);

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
  const grouped = useMemo(() => {
    const nav = filteredCommands.filter((c) => c.category === 'NAVIGATION');
    const emp = filteredCommands.filter((c) => c.category === 'EMPLOYEES').slice(0, 10);
    const act = filteredCommands.filter((c) => c.category === 'ACTIONS');
    return { nav, emp, act };
  }, [filteredCommands]);

  if (!isOpen) return null;

  let flatCounter = -1;

  return (
    <div
      className="u046-backdrop"
      onClick={() => setIsOpen(false)}
      role="presentation"
    >
      <div
        className="u046-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Thanh tìm kiếm và điều hướng nhanh"
      >
        {/* Search Input Box */}
        <div className="u046-search-box">
          <Search size={18} className="u046-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="u046-input"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Tìm chức năng, nhân viên hoặc hành động... (Esc để đóng)"
            aria-autocomplete="list"
          />
          <span className="u046-shortcut-badge">ESC</span>
        </div>

        {/* Results List */}
        <div className="u046-list" ref={listRef} role="listbox">
          {filteredCommands.length === 0 ? (
            <div className="u046-empty">Không tìm thấy kết quả phù hợp cho &quot;{searchQuery}&quot;</div>
          ) : (
            <>
              {/* Nhóm Điều hướng */}
              {grouped.nav.length > 0 && (
                <div>
                  <div className="u046-group-title">Điều hướng trang</div>
                  {grouped.nav.map((item) => {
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
                        className={`u046-item ${isSelected ? 'selected' : ''}`}
                        onClick={item.action}
                        onMouseEnter={() => setSelectedIndex(currIndex)}
                      >
                        <span className="u046-item-icon">
                          <Icon size={18} />
                        </span>
                        <div className="u046-item-content">
                          <div className="u046-item-title">{item.title}</div>
                          {item.subtitle && <div className="u046-item-desc">{item.subtitle}</div>}
                        </div>
                        <CornerDownLeft size={14} className="u046-enter-hint" />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Nhóm Nhân viên */}
              {grouped.emp.length > 0 && (
                <div>
                  <div className="u046-group-title">Nhân viên hiện trường</div>
                  {grouped.emp.map((item) => {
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
                        className={`u046-item ${isSelected ? 'selected' : ''}`}
                        onClick={item.action}
                        onMouseEnter={() => setSelectedIndex(currIndex)}
                      >
                        <span className="u046-item-icon">
                          <Icon size={18} />
                        </span>
                        <div className="u046-item-content">
                          <div className="u046-item-title">{item.title}</div>
                          {item.subtitle && <div className="u046-item-desc">{item.subtitle}</div>}
                        </div>
                        <CornerDownLeft size={14} className="u046-enter-hint" />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Nhóm Hành động an toàn */}
              {grouped.act.length > 0 && (
                <div>
                  <div className="u046-group-title">Hành động an toàn</div>
                  {grouped.act.map((item) => {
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
                        className={`u046-item ${isSelected ? 'selected' : ''}`}
                        onClick={item.action}
                        onMouseEnter={() => setSelectedIndex(currIndex)}
                      >
                        <span className="u046-item-icon">
                          <Icon size={18} />
                        </span>
                        <div className="u046-item-content">
                          <div className="u046-item-title">{item.title}</div>
                          {item.subtitle && <div className="u046-item-desc">{item.subtitle}</div>}
                        </div>
                        <CornerDownLeft size={14} className="u046-enter-hint" />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer shortcuts helper */}
        <div className="u046-footer">
          <div className="u046-footer-hints">
            <span><span className="u046-hint-key">↑</span><span className="u046-hint-key">↓</span> Chọn mục</span>
            <span><span className="u046-hint-key">↵</span> Mở</span>
            <span><span className="u046-hint-key">ESC</span> Đóng</span>
          </div>
          <span className="text-xs text-[var(--fp-text-muted)] font-mono">FieldPulse Quick Command</span>
        </div>
      </div>
    </div>
  );
}

export default LucianCommandPalette;
