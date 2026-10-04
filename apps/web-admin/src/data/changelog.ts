// Update this file each time you ship a new release.
// The Header notification panel will automatically display the latest entries.

export interface ChangelogEntry {
  version: string;
  date: string; // ISO date string
  title: string;
  description: string;
  type: 'feature' | 'fix' | 'improvement' | 'security';
}

export const changelog: ChangelogEntry[] = [
  {
    version: '1.2.0',
    date: '2026-10-05T05:00:00Z',
    title: 'Triển khai lên Vercel & Render',
    description: 'Dashboard đã được triển khai lên Vercel. API server chạy trên Render. APK mobile đang được build.',
    type: 'feature',
  },
  {
    version: '1.1.0',
    date: '2026-10-04T20:00:00Z',
    title: 'Sửa lỗi popup bản đồ',
    description: 'Popup marker nhân viên trên bản đồ đã được cập nhật — chữ rõ ràng hơn, hiển thị chính xác.',
    type: 'fix',
  },
  {
    version: '1.0.0',
    date: '2026-10-04T10:00:00Z',
    title: 'Ra mắt hệ thống tracking',
    description: 'Hệ thống theo dõi vị trí nhân viên realtime đã hoàn thành và đưa vào sử dụng.',
    type: 'feature',
  },
];

// How many entries to show as "new" (from the top)
export const NEW_COUNT = 1;
