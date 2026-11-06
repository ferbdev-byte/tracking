// Surfaces at rest are flat (a 1 px line); only what floats casts a shadow: the tab bar, the bottom sheet, the toast and
// the main button on the navy band.

const none = {
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
};

// 0 8px 32px rgba(18, 26, 43, 0.16)
const drawer = {
  shadowColor: '#121A2B',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.16,
  shadowRadius: 16,
  elevation: 8,
};

// The floating tab bar: a soft lift off the page.
const float = {
  shadowColor: '#121A2B',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.12,
  shadowRadius: 18,
  elevation: 12,
};

export const shadows = {
  none,
  soft: none,
  card: none,
  elevated: drawer,
  float,
  accent: none,
  danger: none,
  drawer,
} as const;

export type Shadows = typeof shadows;
