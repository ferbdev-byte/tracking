import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import LogoMotion from '../brand/LogoMotion';
import { theme, fresh } from '../../theme';

// MS-058 / MS-162: brand row, overline, page title "Chào ngày mới." and one supporting line.
// Direction "C · Giấy & Mực": dark type on the paper ground, the mark on an ink tile. The mark (owner 11/11/2026,
// "B · Rồng ngậm ngọc") sweeps in, a light runs over it and the pearl appears, then one soft ring every 2.4 s; it stays
// in the brand row, never over the title.
export default function LoginHeader() {
  return <View style={s.hero}>
    <View style={s.brandRow}><View style={s.mark}><LogoMotion size={40} play="enter" /></View><Text style={s.wordmark}>BLS HUB</Text></View>
    <Text style={s.overline}>Không gian làm việc của bạn</Text>
    <Text accessibilityRole="header" style={s.title}>Chào ngày mới.</Text>
    <Text style={s.subtitle}>Một không gian cho mỗi ngày làm việc.</Text>
  </View>;
}
const s = StyleSheet.create({
  hero: { gap: theme.spacing.sm, marginBottom: theme.spacing.xl, paddingTop: 120 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.md },
  mark: { width: 52, height: 52, borderRadius: 14, backgroundColor: fresh.dock, alignItems: 'center', justifyContent: 'center', ...theme.shadows.elevated },
  wordmark: { ...theme.typography.routeTitle, fontSize: 18, color: fresh.ink },
  overline: { ...theme.typography.caption, color: fresh.inkMuted },
  title: { ...theme.typography.pageTitle, fontSize: 36, lineHeight: 44, color: fresh.ink },
  subtitle: { ...theme.typography.body, color: fresh.inkMuted },
});
