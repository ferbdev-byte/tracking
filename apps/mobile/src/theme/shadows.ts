// Calm Enterprise: structure over decoration. Only the bottom sheet (and toast, which floats) casts
// shadow-drawer; every legacy shadow key resolves to no shadow so panels rely on the `line` hairline.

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

export const shadows = {
  none,
  soft: none,
  card: none,
  elevated: drawer,
  float: none,
  accent: none,
  danger: none,
  drawer,
} as const;

export type Shadows = typeof shadows;
