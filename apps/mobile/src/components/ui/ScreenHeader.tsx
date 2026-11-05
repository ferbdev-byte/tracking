import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { theme } from '../../theme';

// Calm header, the web's page header on a phone: a white band that also paints the status-bar area (screens drop the
// SafeAreaView 'top' edge; the status bar shows dark content), one hairline underneath, ink title (24 on a tab, 18 on
// a pushed screen with a back arrow), muted subtitle, ink back arrow with a 44 px target, optional right-hand slot.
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
    <View style={[styles.row, { paddingTop: (inset ? insets.top : 0) + theme.spacing.sm }, style]}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={backLabel}>
          <ArrowLeft size={22} color={c.ink} strokeWidth={2} />
        </TouchableOpacity>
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
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.s3, marginBottom: theme.spacing.sm, backgroundColor: c.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
  back: { width: 44, height: 44, marginLeft: -theme.spacing.s3, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control },
  text: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center', minHeight: 44 },
  overline: { ...theme.typography.caption, color: c.inkMuted },
  title: { ...theme.typography.pageTitle, color: c.ink },
  routeTitle: { ...theme.typography.sectionTitle, color: c.ink },
  subtitle: { ...theme.typography.dense, color: c.inkMuted },
  right: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
});
