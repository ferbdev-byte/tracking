// Calm Enterprise radii: sm 6 (chips, buttons, inputs), md 10 (cards, panels), lg 16 (bottom sheets).
// Legacy keys map onto those three steps so existing screens keep compiling.

export const radius = {
  xs: 4,
  sm: 6,
  md: 10,
  lg: 10,
  xl: 10,
  xxl: 16,
  full: 9999,
  control: 6,
  card: 10,
  sheet: 16,
} as const;

export type Radius = typeof radius;
