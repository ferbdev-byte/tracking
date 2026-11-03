import FieldPulseLogo from '../FieldPulseLogo';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { theme } from '../../theme';

// MS-058 / MS-162: brand row, overline, page title "Chào ngày mới." and one supporting line.
export default function LoginHeader() {
  return <View style={s.hero}>
    <View style={s.brandRow}><FieldPulseLogo size={28} /><Text style={s.wordmark}>FieldPulse</Text></View>
    <Text style={s.overline}>KHÔNG GIAN LÀM VIỆC CỦA BẠN</Text>
    <Text accessibilityRole="header" style={s.title}>Chào ngày mới.</Text>
    <Text style={s.subtitle}>Một không gian cho mỗi ngày làm việc.</Text>
  </View>;
}
const c = theme.colors;
const s = StyleSheet.create({
  hero: { gap: theme.spacing.sm, marginBottom: theme.spacing.xl },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  wordmark: { ...theme.typography.routeTitle, color: c.ink },
  overline: { ...theme.typography.caption, color: c.inkMuted, letterSpacing: 0.7 },
  title: { fontSize: 28, lineHeight: 36, fontWeight: '600', color: c.ink },
  subtitle: { ...theme.typography.body, color: c.inkMuted },
});
