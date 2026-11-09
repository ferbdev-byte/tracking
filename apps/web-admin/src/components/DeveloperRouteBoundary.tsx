'use client';
import { usePathname } from 'next/navigation';
import { useDeveloperAccess, useDeveloperChecked } from './providers/DeveloperAccessProvider';

/**
 * Cổng client cho /dev, /dev/*, /system-health, /sessions (SY-009, SY-H-03).
 * Thông điệp giữ nguyên văn; trình bày theo Calm Enterprise (StateBlock "Không có quyền").
 * Không import CSS: test `developer-route-guard.test.ts` nạp file này bằng tsx (không hiểu .css) → style qua token --calm-* có sẵn ở :root.
 */
const WRAP: React.CSSProperties = { padding: 24, boxSizing: 'border-box', fontSize: 14, lineHeight: '20px', color: 'var(--calm-ink)' };
const CARD: React.CSSProperties = {
  maxWidth: 640,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: 16,
  boxSizing: 'border-box',
  background: 'var(--calm-surface)',
  border: '1px solid var(--calm-line)',
  borderRadius: 'var(--calm-radius-md)',
};
const TITLE: React.CSSProperties = { margin: 0, fontSize: 14, lineHeight: '20px', fontWeight: 600 };
const BODY: React.CSSProperties = { margin: 0, color: 'var(--calm-ink-muted)' };
const CAPTION: React.CSSProperties = { margin: 0, color: 'var(--calm-ink-subtle)', fontSize: 13, lineHeight: '16px', fontWeight: 500 };
const LINK: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 28,
  padding: '0 10px',
  boxSizing: 'border-box',
  border: '1px solid var(--calm-border-control)',
  borderRadius: 'var(--calm-radius-sm)',
  background: 'var(--calm-surface)',
  color: 'var(--calm-ink)',
  fontSize: 13,
  fontWeight: 500,
  textDecoration: 'none',
};

export default function DeveloperRouteBoundary({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const allowed = useDeveloperAccess();
  const checked = useDeveloperChecked();
  const protectedRoute = pathname === '/dev' || pathname.startsWith('/dev/') || pathname === '/system-health' || pathname === '/sessions';
  if (protectedRoute && !allowed) {
    // the server has not answered yet for this account: say so, never "Không có quyền" to a developer for a moment
    if (!checked) return <div style={WRAP}><p role="status" style={BODY}>Đang kiểm tra quyền nhà phát triển…</p></div>;
    return (
      <div style={WRAP}>
        <section aria-labelledby="dev-boundary-title" style={CARD}>
          <h2 id="dev-boundary-title" style={TITLE}>Không có quyền</h2>
          <p role="status" style={BODY}>Trang này yêu cầu quyền nhà phát triển đã xác minh.</p>
          <p style={CAPTION}>Chỉ tài khoản IT có cờ nhà phát triển đã xác minh mới mở được trang này; SUPER_ADMIN, ADMIN, ACCOUNTANT và IT chưa xác minh bị chặn.</p>
          <div>
            <a href="/" style={LINK}>Về Bảng điều khiển</a>
          </div>
        </section>
      </div>
    );
  }
  return <>{children}</>;
}
