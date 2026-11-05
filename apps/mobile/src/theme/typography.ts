// Type scale shared with the web (owner 06/11/2026, taste-skill redesign): label 13 / dense 14 / body 16 (reading on a
// phone; the web's body is 15) / card title 16 / section 18 / page title 24. Sentence case only, nothing under 13 px,
// money and counts in tabular figures. The platform font renders Vietnamese diacritics without a download.
import { TextStyle, Platform } from 'react-native';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
type Weight = TextStyle['fontWeight'];
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

export const typography = {
  // Calm names
  pageTitle: { fontSize: 24, lineHeight: 32, fontWeight: '600' as Weight },
  routeTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600' as Weight },
  sectionTitle: { fontSize: 18, lineHeight: 26, fontWeight: '600' as Weight },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: '600' as Weight },
  // was an uppercase tracked label: now a quiet sentence-case label
  overline: { fontSize: 13, lineHeight: 18, fontWeight: '500' as Weight, letterSpacing: 0 },
  figureLg: { fontSize: 28, lineHeight: 36, fontWeight: '600' as Weight, fontVariant: tabular },
  amount: { fontSize: 16, lineHeight: 22, fontWeight: '600' as Weight, fontVariant: tabular },
  // Legacy keys mapped onto the same scale
  h1: { fontSize: 24, lineHeight: 32, fontWeight: '600' as Weight, letterSpacing: 0 },
  h2: { fontSize: 18, lineHeight: 26, fontWeight: '600' as Weight, letterSpacing: 0 },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: '600' as Weight, letterSpacing: 0 },
  subtitle: { fontSize: 14, lineHeight: 20, fontWeight: '600' as Weight, letterSpacing: 0 },
  bodyLg: { fontSize: 16, lineHeight: 24, fontWeight: '500' as Weight, letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' as Weight, letterSpacing: 0 },
  dense: { fontSize: 14, lineHeight: 20, fontWeight: '400' as Weight, letterSpacing: 0 },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' as Weight, letterSpacing: 0 },
  captionBold: { fontSize: 13, lineHeight: 18, fontWeight: '600' as Weight, letterSpacing: 0 },
  mono: { fontSize: 13, lineHeight: 20, fontWeight: '500' as Weight, letterSpacing: 0, fontFamily: monoFamily, fontVariant: tabular },
} as const;

export type Typography = typeof typography;
