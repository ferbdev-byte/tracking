// Canonical values for apps/mobile/DESIGN.md. RN dimensions use logical pixels.
// `calm` mirrors designs/fieldpulse-accounting/project/tokens.json (Calm Enterprise, light) one-to-one.
export const calm = {
  canvas: '#F6F7F9', surface: '#FFFFFF', surfaceSunken: '#EEF0F4', line: '#E1E5EB', borderControl: '#8A94A3',
  ink: '#121A2B', inkMuted: '#4A5568', inkSubtle: '#5B6779',
  navy: '#1B2F5B', navyHover: '#13234A', onNavy: '#FFFFFF', navyTint: '#E8EDF7', focus: '#2F5BD3',
  successText: '#0F6B45', successTint: '#E3F4EC', warningText: '#8A4B00', warningTint: '#FFF1DC',
  dangerText: '#A8261F', dangerTint: '#FDE9E7',
} as const;

// Legacy semantic keys used across src/** mapped onto Calm values, so screens not yet redesigned stay readable.
export const palette = {
  workSurface: calm.surface, workSurfaceDeep: calm.surface, workBorder: calm.line, workText: calm.ink, workMuted: calm.inkMuted, workSecondary: calm.inkMuted,
  background: calm.canvas, backgroundSubtle: calm.surfaceSunken,
  surfaceElevated: calm.surfaceSunken, // `surface` itself comes from ...calm below surfaceCard: calm.surface, surfaceHover: calm.surfaceSunken,
  primary: calm.navy, primaryLight: calm.focus, primaryDark: calm.navyHover, primaryGlow: calm.navyTint,
  accent: calm.navy, accentHover: calm.navyHover, accentGlow: calm.navyTint, accentSubtle: calm.navyTint,
  secondary: calm.inkMuted, secondaryLight: calm.borderControl,
  success: calm.successText, successLight: calm.successTint, successDark: calm.successText, live: calm.successText, liveGlow: calm.successTint,
  warning: calm.warningText, warningLight: calm.warningTint, warningDark: calm.warningText,
  danger: calm.dangerText, dangerLight: calm.dangerTint, dangerDark: calm.dangerText,
  info: calm.navy, infoLight: calm.navyTint,
  textPrimary: calm.ink, textSecondary: calm.inkMuted, textTertiary: calm.inkSubtle, textMuted: calm.inkSubtle, textInverted: calm.onNavy,
  border: calm.line, borderStrong: calm.borderControl, borderActive: calm.navy, divider: calm.line,
  transparent: 'transparent', overlay: 'rgba(18, 26, 43, 0.45)', overlayLight: 'rgba(255, 255, 255, 0.92)',
  skeletonBase: calm.surfaceSunken, skeletonHighlight: calm.canvas,
  // Calm names, for new code.
  ...calm,
} as const;

// Direction A "Xanh thương hiệu" (owner, 04/11/2026; canvas row 7): mobile-only accents on top of the shared
// Calm palette, which stays equal to designs/fieldpulse-accounting tokens.json. Coral = primary action,
// navy = hero/header, tints = one colour per feature. Every text pair here meets 4.5:1 (tests/mobile-design.test.ts).
export const brand = {
  coral: '#C2410C', coralHover: '#9A3412', coralTint: '#FFE7DA', onCoral: '#FFFFFF',
  sky: '#B9D1FF', heroGlass: 'rgba(255, 255, 255, 0.14)', heroTrack: 'rgba(255, 255, 255, 0.22)',
  blue: '#1D4ED8', blueTint: '#E2EBFF', teal: '#0F766E', tealTint: '#D7F5EF', violet: '#6D28D9', violetTint: '#EEE5FF',
  dotActive: '#4ADE9E', dotBreak: '#FFD27A', dotOvertime: '#C4B1FF', dotIdle: '#CBD5E1', badge: '#DC2626',
} as const;

export const layout ={ screenInset: 16, editorialInset: 24, compactInset: 12, controlHeight: 48, minTouch: 44, cardRadius: 10, controlRadius: 6, sheetRadius: 16 } as const;
// Motion is unchanged by the Calm redesign (parity MS-028, MS-151, MS-152); Calm defines no motion values.
export const motionSpec = { pressScale: 0.96, revealOffset: 10, revealDuration: 380, tabDuration: 260 } as const;
