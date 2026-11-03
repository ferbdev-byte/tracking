import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RefreshCw } from 'lucide-react-native';
import AnimatedButton from '../AnimatedButton';
import { Card, Chip, ChipTone } from '../ui';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

/** Chỉ hiển thị: không bật/tắt ghi vị trí. `collecting` = canCollectLocation() hiện tại. */
export default function TrackingInstrument({ elapsed, status, location, collecting, online, onSync, syncNote }: {
  elapsed: string; status: string; location: { latitude: number; longitude: number; accuracy: number } | null;
  collecting: boolean; online: boolean; motion?: boolean; onSync: () => void; syncNote?: { text: string; tone: ChipTone } | null;
}) {
  const paused = status === 'ON_BREAK' || !collecting;
  const signal = paused ? 'TẠM DỪNG GHI VỊ TRÍ' : location ? 'CÓ TÍN HIỆU VỊ TRÍ' : 'ĐANG CHỜ TÍN HIỆU';
  return <Card><View style={s.stack}>
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.note}>Ca làm của bạn</Text><Text style={s.h2} accessibilityRole="header">{status === 'ON_BREAK' ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Ca tăng ca của bạn' : 'Công việc đang vào nhịp'}</Text></View>
      <AnimatedButton onPress={onSync} style={s.sync} accessibilityRole="button" accessibilityLabel="Đồng bộ dữ liệu"><RefreshCw size={20} color={c.ink} /></AnimatedButton>
    </View>
    {syncNote && <Text style={[s.alert, { color: syncNote.tone === 'warn' ? c.warningText : c.navy, backgroundColor: syncNote.tone === 'warn' ? c.warningTint : c.navyTint }]} accessibilityRole="alert">{syncNote.text}</Text>}
    <View style={s.row} accessibilityRole="text"><View style={[s.dot, { backgroundColor: paused ? c.borderControl : location ? c.successText : c.warningText }]} /><Text style={s.k}>{signal}</Text></View>
    <View><Text style={s.k}>THỜI GIAN LÀM VIỆC</Text><Text style={s.elapsed}>{elapsed}</Text></View>
    <View style={s.row}>
      <View style={{ flex: 1 }}><Text style={s.k}>VỊ TRÍ GẦN NHẤT</Text><Text style={s.amount}>{location ? `${location.latitude.toFixed(5)}°, ${location.longitude.toFixed(5)}°` : 'Chưa ghi nhận'}</Text></View>
      <View style={{ flex: 1 }}><Text style={s.k}>ĐỘ CHÍNH XÁC</Text><Text style={s.amount}>{location && Number.isFinite(location.accuracy) ? `± ${Math.round(location.accuracy)} m` : '—'}</Text></View>
    </View>
    <View style={s.row}><Text style={[s.k, { flex: 1 }]}>{online ? 'KẾT NỐI MẠNG' : 'ĐANG NGOẠI TUYẾN'}</Text><Chip label={online ? 'Trực tuyến' : 'Ngoại tuyến'} tone={online ? 'ok' : 'warn'} /></View>
    <Text style={s.note}>Đồng hồ chạy mỗi giây; chặn ở {SHIFT_HOURS.end} (tăng ca: {SHIFT_HOURS.overtimeEnd}), trừ thời gian tạm rời. Khối này chỉ hiển thị, không bật/tắt ghi vị trí.</Text>
  </View></Card>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  stack: { gap: sp.s3 }, row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  note: { ...t.caption, color: c.inkSubtle }, h2: { ...t.sectionTitle, color: c.ink }, k: { ...t.overline, color: c.inkMuted },
  sync: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.borderControl },
  alert: { ...t.body, padding: sp.s3, borderRadius: theme.radius.control },
  dot: { width: 8, height: 8, borderRadius: 4 },
  elapsed: { ...t.figureLg, fontSize: 32, lineHeight: 40, color: c.ink },
  amount: { ...t.amount, color: c.ink },
});
