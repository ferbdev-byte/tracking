// B270-2, hướng H · Expressive (vòng 3; owner 01/01/2027 23:53 on E and F: "sáng tạo hơn", not young, not the trend).
// Material 3 Expressive on the real screens: large fields of colour in several hues, big round shapes that change under the
// thumb, today as a bento, numbers set very large, springs. Owner approved it as Liquid Glass ít màu (02/01/2027 13:16), so
// every build draws 'h' (theme/uiHuong.ts).
// Imports only the two build switches, because the theme loads this file in Node tests that cannot load react-native.
import { UI_KIEU } from './uiKieu';
import { UI_SAC } from './uiSac';
import { WEAK_DEVICE } from './weakDevice'; // B275: an old Android phone gets opaque glass (the same white the glass shows over the ground)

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
  blobMint: '#C9BBFF', blobSky: '#BCD4FF', blobLilac: '#E4DCFF',
} as const;

/** Everything rounds big: the blocks of a bento 40, cards 32, tiles 28, fields 22, true pills for keys and chips. */
export const bloomRadius = { xs: 10, sm: 16, md: 22, lg: 32, xl: 40, xxl: 44, full: 9999, control: 22, card: 32, tile: 28, pill: 9999, sheet: 40 } as const;

// Liquid Glass ít màu (owner 02/01/2027 02:44 and 02:49): one main hue (violet), its pale shades, white and grey glass on a
// soft violet-to-blue ground, and one small lime accent only for "Đang trong ca" and the hold keys. Money in or out, errors
// and warnings colour their words only (`good`, `bad`), never a whole block.
/** a pane of frosted glass: white over the light ground, a breath of white at night (ink 7:1 and up, `mute` 4.5:1 and up) */
const GLASS = NIGHT
  ? { bg: WEAK_DEVICE ? '#211F29' : 'rgba(255, 255, 255, 0.08)', on: '#F3EEFF', mute: '#B9B0D4', shape: 'rgba(185, 166, 255, 0.10)' }
  : { bg: WEAK_DEVICE ? '#FCFBFE' : 'rgba(255, 255, 255, 0.68)', on: INK, mute: '#4F4866', shape: 'rgba(91, 61, 245, 0.07)' };

/** A field and the ink that reads on it. Only violet is a colour; coral, sky, sun and mint are kept as names so no screen
 *  breaks, and all draw the same glass. `lime` is the one accent: the "Đang trong ca" pill and the hold keys, nothing else. */
const HUE = {
  violet: { bg: '#5B3DF5', on: '#FFFFFF', mute: '#E9E3FF', shape: '#7358FF' },
  lime: { bg: '#D2F34C', on: INK, mute: '#3F4A12', shape: '#E3FA8A' },
  coral: GLASS, sky: GLASS, sun: GLASS, mint: GLASS,
  /** the quiet block: glass */
  plain: GLASS,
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
  // thick enough that the words scrolling under a deck do not show through where the blur is missing (Android)
  float: NIGHT ? 'rgba(30, 25, 46, 0.94)' : 'rgba(255, 255, 255, 0.92)',
  /** the lit edge, soft drop and (web) blur of every pane: spread into a block, tile, row or float */
  glass: {
    borderWidth: 1, borderColor: NIGHT ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#2B1E70', shadowOpacity: NIGHT ? 0.35 : 0.10, shadowRadius: 22, shadowOffset: { width: 0, height: 10 },
    // react-native-web draws it; Android drops a style it does not know
    backdropFilter: 'blur(22px) saturate(160%)',
  },
  bad: NIGHT ? '#FF9384' : '#C4261D', onBad: NIGHT ? INK : '#FFFFFF',
  good: NIGHT ? '#7FE7B6' : '#0F6B45',
  shadow: INK,
} as const;

/** The ground under the glass (ui/AppBackground): one soft band of the main hue into a pale blue, darker at night. */
export const bloomSky = NIGHT
  ? { top: '#1A1430', mid: '#0E0B16', bottom: '#0D1426', blobs: ['#3A2C66', '#1C2A52', '#2A2147'], blobAlpha: 0.7 }
  : { top: '#E4DCFF', mid: '#F4F2FB', bottom: '#DAE6FF', blobs: ['#C9BBFF', '#B9D3FF', '#E6DEFF'], blobAlpha: 0.65 };
