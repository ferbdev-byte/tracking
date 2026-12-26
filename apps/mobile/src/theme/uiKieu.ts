// Which look the app draws. The owner chose kiểu C, Bảng hiệu ngoài trời (26/12/2026 07:35; apps/mobile/DESIGN-B240c.md):
// the real app and every build (production, APK, OTA) draw 'c' and nothing else, with no picker and no switch at run time.
// 'hien-tai' (B240's Giấy & Mực, the base the C tokens sit on), 'a' (Expressive đậm) and 'b' (Kính nổi tiết chế) stay in
// the code only for the web demo (scratch/web, outside git, APP_VARIANT=demo-web), which swaps this whole file to let the
// viewer switch. Imports nothing: theme/radius.ts loads it in tests that cannot load react-native.
export type UiKieu = 'hien-tai' | 'a' | 'b' | 'c';
export const UI_KIEU = 'c' as UiKieu;
