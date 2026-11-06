import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RefreshCw } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { ChipTone, LivePulse } from '../ui';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

/**
 * Chỉ hiển thị: không bật/tắt ghi vị trí. `collecting` = canCollectLocation() hiện tại.
 * App v2: the shift as a navy card, like the band on Hôm nay — the running clock largest, GPS signal, last fix, network.
 */
export default function TrackingInstrument({ elapsed, status, location, collecting, online, onSync, syncNote }: {
  elapsed: string; status: string; location: { latitude: number; longitude: number; accuracy: number } | null;
  collecting: boolean; online: boolean; motion?: boolean; onSync: () => void; syncNote?: { text: string; tone: ChipTone } | null;
}) {
  const paused = status === 'ON_BREAK' || !collecting;
  const signal = paused ? 'Tạm dừng ghi vị trí' : location ? 'Có tín hiệu vị trí' : 'Đang chờ tín hiệu';
  return <View style={s.card}>
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.note}>Ca làm của bạn</Text><Text style={s.h2} accessibilityRole="header">{status === 'ON_BREAK' ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Ca tăng ca của bạn' : 'Công việc đang vào nhịp'}</Text></View>
      <AnimatedButton onPress={onSync} style={s.sync} accessibilityRole="button" accessibilityLabel="Đồng bộ dữ liệu"><RefreshCw size={20} color={h.ink} /></AnimatedButton>
    </View>
    {syncNote && <Text style={[s.alert, { color: syncNote.tone === 'warn' ? h.pause : h.ink }]} accessibilityRole="alert">{syncNote.text}</Text>}
    {/* The one live sign here: GPS is really sending (collecting with a fix). Paused or waiting is a still dot. */}
    <View style={s.signalPill} accessibilityRole="text"><LivePulse live={!paused && !!location} color={paused ? h.idle : location ? h.live : h.pause} /><Text style={s.signal}>{signal}</Text></View>
    <View><Text style={s.k}>Thời gian làm việc</Text><Text style={s.elapsed} numberOfLines={1} adjustsFontSizeToFit>{elapsed}</Text></View>
    <View style={s.facts}>
      <View style={s.fact}><Text style={s.k}>Vị trí gần nhất</Text><Text style={s.amount}>{location ? `${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}°` : 'Chưa ghi nhận'}</Text></View>
      <View style={s.factLine} />
      <View style={s.fact}><Text style={s.k}>Độ chính xác</Text><Text style={s.amount}>{location && Number.isFinite(location.accuracy) ? `± ${Math.round(location.accuracy)} m` : '—'}</Text></View>
    </View>
    <View style={s.row}><Text style={[s.k, { flex: 1 }]}>{online ? 'Kết nối mạng' : 'Đang ngoại tuyến'}</Text>
      <View style={[s.netPill, !online && s.netOff]}><Text style={[s.netText, !online && { color: h.pause }]}>{online ? 'Trực tuyến' : 'Ngoại tuyến'}</Text></View></View>
    <Text style={s.note}>Đồng hồ chạy mỗi giây; chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời. Khối này chỉ hiển thị, không bật/tắt ghi vị trí.</Text>
  </View>;
}
const t = theme.typography, sp = theme.spacing, h = theme.hero;
const s = StyleSheet.create({
  card: { backgroundColor: h.ground, borderRadius: 28, padding: 20, gap: sp.s3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  note: { ...t.caption, color: h.inkMuted }, h2: { ...t.sectionTitle, fontSize: 20, lineHeight: 28, color: h.ink }, k: { ...t.caption, color: h.inkMuted },
  signalPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingRight: 12, minHeight: 32, borderRadius: 16, backgroundColor: h.chip },
  signal: { ...t.captionBold, color: h.ink },
  sync: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: h.chip },
  alert: { ...t.dense, padding: sp.s3, borderRadius: 14, backgroundColor: h.chip },
  elapsed: { ...t.display, fontSize: 44, lineHeight: 52, color: h.ink },
  facts: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: sp.s3, borderRadius: 18, backgroundColor: h.chip },
  fact: { flex: 1, minWidth: 0, paddingHorizontal: sp.s3, gap: 2 },
  factLine: { width: 1, backgroundColor: h.line },
  amount: { ...t.amount, color: h.ink },
  netPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: h.chip },
  netOff: { borderWidth: 1, borderColor: h.pause },
  netText: { ...t.captionBold, color: h.live },
});
