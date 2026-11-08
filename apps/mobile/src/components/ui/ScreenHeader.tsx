import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { theme } from '../../theme';

// App v2 header: no band and no hairline; the title sits on the page ground. On a tab it is a large bold title (28);
// on a pushed screen a round white back button (44 px) leads an 18 px title. It also pads the status-bar area (screens drop
// the SafeAreaView 'top' edge; the status bar shows dark content). Optional muted subtitle and a right-hand slot.
export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  overline?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Pad for the status bar (default). Off when the screen already paints that area itself. */
  inset?: boolean;
}

export default function ScreenHeader({ title, subtitle, overline, onBack, backLabel = 'Quay lại', right, style, inset = true }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.row, { paddingTop: (inset ? insets.top : 0) + (onBack ? theme.spacing.sm : theme.spacing.md) }, style]}>
      {onBack ? (
        <AnimatedButton onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={backLabel}>
          <ArrowLeft size={22} color={c.ink} strokeWidth={2} />
        </AnimatedButton>
      ) : null}
      <View style={styles.text}>
        {overline ? <Text style={styles.overline}>{overline}</Text> : null}
        <Text style={onBack ? styles.routeTitle : styles.title} accessibilityRole="header" numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.s3, marginBottom: theme.spacing.xs },
  back: { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center', minHeight: 44 },
  overline: { ...theme.typography.caption, color: c.inkMuted },
  title: { ...theme.typography.pageTitle, color: c.ink },
  routeTitle: { ...theme.typography.routeTitle, color: c.ink },
  subtitle: { ...theme.typography.dense, color: c.inkMuted },
  right: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
});
