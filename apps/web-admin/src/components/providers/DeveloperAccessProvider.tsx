'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { authFetch, getToken } from '@/lib/auth';
import { applyDeveloperAccess, getDeveloperAccess, getDeveloperGeneration, resetDeveloperAccess, subscribeDeveloperAccess } from '@/lib/developerAccessState';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export function useDeveloperAccess() { return useSyncExternalStore(subscribeDeveloperAccess, getDeveloperAccess, () => false); }
export async function devFetch(url: string, init?: RequestInit) {
  const generation = getDeveloperGeneration();
  const response = await authFetch(url, { ...init, cache: 'no-store' });
  if ([401, 403, 404].includes(response.status) && generation === getDeveloperGeneration()) resetDeveloperAccess();
  return response;
}
export function DeveloperAccessProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const token = getToken(); const generation = getDeveloperGeneration();
      if (!token) { resetDeveloperAccess(); return; }
      try {
        const response = await authFetch(`${API_URL}/api/v1/auth/me`, { cache: 'no-store' });
        const body = response.ok ? await response.json() : null;
        if (active && token === getToken()) applyDeveloperAccess(body?.user?.isDeveloper, generation);
      } catch { if (active) applyDeveloperAccess(false, generation); }
    };
    const accountChanged = () => { resetDeveloperAccess(); void refresh(); };
    const logout = () => resetDeveloperAccess();
    // Tối đa 1 lần/60 s khi quay lại tab: visibilitychange có thể bắn liên tục (xem useVisibilityInterval).
    let lastVisibleRefresh = Date.now();
    const visible = () => { if (document.visibilityState === 'visible' && Date.now() - lastVisibleRefresh >= 55000) { lastVisibleRefresh = Date.now(); void refresh(); } };
    const storage = (event: StorageEvent) => { if (event.key === 'admin_jwt_token' || event.key === null) accountChanged(); };
    void refresh();
    window.addEventListener('auth-account-changed', accountChanged);
    window.addEventListener('auth-logout', logout);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', visible);
    const timer = window.setInterval(visible, 60000);
    return () => { active = false; clearInterval(timer); resetDeveloperAccess();
      window.removeEventListener('auth-account-changed', accountChanged); window.removeEventListener('auth-logout', logout);
      window.removeEventListener('storage', storage); document.removeEventListener('visibilitychange', visible); };
  }, []);
  return <>{children}</>;
}
