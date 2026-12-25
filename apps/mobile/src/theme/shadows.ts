// Shadows (direction "C · Giấy & Mực", owner 10/11/2026): paper does not float. Cards and rows lie flat on the ground and are
// drawn with a hairline (see ui/Card); only what truly sits above the page casts a shadow: the main action, the ink dock,
// sheets and toasts — a short, warm, ink-coloured one.
// Đề xuất B240b (theme/uiKieu.ts): A · Expressive đậm draws cards as flat white tone on the tinted ground (no line, no
// shadow); B · Kính nổi lifts solid white cards off the sky with a soft, wide, cobalt-tinted shadow.
import { UI_KIEU } from './uiKieu';

const none = {
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
};

// cards, rows and round buttons: no shadow, a sand hairline (spread into a style like the shadow it replaces)
const card = UI_KIEU === 'a' ? { ...none, borderWidth: 0, borderColor: 'transparent' }
  : UI_KIEU === 'b' ? { shadowColor: '#1B2A6B', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.1, shadowRadius: 16, elevation: 3, borderWidth: 0, borderColor: 'transparent' }
  : { ...none, borderWidth: 1, borderColor: '#D3C9B4' };

const shade = UI_KIEU === 'b' ? '#1B2A6B' : UI_KIEU === 'a' ? '#12131C' : '#17140F';
// the attendance card, the main buttons and the ink dock
const lifted = {
  shadowColor: shade,
  shadowOffset: { width: 0, height: UI_KIEU === 'hien-tai' ? 8 : 12 },
  shadowOpacity: UI_KIEU === 'hien-tai' ? 0.16 : 0.18,
  shadowRadius: UI_KIEU === 'hien-tai' ? 14 : 24,
  elevation: UI_KIEU === 'hien-tai' ? 6 : 8,
};

// sheet and toast
const drawer = {
  shadowColor: shade,
  shadowOffset: { width: 0, height: UI_KIEU === 'hien-tai' ? 10 : 14 },
  shadowOpacity: 0.22,
  shadowRadius: UI_KIEU === 'hien-tai' ? 18 : 28,
  elevation: UI_KIEU === 'hien-tai' ? 12 : 14,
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
