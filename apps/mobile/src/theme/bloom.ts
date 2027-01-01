// B270-2, hướng H · Expressive (vòng 3; owner 01/01/2027 23:53 on E and F: "sáng tạo hơn", not young, not the trend).
// Material 3 Expressive on the real screens: large fields of colour in several hues, big round shapes that change under the
// thumb, today as a bento, numbers set very large, springs. Not chosen: every build still draws 'd' (theme/uiHuong.ts).
// Imports only the two build switches, because the theme loads this file in Node tests that cannot load react-native.
import { UI_KIEU } from './uiKieu';
import { UI_SAC } from './uiSac';

const NIGHT = UI_KIEU === 'd' && UI_SAC === 'toi';
const INK = '#1B1530';

/**
 * What the screens not rebuilt yet take under kiểu D's key names: a lilac-white ground, aubergine ink, one violet for actions
 * and the brand's lime for what is now. At night the action colour is the pale lilac and the words on it are ink (`onTeal`).
 */
export const bloomFresh = NIGHT ? {
  ground: '#130F1F', ink: '#F3EEFF', inkMuted: '#B9B0D4', line: '#33294D', sunken: '#2A2140', card: '#211A33', edge: '#8F84B0',
  teal: '#B9A6FF', tealDeep: '#A08AFF', tealTint: '#3A2C66', tealSoft: '#2A2147', ring: '#B9A6FF', glow: '#D2F34C', glowSoft: 'rgba(210, 243, 76, 0.24)',
  onTeal: INK, onTealMuted: '#4A3E73', onTint: '#D9CFFF', dock: '#211A33', onDock: '#F3EEFF', onDockMuted: '#B9B0D4',
  blobMint: '#3A2C66', blobSky: '#2A2147', blobLilac: '#211A33',
} as const : {
  ground: '#FAF7FF', ink: INK, inkMuted: '#514A66', line: '#DDD5F0', sunken: '#EAE3FA', card: '#F1EBFF', edge: '#7A7192',
  teal: '#5B3DF5', tealDeep: '#4529D6', tealTint: '#E4DCFF', tealSoft: '#F1ECFF', ring: '#7C5CFF', glow: '#D2F34C', glowSoft: 'rgba(210, 243, 76, 0.32)',
  onTeal: '#FFFFFF', onTealMuted: '#E9E3FF', onTint: '#3A22B8', dock: INK, onDock: '#FFFFFF', onDockMuted: '#B9B0D4',
  blobMint: '#D2F34C', blobSky: '#8FD3FF', blobLilac: '#D9CCFF',
} as const;

/** Everything rounds big: the blocks of a bento 40, cards 32, tiles 28, fields 22, true pills for keys and chips. */
export const bloomRadius = { xs: 10, sm: 16, md: 22, lg: 32, xl: 40, xxl: 44, full: 9999, control: 22, card: 32, tile: 28, pill: 9999, sheet: 40 } as const;

/** A field of colour and the ink that reads on it (7:1 and up; `mute` 4.5:1 and up). The same in the sun and at night. */
const HUE = {
  violet: { bg: '#5B3DF5', on: '#FFFFFF', mute: '#E9E3FF', shape: '#7358FF' },
  lime: { bg: '#D2F34C', on: INK, mute: '#3F4A12', shape: '#E3FA8A' },
  coral: { bg: '#FF8F73', on: INK, mute: '#5A2416', shape: '#FFB09A' },
  sky: { bg: '#8FD3FF', on: INK, mute: '#1F4760', shape: '#B9E4FF' },
  sun: { bg: '#FFD43B', on: INK, mute: '#5C4500', shape: '#FFE27A' },
  mint: { bg: '#7FE7B6', on: INK, mute: '#14503A', shape: '#A9F0CF' },
  /** the quiet block: the ground's own tint */
  plain: NIGHT ? { bg: '#211A33', on: '#F3EEFF', mute: '#B9B0D4', shape: '#2A2140' } : { bg: '#F1EBFF', on: INK, mute: '#514A66', shape: '#E4DCFF' },
} as const;
export type BloomHue = keyof typeof HUE;

/** Hướng H's own values (components/look/bloom.tsx). */
export const bloomLook = {
  hue: HUE,
  ground: bloomFresh.ground, ink: bloomFresh.ink, mute: bloomFresh.inkMuted,
  /** the one filled key of a screen; `inkKey` is the key that stands on a field of colour */
  key: NIGHT ? { bg: '#B9A6FF', on: INK } : { bg: '#5B3DF5', on: '#FFFFFF' },
  inkKey: { bg: INK, on: '#FFFFFF' },
  tint: NIGHT ? '#3A2C66' : '#E4DCFF',
  limeDeep: '#B4D62A',
  field: NIGHT ? '#211A33' : '#F1EBFF', fieldLine: NIGHT ? '#4A3E73' : '#CFC4F2',
  /** what floats over the page: the pinned keys and the dock of a stack screen */
  float: NIGHT ? '#2A2140' : '#FFFFFF',
  bad: NIGHT ? '#FF9384' : '#C4261D', onBad: NIGHT ? INK : '#FFFFFF',
  good: NIGHT ? '#7FE7B6' : '#0F6B45',
  shadow: INK,
} as const;
