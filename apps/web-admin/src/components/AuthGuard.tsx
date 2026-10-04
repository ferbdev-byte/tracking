'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { isAuthenticated } from '../lib/auth';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    // Skip auth check for login page
    if (pathname === '/login') {
      setChecked(true);
      return;
    }

    if (!isAuthenticated()) {
      router.replace('/login');
    } else {
      setChecked(true);
    }
  }, [pathname, router]);

  // Don't render anything until auth check is done (prevents flash)
  if (!checked && pathname !== '/login') {
    return (
      <div className="flex-1 flex items-center justify-center h-full">
        <div className="text-slate-400 text-sm">Đang xác thực...</div>
      </div>
    );
  }

  return <>{children}</>;
}
