'use client';
import DeveloperRouteBoundary from './DeveloperRouteBoundary';

import { useEffect, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { isAuthenticated } from '../lib/auth';

// Routes that don't need auth or sidebar
const PUBLIC_ROUTES = ['/login'];

import { useControlMotion } from '@/hooks/useControlMotion';
import { CalmRail } from './calm/CalmRail';
import { CalmHeader } from './calm/CalmHeader';
import { CalmBottomTabBar } from './calm/CalmBottomTabBar';
import { LucianCommandPalette } from './navigation/LucianCommandPalette';
import { useRef } from 'react';

const emptySubscribe = () => () => {};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = PUBLIC_ROUTES.includes(pathname);
  const shellRef = useRef<HTMLDivElement>(null);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isAuthed = isClient ? isAuthenticated() : false;
  useControlMotion(shellRef, isAuthed && !isPublic, pathname);

  useEffect(() => {
    if (!isPublic && isClient && !isAuthed) {
      router.replace('/login');
    }
  }, [isPublic, isClient, isAuthed, router]);

  // Public routes (login page): render without any shell
  if (isPublic) {
    return <><DeveloperRouteBoundary>{children}</DeveloperRouteBoundary></>;
  }

  // Private routes: show loading until auth is confirmed
  if (!isClient || !isAuthed) {
    return (
      <div
        className="fp-calm flex h-full w-full items-center justify-center flex-col gap-3"
        style={{ background: 'var(--fp-bg-base)' }}
      >
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center animate-fp-spin-slow"
          style={{
            border: '2px solid var(--fp-border-strong)',
            borderTopColor: 'var(--fp-accent)',
          }}
        />
        <p style={{ color: 'var(--fp-text-muted)', fontSize: '13px', fontWeight: 600 }}>
          Đang xác thực...
        </p>
      </div>
    );
  }

  // Authenticated: khung Calm Enterprise (rail + header + tab bar + palette); trang chưa chuyển tự bọc .fp-legacy
  return (
    <div
      ref={shellRef}
      className="fp-calm flex flex-col md:flex-row w-full h-full overflow-hidden relative"
      style={{ background: 'var(--fp-bg-base)' }}
    >
      <CalmRail />
      <main className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0 min-h-0 bg-[var(--fp-bg-base)] z-[2]">
        <CalmHeader />
        {/* Page Warp Transition Container */}
        <div
          key={pathname}
          className="flex-1 overflow-hidden pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0 flex flex-col min-h-0"
        >
          <DeveloperRouteBoundary>{children}</DeveloperRouteBoundary>
        </div>
      </main>
      <CalmBottomTabBar />
      <LucianCommandPalette />
    </div>
  );
}
