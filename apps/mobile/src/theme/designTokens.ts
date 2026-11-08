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

// Layout (owner 09/11/2026: "app chưa đúng với web … không phải là 1 app chấm công"): the web's Calm shapes — 12 px cards
// with a 1 px line, 8 px buttons and inputs, 16 px sheets — and a 48 px control (the web's 40 px plus the phone's touch).
export const layout = { screenInset: 16, editorialInset: 24, compactInset: 12, controlHeight: 48, minTouch: 44, cardRadius: 12, controlRadius: 8, sheetRadius: 16 } as const;
// Motion v2: a press sinks to .96 and springs back; blocks rise 14 px in a 50 ms stagger when a screen opens; the tab pill
// slides between tabs. Everything rests under the OS "reduce motion" setting.
export const motionSpec = { pressScale: 0.96, pressDuration: 90, revealOffset: 14, revealDuration: 320, revealStagger: 50, tabDuration: 260 } as const;

// The navy hero band (Hôm nay, Ca làm, Đăng nhập): the web's navy as a flat ground, white type, and light status hues
// that hold 4.5:1 on it (tests/mobile-design.test.ts). Navy stays the one accent; these exist only on the navy band.
export const hero = {
  ground: calm.navy, groundDeep: calm.navyHover, ink: '#FFFFFF', inkMuted: '#C3CCE0', line: '#33497A', track: '#2B4070', chip: '#24396B',
  live: '#6EE7A8', pause: '#FCD34D', overtime: '#9CC3FF', idle: '#93A3C4',
} as const;

// Figure tiles take the web's accent tints by meaning (owner 06/11/2026, option 3), copied from the web's
// apps/web-admin/src/components/calm/calm-accent.css. Never orange or peach in the app; red only for real problems.
// Navy stays the one accent for actions, the current tab and links.
export const tintPairs = {
  blue: { fg: '#1D4ED8', bg: '#E2EBFF' },
  green: { fg: '#0F6B45', bg: '#DDF5E8' },
  amber: { fg: '#92400E', bg: '#FFF0D6' },
  violet: { fg: '#6D28D9', bg: '#EEE5FF' },
  slate: { fg: '#475467', bg: '#EEF1F6' },
  red: { fg: '#B42318', bg: '#FEE4E2' },
} as const;
export type TintName = keyof typeof tintPairs;
export interface Tint { fg: string; bg: string; tile: string; border: string }

/** CSS `color-mix(in srgb, a p, b)`, computed once (React Native has no color-mix). */
export function mixHex(a: string, b: string, p: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map(i => Math.round(channel(a, i) * p + channel(b, i) * (1 - p)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The web's tile recipe per tint: value/icon in `fg`, icon square `bg`, tile = acc-bg 40 % into white, border = acc 22 % into the line. */
export const tints = Object.fromEntries((Object.keys(tintPairs) as TintName[]).map(name => {
  const { fg, bg } = tintPairs[name];
  return [name, { fg, bg, tile: mixHex(bg, calm.surface, 0.4), border: mixHex(fg, calm.line, 0.22) }];
})) as Record<TintName, Tint>;
