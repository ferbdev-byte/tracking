// Calm Enterprise type scale (tokens.json). Geist is not bundled: fontFamily stays unset so the
// platform system font renders Vietnamese diacritics without a download. Figures use tabular numerals.
import { TextStyle, Platform } from 'react-native';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
type Weight = TextStyle['fontWeight'];
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

export const typography = {
  // Calm names
  pageTitle: { fontSize: 24, lineHeight: 32, fontWeight: '600' as Weight },
  routeTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600' as Weight },
  sectionTitle: { fontSize: 16, lineHeight: 24, fontWeight: '600' as Weight },
  bodyStrong: { fontSize: 14, lineHeight: 20, fontWeight: '600' as Weight },
  overline: { fontSize: 11, lineHeight: 16, fontWeight: '600' as Weight, letterSpacing: 0.44, textTransform: 'uppercase' as TextStyle['textTransform'] },
  figureLg: { fontSize: 28, lineHeight: 36, fontWeight: '600' as Weight, fontVariant: tabular },
  amount: { fontSize: 13, lineHeight: 20, fontWeight: '500' as Weight, fontVariant: tabular },
  // Legacy keys mapped onto the Calm scale
  h1: { fontSize: 24, lineHeight: 32, fontWeight: '600' as Weight, letterSpacing: 0 },
  h2: { fontSize: 18, lineHeight: 24, fontWeight: '600' as Weight, letterSpacing: 0 },
  h3: { fontSize: 16, lineHeight: 24, fontWeight: '600' as Weight, letterSpacing: 0 },
  subtitle: { fontSize: 14, lineHeight: 20, fontWeight: '600' as Weight, letterSpacing: 0 },
  bodyLg: { fontSize: 16, lineHeight: 24, fontWeight: '500' as Weight, letterSpacing: 0 },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '400' as Weight, letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as Weight, letterSpacing: 0 },
  captionBold: { fontSize: 12, lineHeight: 16, fontWeight: '600' as Weight, letterSpacing: 0 },
  mono: { fontSize: 13, lineHeight: 20, fontWeight: '500' as Weight, letterSpacing: 0, fontFamily: monoFamily, fontVariant: tabular },
} as const;

export type Typography = typeof typography;
