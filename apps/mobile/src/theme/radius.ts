// Radii (owner 09/11/2026, direction "B · Bạc hà tươi" on the Claude Design canvas): soft and friendly — buttons, chips and
// filters are pills, inputs and icon squares 14–16, cards 24, figure tiles 20, sheets 28. `full` is for what is truly round
// (avatar, dot, badge). Legacy keys map onto these steps.

export const radius = {
  xs: 10,
  sm: 14,
  md: 16,
  lg: 24,
  xl: 24,
  xxl: 28,
  full: 9999,
  control: 16,
  card: 24,
  tile: 20,
  pill: 9999,
  sheet: 28,
} as const;

export type Radius = typeof radius;
