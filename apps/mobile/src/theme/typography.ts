// Design Tokens - Typography tokens (Clear, legible, field-optimized)
import { TextStyle, Platform } from 'react-native';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

export const typography = {
  h1: { fontSize: 28, lineHeight: 34, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: -0.8 },
  h2: { fontSize: 22, lineHeight: 28, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: -0.4 },
  h3: { fontSize: 17, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: -0.2 },
  subtitle: { fontSize: 14, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0 },
  bodyLg: { fontSize: 16, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as TextStyle['fontWeight'], letterSpacing: 0 },
  caption: { fontSize: 13, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0.2 },
  captionBold: { fontSize: 12, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.4 },
  mono: { fontSize: 13, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.8, fontFamily: monoFamily },
} as const;

export type Typography = typeof typography;
