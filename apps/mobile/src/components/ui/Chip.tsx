import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { theme } from '../../theme';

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

export default function Chip({ label, tone = 'mute', icon, style, accessibilityLabel, testID }: ChipProps) {
  const { bg, fg } = chipColors[tone] || chipColors.mute;
  return (
    <View style={[styles.chip, { backgroundColor: bg }, style]} accessibilityLabel={accessibilityLabel} accessible={!!accessibilityLabel} testID={testID}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  icon: { marginRight: theme.spacing.xs },
  label: { ...theme.typography.captionBold },
});
