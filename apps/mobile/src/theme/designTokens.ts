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

// Owner 06/11/2026 ("ko dùng màu cam, màu của web hiện tại khá ổn"; taste-skill redesign): the app takes the web's Calm
// palette. The Direction A keys stay because screens use them, but every one now resolves to a Calm value: navy is the ONE
// accent (primary action, active tab, links), no orange, no violet, no tint per feature; status colours only show a state.
// Every text pair here meets 4.5:1 and every value is a Calm token (tests/mobile-design.test.ts).
export const brand = {
  coral: calm.navy, coralHover: calm.navyHover, coralTint: calm.navyTint, onCoral: calm.onNavy,
  sky: calm.inkMuted, heroGlass: calm.surfaceSunken, heroTrack: calm.line,
  blue: calm.navy, blueTint: calm.surfaceSunken, teal: calm.navy, tealTint: calm.surfaceSunken, violet: calm.navy, violetTint: calm.surfaceSunken,
  dotActive: calm.successText, dotBreak: calm.warningText, dotOvertime: calm.navy, dotIdle: calm.borderControl, badge: calm.dangerText,
} as const;

// Same radius family as the web (chip 6 / control 8 / card 12 / sheet 16).
export const layout = { screenInset: 16, editorialInset: 24, compactInset: 12, controlHeight: 48, minTouch: 44, cardRadius: 12, controlRadius: 8, sheetRadius: 16 } as const;
// taste-skill motion: a press settles to .985 in 90 ms; state changes 150–300 ms on one ease, no bounce.
export const motionSpec = { pressScale: 0.985, pressDuration: 90, revealOffset: 8, revealDuration: 220, tabDuration: 220 } as const;
