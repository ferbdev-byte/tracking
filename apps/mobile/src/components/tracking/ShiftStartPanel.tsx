import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Clock, Play, ShieldCheck } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import PulseOrbit from '../ui/PulseOrbit';
import { theme } from '../../theme';

export default function ShiftStartPanel({ loading, loadingStep, allowTrackingWithoutShift, motion, bottomInset, onStart }: {
  loading: boolean; loadingStep: string; allowTrackingWithoutShift: boolean;
  motion: boolean; bottomInset: number; onStart: () => void | Promise<void>;
}) {
  return <View style={[s.page, { paddingBottom: bottomInset + 24 }]}>
    <View style={s.hero}><View style={{ flex: 1 }}><Text style={s.eyebrow}>Ca làm của bạn</Text><Text style={s.title}>Bắt đầu ca khi bạn sẵn sàng.</Text></View><PulseOrbit size={80} muted={!motion} /></View>
    <AnimatedButton onPress={onStart} disabled={loading} style={s.startButton} accessibilityRole="button" accessibilityLabel="Bắt đầu ca làm" accessibilityState={{ busy: loading }}>
      {loading ? <ActivityIndicator size="small" color={c.textInverted} /> : <Play size={20} color={c.textInverted} />}<Text style={s.startText}>{loading ? loadingStep || 'Đang xử lý…' : 'Bắt đầu ca làm'}</Text>
    </AnimatedButton>
    <View style={s.infoCard} testID="shift-privacy-card"><View style={s.infoHeader}><View style={s.iconBox}><ShieldCheck size={22} color={c.success} /></View><Text style={s.infoTitle}>Ca làm & quyền riêng tư</Text></View>
      <View style={s.infoRow}><Clock size={19} color={c.textSecondary} /><Text style={s.infoText}>Giờ hành chính: 08:00 - 17:30</Text></View>
      <View style={s.infoRow}><ShieldCheck size={19} color={c.success} /><Text style={s.infoText}>Bảo vệ quyền riêng tư</Text></View>
      <Text style={s.note}>{allowTrackingWithoutShift ? 'Hệ thống tự động theo dõi vị trí trong khung giờ làm việc (08:00 - 17:30).' : 'Hệ thống định vị hiện đang tắt. Vị trí của bạn chỉ được ghi nhận trong ca làm việc.'}</Text>
    </View>
  </View>;
}
const c = theme.colors;
const s = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 24 }, hero: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 28 }, eyebrow: { fontSize: 13, lineHeight: 20, color: c.primary, marginBottom: 8 }, title: { fontSize: 28, lineHeight: 36, letterSpacing: -0.6, fontWeight: '700', color: c.textPrimary },
  startButton: { minHeight: 56, borderRadius: 17, backgroundColor: c.primary, paddingVertical: 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 24 }, startText: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: c.textInverted, flexShrink: 1 },
  infoCard: { padding: 20, borderRadius: 26, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, infoHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 18, marginBottom: 18, borderBottomWidth: 1, borderColor: c.border }, iconBox: { width: 42, height: 42, borderRadius: 15, backgroundColor: c.successLight, alignItems: 'center', justifyContent: 'center' }, infoTitle: { flex: 1, color: c.textPrimary, fontSize: 17, lineHeight: 25, fontWeight: '700' }, infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 18 }, infoText: { flex: 1, fontSize: 14, lineHeight: 22, color: c.textPrimary }, note: { fontSize: 13, lineHeight: 21, color: c.textSecondary, marginTop: 4 },
});
