import { notFound } from 'next/navigation';

/**
 * B239: the simulated-data pages (/employees/demo-vi-tri, /employees/demo-10-nguoi) exist only for local demos and videos.
 * Off unless NEXT_PUBLIC_DEMO_PAGES=1 is set where the web runs; it is never set on Vercel, so the live site answers 404.
 */
export const demoPagesEnabled = (env: Record<string, string | undefined> = process.env): boolean => env.NEXT_PUBLIC_DEMO_PAGES === '1';

/** Layout for a demo folder: with the flag off the page and its simulated data are never rendered. */
export default function DemoPagesGate({ children }: { children: React.ReactNode }) {
  if (!demoPagesEnabled()) notFound();
  return children;
}
