import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { theme, UI_KIEU, stateBlocks } from '../../theme';
import { UI_HUONG } from '../../theme/uiHuong';
import ScreenPurpose from './ScreenPurpose';
import type { GuideKey } from '../../utils/screenGuides';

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
  /** B116: the screen's "Màn này để …" line and its "Xem cách làm" steps (utils/screenGuides.ts). */
  guide?: GuideKey;
}

export default function ScreenHeader({ title, subtitle, overline, onBack, backLabel = 'Quay lại', right, style, inset = true, guide }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const row = (
    <View style={[styles.row, { paddingTop: (inset ? insets.top : 0) + (onBack ? theme.spacing.sm : theme.spacing.md) }, !BLOCK && style]}>
      {onBack ? (
        <AnimatedButton onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel={backLabel}>
          <ArrowLeft size={BLOOM ? 24 : 22} color={c.ink} strokeWidth={BLOOM ? 2.6 : 2} />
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
  return (
    <>
    {BLOCK ? <View style={[styles.block, style]}>{row}</View> : row}
    {guide ? <ScreenPurpose guide={guide} /> : null}
    </>
  );
}

const c = theme.colors;
// B240b kiểu A: the title row sits on a tonal colour block (the lilac of the block family, ink words 5.9:1 and more), full
// width with 32 px bottom corners, up into the status-bar area; the purpose line stays below it on the ground.
const BLOCK = UI_KIEU === 'a';
const BLOOM = UI_KIEU === 'd' && UI_HUONG === 'h';
const styles = StyleSheet.create({
  block: { backgroundColor: stateBlocks.pause.bg, borderBottomLeftRadius: theme.radius.xl, borderBottomRightRadius: theme.radius.xl, paddingBottom: theme.spacing.xs, marginBottom: theme.spacing.s3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.s3, marginBottom: theme.spacing.xs },
  // B240b (theme/uiKieu.ts): a round back button in kiểu A and B; kiểu A sets tab titles at the large 38 px size
  // B240c kiểu C: a 48 px sign plate in pale forest
  // hướng H (chosen 02/01 01:45): a 56 px round key of the action tint, flat (no shadow), as look/bloom's plain keys
  back: BLOOM ? { width: 56, height: 56, borderRadius: 28, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' }
    : UI_KIEU === 'c' ? { width: 48, height: 48, borderRadius: theme.radius.control, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' }
    : { width: 46, height: 46, borderRadius: UI_KIEU === 'hien-tai' ? theme.radius.control : 23, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...theme.shadows.card },
  text: { flex: 1, minWidth: 0, gap: 2, justifyContent: 'center', minHeight: 44 },
  overline: { ...theme.typography.caption, color: c.inkMuted },
  title: { ...(UI_KIEU === 'a' ? theme.typography.pageTitleXl : theme.typography.pageTitle), color: c.ink },
  routeTitle: { ...theme.typography.routeTitle, color: c.ink },
  subtitle: { ...theme.typography.dense, color: c.inkMuted },
  right: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
});
