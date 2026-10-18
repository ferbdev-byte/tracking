'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { isAuthenticated } from '../lib/auth';

// Routes that don't need auth or sidebar
const PUBLIC_ROUTES = ['/login'];

import Header from './Header';
import { LucianSideRail } from './navigation/LucianSideRail';
import { LucianBottomTabBar } from './navigation/LucianBottomTabBar';
import { LucianCommandPalette } from './navigation/LucianCommandPalette';
import WelcomeOverlay from './three/WelcomeOverlay';

const emptySubscribe = () => () => {};

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublic = PUBLIC_ROUTES.includes(pathname);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isAuthed = isClient ? isAuthenticated() : false;

  useEffect(() => {
    if (!isPublic && isClient && !isAuthed) {
      router.replace('/login');
    }
  }, [isPublic, isClient, isAuthed, router]);

  // Public routes (login page): render without any shell
  if (isPublic) {
    return <>{children}</>;
  }

  // Private routes: show loading until auth is confirmed
  if (!isClient || !isAuthed) {
    return (
      <div
        className="flex h-full w-full items-center justify-center flex-col gap-3"
        style={{ background: 'var(--fp-bg-base)' }}
      >
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center animate-fp-spin-slow"
          style={{
            border: '2px solid var(--fp-border-strong)',
            borderTopColor: 'var(--fp-accent)',
          }}
        />
        <p style={{ color: 'var(--fp-text-muted)', fontSize: '12px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Đang xác thực...
        </p>
      </div>
    );
  }

  // Authenticated: show full admin shell with Lucian Side Rail & Mobile Tab Bar
  return (
    <div
      className="flex flex-col md:flex-row w-full h-full overflow-hidden"
      style={{ background: 'var(--fp-bg-base)' }}
    >
      <WelcomeOverlay />
      <LucianSideRail />
      <main className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0 min-h-0 bg-[var(--fp-bg-base)]">
        <Header />
        <div className="flex-1 overflow-y-auto pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
          {children}
        </div>
      </main>
      <LucianBottomTabBar />
      <LucianCommandPalette />
    </div>
  );
}
