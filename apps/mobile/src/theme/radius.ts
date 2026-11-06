// App v2 radii (owner 06/11/2026, tasteskill pastel-consumer): one soft card radius (20) stepping down inside (14 for
// inputs and inner boxes, 10, 6), pill buttons and chips, 28 on the bottom sheet. Legacy keys map onto those steps.

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 20,
  xxl: 28,
  full: 9999,
  control: 14,
  card: 20,
  tile: 18,
  pill: 9999,
  sheet: 28,
} as const;

export type Radius = typeof radius;
