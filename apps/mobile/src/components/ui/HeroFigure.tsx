import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';
import { theme, UI_KIEU } from '../../theme';
import { isFigureText } from '../../utils/figure';

export interface HeroFigureProps {
  /** The number itself: "8.500.000", "02h 18m", "07:42", "18,4". Words fall back to an ordinary figure size. */
  value: string;
  /** What trails the number at a third of its size: the unit (" ₫", " km") or the seconds (":31"). */
  tail?: string;
  /** 'xl' is kiểu A's (đề xuất B240b) block figure, 84 px. */
  size?: 'xl' | 'lg' | 'sm';
  color?: string;
  tailColor?: string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * The one big number a screen is about (đề xuất B240, 25/12/2026: emphasis by size and weight): lương, giờ ca, km. It stays
 * on one line and shrinks to fit a narrow phone or a long amount, so it is never cut; the system font scale lifts it by at
 * most 20 % because it is already several times the reading size (reading text keeps the full scale).
 */
export default function HeroFigure({ value, tail, size = 'lg', color = c.ink, tailColor, style, accessibilityLabel, testID }: HeroFigureProps) {
  const figure = isFigureText(value);
  return (
    <Text style={[figure ? (size === 'sm' ? s.sm : size === 'xl' ? s.xl : s.lg) : s.words, { color }, style]} numberOfLines={figure ? 1 : 2} adjustsFontSizeToFit={figure}
      minimumFontScale={0.4} maxFontSizeMultiplier={figure ? 1.2 : undefined} accessibilityLabel={accessibilityLabel} testID={testID}>
      {value}{tail ? <Text style={[s.tail, tailColor ? { color: tailColor } : null]}>{tail}</Text> : null}
    </Text>
  );
}

const c = theme.colors, t = theme.typography;
const s = StyleSheet.create({
  xl: { ...t.heroFigureXl },
  lg: { ...t.heroFigure },
  sm: { ...t.heroFigureSm },
  words: { ...t.figureLg },
  // B240c kiểu C: the figure runs to 144 px, so its tail (seconds, ₫, km) is the 36 px figure, not the 28
  tail: { ...(UI_KIEU === 'c' ? t.figureLg : t.figure), letterSpacing: 0 },
});
