// Which look the app draws. On this branch (demo/app-redesign-0101; owner 01/01/2027 18:51: redesign the app's interface, keep
// every function) it is kiểu D, Vòng Ngọc (theme/designTokens.ts `pearl`; not approved yet, so not on main): every build of
// the branch draws 'd' and nothing else, with no picker and no switch of look at run time (sáng / tối is theme/uiSac.ts).
// 'c' (Bảng hiệu ngoài trời, shipped in 1.0.8), 'hien-tai' (Giấy & Mực), 'a' (Expressive đậm) and 'b' (Kính nổi tiết chế) stay
// in the code for the web demo (scratch/web, outside git, APP_VARIANT=demo-web), which swaps this whole file to let the
// viewer switch. Imports nothing: theme/radius.ts loads it in tests that cannot load react-native.
export type UiKieu = 'hien-tai' | 'a' | 'b' | 'c' | 'd';
export const UI_KIEU = 'd' as UiKieu;
