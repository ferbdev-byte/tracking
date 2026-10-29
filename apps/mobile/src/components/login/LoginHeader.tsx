import FieldPulseLogo from '../FieldPulseLogo';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Activity } from 'lucide-react-native';
import { theme } from '../../theme';
export default function LoginHeader() {
  return <View style={s.hero}>
    <View style={s.brandRow}><FieldPulseLogo size={34} /><Text style={s.wordmark}>FieldPulse</Text></View>
    <View style={s.titleBlock}><Text style={s.eyebrow}>KHÔNG GIAN LÀM VIỆC CỦA BẠN</Text><Text style={s.title}>Chào ngày mới<Text style={s.orange}>.</Text></Text><Text style={s.subtitle}>Một không gian cho mỗi ngày làm việc.</Text></View>
  </View>;
}
const c = theme.colors;
const s = StyleSheet.create({
  hero: { marginBottom: 28 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 }, brandGlyph: { width: 32, height: 32, backgroundColor: c.primary, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  wordmark: { fontSize: 23, fontWeight: '700', color: c.textPrimary, letterSpacing: -1 }, edition: { marginLeft: 'auto', color: c.textTertiary, fontSize: 9, letterSpacing: 1.2 },
  titleBlock: { paddingTop: 40 }, eyebrow: { color: c.textSecondary, fontSize: 10, letterSpacing: 0.8, marginBottom: 12 }, title: { fontSize: 34, lineHeight: 43, fontWeight: '700', color: c.textPrimary, letterSpacing: -1 }, orange: { color: c.primary }, subtitle: { color: c.textSecondary, fontSize: 14, lineHeight: 22, marginTop: 10 },
});
