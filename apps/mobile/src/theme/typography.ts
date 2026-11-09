// Type (owner 09/11/2026, direction "B · Bạc hà tươi" on the Claude Design canvas): Plus Jakarta Sans, heavy and friendly —
// 30 page titles and 18 block titles in ExtraBold, 15 reading text, 13 labels, the 46 px attendance clock. Nothing under
// 13 px (tab labels 12), sentence case, money, times and counts in tabular figures. Each weight is its own family on Android,
// so styles name the family and never set fontWeight on top (that would fake-bold an already bold face).
import { TextStyle, Platform } from 'react-native';
import { FONT } from './fonts';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];
const f = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, fontSize, lineHeight, letterSpacing: 0, ...extra });

export const typography = {
  // roles
  display: f(FONT.heavy, 46, 56, { fontVariant: tabular, letterSpacing: -1 }),
  pageTitle: f(FONT.heavy, 30, 38, { letterSpacing: -0.5 }),
  routeTitle: f(FONT.heavy, 18, 24),
  sectionTitle: f(FONT.heavy, 18, 24),
  bodyStrong: f(FONT.bold, 15, 22),
  overline: f(FONT.semibold, 13, 18),
  figureLg: f(FONT.heavy, 26, 32, { fontVariant: tabular, letterSpacing: -0.3 }),
  figure: f(FONT.heavy, 22, 28, { fontVariant: tabular }),
  amount: f(FONT.bold, 16, 24, { fontVariant: tabular }),
  // Legacy keys on the same scale
  h1: f(FONT.heavy, 24, 30),
  h2: f(FONT.heavy, 18, 24),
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
