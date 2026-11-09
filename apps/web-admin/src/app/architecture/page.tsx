'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { getUserInfo, authFetch } from '@/lib/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function ArchitecturePage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<{ username: string; role: string } | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const user = getUserInfo();
    setCurrentUser(user);
    if (!user) {
      router.push('/login');
      return;
    }
    if (user.role !== 'IT') {
      const timer = setTimeout(() => router.push('/'), 2000);
      return () => clearTimeout(timer);
    }

    // The API enforces the IT role; this page only renders what it returns.
    authFetch(`${API_URL}/api/v1/admin/system/architecture`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `HTTP ${res.status}`);
        setHtml(await res.text());
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Không tải được sơ đồ'));
  }, [router]);

  if (currentUser && currentUser.role !== 'IT') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-4">
          <ShieldAlert size={32} />
        </div>
        <h2 className="text-xl font-bold text-[var(--fp-text-primary)]">Quyền truy cập bị giới hạn</h2>
        <p className="text-sm text-[var(--fp-text-muted)] mt-2">
          Sơ đồ kiến trúc hệ thống chỉ dành cho tài khoản vai trò <strong>IT</strong>. Đang chuyển bạn về Bảng điều khiển...
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 flex flex-col gap-4 h-[calc(100vh-4rem)]">
      <h1 className="text-2xl font-bold text-[var(--fp-text-primary)]">Kiến trúc hệ thống</h1>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!error && !html && <p className="text-sm text-[var(--fp-text-muted)]">Đang tải sơ đồ...</p>}
      {html && (
        // No allow-same-origin: the diagram's scripts cannot read this app's token storage.
        <iframe
          title="Sơ đồ kiến trúc hệ thống"
          srcDoc={html}
          sandbox="allow-scripts allow-downloads allow-popups"
          className="flex-1 w-full rounded-2xl border border-[var(--fp-border)] bg-white"
        />
      )}
    </div>
  );
}
