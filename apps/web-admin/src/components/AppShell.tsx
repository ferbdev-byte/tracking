'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { isAuthenticated } from '../lib/auth';
import Sidebar from './Sidebar';

// Routes that don't need auth or sidebar
const PUBLIC_ROUTES = ['/login'];

import Header from './Header';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);

  const isPublic = PUBLIC_ROUTES.includes(pathname);

  useEffect(() => {
    if (isPublic) {
      setChecked(true);
      return;
    }

    if (!isAuthenticated()) {
      router.replace('/login');
    } else {
      setChecked(true);
    }
  }, [pathname, router, isPublic]);

  // Public routes (login page): render without any shell
  if (isPublic) {
    return <>{children}</>;
  }

  // Private routes: show loading until auth is confirmed
  if (!checked) {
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

  // Authenticated: show full admin shell
  return (
    <div
      className="flex flex-col-reverse md:flex-row w-full h-full overflow-hidden"
      style={{ background: 'var(--fp-bg-base)' }}
    >
      <Sidebar />
      <main className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0 min-h-0 bg-[var(--fp-bg-base)]">
        <Header />
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
