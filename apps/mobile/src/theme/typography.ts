// App v2 type (owner 06/11/2026): Be Vietnam Pro, a grotesk drawn for Vietnamese (diacritics sit clear of the line above),
// four weights loaded at boot (theme/fonts.ts). One family, sizes 13 / 14 / 16 / 18 / 22 / 28 and the 40 px hero clock;
// nothing under 13 px, sentence case, money and counts in tabular figures. Each weight is its own family on Android, so
// styles name the family and never set fontWeight on top (that would fake-bold an already bold face).
import { TextStyle, Platform } from 'react-native';
import { FONT } from './fonts';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];
const f = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, fontSize, lineHeight, letterSpacing: 0, ...extra });

export const typography = {
  // v2 roles
  display: f(FONT.bold, 40, 48, { fontVariant: tabular, letterSpacing: -0.5 }),
  pageTitle: f(FONT.bold, 28, 36, { letterSpacing: -0.3 }),
  routeTitle: f(FONT.bold, 18, 26),
  sectionTitle: f(FONT.bold, 18, 26),
  bodyStrong: f(FONT.semibold, 16, 24),
  overline: f(FONT.medium, 13, 18),
  figureLg: f(FONT.bold, 28, 36, { fontVariant: tabular }),
  figure: f(FONT.bold, 22, 30, { fontVariant: tabular }),
  amount: f(FONT.semibold, 16, 24, { fontVariant: tabular }),
  // Legacy keys on the same scale
  h1: f(FONT.bold, 28, 36),
  h2: f(FONT.bold, 18, 26),
  h3: f(FONT.semibold, 16, 24),
  subtitle: f(FONT.semibold, 14, 20),
  bodyLg: f(FONT.medium, 16, 24),
  body: f(FONT.regular, 16, 24),
  dense: f(FONT.regular, 14, 21),
  caption: f(FONT.medium, 13, 19),
  captionBold: f(FONT.semibold, 13, 19),
  mono: { fontSize: 13, lineHeight: 20, letterSpacing: 0, fontFamily: monoFamily, fontVariant: tabular } as TextStyle,
} as const;

export type Typography = typeof typography;
