// Radii (owner 10/11/2026, direction "C · Giấy & Mực"): squarer, like a printed ticket — buttons, chips and filters have
// 12 px corners (no pills), inputs and icon squares 10–12, cards 16, figure tiles 14, sheets 22. `full` is for what is truly
// round (avatar, dot, badge). `pill` keeps its name because screens use it; it is the chip/button corner now.
import { UI_KIEU } from './uiKieu';
import { UI_HUONG } from './uiHuong';
import { bloomRadius } from './bloom';

const paper = {
  xs: 6,
  sm: 10,
  md: 12,
  lg: 16,
  xl: 16,
  xxl: 22,
  full: 9999,
  control: 12,
  card: 16,
  tile: 14,
  pill: 12,
  sheet: 22,
} as const;

// Đề xuất B240b (theme/uiKieu.ts): A · Expressive đậm rounds everything big (cards 28, sheets 32, true pills), B · Kính nổi
// a little less (cards 24, sheets 30), so the two read apart at a glance.
const expressive = { xs: 8, sm: 14, md: 16, lg: 28, xl: 32, xxl: 36, full: 9999, control: 16, card: 28, tile: 24, pill: 9999, sheet: 32 } as const;
const glassy = { xs: 8, sm: 12, md: 14, lg: 22, xl: 26, xxl: 30, full: 9999, control: 14, card: 24, tile: 20, pill: 9999, sheet: 30 } as const;

// Đề xuất B240c, C · Bảng hiệu ngoài trời: radius follows rank — the slab and sheets 28, cards 22, figure tiles 18, buttons
// and sign plates 16 (rounded rectangles, not pills), chips truly round.
const outdoor = { xs: 8, sm: 12, md: 14, lg: 22, xl: 28, xxl: 28, full: 9999, control: 16, card: 22, tile: 18, pill: 16, sheet: 28 } as const;

// Kiểu D · Vòng Ngọc (B270): rounds inside rounds — the block of Hôm nay and Ca làm 36, sheets 32, cards 28, figure tiles 24,
// inputs 20, and true pills for buttons and chips.
const pearl = { xs: 8, sm: 14, md: 20, lg: 28, xl: 36, xxl: 36, full: 9999, control: 20, card: 28, tile: 24, pill: 9999, sheet: 32 } as const;

// B270, hướng E · Phím lớn (theme/uiHuong.ts; not chosen yet): square, like a key and a sign; only a dot stays round.
const square = { xs: 0, sm: 0, md: 0, lg: 0, xl: 0, xxl: 0, full: 9999, control: 0, card: 0, tile: 0, pill: 0, sheet: 0 } as const;

export const radius: { readonly [K in keyof typeof paper]: number } = UI_KIEU === 'a' ? expressive : UI_KIEU === 'b' ? glassy : UI_KIEU === 'c' ? outdoor : UI_KIEU === 'd' ? (UI_HUONG === 'e' ? square : UI_HUONG === 'h' ? bloomRadius : pearl) : paper;

export type Radius = typeof radius;
