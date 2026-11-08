import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RefreshCw } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { ChipTone, LivePulse } from '../ui';
import { chipColors } from '../ui/Chip';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

/**
 * Chỉ hiển thị: không bật/tắt ghi vị trí. `collecting` = canCollectLocation() hiện tại.
 * The open shift as the web's white card (owner 09/11/2026: the web's look, an attendance app's language): the running
 * clock largest, the GPS signal as a status chip, the last fix and its accuracy, the network.
 */
export default function TrackingInstrument({ elapsed, status, location, collecting, online, onSync, syncNote }: {
  elapsed: string; status: string; location: { latitude: number; longitude: number; accuracy: number } | null;
  collecting: boolean; online: boolean; motion?: boolean; onSync: () => void; syncNote?: { text: string; tone: ChipTone } | null;
}) {
  const paused = status === 'ON_BREAK' || !collecting;
  const signal = paused ? 'Tạm dừng ghi vị trí' : location ? 'Có tín hiệu vị trí' : 'Đang chờ tín hiệu';
  const signalTone = chipColors[paused ? 'mute' : location ? 'ok' : 'warn'];
  return <View style={s.card}>
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.note}>Ca làm của bạn</Text><Text style={s.h2} accessibilityRole="header">{status === 'ON_BREAK' ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Ca tăng ca của bạn' : 'Đang trong ca'}</Text></View>
      <AnimatedButton onPress={onSync} style={s.sync} accessibilityRole="button" accessibilityLabel="Đồng bộ dữ liệu"><RefreshCw size={20} color={c.ink} /></AnimatedButton>
    </View>
    {syncNote && <Text style={[s.alert, syncNote.tone === 'warn' && s.alertWarn]} accessibilityRole="alert">{syncNote.text}</Text>}
    {/* The one live sign here: GPS is really sending (collecting with a fix). Paused or waiting is a still dot. */}
    <View style={[s.signalPill, { backgroundColor: signalTone.bg }]} accessibilityRole="text"><LivePulse live={!paused && !!location} color={signalTone.fg} /><Text style={[s.signal, { color: signalTone.fg }]}>{signal}</Text></View>
    <View><Text style={s.k}>Thời gian làm việc</Text><Text style={s.elapsed} numberOfLines={1} adjustsFontSizeToFit>{elapsed}</Text></View>
    <View style={s.facts}>
      <View style={s.fact}><Text style={s.k}>Vị trí gần nhất</Text><Text style={s.amount}>{location ? `${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}°` : 'Chưa ghi nhận'}</Text></View>
      <View style={s.factLine} />
      <View style={s.fact}><Text style={s.k}>Độ chính xác</Text><Text style={s.amount}>{location && Number.isFinite(location.accuracy) ? `± ${Math.round(location.accuracy)} m` : '—'}</Text></View>
    </View>
    <View style={s.row}><Text style={[s.k, { flex: 1 }]}>{online ? 'Kết nối mạng' : 'Đang ngoại tuyến'}</Text>
      <View style={[s.netPill, !online && s.netOff]}><Text style={[s.netText, !online && { color: c.warningText }]}>{online ? 'Trực tuyến' : 'Ngoại tuyến'}</Text></View></View>
    <Text style={s.note}>Đồng hồ chạy mỗi giây; chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời. Khối này chỉ hiển thị, không bật/tắt ghi vị trí.</Text>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card, padding: sp.s4, gap: sp.s3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  note: { ...t.caption, color: c.inkMuted }, h2: { ...t.sectionTitle, color: c.ink }, k: { ...t.caption, color: c.inkMuted },
  signalPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, paddingRight: 10, minHeight: 28, borderRadius: theme.radius.xs },
  signal: { ...t.captionBold },
  sync: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  alert: { ...t.dense, color: c.ink, padding: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.canvas },
  alertWarn: { color: c.warningText, backgroundColor: c.warningTint },
  elapsed: { ...t.display, color: c.ink },
  facts: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.canvas, borderWidth: 1, borderColor: c.line },
  fact: { flex: 1, minWidth: 0, paddingHorizontal: sp.s3, gap: 2 },
  factLine: { width: 1, backgroundColor: c.line },
  amount: { ...t.amount, color: c.ink },
  netPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: theme.radius.xs, backgroundColor: c.successTint },
  netOff: { backgroundColor: c.warningTint },
  netText: { ...t.captionBold, color: c.successText },
});
