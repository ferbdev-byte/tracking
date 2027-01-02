// Canonical values for apps/mobile/DESIGN.md. RN dimensions use logical pixels.
import { UI_KIEU } from './uiKieu';
import { UI_SAC } from './uiSac';
import { UI_HUONG } from './uiHuong';
import { bloomFresh, bloomLook } from './bloom';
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
const paper = {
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

// Đề xuất B240b (25/12/2026, chưa duyệt; theme/uiKieu.ts picks one), same key names so every screen follows:
// A · Expressive đậm (Material 3 Expressive): a cool tinted ground, pure white cards with no line, the brand's cobalt and
// lime as large fields of colour, a near-black dock.
const expressive = {
  ground: '#EEEFFA', ink: '#12131C', inkMuted: '#474A5E', line: '#D8DAEA', sunken: '#E2E4F4', card: '#FFFFFF', edge: '#767A93',
  teal: '#2337D6', tealDeep: '#1A2AA8', tealTint: '#DCE1FF', tealSoft: '#E9ECFF', ring: '#4A63FF', glow: '#D4F03C', glowSoft: 'rgba(212, 240, 60, 0.3)',
  onTeal: '#FFFFFF', onTealMuted: '#D7DDFF', onTint: '#16238C',
  glassDark: 'rgba(10, 16, 84, 0.42)', glassLine: 'rgba(215, 221, 255, 0.5)', sun: '#FCD34D',
  dock: '#12131C', onDock: '#FFFFFF', onDockMuted: '#B4B7CC',
  sky: '#0369A1', skyTint: '#E0F2FE', violet: '#6D28D9', violetTint: '#F1EAFF',
  amber: '#92400E', amberTint: '#FFF0D6', rose: '#9D174D', roseTint: '#FCE7F3', red: '#B91C1C', badge: '#DC2626',
  blobMint: '#E3F49A', blobSky: '#C9D2FF', blobLilac: '#DDD6FE',
} as const;
// B · Kính nổi tiết chế (Liquid Glass, kept quiet): a soft sky behind the content (AppBackground), solid white cards that
// read in sun, a deep navy card for the shift; glass only on what floats (tab bar, sheets: `glass` below).
const glassy = {
  ground: '#EEF1F8', ink: '#0E1525', inkMuted: '#465068', line: '#DCE1EC', sunken: '#E9EDF5', card: '#FFFFFF', edge: '#7B8399',
  teal: '#2337D6', tealDeep: '#1A2AA8', tealTint: '#DFE4FF', tealSoft: '#ECEFFF', ring: '#4A63FF', glow: '#D4F03C', glowSoft: 'rgba(212, 240, 60, 0.3)',
  onTeal: '#FFFFFF', onTealMuted: '#D7DDFF', onTint: '#16238C',
  glassDark: 'rgba(10, 16, 84, 0.42)', glassLine: 'rgba(215, 221, 255, 0.5)', sun: '#FCD34D',
  dock: '#111C3F', onDock: '#FFFFFF', onDockMuted: '#AEB8D6',
  sky: '#0369A1', skyTint: '#E0F2FE', violet: '#6D28D9', violetTint: '#F1EAFF',
  amber: '#92400E', amberTint: '#FFF0D6', rose: '#9D174D', roseTint: '#FCE7F3', red: '#B91C1C', badge: '#DC2626',
  blobMint: '#E3F49A', blobSky: '#C9D2FF', blobLilac: '#DDD6FE',
} as const;
// Đề xuất B240c (26/12/2026, chưa duyệt): C · Bảng hiệu ngoài trời, a system of its own (apps/mobile/DESIGN-B240c.md), not
// built on Giấy & Mực: a light mist ground, a deep forest green (the company web's green, darkened) for words, the one action
// colour, the bottom slab and the tab bar; dragon gold (the y2 logo's body) only ever on forest (1.5:1 on the ground).
// `teal*` keys hold the forest, `glow` the gold. Words 6:1 and up on every ground; no cobalt, no lime, no glass.
const outdoor = {
  ground: '#F1F4EE', ink: '#0D2B20', inkMuted: '#44584D', line: '#CFD9D0', sunken: '#E3EAE2', card: '#FFFFFF', edge: '#6A7D71',
  teal: '#0E3B2C', tealDeep: '#082A1F', tealTint: '#D9E9DE', tealSoft: '#E8F1EA', ring: '#1F6B45', glow: '#F2C230', glowSoft: 'rgba(242, 194, 48, 0.28)',
  onTeal: '#FFFFFF', onTealMuted: '#B9CFC2', onTint: '#0E3B2C',
  glassDark: 'rgba(4, 24, 16, 0.42)', glassLine: 'rgba(185, 207, 194, 0.5)', sun: '#F2C230',
  dock: '#0E3B2C', onDock: '#FFFFFF', onDockMuted: '#B9CFC2',
  sky: '#145C7A', skyTint: '#DDEEF4', violet: '#5B3D8F', violetTint: '#EEE8F7',
  amber: '#6B4E00', amberTint: '#FFF1C2', rose: '#8E1F4E', roseTint: '#FBE6EE', red: '#B3261E', badge: '#D93025',
  blobMint: '#F7E7A6', blobSky: '#CFE3D5', blobLilac: '#E3EAE2',
} as const;
// Kiểu D · Vòng Ngọc (B270, 01/01/2027, owner: "redesign giao diện app, giữ toàn bộ chức năng"; chưa duyệt; hướng ở
// C:/Orca/_tam/app-redesign/huong.md): the dragon holds a pearl. A white ground with tonal cards (`card` is the mist tile,
// darker than the ground: no line, no shadow), forest ink, the forest as the one action colour (`teal*`), and the pearl's
// lime (`glow`) for what is now: the current tab, the one main action's pearl, the "your move" block. The dock is an ink
// pill. Dragon gold (`sun`) only for the dragon and pay day. Words 4.5:1 and up on every ground (tests/ui-kieu.test.cjs).
const pearl = {
  ground: '#FFFFFF', ink: '#0B2A1F', inkMuted: '#4A5A52', line: '#D5DDCF', sunken: '#E3E9DD', card: '#F0F3EC', edge: '#6F8076',
  teal: '#0E3B2C', tealDeep: '#082A1F', tealTint: '#E9F6BE', tealSoft: '#F4FADD', ring: '#1F7A4C', glow: '#D2F34C', glowSoft: 'rgba(210, 243, 76, 0.32)',
  onTeal: '#FFFFFF', onTealMuted: '#B7C9BE', onTint: '#0E3B2C',
  glassDark: 'rgba(4, 24, 16, 0.42)', glassLine: 'rgba(183, 201, 190, 0.5)', sun: '#F2C230',
  dock: '#0B2A1F', onDock: '#FFFFFF', onDockMuted: '#B7C9BE',
  sky: '#145C7A', skyTint: '#DDEEF4', violet: '#5B3D8F', violetTint: '#EEE8F7',
  amber: '#6B4E00', amberTint: '#FFF1C2', rose: '#8E1F4E', roseTint: '#FBE6EE', red: '#B3261E', badge: '#D93025',
  blobMint: '#D2F34C', blobSky: '#E9F6BE', blobLilac: '#F0F3EC',
} as const;
// D in the dark, "Đêm rừng" (theme/uiSac.ts): the forest of the logo as the ground, the same keys turned over — the action
// colour is the lime itself and the words on it are ink (`onTeal`), so never draw `ink` on `glow` or white on `teal`; use
// `onTeal` / `colors.onNavy`.
const pearlNight = {
  ground: '#071A13', ink: '#F1F5EC', inkMuted: '#A9BBB0', line: '#1F4233', sunken: '#183929', card: '#0F2A20', edge: '#7E9A8B',
  teal: '#D2F34C', tealDeep: '#B9DB2E', tealTint: '#1F4A2C', tealSoft: '#163824', ring: '#D2F34C', glow: '#D2F34C', glowSoft: 'rgba(210, 243, 76, 0.24)',
  onTeal: '#0B2A1F', onTealMuted: '#3F5A2A', onTint: '#D2F34C',
  glassDark: 'rgba(11, 42, 31, 0.14)', glassLine: 'rgba(11, 42, 31, 0.32)', sun: '#5C4200',
  dock: '#143124', onDock: '#F1F5EC', onDockMuted: '#A9BBB0',
  sky: '#8FD0EA', skyTint: '#12343F', violet: '#CDBBF2', violetTint: '#2D2547',
  amber: '#F4D277', amberTint: '#3F3210', rose: '#F4AFC8', roseTint: '#451B2D', red: '#FF9384', badge: '#FF8A78',
  blobMint: '#1F4A2C', blobSky: '#163824', blobLilac: '#0F2A20',
} as const;
export const FRESH = { 'hien-tai': paper, a: expressive, b: glassy, c: outdoor, d: pearl } as const;
/** Kiểu D's dark palette (exported for the contrast tests). */
export const FRESH_TOI = pearlNight;
/** True while the app draws kiểu D in the dark. */
export const TOI = UI_KIEU === 'd' && UI_SAC === 'toi';
// B270, hướng E · Phím lớn (theme/uiHuong.ts; not chosen yet): the parts of the app not rebuilt yet take E's black and white
// under D's key names — black is the action colour in the sun, the lime at night.
const keypad = { ...pearl, ink: '#0A0A0A', inkMuted: '#3D3D3D', line: '#BDBDBD', sunken: '#E4E4E4', card: '#F1F1F1', edge: '#5C5C5C', teal: '#0A0A0A', tealDeep: '#000000', onTint: '#0A0A0A', dock: '#0A0A0A' } as const;
const keypadNight = { ...pearlNight, ground: '#000000', ink: '#FFFFFF', inkMuted: '#CFCFCF', line: '#3A3A3A', sunken: '#242424', card: '#161616', edge: '#9A9A9A', onTeal: '#0A0A0A', dock: '#161616', onDock: '#FFFFFF', onDockMuted: '#CFCFCF' } as const;
// B270-2, hướng H · Expressive (theme/bloom.ts; not chosen): the same keys in lilac-white, aubergine and violet
const bloom = { ...(TOI ? pearlNight : pearl), ...bloomFresh };
export const fresh = UI_KIEU === 'd' && UI_HUONG === 'h' ? bloom : UI_KIEU === 'd' && UI_HUONG === 'e' ? (TOI ? keypadNight : keypad) : TOI ? pearlNight : FRESH[UI_KIEU];
const LIME = '#D2F34C', LIME_DEEP = '#B4D62A', BLACK = '#0A0A0A';
/**
 * Hướng E · Phím lớn (components/look/keypad.tsx). In the sun: black on white, nothing greyer than #3D3D3D. At night: white
 * on black. The hi-vis lime is the running shift (the sign) and the key that is held; `main` is a keypad's one filled key.
 */
export const keypadLook = TOI ? {
  ground: '#000000', ink: '#FFFFFF', mute: '#CFCFCF', rule: '#FFFFFF', key: '#000000', main: '#FFFFFF', onMain: BLACK,
  hold: LIME, holdDeep: LIME_DEEP, onHold: BLACK, live: LIME, onLive: BLACK, onLiveMute: '#33400A',
  rest: '#242424', onRest: '#FFFFFF', onRestMute: '#CFCFCF', bad: '#FF7A6B', onBad: BLACK, good: LIME,
} as const : {
  ground: '#FFFFFF', ink: BLACK, mute: '#3D3D3D', rule: BLACK, key: '#FFFFFF', main: BLACK, onMain: '#FFFFFF',
  hold: LIME, holdDeep: LIME_DEEP, onHold: BLACK, live: LIME, onLive: BLACK, onLiveMute: '#33400A',
  rest: '#E9E9E9', onRest: BLACK, onRestMute: '#3D3D3D', bad: '#C4261D', onBad: '#FFFFFF', good: '#146637',
} as const;
/** Hướng F · Dòng ngày (components/look/dayline.tsx): the forest and the lime; the line and its marks carry the screen, no boxes. */
export const daylineLook = TOI ? {
  ground: '#071A13', ink: '#F1F5EC', mute: '#A9BBB0', spine: '#2E5C49', done: '#2E7D57', onDone: '#FFFFFF', now: LIME, onNow: '#0B2A1F',
  ring: '#7E9A8B', soft: '#0F2A20', bad: '#FF9384', good: '#8FE3A8',
} as const : {
  ground: '#FFFFFF', ink: '#0B2A1F', mute: '#4A5A52', spine: '#0E3B2C', done: '#0E3B2C', onDone: '#FFFFFF', now: LIME, onNow: '#0B2A1F',
  ring: '#6F8076', soft: '#F0F3EC', bad: '#B3261E', good: '#146637',
} as const;
// C: the slab at the bottom (tab bar and the screen's main action, one forest block with 28 px top corners) and the gold
// plate the main action is drawn on. `overlap` is how far an action block slides under the tab bar to join it.
export const slab = { bg: outdoor.teal, on: outdoor.onTeal, onMuted: outdoor.onTealMuted, plate: outdoor.glow, plateDeep: '#D9A514', onPlate: outdoor.teal, radius: 28, overlap: 28 } as const;
// C: status words and their tints (kiểu C only; the other looks keep the Calm ones). Each also has a sign shape (ui/Chip).
export const outdoorStatus = { successText: '#146637', successTint: '#DDF3E2', warningText: '#6B4E00', warningTint: '#FFF1C2', dangerText: '#B3261E', dangerTint: '#FBE5E2' } as const;
// D: the same status words in the light (they sit in the forest family); in the dark, light words on deep tints.
export const nightStatus = { successText: '#8FE3A8', successTint: '#133A25', warningText: '#F4D277', warningTint: '#3F3210', dangerText: '#FF9384', dangerTint: '#4A1A15' } as const;
const lookStatus0 = TOI ? nightStatus : UI_KIEU === 'c' || UI_KIEU === 'd' ? outdoorStatus : null;
// Hướng H (Liquid Glass ít màu, anh Cường 02:44): success, warnings and errors colour their words only, never a whole
// block, so their tints are the plain glass.
const lookStatus = lookStatus0 && UI_KIEU === 'd' && UI_HUONG === 'h'
  ? { ...lookStatus0, successTint: bloomLook.hue.plain.bg, warningTint: bloomLook.hue.plain.bg, dangerTint: bloomLook.hue.plain.bg } : lookStatus0;

// A: the block at the top of Hôm nay and Ca làm takes the shift's colour — cobalt before, lime in shift, lilac on a break,
// ink once it ended. `on`/`onMuted`/`accent` are its words and marks (4.5:1, tests/mobile-design.test.ts); `track`, `soft`
// and `chip` are translucent fills drawn on the block.
// D: the same four blocks in the pearl's colours — lime before the shift ("your move"), forest while it runs, pale gold on
// a break, mist once it ended; in the dark the resting blocks are deep tones with light words.
export const stateBlocks = UI_KIEU === 'd' ? {
  before: { bg: '#D2F34C', on: '#0B2A1F', onMuted: '#3F5A2A', accent: '#0E3B2C', track: 'rgba(11, 42, 31, 0.16)', soft: 'rgba(11, 42, 31, 0.08)', chip: 'rgba(11, 42, 31, 0.08)' },
  live: { bg: TOI ? '#123F30' : '#0E3B2C', on: '#FFFFFF', onMuted: '#B7C9BE', accent: '#D2F34C', track: 'rgba(255, 255, 255, 0.16)', soft: 'rgba(255, 255, 255, 0.1)', chip: 'rgba(255, 255, 255, 0.12)' },
  pause: TOI ? { bg: '#3F3210', on: '#F1F5EC', onMuted: '#D9C98A', accent: '#F4D277', track: 'rgba(255, 255, 255, 0.16)', soft: 'rgba(255, 255, 255, 0.08)', chip: 'rgba(255, 255, 255, 0.1)' }
    : { bg: '#F7E7A6', on: '#0B2A1F', onMuted: '#5A4A12', accent: '#0E3B2C', track: 'rgba(11, 42, 31, 0.16)', soft: 'rgba(11, 42, 31, 0.08)', chip: 'rgba(11, 42, 31, 0.08)' },
  ended: TOI ? { bg: '#183929', on: '#F1F5EC', onMuted: '#A9BBB0', accent: '#D2F34C', track: 'rgba(255, 255, 255, 0.14)', soft: 'rgba(255, 255, 255, 0.06)', chip: 'rgba(255, 255, 255, 0.08)' }
    : { bg: '#E3E9DD', on: '#0B2A1F', onMuted: '#4A5A52', accent: '#0E3B2C', track: 'rgba(11, 42, 31, 0.14)', soft: 'rgba(11, 42, 31, 0.06)', chip: 'rgba(11, 42, 31, 0.07)' },
} as const : {
  before: { bg: '#2337D6', on: '#FFFFFF', onMuted: '#D7DDFF', accent: '#D4F03C', track: 'rgba(255, 255, 255, 0.26)', soft: 'rgba(255, 255, 255, 0.12)', chip: 'rgba(255, 255, 255, 0.1)' },
  live: { bg: '#D4F03C', on: '#12131C', onMuted: '#4A5218', accent: '#2337D6', track: 'rgba(18, 19, 28, 0.2)', soft: 'rgba(18, 19, 28, 0.1)', chip: 'rgba(18, 19, 28, 0.09)' },
  pause: { bg: '#C9D2FF', on: '#12131C', onMuted: '#3B3F5C', accent: '#2337D6', track: 'rgba(18, 19, 28, 0.2)', soft: 'rgba(18, 19, 28, 0.1)', chip: 'rgba(18, 19, 28, 0.08)' },
  ended: { bg: '#12131C', on: '#FFFFFF', onMuted: '#B4B7CC', accent: '#D4F03C', track: 'rgba(255, 255, 255, 0.24)', soft: 'rgba(255, 255, 255, 0.1)', chip: 'rgba(255, 255, 255, 0.12)' },
} as const;
export type StateBlockKey = keyof typeof stateBlocks;
export const blockKey = (status: string): StateBlockKey =>
  status === 'ACTIVE' || status === 'OVERTIME' ? 'live' : status === 'ON_BREAK' ? 'pause' : status === 'ENDED' ? 'ended' : 'before';
// D: "Giữ để vào ca" / "Giữ để kết thúc ca" (home/HoldPlate), the pearl button held for a second: an ink pill with a lime
// pearl on the lime block, a lime pill with an ink pearl on the forest block. `sweep` fills the pill while it is held; the
// words keep 4.5:1 on the pill and on the sweep (tests/ui-kieu.test.cjs). The same in the light and in the dark.
// `band` is the quiet hold on the forest block (Ca làm ends the shift with it, so the pearl stays with Check-in): a tonal
// pill and its lighter sweep, both translucent over the block, a white pearl.
export const holdTones = {
  ink: { plate: pearl.ink, sweep: '#24503F', pearl: pearl.glow, onPearl: pearl.ink, label: '#FFFFFF', sub: pearl.onTealMuted },
  lime: { plate: pearl.glow, sweep: pearlNight.tealDeep, pearl: pearl.ink, onPearl: pearl.glow, label: pearl.ink, sub: '#3F5A2A' },
  band: { plate: 'rgba(255, 255, 255, 0.1)', sweep: 'rgba(255, 255, 255, 0.22)', pearl: '#FFFFFF', onPearl: pearl.teal, label: '#FFFFFF', sub: '#FFFFFF' },
} as const;
// B: the sky (three light stops and three soft blobs, light enough that ink and muted words read on any point of it) and the
// glass of the floating layers, each veil dense enough that its words hold 4.5:1 over the darkest card passing under it:
// `fill` (tab bar, ink words only) and `sheet` (sheets and the action stub, ink and muted words).
export const sky = { top: '#DCE3FF', mid: '#F0F2FA', bottom: '#E5F3CF', blobs: ['#B4C2FF', '#D9F27E', '#B8E3FF'], blobAlpha: 0.55 } as const;
export const glass = { fill: 'rgba(255, 255, 255, 0.62)', sheet: 'rgba(255, 255, 255, 0.84)', edge: 'rgba(255, 255, 255, 0.95)', hairline: 'rgba(14, 21, 37, 0.1)' } as const;

// The app's colours: the Calm names (every screen reads them) resolved onto the paper palette.
const app = {
  ...calm,
  ...lookStatus,
  // words on the action colour: white in every light look, ink on D's lime in the dark
  onNavy: fresh.onTeal,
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
  transparent: 'transparent', overlay: 'rgba(23, 20, 15, 0.5)', overlayLight: TOI ? 'rgba(7, 26, 19, 0.94)' : 'rgba(255, 253, 248, 0.94)',
  skeletonBase: app.surfaceSunken, skeletonHighlight: app.canvas,
  // The ink dock (tab bar) and the lime marker of direction C.
  dock: fresh.dock, onDock: fresh.onDock, onDockMuted: fresh.onDockMuted, glow: fresh.glow,
  // B270: words and icons on the lime (`glow`) — the ink in every light look, the forest ink in D's dark, where `ink` is light.
  // D's main action (ui/Button `pearl`) carries a round pearl: lime with an ink icon in the light, ink with a lime icon in the dark.
  // Hướng H (Liquid Glass ít màu): lime is only for the live shift and the hold keys, so the pearl is white (ink at night)
  // with a violet arrow.
  onGlow: TOI ? fresh.onTeal : fresh.ink, pearl: TOI || (UI_KIEU === 'd' && UI_HUONG === 'h') ? fresh.onTeal : fresh.glow,
  onPearl: UI_KIEU === 'd' && UI_HUONG === 'h' ? fresh.teal : TOI ? fresh.glow : fresh.ink,
  // B240b: the ground of the main screens; clear in kiểu B, so the sky drawn behind the app (ui/AppBackground) shows.
  screenGround: UI_KIEU === 'b' || (UI_KIEU === 'd' && UI_HUONG === 'h') ? 'transparent' : app.canvas,
  // Calm names, for new code.
  ...app,
} as const;

// The Direction A keys stay because screens use them; every one resolves to the app's colours: the deep teal is the ONE
// action colour (primary action, current tab, links); status colours only show a state.
export const brand = {
  coral: fresh.teal, coralHover: fresh.tealDeep, coralTint: fresh.tealTint, onCoral: app.onNavy,
  sky: fresh.inkMuted, heroGlass: fresh.sunken, heroTrack: fresh.line,
  blue: fresh.teal, blueTint: fresh.sunken, teal: fresh.teal, tealTint: fresh.sunken, violet: fresh.teal, violetTint: fresh.sunken,
  // D: the break and idle dots sit on a tonal card, so they take the look's own gold ink and edge (3:1 on the card, light and dark)
  dotActive: fresh.teal, dotBreak: UI_KIEU === 'd' ? fresh.amber : calm.warningText, dotOvertime: fresh.teal, dotIdle: UI_KIEU === 'd' ? fresh.edge : calm.borderControl, badge: fresh.badge,
} as const;

// Layout (direction B): pill controls 52 px, 24 px cards, 28 px sheets, 18 px screen gutter.
export const layout = { screenInset: 18, editorialInset: 24, compactInset: 12, controlHeight: 52, minTouch: 44, cardRadius: 16, controlRadius: 12, sheetRadius: 22 } as const;
// Motion v2: a press sinks to .96 and springs back; blocks rise 14 px in a 50 ms stagger when a screen opens; the tab pill
// slides between tabs. Everything rests under the OS "reduce motion" setting.
export const motionSpec = { pressScale: 0.96, pressDuration: 90, revealOffset: 14, revealDuration: 320, revealStagger: 50, tabDuration: 260 } as const;

// The navy hero band (Hôm nay, Ca làm, Đăng nhập): the web's navy as a flat ground, white type, and light status hues
// that hold 4.5:1 on it (tests/mobile-design.test.ts). Navy stays the one accent; these exist only on the navy band.
export const hero = UI_KIEU === 'c' ? {
  // C: the band is the forest of the slab, gold for what is live (tests/mobile-design.test.ts)
  ground: outdoor.teal, groundDeep: outdoor.tealDeep, ink: '#FFFFFF', inkMuted: outdoor.onTealMuted, line: '#2E5C49', track: '#24503F', chip: '#1C4636',
  live: outdoor.glow, pause: '#F7E7A6', overtime: '#9FD8B4', idle: '#8FA89A',
} as const : UI_KIEU === 'd' && UI_HUONG === 'h' ? {
  // H (theme/bloom.ts, not chosen): the band is the violet field of the running shift, the same in the sun and at night; the
  // status hues are the light cuts of H's colours that hold 4.5:1 on the violet (lime 4.9, sun 4.8, mint 4.7, lilac 4.9)
  ground: bloomLook.hue.violet.bg, groundDeep: '#4529D6', ink: bloomLook.hue.violet.on, inkMuted: bloomLook.hue.violet.mute, line: '#7358FF', track: '#4529D6', chip: '#4529D6',
  live: bloomLook.hue.lime.bg, pause: '#FFE27A', overtime: '#A9F0CF', idle: '#E9E3FF',
} as const : UI_KIEU === 'd' ? {
  // D: the band is the forest of the running shift (a little lighter than the ground in the dark), the pearl's lime for what is live
  ground: TOI ? '#123F30' : pearl.teal, groundDeep: TOI ? '#0E3326' : pearl.tealDeep, ink: '#FFFFFF', inkMuted: pearl.onTealMuted, line: '#2E5C49', track: '#24503F', chip: '#1C4636',
  live: pearl.glow, pause: '#F7E7A6', overtime: '#9FD8B4', idle: '#8FA89A',
} as const : {
  ground: calm.navy, groundDeep: calm.navyHover, ink: '#FFFFFF', inkMuted: '#C3CCE0', line: '#33497A', track: '#2B4070', chip: '#24396B',
  live: '#6EE7A8', pause: '#FCD34D', overtime: '#9CC3FF', idle: '#93A3C4',
} as const;

// Figure tiles take the web's accent tints by meaning (owner 06/11/2026, option 3), copied from the web's
// apps/web-admin/src/components/calm/calm-accent.css. Never orange or peach in the app; red only for real problems.
// Navy stays the one accent for actions, the current tab and links.
export const tintPairs = lookStatus ? {
  // C and D: river blue, leaf, gold ink, plum, sage, red — one family of earth and water tones beside the forest
  blue: { fg: fresh.sky, bg: fresh.skyTint },
  green: { fg: lookStatus.successText, bg: lookStatus.successTint },
  amber: { fg: fresh.amber, bg: fresh.amberTint },
  violet: { fg: fresh.violet, bg: fresh.violetTint },
  slate: { fg: fresh.inkMuted, bg: fresh.sunken },
  red: { fg: fresh.red, bg: lookStatus.dangerTint },
} as const : {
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
  // hướng H: a glass tint (rgba, lookStatus) is its own tile, it already mixes with whatever is under it
  if (a.startsWith('rgba')) return a;
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map(i => Math.round(channel(a, i) * p + channel(b, i) * (1 - p)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The web's tile recipe per tint: value/icon in `fg`, icon square `bg`, tile = acc-bg 40 % into white, border = acc 22 % into the line. */
export const tints = Object.fromEntries((Object.keys(tintPairs) as TintName[]).map(name => {
  const { fg, bg } = tintPairs[name];
  // in the dark the tile is mixed into D's night card, not into white
  return [name, { fg, bg, tile: mixHex(bg, TOI ? fresh.card : calm.surface, 0.4), border: mixHex(fg, TOI ? fresh.line : calm.line, 0.22) }];
})) as Record<TintName, Tint>;
