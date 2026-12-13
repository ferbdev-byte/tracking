import type { Metadata, Viewport } from 'next';

// The name under the home-screen icon on an iPhone; the icon and full-screen display come from app/manifest.ts.
export const metadata: Metadata = {
  title: 'Chấm công - Bảo Long Scrap',
  appleWebApp: { capable: true, title: 'Chấm công', statusBarStyle: 'default' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#fafaf9' };

export default function ChamCongLayout({ children }: { children: React.ReactNode }) {
  return children;
}
