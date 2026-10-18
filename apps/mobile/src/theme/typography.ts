// Design Tokens - Typography tokens (Clear, legible, field-optimized)
import { TextStyle, Platform } from 'react-native';

const monoFamily = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

export const typography = {
  h1: { fontSize: 28, fontWeight: '800' as TextStyle['fontWeight'], letterSpacing: -0.8 },
  h2: { fontSize: 22, fontWeight: '800' as TextStyle['fontWeight'], letterSpacing: -0.4 },
  h3: { fontSize: 17, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: -0.2 },
  subtitle: { fontSize: 14, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0 },
  bodyLg: { fontSize: 16, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0 },
  body: { fontSize: 14.5, fontWeight: '500' as TextStyle['fontWeight'], letterSpacing: 0 },
  caption: { fontSize: 12.5, fontWeight: '600' as TextStyle['fontWeight'], letterSpacing: 0.2 },
  captionBold: { fontSize: 12, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.4 },
  mono: { fontSize: 13, fontWeight: '700' as TextStyle['fontWeight'], letterSpacing: 0.8, fontFamily: monoFamily },
} as const;

export type Typography = typeof typography;
