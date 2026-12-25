import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Check, Clock, Info, Minus, X } from 'lucide-react-native';
import { theme, UI_KIEU } from '../../theme';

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
export const chipColors: Record<ChipTone, { bg: string; fg: string }> = {
  ok: { bg: c.successTint, fg: c.successText },
  warn: { bg: c.warningTint, fg: c.warningText },
  danger: { bg: c.dangerTint, fg: c.dangerText },
  info: { bg: c.navyTint, fg: c.navy },
  mute: { bg: c.surfaceSunken, fg: c.inkMuted },
};

// Đề xuất B240 (25/12/2026): a state is colour + icon + words, never colour alone. A chip given its own icon keeps it.
const TONE_ICON: Record<ChipTone, typeof Check> = { ok: Check, warn: Clock, danger: X, info: Info, mute: Minus };

export default function Chip({ label, tone = 'mute', icon, style, accessibilityLabel, testID }: ChipProps) {
  const { bg, fg } = chipColors[tone] || chipColors.mute;
  const Glyph = TONE_ICON[tone] || Minus;
  return (
    <View style={[styles.chip, { backgroundColor: bg }, style]} accessibilityLabel={accessibilityLabel} accessible={!!accessibilityLabel} testID={testID}>
      <View style={styles.icon}>{icon ?? <Glyph size={14} color={fg} strokeWidth={2.6} />}</View>
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // B240b: round tags in kiểu A and B (theme/uiKieu.ts), a little roomier in A
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: UI_KIEU === 'a' ? 12 : 10, paddingVertical: UI_KIEU === 'a' ? 6 : 4, borderRadius: UI_KIEU === 'hien-tai' ? 8 : theme.radius.full },
  icon: { marginRight: theme.spacing.xs },
  label: { ...theme.typography.captionBold },
});
