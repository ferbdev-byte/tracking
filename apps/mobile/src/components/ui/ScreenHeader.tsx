import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { theme } from '../../theme';

// Direction A screen title block: navy band that also paints the status-bar area (screens drop the
// SafeAreaView 'top' edge), white page-title 24/32, sky subtitle/overline, white back button (44 px),
// rounded bottom, optional right-hand slot (e.g. Làm mới — those buttons keep their own white surface).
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
    <View style={[styles.row, { paddingTop: (inset ? insets.top : 0) + theme.spacing.s3 }, style]}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={backLabel}>
          <ArrowLeft size={22} color={c.onNavy} strokeWidth={2} />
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

const c = theme.colors, b = theme.brand;
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md, marginBottom: theme.spacing.sm, backgroundColor: c.navy, borderBottomLeftRadius: theme.radius.sheet, borderBottomRightRadius: theme.radius.sheet },
  back: { width: 44, height: 44, marginLeft: -theme.spacing.s3, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control },
  text: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center', minHeight: 44 },
  overline: { ...theme.typography.body, color: b.sky },
  title: { ...theme.typography.pageTitle, color: c.onNavy },
  subtitle: { ...theme.typography.body, color: b.sky },
  right: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
});
