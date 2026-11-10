import { DeveloperAccessProvider } from '../components/providers/DeveloperAccessProvider';
import type { Metadata } from "next";
import { Geist, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import AppShell from "../components/AppShell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext", "vietnamese"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

// Headings, brand and big figures: the same typeface as the mobile app
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["600", "700", "800"],
  display: "swap",
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Bảo Long Scrap Hub - Chấm công, kế toán, lương và website của Bảo Long Scrap",
  description: "Hệ thống quản lý nhân sự ngoài hiện trường, chấm công thời gian thực và theo dõi vị trí GPS cho doanh nghiệp.",
  robots: {
    index: false,
    follow: false,
  },
};

import { SocketProvider } from "../components/providers/SocketProvider";
import { ToastProvider } from "../components/providers/ToastProvider";
import { UndoSnackbarProvider } from "../components/ui/LucianUndoSnackbar";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${geistSans.variable} ${geistMono.variable} ${jakarta.variable} h-full antialiased`}>
      <body className="h-full flex overflow-hidden">
        <ToastProvider>
          <UndoSnackbarProvider>
            <SocketProvider>
              <DeveloperAccessProvider><AppShell>
                {children}
              </AppShell></DeveloperAccessProvider>
            </SocketProvider>
          </UndoSnackbarProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
