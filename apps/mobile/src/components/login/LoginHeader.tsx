import FieldPulseLogo from '../FieldPulseLogo';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { theme } from '../../theme';

// MS-058 / MS-162: brand row, overline, page title "Chào ngày mới." and one supporting line.
// App v2: set in white on the navy band at the top of Đăng nhập (LoginScreen draws the band).
export default function LoginHeader() {
  return <View style={s.hero}>
    <View style={s.brandRow}><View style={s.mark}><FieldPulseLogo size={26} /></View><Text style={s.wordmark}>FieldPulse</Text></View>
    <Text style={s.overline}>Không gian làm việc của bạn</Text>
    <Text accessibilityRole="header" style={s.title}>Chào ngày mới.</Text>
    <Text style={s.subtitle}>Một không gian cho mỗi ngày làm việc.</Text>
  </View>;
}
const h = theme.hero;
const s = StyleSheet.create({
  hero: { gap: theme.spacing.sm, marginBottom: theme.spacing.xl, paddingTop: theme.spacing.sm },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, marginBottom: theme.spacing.md },
  mark: { width: 44, height: 44, borderRadius: 14, backgroundColor: h.ink, alignItems: 'center', justifyContent: 'center' },
  wordmark: { ...theme.typography.routeTitle, fontSize: 20, color: h.ink },
  overline: { ...theme.typography.caption, color: h.inkMuted },
  title: { ...theme.typography.pageTitle, fontSize: 34, lineHeight: 42, color: h.ink },
  subtitle: { ...theme.typography.body, color: h.inkMuted },
});
