// Đề xuất B240b (25/12/2026, chưa duyệt): which look the app draws. The real app ships 'hien-tai' (B240's Giấy & Mực);
// 'a' = Expressive đậm (Material 3 Expressive), 'b' = Kính nổi tiết chế (Liquid Glass, glass only on floating layers),
// 'c' = Bảng hiệu ngoài trời (đề xuất B240c, 26/12/2026: a new system of its own, apps/mobile/DESIGN-B240c.md).
// The web demo (scratch/web, APP_VARIANT=demo-web) swaps this whole file to let the viewer switch. Imports nothing:
// theme/radius.ts loads it in tests that cannot load react-native.
export type UiKieu = 'hien-tai' | 'a' | 'b' | 'c';
export const UI_KIEU = 'hien-tai' as UiKieu;
