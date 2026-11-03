import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle, TouchableOpacity } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { theme } from '../../theme';

// Calm mobile screen title block: optional overline ("Chào A,"), page-title 24/32, subtitle in
// ink-muted, optional back button (44 px) and right-hand slot (e.g. Làm mới, bell).
export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  overline?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export default function ScreenHeader({ title, subtitle, overline, onBack, backLabel = 'Quay lại', right, style }: ScreenHeaderProps) {
  return (
    <View style={[styles.row, style]}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={backLabel}>
          <ArrowLeft size={22} color={theme.colors.ink} strokeWidth={2} />
        </TouchableOpacity>
      ) : null}
      <View style={styles.text}>
        {overline ? <Text style={styles.overline}>{overline}</Text> : null}
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.sm },
  back: { width: 44, height: 44, marginLeft: -theme.spacing.s3, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.sm },
  text: { flex: 1, minWidth: 0, gap: 2 },
  overline: { ...theme.typography.body, color: c.inkMuted },
  title: { ...theme.typography.pageTitle, color: c.ink },
  subtitle: { ...theme.typography.body, color: c.inkMuted },
  right: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
});
