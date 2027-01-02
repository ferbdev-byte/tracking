import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Check, Clock, Info, Minus, X } from 'lucide-react-native';
import { theme, UI_KIEU, UI_HUONG, bloomLook } from '../../theme';

// Status chip (direction C): a small tag with 8 px corners, pale tint with the dark ink of the same hue (13 px bold). Never the only signal: the
// label always says the state in words.
export type ChipTone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';

export interface ChipProps {
  label: string;
  tone?: ChipTone;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const c = theme.colors;
// Hướng H (Liquid Glass ít màu): every chip is glass; the state colours its words only (good, bad, violet), a wait is ink
const GLASS_H = UI_KIEU === 'd' && UI_HUONG === 'h';
export const chipColors: Record<ChipTone, { bg: string; fg: string }> = GLASS_H ? {
  ok: { bg: bloomLook.hue.plain.bg, fg: bloomLook.good },
  warn: { bg: bloomLook.hue.plain.bg, fg: bloomLook.ink },
  danger: { bg: bloomLook.hue.plain.bg, fg: bloomLook.bad },
  info: { bg: bloomLook.hue.plain.bg, fg: bloomLook.key.bg },
  mute: { bg: bloomLook.hue.plain.bg, fg: bloomLook.mute },
} : {
  ok: { bg: c.successTint, fg: c.successText },
  warn: { bg: c.warningTint, fg: c.warningText },
  danger: { bg: c.dangerTint, fg: c.dangerText },
  info: { bg: c.navyTint, fg: c.navy },
  mute: { bg: c.surfaceSunken, fg: c.inkMuted },
};

// Đề xuất B240 (25/12/2026): a state is colour + icon + words, never colour alone. A chip given its own icon keeps it.
const TONE_ICON: Record<ChipTone, typeof Check> = { ok: Check, warn: Clock, danger: X, info: Info, mute: Minus };
const OUTDOOR = UI_KIEU === 'c';
const ROOMY = UI_KIEU === 'a' || OUTDOOR || UI_KIEU === 'd';

/**
 * Đề xuất B240c kiểu C: the state's sign, read like a road sign before its word — round for done or live, a diamond for
 * information, a triangle for waiting or attention, a square for stopped or failed, a hollow ring for not yet.
 */
export function Sign({ tone, color, size = 12 }: { tone: ChipTone; color: string; size?: number }) {
  if (tone === 'warn') return <View style={{ width: 0, height: 0, borderLeftWidth: size / 2 + 1, borderRightWidth: size / 2 + 1, borderBottomWidth: size,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />;
  const shape = tone === 'ok' ? { borderRadius: size / 2, backgroundColor: color }
    : tone === 'info' ? { width: size * 0.78, height: size * 0.78, margin: size * 0.11, borderRadius: 2, backgroundColor: color, transform: [{ rotate: '45deg' }] }
    : tone === 'danger' ? { borderRadius: 2, backgroundColor: color }
    : { borderRadius: size / 2, borderWidth: 2, borderColor: color };
  return <View style={[{ width: size, height: size }, shape]} />;
}

export default function Chip({ label, tone = 'mute', icon, style, accessibilityLabel, testID }: ChipProps) {
  const { bg, fg } = chipColors[tone] || chipColors.mute;
  const Glyph = TONE_ICON[tone] || Minus;
  return (
    <View style={[styles.chip, { backgroundColor: bg }, GLASS_H && styles.glass, style]} accessibilityLabel={accessibilityLabel} accessible={!!accessibilityLabel} testID={testID}>
      <View style={styles.icon}>{icon ?? (OUTDOOR ? <Sign tone={tone} color={fg} /> : <Glyph size={14} color={fg} strokeWidth={2.6} />)}</View>
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // B240b: round tags in kiểu A and B (theme/uiKieu.ts), a little roomier in A, C and D
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: ROOMY ? 12 : 10, paddingVertical: ROOMY ? 6 : 4, borderRadius: UI_KIEU === 'hien-tai' ? 8 : theme.radius.full },
  icon: { marginRight: OUTDOOR ? 7 : theme.spacing.xs },
  label: { ...theme.typography.captionBold },
  glass: GLASS_H ? { borderWidth: 1, borderColor: bloomLook.glass.borderColor } : {},
});
