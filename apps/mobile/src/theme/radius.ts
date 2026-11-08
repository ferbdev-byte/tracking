// Radii (owner 09/11/2026: "app chưa đúng với web"): the web's Calm steps — 6 chips and small marks, 8 buttons and inputs,
// 12 cards, blocks and tiles, 16 sheets and dialogs. Round shapes only where something is round (avatar, dot, count badge).
// Legacy keys map onto those steps.

export const radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 12,
  xl: 16,
  xxl: 16,
  full: 9999,
  control: 8,
  card: 12,
  tile: 12,
  // the old pill-shaped controls (buttons, segments, filters) take the web's 8; `full` stays for what is truly round
  pill: 8,
  sheet: 16,
} as const;

export type Radius = typeof radius;
