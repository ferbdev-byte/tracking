// Canonical values for apps/mobile/DESIGN.md. RN dimensions use logical pixels.
// `calm` mirrors designs/fieldpulse-accounting/project/tokens.json (Calm Enterprise, light) one-to-one: the web's palette,
// kept as the reference the app's colours are measured against (the app no longer follows it: owner 09/11/2026).
export const calm = {
  canvas: '#F6F7F9', surface: '#FFFFFF', surfaceSunken: '#EEF0F4', line: '#E1E5EB', borderControl: '#8A94A3',
  ink: '#121A2B', inkMuted: '#4A5568', inkSubtle: '#5B6779',
  navy: '#1B2F5B', navyHover: '#13234A', onNavy: '#FFFFFF', navyTint: '#E8EDF7', focus: '#2F5BD3',
  successText: '#0F6B45', successTint: '#E3F4EC', warningText: '#8A4B00', warningTint: '#FFF1DC',
  dangerText: '#A8261F', dangerTint: '#FDE9E7',
} as const;

// "B · Bạc hà tươi" (owner 09/11/2026: "làm lại hoàn toàn toàn bộ giao diện app mobile, thêm animation, style trẻ trung hiện
// đại không cần dựa theo bảng web"; direction chosen on the Claude Design canvas designs/fieldpulse-app-tre-trung): a fresh
// mint ground, a deep teal as the one action colour, a bright teal ring for progress, light tints by meaning (sky, violet,
// amber, rose) for icons and chips. Never orange (owner 06/11/2026). Every text pair 4.5:1 (tests/mobile-design.test.ts).
//
// "C · Giấy & Mực" (owner 10/11/2026: "tạo lại toàn bộ giao diện app, thật đẹp mắt, không lặp lại bất kỳ thiết kế nào, toàn
// quyền sáng tạo") replaces B's values under the same key names, because every screen reads these keys: a warm paper
// ground, near-black ink, ONE cobalt for actions (the `teal*` keys now hold it), a lime marker for what is live or current
// (`glow`), cream cards drawn with an ink hairline instead of a shadow, squarer "ticket" shapes. Never orange.
export const fresh = {
  ground: '#F4EFE4', ink: '#17140F', inkMuted: '#5A5346', line: '#E0D7C4', sunken: '#ECE5D6', card: '#FFFDF8', edge: '#8E8573',
  teal: '#2337D6', tealDeep: '#1A2AA8', tealTint: '#E1E6FF', tealSoft: '#ECEFFF', ring: '#4A63FF', glow: '#D4F03C', glowSoft: 'rgba(212, 240, 60, 0.3)',
  onTeal: '#FFFFFF', onTealMuted: '#D7DDFF', onTint: '#16238C',
  // boxes with words on the cobalt card: a darker glass, so white text holds 4.5:1 (tested on the blend)
  glassDark: 'rgba(10, 16, 84, 0.42)', glassLine: 'rgba(215, 221, 255, 0.5)', sun: '#FCD34D',
  // the ink dock (tab bar) and ink bands: paper-white words, a quieter sand for what is not current
  dock: '#17140F', onDock: '#FFFDF8', onDockMuted: '#B5AC9A',
  sky: '#0369A1', skyTint: '#E0F2FE', violet: '#6D28D9', violetTint: '#F1EAFF',
  amber: '#92400E', amberTint: '#FFF0D6', rose: '#9D174D', roseTint: '#FCE7F3', red: '#B91C1C', badge: '#DC2626',
  // decorative shapes drifting behind Đăng nhập (no text on them)
  blobMint: '#E3F49A', blobSky: '#C9D2FF', blobLilac: '#DDD6FE',
} as const;

// The app's colours: the Calm names (every screen reads them) resolved onto the paper palette.
const app = {
  ...calm,
  canvas: fresh.ground, surface: fresh.card, surfaceSunken: fresh.sunken, line: fresh.line, borderControl: fresh.edge, ink: fresh.ink, inkMuted: fresh.inkMuted, inkSubtle: fresh.inkMuted,
  navy: fresh.teal, navyHover: fresh.tealDeep, navyTint: fresh.tealTint, focus: fresh.tealDeep,
} as const;

// Legacy semantic keys used across src/** mapped onto the app's colours.
export const palette = {
  workSurface: app.surface, workSurfaceDeep: app.surface, workBorder: app.line, workText: app.ink, workMuted: app.inkMuted, workSecondary: app.inkMuted,
  background: app.canvas, backgroundSubtle: app.surfaceSunken,
  surfaceElevated: app.surfaceSunken,
  primary: app.navy, primaryLight: app.focus, primaryDark: app.navyHover, primaryGlow: app.navyTint,
  accent: app.navy, accentHover: app.navyHover, accentGlow: app.navyTint, accentSubtle: app.navyTint,
  secondary: app.inkMuted, secondaryLight: app.borderControl,
  success: app.successText, successLight: app.successTint, successDark: app.successText, live: app.successText, liveGlow: app.successTint,
  warning: app.warningText, warningLight: app.warningTint, warningDark: app.warningText,
  danger: app.dangerText, dangerLight: app.dangerTint, dangerDark: app.dangerText,
  info: app.navy, infoLight: app.navyTint,
  textPrimary: app.ink, textSecondary: app.inkMuted, textTertiary: app.inkSubtle, textMuted: app.inkSubtle, textInverted: app.onNavy,
  border: app.line, borderStrong: app.borderControl, borderActive: app.navy, divider: app.line,
  transparent: 'transparent', overlay: 'rgba(23, 20, 15, 0.5)', overlayLight: 'rgba(255, 253, 248, 0.94)',
  skeletonBase: app.surfaceSunken, skeletonHighlight: app.canvas,
  // The ink dock (tab bar) and the lime marker of direction C.
  dock: fresh.dock, onDock: fresh.onDock, onDockMuted: fresh.onDockMuted, glow: fresh.glow,
  // Calm names, for new code.
  ...app,
} as const;

// The Direction A keys stay because screens use them; every one resolves to the app's colours: the deep teal is the ONE
// action colour (primary action, current tab, links); status colours only show a state.
export const brand = {
  coral: fresh.teal, coralHover: fresh.tealDeep, coralTint: fresh.tealTint, onCoral: calm.onNavy,
  sky: fresh.inkMuted, heroGlass: fresh.sunken, heroTrack: fresh.line,
  blue: fresh.teal, blueTint: fresh.sunken, teal: fresh.teal, tealTint: fresh.sunken, violet: fresh.teal, violetTint: fresh.sunken,
  dotActive: fresh.teal, dotBreak: calm.warningText, dotOvertime: fresh.teal, dotIdle: calm.borderControl, badge: fresh.badge,
} as const;

// Layout (direction B): pill controls 52 px, 24 px cards, 28 px sheets, 18 px screen gutter.
export const layout = { screenInset: 18, editorialInset: 24, compactInset: 12, controlHeight: 52, minTouch: 44, cardRadius: 16, controlRadius: 12, sheetRadius: 22 } as const;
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
