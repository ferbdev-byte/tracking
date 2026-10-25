'use client';
import { usePathname } from 'next/navigation';
import { useDeveloperAccess } from './providers/DeveloperAccessProvider';
export default function DeveloperRouteBoundary({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const allowed = useDeveloperAccess();
  const protectedRoute = pathname === '/dev' || pathname.startsWith('/dev/') || pathname === '/system-health' || pathname === '/sessions';
  if (protectedRoute && !allowed) return <p role="status" className="p-6 text-sm text-slate-400">Trang này yêu cầu quyền nhà phát triển đã xác minh.</p>;
  return <>{children}</>;
}
