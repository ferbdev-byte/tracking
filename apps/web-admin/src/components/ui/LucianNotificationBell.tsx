// Lucian UX/UI Prompt #074 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#074
'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import './lucian-074.css';

export interface LucianNotificationItem {
  id: string;
  title: string;
  description: string;
  timeAgo: string;
  badgeEmoji?: string;
  iconBgGradient?: string;
  icon?: React.ReactNode;
  isRead: boolean;
  isImportant?: boolean;
  onClick?: () => void;
}

export interface LucianNotificationBellProps {
  notifications: LucianNotificationItem[];
  onMarkAllRead?: () => void;
  onItemClick?: (item: LucianNotificationItem) => void;
  tabLabels?: {
    all?: string;
    important?: string;
    markAll?: string;
  };
  emptyMessage?: string;
}

export default function LucianNotificationBell({
  notifications,
  onMarkAllRead,
  onItemClick,
  tabLabels = {
    all: 'Tất cả',
    important: 'Cần chú ý',
    markAll: 'Đánh dấu đã đọc',
  },
  emptyMessage = 'Không có thông báo mới',
}: LucianNotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'important'>('all');
  const [isRinging, setIsRinging] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const prevCountRef = useRef(0);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length;
  }, [notifications]);

  // Spring badge pop and bell ring animation when unread count increases
  useEffect(() => {
    if (unreadCount > prevCountRef.current && prevCountRef.current !== 0) {
      setIsRinging(true);
      if (badgeRef.current) {
        badgeRef.current.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(1.5)' },
            { transform: 'scale(1)' },
          ],
          { duration: 450, easing: 'cubic-bezier(0.34, 1.5, 0.64, 1)' }
        );
      }
    }
    prevCountRef.current = unreadCount;
  }, [unreadCount]);

  // Close on Escape or click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
        bellRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const filteredNotifications = useMemo(() => {
    if (activeTab === 'important') {
      return notifications.filter((n) => n.isImportant);
    }
    return notifications;
  }, [notifications, activeTab]);

  const handleRowClick = useCallback(
    (item: LucianNotificationItem) => {
      item.onClick?.();
      onItemClick?.(item);
    },
    [onItemClick]
  );

  return (
    <div
      ref={rootRef}
      className={`ux u074 ${!isOpen ? 'is-closed' : ''}`}
    >
      {/* Bell Trigger */}
      <button
        ref={bellRef}
        type="button"
        className={`u074-bell ${isRinging ? 'ring' : ''}`}
        aria-expanded={isOpen}
        aria-label={`Thông báo, ${unreadCount} chưa đọc`}
        onClick={() => setIsOpen((prev) => !prev)}
        onAnimationEnd={() => setIsRinging(false)}
      >
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <path d="M5.5 15V10a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14zM9 18.5a2 2 0 0 0 4 0" />
        </svg>
        <span
          ref={badgeRef}
          className={`u074-badge ${unreadCount === 0 ? 'zero' : ''}`}
          aria-hidden="true"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      </button>

      {/* Dropdown Panel */}
      <div
        className="u074-pan"
        role="region"
        aria-label="Danh sách thông báo"
      >
        {/* Header Tabs */}
        <div className="u074-ph" role="tablist" aria-label="Lọc thông báo">
          <button
            type="button"
            className="u074-tab"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
          >
            {tabLabels.all || 'Tất cả'}
          </button>
          <button
            type="button"
            className="u074-tab"
            role="tab"
            aria-selected={activeTab === 'important'}
            onClick={() => setActiveTab('important')}
          >
            {tabLabels.important || 'Cần chú ý'}
          </button>
          <button
            type="button"
            className="u074-all"
            disabled={unreadCount === 0}
            onClick={() => onMarkAllRead?.()}
          >
            {tabLabels.markAll || 'Đánh dấu đã đọc'}
          </button>
        </div>

        {/* Notifications List */}
        <ul className="u074-list" aria-live="polite">
          {filteredNotifications.length === 0 ? (
            <li className="u074-empty">{emptyMessage}</li>
          ) : (
            filteredNotifications.map((item) => {
              const bgGradient =
                item.iconBgGradient ||
                'linear-gradient(140deg, var(--ux-accent, #fa5d19), #f97316)';

              return (
                <li key={item.id} className="u074-it">
                  <div>
                    <button
                      type="button"
                      className={`u074-row ${item.isRead ? 'read' : ''}`}
                      onClick={() => handleRowClick(item)}
                      aria-label={`${item.title}, ${item.description}, ${item.isRead ? 'đã đọc' : 'chưa đọc'}`}
                    >
                      <span
                        className="u074-av"
                        style={
                          {
                            '--g': bgGradient,
                          } as React.CSSProperties
                        }
                        aria-hidden="true"
                      >
                        {item.icon ? (
                          item.icon
                        ) : (
                          <span className="text-sm font-bold">FP</span>
                        )}
                        {item.badgeEmoji && <em>{item.badgeEmoji}</em>}
                      </span>

                      <span className="u074-tx">
                        <b>{item.title}</b>
                        <p>{item.description}</p>
                        <small>{item.timeAgo}</small>
                      </span>

                      <span className="u074-dot" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
