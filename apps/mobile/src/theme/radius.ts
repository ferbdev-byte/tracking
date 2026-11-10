// Radii (owner 10/11/2026, direction "C · Giấy & Mực"): squarer, like a printed ticket — buttons, chips and filters have
// 12 px corners (no pills), inputs and icon squares 10–12, cards 16, figure tiles 14, sheets 22. `full` is for what is truly
// round (avatar, dot, badge). `pill` keeps its name because screens use it; it is the chip/button corner now.

export const radius = {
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

export type Radius = typeof radius;
