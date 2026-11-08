// Type (owner 09/11/2026: the app must look like the web): Geist, the web's font, on the web's Calm scale — 13 labels,
// 14 dense lists, 15 reading text, 16 card titles, 18 block titles, 24 dialogs, 28 page titles, 26 figures — plus the 40 px
// attendance clock, the one large number of an attendance app. Nothing under 13 px, sentence case, money, times and counts
// in tabular figures. Each weight is its own family on Android, so styles name the family and never set fontWeight on top
// (that would fake-bold an already bold face).
import { TextStyle, Platform } from 'react-native';
import { FONT } from './fonts';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];
const f = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, fontSize, lineHeight, letterSpacing: 0, ...extra });

export const typography = {
  // roles
  display: f(FONT.semibold, 40, 48, { fontVariant: tabular, letterSpacing: -0.8 }),
  pageTitle: f(FONT.semibold, 28, 36, { letterSpacing: -0.4 }),
  routeTitle: f(FONT.semibold, 18, 26),
  sectionTitle: f(FONT.semibold, 18, 26),
  bodyStrong: f(FONT.semibold, 16, 24),
  overline: f(FONT.medium, 13, 18),
  figureLg: f(FONT.semibold, 26, 32, { fontVariant: tabular, letterSpacing: -0.3 }),
  figure: f(FONT.semibold, 22, 28, { fontVariant: tabular }),
  amount: f(FONT.semibold, 16, 24, { fontVariant: tabular }),
  // Legacy keys on the same scale
  h1: f(FONT.semibold, 24, 32),
  h2: f(FONT.semibold, 18, 26),
  h3: f(FONT.semibold, 16, 24),
  subtitle: f(FONT.semibold, 14, 20),
  bodyLg: f(FONT.medium, 16, 24),
  body: f(FONT.regular, 15, 22),
  dense: f(FONT.regular, 14, 20),
  caption: f(FONT.medium, 13, 18),
  captionBold: f(FONT.semibold, 13, 18),
  mono: { fontSize: 13, lineHeight: 20, letterSpacing: 0, fontFamily: monoFamily, fontVariant: tabular } as TextStyle,
} as const;

export type Typography = typeof typography;
