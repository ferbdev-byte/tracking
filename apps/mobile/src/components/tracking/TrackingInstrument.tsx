import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RefreshCw } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { Card, Chip, ChipTone, LivePulse } from '../ui';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

/** Chỉ hiển thị: không bật/tắt ghi vị trí. `collecting` = canCollectLocation() hiện tại. */
export default function TrackingInstrument({ elapsed, status, location, collecting, online, onSync, syncNote }: {
  elapsed: string; status: string; location: { latitude: number; longitude: number; accuracy: number } | null;
  collecting: boolean; online: boolean; motion?: boolean; onSync: () => void; syncNote?: { text: string; tone: ChipTone } | null;
}) {
  const paused = status === 'ON_BREAK' || !collecting;
  const signal = paused ? 'Tạm dừng ghi vị trí' : location ? 'Có tín hiệu vị trí' : 'Đang chờ tín hiệu';
  return <Card><View style={s.stack}>
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.note}>Ca làm của bạn</Text><Text style={s.h2} accessibilityRole="header">{status === 'ON_BREAK' ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Ca tăng ca của bạn' : 'Công việc đang vào nhịp'}</Text></View>
      <AnimatedButton onPress={onSync} style={s.sync} accessibilityRole="button" accessibilityLabel="Đồng bộ dữ liệu"><RefreshCw size={20} color={c.ink} /></AnimatedButton>
    </View>
    {syncNote && <Text style={[s.alert, { color: syncNote.tone === 'warn' ? c.warningText : c.navy, backgroundColor: syncNote.tone === 'warn' ? c.warningTint : c.navyTint }]} accessibilityRole="alert">{syncNote.text}</Text>}
    {/* The one live sign here: GPS is really sending (collecting with a fix). Paused or waiting is a still dot. */}
    <View style={s.row} accessibilityRole="text"><LivePulse live={!paused && !!location} color={paused ? c.borderControl : location ? c.successText : c.warningText} /><Text style={s.signal}>{signal}</Text></View>
    <View><Text style={s.k}>Thời gian làm việc</Text><Text style={s.elapsed}>{elapsed}</Text></View>
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.k}>Vị trí gần nhất</Text><Text style={s.amount}>{location ? `${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}°` : 'Chưa ghi nhận'}</Text></View>
      <View style={{ flex: 1 }}><Text style={s.k}>Độ chính xác</Text><Text style={s.amount}>{location && Number.isFinite(location.accuracy) ? `± ${Math.round(location.accuracy)} m` : '—'}</Text></View>
    </View>
    <View style={s.row}><Text style={[s.k, { flex: 1 }]}>{online ? 'Kết nối mạng' : 'Đang ngoại tuyến'}</Text><Chip label={online ? 'Trực tuyến' : 'Ngoại tuyến'} tone={online ? 'ok' : 'warn'} /></View>
    <Text style={s.note}>Đồng hồ chạy mỗi giây; chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời. Khối này chỉ hiển thị, không bật/tắt ghi vị trí.</Text>
  </View></Card>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  stack: { gap: sp.s3 }, row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  note: { ...t.caption, color: c.inkMuted }, h2: { ...t.sectionTitle, color: c.ink }, k: { ...t.overline, color: c.inkMuted },
  signal: { ...t.captionBold, color: c.ink },
  sync: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line },
  alert: { ...t.body, padding: sp.s3, borderRadius: theme.radius.control },
  elapsed: { ...t.figureLg, fontSize: 32, lineHeight: 40, color: c.ink },
  amount: { ...t.amount, color: c.ink },
});
