// Shadows (direction "B · Bạc hà tươi", owner 09/11/2026): cards float on the mint ground on a soft teal shadow instead of a
// line; what floats higher (sheet, toast, the main teal button) casts a stronger one.

const none = {
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
};

// cards and rows: 0 6px 16px rgba(15, 118, 110, 0.08)
const card = {
  shadowColor: '#0F766E',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.1,
  shadowRadius: 12,
  elevation: 3,
};

// the attendance card and the main teal buttons: 0 14px 34px rgba(15, 118, 110, 0.2)
const lifted = {
  shadowColor: '#0F766E',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.18,
  shadowRadius: 20,
  elevation: 8,
};

// sheet and toast
const drawer = {
  shadowColor: '#0F2A26',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.16,
  shadowRadius: 16,
  elevation: 10,
};

export const shadows = {
  none,
  soft: card,
  card,
  elevated: lifted,
  float: lifted,
  accent: lifted,
  danger: none,
  drawer,
} as const;

export type Shadows = typeof shadows;
