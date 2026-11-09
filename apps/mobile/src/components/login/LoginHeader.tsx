import FieldPulseLogo from '../FieldPulseLogo';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { theme, fresh } from '../../theme';

// MS-058 / MS-162: brand row, overline, page title "Chào ngày mới." and one supporting line.
// Direction "B · Bạc hà tươi" (Claude Design canvas artboard B-DangNhap): dark type on the mint ground, a teal brand mark.
export default function LoginHeader() {
  return <View style={s.hero}>
    <View style={s.brandRow}><View style={s.mark}><FieldPulseLogo size={26} color={fresh.onTeal} /></View><Text style={s.wordmark}>FieldPulse</Text></View>
    <Text style={s.overline}>Không gian làm việc của bạn</Text>
    <Text accessibilityRole="header" style={s.title}>Chào ngày mới.</Text>
    <Text style={s.subtitle}>Một không gian cho mỗi ngày làm việc.</Text>
  </View>;
}
const s = StyleSheet.create({
  hero: { gap: theme.spacing.sm, marginBottom: theme.spacing.xl, paddingTop: 120 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.md },
  mark: { width: 52, height: 52, borderRadius: 18, backgroundColor: fresh.teal, alignItems: 'center', justifyContent: 'center', ...theme.shadows.elevated },
  wordmark: { ...theme.typography.routeTitle, fontSize: 18, color: fresh.teal },
  overline: { ...theme.typography.caption, color: fresh.inkMuted },
  title: { ...theme.typography.pageTitle, fontSize: 36, lineHeight: 44, color: fresh.ink },
  subtitle: { ...theme.typography.body, color: fresh.inkMuted },
});
