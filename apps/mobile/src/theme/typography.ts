// Type (owner 10/11/2026, direction "C · Giấy & Mực"): an editorial pair. Bricolage Grotesque sets what is read first —
// 32 page titles, 19 block titles, figures and the 46 px attendance clock, tight and heavy like a headline; Manrope sets
// what is read through — 15 reading text, 13 labels. Nothing under 13 px (tab labels 12), sentence case, money, times and
// counts in tabular figures. Each weight is its own family on Android, so styles name the family and never set fontWeight
// on top (that would fake-bold an already bold face).
import { TextStyle, Platform } from 'react-native';
import { FONT } from './fonts';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];
const f = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, fontSize, lineHeight, letterSpacing: 0, ...extra });

export const typography = {
  // roles
  display: f(FONT.heavy, 46, 56, { fontVariant: tabular, letterSpacing: -1.5 }),
  pageTitle: f(FONT.heavy, 32, 40, { letterSpacing: -0.8 }),
  routeTitle: f(FONT.heavy, 19, 26, { letterSpacing: -0.2 }),
  sectionTitle: f(FONT.heavy, 19, 26, { letterSpacing: -0.2 }),
  bodyStrong: f(FONT.bold, 15, 22),
  overline: f(FONT.semibold, 13, 18, { letterSpacing: 0.4 }),
  figureLg: f(FONT.heavy, 28, 34, { fontVariant: tabular, letterSpacing: -0.6 }),
  figure: f(FONT.heavy, 22, 28, { fontVariant: tabular, letterSpacing: -0.3 }),
  amount: f(FONT.bold, 16, 24, { fontVariant: tabular }),
  // Legacy keys on the same scale
  h1: f(FONT.heavy, 24, 30, { letterSpacing: -0.4 }),
  h2: f(FONT.heavy, 19, 26, { letterSpacing: -0.2 }),
  h3: f(FONT.bold, 16, 22),
  subtitle: f(FONT.bold, 14, 20),
  bodyLg: f(FONT.semibold, 16, 24),
  body: f(FONT.regular, 15, 22),
  dense: f(FONT.regular, 14, 20),
  caption: f(FONT.semibold, 13, 18),
  captionBold: f(FONT.bold, 13, 18),
  mono: { fontSize: 13, lineHeight: 20, letterSpacing: 0, fontFamily: monoFamily, fontVariant: tabular } as TextStyle,
} as const;

export type Typography = typeof typography;
