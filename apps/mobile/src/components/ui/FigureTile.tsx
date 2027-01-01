import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import AnimatedButton from '../AnimatedButton';
import { theme, UI_KIEU } from '../../theme';
import type { TintName } from '../../theme/designTokens';
import CountUp from './CountUp';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
export interface FigureTileProps {
  label: string;
  /** A number rolls once to its value (CountUp, shown with `format`); text shows as it is. */
  value: number | string;
  format?: (n: number) => string;
  /** The web's tint for this meaning. Omit for a plain white tile: no web counterpart, or a count of work items. */
  tint?: TintName;
  /** Shown only on tinted tiles, in a 32 px square like the web. */
  icon?: Icon;
  note?: string;
  noteTone?: 'muted' | 'warn';
  /** A count of real problems: the value takes the status colour (small, like the web's notes). */
  valueTone?: 'warn' | 'danger';
  size?: 'md' | 'lg';
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** The one figure tile, the web's `.calm-acc-tile`: white or tinted by meaning, label 13, value in the tint colour. */
export default function FigureTile({ label, value, format, tint, icon: Glyph, note, noteTone = 'muted', valueTone, size = 'md', onPress, accessibilityLabel, style }: FigureTileProps) {
  const t = tint ? theme.tints[tint] : null;
  const color = valueTone === 'danger' ? c.dangerText : valueTone === 'warn' ? c.warningText : t ? t.fg : c.ink;
  const valueStyle = [size === 'lg' ? s.valueLg : s.value, { color }];
  const shown = typeof value === 'number' ? (format ? format(value) : String(value)) : value;
  const look = [s.tile, t ? { backgroundColor: t.tile, borderColor: t.border } : null, style];
  const body = (
    <>
      {Glyph && t ? <View style={[s.icon, { backgroundColor: t.bg }]}><Glyph size={18} color={t.fg} strokeWidth={2} /></View> : null}
      {/* Labels wrap and amounts shrink to fit one line: on a 320 dp phone or with a large system font nothing is cut. */}
      <Text style={s.label}>{label}</Text>
      {typeof value === 'number'
        ? <CountUp value={value} format={format} style={valueStyle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} accessibilityLabel={shown} />
        : <Text style={valueStyle} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>}
      {note ? <Text style={[s.note, noteTone === 'warn' && s.noteWarn]} numberOfLines={2}>{note}</Text> : null}
    </>
  );
  const spoken = accessibilityLabel ?? `${label}: ${shown}`;
  if (onPress) return <AnimatedButton onPress={onPress} style={look} accessibilityRole="button" accessibilityLabel={spoken}>{body}</AnimatedButton>;
  return <View style={look} accessible accessibilityLabel={spoken}>{body}</View>;
}

const c = theme.colors;
// App v2: radius 18, 14 px padding, a round icon disc, the value bold at 22 (28 on `lg`).
const s = StyleSheet.create({
  tile: { minWidth: 0, padding: 14, gap: 2, borderRadius: theme.radius.tile, backgroundColor: c.surface, ...theme.shadows.card },
  icon: { width: 36, height: 36, borderRadius: theme.radius.control, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  label: { ...theme.typography.caption, color: c.inkMuted },
  value: { ...theme.typography.figure },
  valueLg: { ...theme.typography.figureLg },
  note: { ...theme.typography.caption, color: c.inkMuted },
  // D: the bold caption's own family, no weight on top of a family (theme/typography.ts)
  noteWarn: UI_KIEU === 'd' ? { color: c.warningText, fontFamily: theme.typography.captionBold.fontFamily } : { color: c.warningText, fontWeight: '600' },
});
