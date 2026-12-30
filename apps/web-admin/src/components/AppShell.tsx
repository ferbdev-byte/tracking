'use client';
import DeveloperRouteBoundary from './DeveloperRouteBoundary';

import { useEffect, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { CONTRACTS_HOME, getUserInfo, isAuthenticated, isContractsOnly } from '../lib/auth';
import { PUNCH_TOKEN_KEY } from '../lib/chamCong';
import { warmMainSections } from '../lib/routeData';

// Routes that don't need auth or sidebar (/cham-cong, /cong-viec: the staff pages, with their own login in lib/chamCong)
const PUBLIC_ROUTES = ['/login', '/cham-cong', '/cham-cong/huong-dan', '/cong-viec'];

import { useControlMotion } from '@/hooks/useControlMotion';
import { CalmRail } from './calm/CalmRail';
import { CalmHeader } from './calm/CalmHeader';
import { CalmBottomTabBar } from './calm/CalmBottomTabBar';
import { LucianCommandPalette } from './navigation/LucianCommandPalette';
import WelcomeOverlay from './three/WelcomeOverlay';
import { useGfxQuality } from './three/hooks/useGfxQuality';
import { useRef, useCallback } from 'react';

const emptySubscribe = () => () => {};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = PUBLIC_ROUTES.includes(pathname);
  const { tier } = useGfxQuality();
  const shellRef = useRef<HTMLDivElement>(null);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isAuthed = isClient ? isAuthenticated() : false;
  // B266: Quản lý has only Hồ sơ và hợp đồng on the web; any other address goes there before its page mounts and reads
  const offSection = isAuthed && !isPublic && isContractsOnly(getUserInfo()?.role) && !pathname.startsWith(CONTRACTS_HOME);
  useControlMotion(shellRef, isAuthed && !isPublic, pathname);

  // Cursor tracking for ambient light
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (tier === 'low' || tier === 'off' || !shellRef.current) return;
      shellRef.current.style.setProperty('--mouse-x', `${e.clientX}px`);
      shellRef.current.style.setProperty('--mouse-y', `${e.clientY}px`);
    },
    [tier]
  );

  useEffect(() => {
    if (!isPublic && isClient && !isAuthed) {
      // A home-screen icon opens "/" (the site manifest's start_url): staff signed in at /cham-cong go back there.
      router.replace(localStorage.getItem(PUNCH_TOKEN_KEY) ? '/cham-cong' : '/login');
    }
  }, [isPublic, isClient, isAuthed, router]);
  useEffect(() => { if (offSection) router.replace(CONTRACTS_HOME); }, [offSection, router]);

  // B255: a moment after sign-in, while the first page is on screen, the main sections' first reads start (lib/routeData)
  const signedIn = !isPublic && isAuthed;
  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setTimeout(() => warmMainSections((href) => router.prefetch(href)), 2500);
    return () => window.clearTimeout(timer);
  }, [signedIn, router]);

  // Public routes (login page): render without any shell
  if (isPublic) {
    return <><DeveloperRouteBoundary>{children}</DeveloperRouteBoundary></>;
  }

  // Private routes: show loading until auth is confirmed
  if (!isClient || !isAuthed || offSection) {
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
      onMouseMove={handleMouseMove}
      className="fp-calm calm-shell flex flex-col md:flex-row w-full h-full overflow-hidden relative"
    >
      {/* Ambient Mouse Follower Light (Disabled on Low/Off tier) */}
      {tier !== 'low' && tier !== 'off' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[1] transition-opacity duration-300"
          style={{
            background:
              'radial-gradient(750px circle at var(--mouse-x, 50%) var(--mouse-y, 30%), rgba(15, 118, 110, 0.05), transparent 70%)',
          }}
        />
      )}

      <WelcomeOverlay />
      <CalmRail />
      <main className="calm-main-sheet flex-1 flex flex-col h-full overflow-hidden relative min-w-0 min-h-0 z-[2]">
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
