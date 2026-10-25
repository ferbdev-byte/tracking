import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RefreshCw, ArrowUpRight } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import PulseOrbit from '../ui/PulseOrbit';
import { theme } from '../../theme';

export default function TrackingInstrument({ elapsed, status, location, policy, online, motion, onSync }: {
  elapsed: string; status: string; location: { latitude: number; longitude: number; accuracy: number } | null;
  policy: string; online: boolean; motion: boolean; onSync: () => void;
}) {
  const paused = status === 'ON_BREAK' || policy !== 'ALLOWED';
  return <View style={s.instrument}>
    <View style={s.top}><Text style={s.eyebrow}>Ca làm của bạn</Text><AnimatedButton onPress={onSync} style={s.sync} accessibilityRole="button" accessibilityLabel="Đồng bộ dữ liệu"><RefreshCw size={18} color={theme.colors.textPrimary} /></AnimatedButton></View>
    <Text style={s.title}>{status === 'ON_BREAK' ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Ca tăng ca của bạn' : 'Công việc đang vào nhịp'}</Text>
    <View style={s.orbit}><PulseOrbit size={160} muted={paused || !motion} /><View style={s.orbitLabel}><View style={[s.dot, { backgroundColor: paused ? theme.colors.warning : location ? theme.colors.success : theme.colors.warning }]} /><Text style={s.orbitLabelText}>{paused ? 'TẠM DỪNG GHI VỊ TRÍ' : location ? 'CÓ TÍN HIỆU VỊ TRÍ' : 'ĐANG CHỜ TÍN HIỆU'}</Text></View></View>
    <View style={s.readout}><Text style={s.readoutLabel}>THỜI GIAN LÀM VIỆC</Text><Text style={s.elapsed}>{elapsed}</Text></View>
    <View style={s.telemetry}>
      <View style={s.column}><Text style={s.metaLabel}>VỊ TRÍ GẦN NHẤT</Text><Text style={s.metaValue}>{location ? `${location.latitude.toFixed(5)}°` : 'Chưa ghi nhận'}</Text>{location && <Text style={s.metaValue}>{location.longitude.toFixed(5)}°</Text>}</View>
      <View style={s.column}><Text style={s.metaLabel}>ĐỘ CHÍNH XÁC</Text><Text style={s.metaValue}>{location && Number.isFinite(location.accuracy) ? `± ${Math.round(location.accuracy)} m` : '—'}</Text><Text style={[s.metaLabel, { marginTop: 8 }]}>{online ? 'KẾT NỐI MẠNG' : 'ĐANG NGOẠI TUYẾN'}</Text></View>
      <ArrowUpRight size={20} color={theme.colors.primary} />
    </View>
  </View>;
}
const c = theme.colors;
const s = StyleSheet.create({
  instrument: { backgroundColor: theme.colors.workSurfaceDeep, borderRadius: 26, borderWidth: 1, borderColor: c.border, padding: 20, marginBottom: 28, overflow: 'hidden' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, eyebrow: { color: c.textSecondary, fontSize: 10, letterSpacing: 1 }, sync: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.workBorder, borderRadius: 24 },
  title: { color: theme.colors.workText, fontSize: 25, lineHeight: 33, fontWeight: '700', letterSpacing: -0.6, marginTop: 12 }, orbit: { height: 196, alignItems: 'center', justifyContent: 'center' }, orbitLabel: { position: 'absolute', bottom: 1, flexDirection: 'row', gap: 7, alignItems: 'center' }, dot: { width: 5, height: 5, borderRadius: 3 }, orbitLabelText: { color: theme.colors.workMuted, fontSize: 10, letterSpacing: 1 },
  readout: { paddingTop: 22, paddingBottom: 24 }, readoutLabel: { color: c.textSecondary, fontSize: 10, letterSpacing: 1.3, marginBottom: 8 }, elapsed: { color: theme.colors.workText, fontSize: 38, lineHeight: 54, fontWeight: '500', letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  telemetry: { borderTopWidth: 1, borderColor: theme.colors.workBorder, paddingTop: 20, flexDirection: 'row', gap: 14, alignItems: 'flex-start' }, column: { flex: 1 }, metaLabel: { color: c.textSecondary, fontSize: 10, letterSpacing: 0.8, marginBottom: 7 }, metaValue: { color: c.textPrimary, fontSize: 13, lineHeight: 20, fontVariant: ['tabular-nums'] },
});
