// Same radius family as the web (owner 06/11/2026, taste-skill redesign): chip 6, control 8 (buttons, inputs),
// card 12 (cards, panels), sheet 16 (bottom sheets). Legacy keys map onto those steps so every screen follows.

export const radius = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 12,
  xxl: 16,
  full: 9999,
  control: 8,
  card: 12,
  sheet: 16,
} as const;

export type Radius = typeof radius;
