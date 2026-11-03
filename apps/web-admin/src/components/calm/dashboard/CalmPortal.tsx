'use client';

import React, { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import './calm-dashboard.css';

const subscribeNoop = () => () => {};

/** true sau khi mount ở trình duyệt; false khi render máy chủ / test (`renderToStaticMarkup`). */
export function useClientMounted(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

/**
 * Đưa lớp phủ / drawer ra `document.body` để nằm trên rail (z 3000) và tab bar mobile (z 3000) của khung,
 * nhưng vẫn giữ token Calm nhờ class `fp-calm`. Khi không có `document` (SSR, test) → render tại chỗ.
 */
export function CalmPortal({ children }: { children: React.ReactNode }) {
  const mounted = useClientMounted();
  if (!mounted || typeof document === 'undefined') return <>{children}</>;
  return createPortal(<div className="fp-calm calm-portal">{children}</div>, document.body);
}

export default CalmPortal;
