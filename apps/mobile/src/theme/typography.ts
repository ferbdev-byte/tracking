// Type (owner 10/11/2026, direction "C · Giấy & Mực"): an editorial pair. Bricolage Grotesque sets what is read first —
// 32 page titles, 19 block titles, figures and the 46 px attendance clock, tight and heavy like a headline; Manrope sets
// what is read through — 16 reading text, 14 labels (B116: chữ thân ≥ 16 cho người lớn tuổi). Nothing under 13 px (tab labels 12), sentence case, money, times and
// counts in tabular figures. Each weight is its own family on Android, so styles name the family and never set fontWeight
// on top (that would fake-bold an already bold face). A+ in Tôi › Cỡ chữ scales the text up to 20 px (textScale.ts).
import { TextStyle, Platform } from 'react-native';
import { FONT } from './fonts';
import { scaled } from './textScale';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];
const f = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, ...scaled(fontSize, lineHeight), letterSpacing: 0, ...extra });

export const typography = {
  // roles
  display: f(FONT.heavy, 46, 56, { fontVariant: tabular, letterSpacing: -1.5 }),
  pageTitle: f(FONT.heavy, 32, 40, { letterSpacing: -0.8 }),
  routeTitle: f(FONT.heavy, 19, 26, { letterSpacing: -0.2 }),
  sectionTitle: f(FONT.heavy, 19, 26, { letterSpacing: -0.2 }),
  bodyStrong: f(FONT.bold, 16, 24),
  overline: f(FONT.semibold, 14, 20, { letterSpacing: 0.4 }),
  figureLg: f(FONT.heavy, 28, 34, { fontVariant: tabular, letterSpacing: -0.6 }),
  figure: f(FONT.heavy, 22, 28, { fontVariant: tabular, letterSpacing: -0.3 }),
  amount: f(FONT.bold, 17, 24, { fontVariant: tabular }),
  // Expressive figures (đề xuất B240, 25/12/2026): the one number a screen is about (lương, giờ ca, km), never a title or
  // a sentence. Only ui/HeroFigure draws them: one line, shrinks to fit, never cut (tests/mobile-design.test.ts).
  heroFigure: f(FONT.heavy, 64, 78, { fontVariant: tabular, letterSpacing: -2.4 }),
  heroFigureSm: f(FONT.heavy, 52, 64, { fontVariant: tabular, letterSpacing: -1.8 }),
  // Đề xuất B240b kiểu A (Expressive đậm): the one figure set really big (84) on the colour block of Hôm nay and Ca làm.
  heroFigureXl: f(FONT.heavy, 84, 101, { fontVariant: tabular, letterSpacing: -3.2 }),
  // The second line of a tab's greeting or title, set large so weight and size carry the emphasis.
  pageTitleXl: f(FONT.heavy, 38, 46, { letterSpacing: -1.1 }),
  // Legacy keys on the same scale
  h1: f(FONT.heavy, 24, 30, { letterSpacing: -0.4 }),
  h2: f(FONT.heavy, 19, 26, { letterSpacing: -0.2 }),
  h3: f(FONT.bold, 17, 24),
  subtitle: f(FONT.bold, 15, 22),
  bodyLg: f(FONT.semibold, 17, 26),
  body: f(FONT.regular, 16, 24),
  dense: f(FONT.regular, 16, 22),
  caption: f(FONT.semibold, 14, 20),
  captionBold: f(FONT.bold, 14, 20),
  mono: { ...scaled(13, 20), letterSpacing: 0, fontFamily: monoFamily, fontVariant: tabular } as TextStyle,
} as const;

export type Typography = typeof typography;
