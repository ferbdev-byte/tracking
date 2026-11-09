'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Chip, type ChipTone } from './Chip';
import './calm-primitives.css';

export interface SubTabItem {
  href: string;
  label: string;
  icon?: React.ElementType;
  count?: number;
  /** Danh từ đi kèm số đếm cho tên truy cập, ví dụ "việc" → "Cần xử lý, 3 việc". */
  countLabel?: string;
  countTone?: ChipTone;
}

export interface SubTabsProps {
  /** Tên workspace làm aria-label của <nav>, ví dụ "Kế toán". */
  label: string;
  items: SubTabItem[];
  /** Mặc định lấy từ usePathname(); truyền vào để test hoặc khi tab là query. */
  pathname?: string;
  isActive?: (href: string, pathname: string) => boolean;
}

const defaultIsActive = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

/**
 * Điều hướng cấp 2 ngay dưới header (Calm Enterprise · SubTabs): link trong <nav> có nhãn, mục hiện tại
 * `aria-current="page"`; KHÔNG dùng role="tablist" vì đổi route, không đổi panel tại chỗ.
 * Mobile: hàng chip 44 px cuộn ngang (CSS).
 */
export function SubTabs({ label, items, pathname, isActive = defaultIsActive }: SubTabsProps) {
  const routerPath = usePathname();
  const current = pathname ?? routerPath ?? '';
  return (
    <nav aria-label={label} className="calm-subtabs">
      <ul className="calm-subtabs-list">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href, current);
          const hasCount = typeof item.count === 'number';
          return (
            <li key={item.href} className="calm-subtabs-li">
              <Link
                href={item.href}
                className="calm-subtab"
                aria-current={active ? 'page' : undefined}
                aria-label={hasCount ? `${item.label}, ${item.count} ${item.countLabel ?? ''}`.trim() : undefined}
              >
                {Icon && <Icon size={16} aria-hidden="true" />}
                <span>{item.label}</span>
                {hasCount && (
                  <Chip tone={item.countTone ?? 'mute'} aria-hidden="true">
                    {item.count}
                  </Chip>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default SubTabs;
