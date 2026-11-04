// Direction A radii (owner, 04/11/2026): sm 6 (small marks), control 12 (buttons, inputs), card 18 (cards,
// panels), sheet 24 (bottom sheets). Legacy keys map onto those steps so existing screens keep compiling.

export const radius = {
  xs: 4,
  sm: 6,
  md: 12,
  lg: 18,
  xl: 18,
  xxl: 24,
  full: 9999,
  control: 12,
  card: 18,
  sheet: 24,
} as const;

export type Radius = typeof radius;
