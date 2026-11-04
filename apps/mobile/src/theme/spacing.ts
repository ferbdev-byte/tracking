// Calm Enterprise spacing: 4-8-12-16-24-32 (s1..s8 mirror space-1..space-8). Mobile gutter is 16.

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  s1: 4,
  s2: 8,
  s3: 12,
  s4: 16,
  s6: 24,
  s8: 32,
} as const;

export type Spacing = typeof spacing;
