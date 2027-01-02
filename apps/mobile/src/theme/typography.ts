// Type (owner 10/11/2026, direction "C · Giấy & Mực"): an editorial pair. Bricolage Grotesque sets what is read first —
// 32 page titles, 19 block titles, figures and the 46 px attendance clock, tight and heavy like a headline; Manrope sets
// what is read through — 16 reading text, 14 labels (B116: chữ thân ≥ 16 cho người lớn tuổi). Nothing under 13 px (tab labels 12), sentence case, money, times and
// counts in tabular figures. Each weight is its own family on Android, so styles name the family and never set fontWeight
// on top (that would fake-bold an already bold face). A+ in Tôi › Cỡ chữ scales the text up to 20 px (textScale.ts).
import { TextStyle, Platform } from 'react-native';
import { FONT } from './fonts';
import { scaled } from './textScale';
import { UI_KIEU } from './uiKieu';
import { UI_HUONG } from './uiHuong';
import { UI_GON } from '../navigation/uiGon';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];
const f = (family: string, fontSize: number, lineHeight: number, extra: TextStyle = {}): TextStyle => ({ fontFamily: family, ...scaled(fontSize, lineHeight), letterSpacing: 0, ...extra });

const baseType = {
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

// Đề xuất B240c, C · Bảng hiệu ngoài trời: Big Shoulders is narrow, so its roles are set bigger for the same width — titles 40,
// section titles 26, the screen's figure 92 (144 on Hôm nay) — each line still 1.2 × the size, room for Vietnamese marks;
// reading text stays Work Sans 16, notes become a regular 15 (Work Sans has no semibold here, a bold 14 everywhere would shout).
const outdoorType = {
  display: f(FONT.heavy, 46, 56, { fontVariant: tabular, letterSpacing: -0.3 }),
  pageTitle: f(FONT.heavy, 40, 48, { letterSpacing: -0.2 }),
  routeTitle: f(FONT.heavy, 28, 34),
  sectionTitle: f(FONT.heavy, 26, 32),
  overline: f(FONT.semibold, 14, 20),
  figureLg: f(FONT.heavy, 36, 44, { fontVariant: tabular }),
  figure: f(FONT.heavy, 28, 34, { fontVariant: tabular }),
  heroFigure: f(FONT.heavy, 92, 111, { fontVariant: tabular, letterSpacing: -1 }),
  heroFigureSm: f(FONT.heavy, 68, 82, { fontVariant: tabular, letterSpacing: -0.6 }),
  heroFigureXl: f(FONT.heavy, 144, 173, { fontVariant: tabular, letterSpacing: -2 }),
  pageTitleXl: f(FONT.heavy, 46, 56, { letterSpacing: -0.3 }),
  h1: f(FONT.heavy, 30, 36),
  h2: f(FONT.heavy, 25, 30),
  caption: f(FONT.regular, 15, 21),
};

// Kiểu D · Vòng Ngọc (B270): one family, Google Sans Flex. Its rounded ExtraBold (FONT.heavy) sets titles and figures; it is
// wide, so a page title is 34 and the screen's figure 60 (72 on the block of Hôm nay and Ca làm), still one line that shrinks
// to fit; reading text 17, notes a medium 15.
const pearlType = {
  display: f(FONT.heavy, 46, 56, { fontVariant: tabular, letterSpacing: -1 }),
  pageTitle: f(FONT.heavy, 34, 42, { letterSpacing: -0.6 }),
  routeTitle: f(FONT.heavy, 22, 28, { letterSpacing: -0.2 }),
  sectionTitle: f(FONT.heavy, 22, 28, { letterSpacing: -0.2 }),
  overline: f(FONT.semibold, 14, 20),
  figureLg: f(FONT.heavy, 30, 36, { fontVariant: tabular, letterSpacing: -0.5 }),
  figure: f(FONT.heavy, 24, 30, { fontVariant: tabular, letterSpacing: -0.3 }),
  heroFigure: f(FONT.heavy, 60, 72, { fontVariant: tabular, letterSpacing: -1.6 }),
  heroFigureSm: f(FONT.heavy, 48, 58, { fontVariant: tabular, letterSpacing: -1.2 }),
  heroFigureXl: f(FONT.heavy, 72, 87, { fontVariant: tabular, letterSpacing: -2 }),
  pageTitleXl: f(FONT.heavy, 40, 48, { letterSpacing: -0.8 }),
  h1: f(FONT.heavy, 26, 32, { letterSpacing: -0.3 }),
  h2: f(FONT.heavy, 22, 28, { letterSpacing: -0.2 }),
  caption: f(FONT.medium, 15, 21),
};

// Đề xuất B240f (navigation/uiGon.ts): the slimmed app reads at 17 at least.
const gonType = UI_GON ? { body: f(FONT.regular, 17, 25), dense: f(FONT.regular, 17, 23), bodyStrong: f(FONT.bold, 17, 25) } : null;
// Hướng H · Expressive (chosen 02/01/2027 01:45; components/look/bloom T): every screen's titles and figures a size larger
// and tighter, so the screens not rebuilt read in the same voice as the rebuilt ones. Reading text stays as it is.
// Within tests/mobile-design's limits: under 48 but the heroFigure roles, every line 1.2 × its size for the Vietnamese marks.
const bloomType = UI_KIEU === 'd' && UI_HUONG === 'h' ? {
  pageTitle: f(FONT.heavy, 40, 48, { letterSpacing: -1.2 }),
  pageTitleXl: f(FONT.heavy, 46, 56, { letterSpacing: -1.5 }),
  routeTitle: f(FONT.heavy, 26, 32, { letterSpacing: -0.5 }),
  sectionTitle: f(FONT.heavy, 24, 30, { letterSpacing: -0.4 }),
  h1: f(FONT.heavy, 30, 36, { letterSpacing: -0.6 }),
  h2: f(FONT.heavy, 24, 30, { letterSpacing: -0.4 }),
  figureLg: f(FONT.heavy, 34, 42, { fontVariant: tabular, letterSpacing: -0.9 }),
  figure: f(FONT.heavy, 26, 32, { fontVariant: tabular, letterSpacing: -0.5 }),
  heroFigure: f(FONT.heavy, 64, 78, { fontVariant: tabular, letterSpacing: -2.2 }),
  heroFigureSm: f(FONT.heavy, 52, 64, { fontVariant: tabular, letterSpacing: -1.6 }),
  heroFigureXl: f(FONT.heavy, 80, 96, { fontVariant: tabular, letterSpacing: -2.8 }),
} : null;
export const typography: typeof baseType = UI_KIEU === 'c' ? { ...baseType, ...outdoorType, ...gonType } : UI_KIEU === 'd' ? { ...baseType, ...pearlType, ...gonType, ...bloomType } : baseType;

export type Typography = typeof typography;
