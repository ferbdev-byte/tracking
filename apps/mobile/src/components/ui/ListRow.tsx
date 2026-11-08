import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { theme } from '../../theme';
import type { TintName } from '../../theme/designTokens';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** A lucide line icon in a 40 px square (radius 8, as the web): neutral by default, or the web's tint for the row's meaning. */
  icon?: Icon;
  tint?: TintName;
  right?: React.ReactNode;
  onPress?: () => void;
  /** Defaults to true when the row opens something. */
  chevron?: boolean;
  /** The first row of a group has no line above it. */
  first?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** The one list row (App v2): at least 64 px, a round icon disc, 16 px title, 14 px muted line, a soft pressed fill. */
export default function ListRow({ title, subtitle, icon: Glyph, tint, right, onPress, chevron = !!onPress, first = false, disabled = false, accessibilityLabel, accessibilityHint, testID, style }: ListRowProps) {
  const t = tint ? theme.tints[tint] : null;
  const body = (
    <>
      {Glyph ? <View style={[s.icon, t && { backgroundColor: t.bg }]}><Glyph size={20} color={t ? t.fg : c.navy} strokeWidth={1.9} /></View> : null}
      <View style={s.text}>
        <Text style={s.title} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={s.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? <ChevronRight size={18} color={c.inkSubtle} /> : null}
    </>
  );
  if (!onPress) {
    return <View style={[s.row, !first && s.line, style]} testID={testID} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>{body}</View>;
  }
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }} testID={testID} style={({ pressed }) => [s.row, !first && s.line, pressed && s.pressed, disabled && s.disabled, style]}>
      {body}
    </Pressable>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 64, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.s3 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  pressed: { backgroundColor: c.surfaceSunken },
  disabled: { opacity: 0.5 },
  icon: { width: 40, height: 40, borderRadius: theme.radius.control, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...theme.typography.bodyStrong, color: c.ink },
  subtitle: { ...theme.typography.dense, color: c.inkMuted },
});
