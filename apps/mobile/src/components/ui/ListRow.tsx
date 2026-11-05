import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { theme } from '../../theme';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** A lucide line icon, drawn navy in a hairline square (never a coloured blob). */
  icon?: Icon;
  right?: React.ReactNode;
  onPress?: () => void;
  /** Defaults to true when the row opens something. */
  chevron?: boolean;
  /** The first row of a group has no hairline above it. */
  first?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** The one list row: at least 56 px, 16 px title, 14 px muted line, hairline separators, sunken press state. */
export default function ListRow({ title, subtitle, icon: Glyph, right, onPress, chevron = !!onPress, first = false, disabled = false, accessibilityLabel, accessibilityHint, testID, style }: ListRowProps) {
  const body = (
    <>
      {Glyph ? <View style={s.icon}><Glyph size={20} color={c.navy} strokeWidth={1.8} /></View> : null}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 56, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.s3 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  pressed: { backgroundColor: c.surfaceSunken },
  disabled: { opacity: 0.5 },
  icon: { width: 40, height: 40, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...theme.typography.bodyStrong, color: c.ink },
  subtitle: { ...theme.typography.dense, color: c.inkMuted },
});
