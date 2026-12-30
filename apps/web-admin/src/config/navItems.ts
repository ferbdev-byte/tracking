import type React from 'react';
import {
  LayoutDashboard,
  FileText,
  ClipboardList,
  Banknote,
  CalendarDays,
  BarChart2,
  Building2,
  Users,
  History,
  Image as ImageIcon,
  BookOpen,
  Clapperboard,
  Activity,
  ShieldAlert,
  Globe,
} from '@/icons';
import { canUseWebAdmin, canViewHelp, isContractsOnly } from '@/lib/auth';

/**
 * Nguồn sự thật duy nhất của thanh điều hướng (rail desktop, tab bar mobile, bảng lệnh).
 * - Mảng `roles` / `devOnly` / `badgeKey` của từng mục giữ nguyên như LucianSideRail.tsx trước redesign.
 * - Thứ tự theo TARGET-IA §3; `group` theo prototype Shell.dc.html (AppRail).
 * - `palette` giữ id / tiêu đề / mô tả / thứ tự lệnh của LucianCommandPalette hôm nay (SH-105…SH-117).
 */
export const NAV_GROUPS = ['Hiện trường', 'Tài chính', 'Nhân sự', 'Tổ chức', 'Hệ thống', 'Nhà phát triển'] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export interface NavPaletteConfig {
  id: string;
  title: string;
  subtitle: string;
  /** Thứ tự lệnh trong bảng lệnh (giữ như hôm nay, không theo rail). */
  order: number;
  /** Icon riêng của bảng lệnh nếu khác icon rail. */
  icon?: React.ElementType;
}

export interface NavItemConfig {
  name: string;
  href: string;
  icon: React.ElementType;
  group: NavGroup;
  roles?: string[];
  badgeKey?: 'leaves';
  devOnly?: boolean;
  palette: NavPaletteConfig;
}

export const NAV_ITEMS: NavItemConfig[] = [
  // `/` và `/gallery`: mọi vai trò trừ ACCOUNTANT (DECISIONS-2026-11-03 §2 — API trả rỗng cho kế toán)
  { name: 'Bảng điều khiển', href: '/', icon: LayoutDashboard, group: 'Hiện trường', roles: ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'], palette: { id: 'nav-dashboard', title: 'Bảng điều khiển', subtitle: 'Tổng quan giám sát GPS và chấm công', order: 0 } },
  { name: 'Kế toán', href: '/accounting', icon: Banknote, group: 'Tài chính', roles: ['ACCOUNTANT', 'SUPER_ADMIN'], palette: { id: 'nav-accounting', title: 'Không gian Kế toán', subtitle: 'Dòng tiền, thu chi, tạm ứng và đối soát ngân hàng', order: 2, icon: ClipboardList } },
  { name: 'Công & Lương', href: '/timesheets', icon: ClipboardList, group: 'Tài chính', palette: { id: 'nav-reconciliation', title: 'Công & Lương', subtitle: 'Bảng công tháng, cần kiểm tra và phát hành lương', order: 1 } },
  { name: 'Đơn nghỉ phép', href: '/leaves', icon: CalendarDays, group: 'Nhân sự', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'], badgeKey: 'leaves', palette: { id: 'nav-leaves', title: 'Đơn nghỉ phép', subtitle: 'Quản lý đơn xin nghỉ phép nhân viên', order: 3 } },
  { name: 'Báo cáo', href: '/reports', icon: BarChart2, group: 'Nhân sự', roles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'], palette: { id: 'nav-reports', title: 'Báo cáo', subtitle: 'Thống kê tổng hợp chấm công và chuyên cần', order: 4 } },
  { name: 'Phòng ban & Đội nhóm', href: '/organization', icon: Building2, group: 'Tổ chức', roles: ['SUPER_ADMIN', 'ADMIN'], palette: { id: 'nav-org', title: 'Phòng ban & Đội nhóm', subtitle: 'Cơ cấu phòng ban và đội nhóm', order: 5 } },
  { name: 'Tài khoản', href: '/accounts', icon: Users, group: 'Tổ chức', roles: ['SUPER_ADMIN', 'ADMIN'], palette: { id: 'nav-accounts', title: 'Tài khoản', subtitle: 'Quản trị danh sách tài khoản nhân sự', order: 6 } },
  { name: 'Website', href: '/website', icon: Globe, group: 'Tổ chức', roles: ['SUPER_ADMIN'], palette: { id: 'nav-website', title: 'Website', subtitle: 'Yêu cầu tư vấn, bài viết, bảng giá và tra cứu tiêu hủy', order: 14 } },
  { name: 'Nhật ký', href: '/audit-log', icon: History, group: 'Hệ thống', roles: ['IT', 'SUPER_ADMIN', 'ADMIN'], palette: { id: 'nav-audit', title: 'Nhật ký hệ thống', subtitle: 'Audit log kiểm toán toàn bộ thao tác', order: 7 } },
  { name: 'Thư viện ảnh', href: '/gallery', icon: ImageIcon, group: 'Hiện trường', roles: ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'], palette: { id: 'nav-gallery', title: 'Thư viện ảnh', subtitle: 'Kho ảnh check-in hiện trường thực tế', order: 11 } },
  // B266: contracts and expiry reminders; placed here so no role's first four mobile tabs move. Same roles as CONTRACT_ROLES (contractsLogic).
  { name: 'Hồ sơ và hợp đồng', href: '/contracts', icon: FileText, group: 'Tổ chức', roles: ['SUPER_ADMIN', 'ADMIN', 'IT', 'MANAGER'], palette: { id: 'nav-contracts', title: 'Hồ sơ và hợp đồng', subtitle: 'Tải hợp đồng lên, theo dõi hạn và lịch trợ lý nhắc', order: 15 } },
  { name: 'Hướng dẫn', href: '/help', icon: BookOpen, group: 'Hệ thống', roles: ['SUPER_ADMIN', 'IT'], palette: { id: 'nav-help', title: 'Hướng dẫn sử dụng', subtitle: 'Tài liệu hướng dẫn vận hành chuẩn', order: 12 } },
  { name: 'Hướng dẫn kỹ thuật', href: '/it-guides', icon: Clapperboard, group: 'Hệ thống', roles: ['IT'], palette: { id: 'nav-it-guides', title: 'Hướng dẫn kỹ thuật', subtitle: 'Video hướng dẫn nối SePay, chỉ vai trò IT', order: 13 } },
  { name: 'Dev', href: '/dev', icon: Activity, group: 'Nhà phát triển', devOnly: true, palette: { id: 'nav-dev', title: 'Dev', subtitle: 'Chẩn đoán thiết bị và hệ thống', order: 8 } },
  { name: 'Hệ thống', href: '/system-health', icon: Activity, group: 'Nhà phát triển', roles: ['IT'], devOnly: true, palette: { id: 'nav-health', title: 'Hệ thống', subtitle: 'Giám sát tài nguyên máy chủ & kết nối mạng', order: 9 } },
  { name: 'Phiên đăng nhập', href: '/sessions', icon: ShieldAlert, group: 'Nhà phát triển', roles: ['IT'], devOnly: true, palette: { id: 'nav-sessions', title: 'Phiên đăng nhập', subtitle: 'Theo dõi phiên truy cập bảo mật', order: 10 } },
];

/**
 * Quy tắc lọc theo vai trò — y hệt LucianSideRail / LucianBottomTabBar / LucianCommandPalette hôm nay:
 * `devOnly && !isDeveloper` ẩn; `/help` theo `canViewHelp`; có `roles` thì vai trò phải nằm trong mảng.
 * Vai trò không mở được web (EMPLOYEE — `canUseWebAdmin`) không thấy mục nào; MANAGER chỉ thấy Hồ sơ và hợp đồng (`isContractsOnly`).
 */
export function filterNavItems(items: NavItemConfig[], role: string | null | undefined, isDeveloper: boolean): NavItemConfig[] {
  if (isContractsOnly(role)) return items.filter((item) => item.href === '/contracts');
  if (role && !canUseWebAdmin(role)) return [];
  return items.filter((item) => {
    if (item.devOnly && !isDeveloper) return false;
    if (item.href === '/help') return canViewHelp(role);
    if (!item.roles) return true;
    if (!role) return false;
    return item.roles.includes(role);
  });
}

export interface NavItemGroup {
  group: NavGroup;
  items: NavItemConfig[];
}

/** Gom theo nhóm, giữ thứ tự NAV_GROUPS; nhóm không có mục nào thì không trả về. */
export function groupNavItems(items: NavItemConfig[]): NavItemGroup[] {
  return NAV_GROUPS.map((group) => ({ group, items: items.filter((item) => item.group === group) })).filter((g) => g.items.length > 0);
}

/** Danh sách cho bảng lệnh: cùng mục, sắp theo thứ tự lệnh hôm nay. */
export function getPaletteNavItems(items: NavItemConfig[]): NavItemConfig[] {
  return [...items].sort((a, b) => a.palette.order - b.palette.order);
}

/** Mục đang mở trên rail (như LucianSideRail): `/` bằng đúng; mục khác theo tiền tố; payroll/reconciliation → Công & Lương. */
export function isRailItemActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  if (pathname === href || pathname.startsWith(`${href}/`)) return true;
  return href === '/timesheets' && (pathname.startsWith('/payroll') || pathname === '/reconciliation');
}

/** Mục đang mở trên tab bar (như LucianBottomTabBar): bằng đúng; payroll/reconciliation → Công & Lương. */
export function isTabItemActive(href: string, pathname: string): boolean {
  if (pathname === href) return true;
  return href === '/timesheets' && (pathname.startsWith('/payroll') || pathname === '/reconciliation');
}
