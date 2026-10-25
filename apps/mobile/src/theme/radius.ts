// Design Tokens - Border Radius scale

export const radius = {
  xs: 10,
  sm: 17,
  md: 20,
  lg: 22,
  xl: 26,
  xxl: 30,
  full: 9999,
} as const;

export type Radius = typeof radius;
