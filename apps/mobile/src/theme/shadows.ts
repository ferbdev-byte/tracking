// Shadows (direction "C · Giấy & Mực", owner 10/11/2026): paper does not float. Cards and rows lie flat on the ground and are
// drawn with a hairline (see ui/Card); only what truly sits above the page casts a shadow: the main action, the ink dock,
// sheets and toasts — a short, warm, ink-coloured one.

const none = {
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
};

// cards, rows and round buttons: no shadow, a sand hairline (spread into a style like the shadow it replaces)
const card = { ...none, borderWidth: 1, borderColor: '#D3C9B4' };

// the attendance card, the main buttons and the ink dock
const lifted = {
  shadowColor: '#17140F',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.16,
  shadowRadius: 14,
  elevation: 6,
};

// sheet and toast
const drawer = {
  shadowColor: '#17140F',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.22,
  shadowRadius: 18,
  elevation: 12,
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
