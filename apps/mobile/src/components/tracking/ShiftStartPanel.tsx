import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ShieldCheck, Clock, MapPin, Coffee, Flag, Moon } from 'lucide-react-native';
import { Button, Card, Chip } from '../ui';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

// App v2: the start card is navy like the band on Hôm nay, its one action a white pill; the hours and privacy rules
// below read as a short list with an icon per rule.
export default function ShiftStartPanel({ loading, loadingStep, allowTrackingWithoutShift, canStart = true, isIT = false, ended = false, bottomInset, onStart, onHistory }: {
  loading: boolean; loadingStep: string; allowTrackingWithoutShift: boolean;
  /** Khung vào ca 07:30–08:15 đang mở (IT luôn mở). */
  canStart?: boolean; isIT?: boolean; ended?: boolean;
  motion?: boolean; bottomInset: number; onStart: () => void | Promise<void>; onHistory?: () => void;
}) {
  const H = SHIFT_HOURS;
  const rows: [string, string, typeof Clock][] = [
    ['Vào ca', `${H.admission} · ${isIT ? 'IT không giới hạn' : 'sau 08:15 tính đi muộn (chấm công linh hoạt không tính)'}`, Clock],
    ['GPS ghi', `${H.morning}, ${H.afternoon}`, MapPin],
    ['Nghỉ trưa', `${H.lunch} · GPS và chấm công tạm nghỉ; buổi chiều cần bấm "Tiếp tục làm việc"`, Coffee],
    ['Kết thúc', `${H.end} · ca tự kết thúc, GPS dừng`, Flag],
    ['Tăng ca', `đăng ký ${H.overtime}, GPS ghi tới ${H.overtimeEnd}`, Moon],
  ];
  return <View style={[s.page, { paddingBottom: bottomInset + 24 }]}>
    {ended && <Card><View style={s.stack}>
      <View style={s.row}><Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Ca gần nhất đã kết thúc</Text><Chip label="Đã kết thúc" tone="mute" /></View>
      {onHistory && <Button title="Xem lịch sử check-in & ca" variant="ghost" size="sm" style={s.left} onPress={onHistory} />}
    </View></Card>}
    <View style={s.hero}>
      <View><Text style={s.heroNote}>Ca làm của bạn</Text><Text style={s.title} accessibilityRole="header">Bắt đầu ca khi bạn sẵn sàng.</Text></View>
      <Button variant="inverse" title={loading ? loadingStep || 'Đang xử lý…' : 'Bắt đầu ca làm'} onPress={onStart} disabled={loading || !canStart} accessibilityLabel="Bắt đầu ca làm" size="lg" />
      {canStart ? <Text style={s.heroNote}>{isIT ? 'Vai trò IT không bị giới hạn khung vào ca; GPS vẫn chỉ ghi trong khung giờ.' : 'Cần quyền vị trí "Luôn cho phép" để vào ca trong giờ GPS; app hỏi quyền khi bấm. Ngoại tuyến: yêu cầu vào ca được lưu trên máy và gửi khi có mạng.'}</Text>
        : <Text style={s.warn} accessibilityRole="alert">Chỉ được bắt đầu ca từ {H.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.</Text>}
    </View>
    <Card><View style={s.stack} testID="shift-privacy-card">
      <Text style={s.h2} accessibilityRole="header">Ca làm & quyền riêng tư</Text>
      {rows.map(([k, v, Icon]) => <View key={k} style={s.kv}>
        <View style={s.kvIcon}><Icon size={18} color={c.navy} strokeWidth={2} /></View>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={s.k}>{k}</Text><Text style={s.v}>{v}</Text></View>
      </View>)}
      <View style={[s.row, s.divider]}><View style={[s.kvIcon, { backgroundColor: theme.tints.green.bg }]}><ShieldCheck size={18} color={theme.tints.green.fg} /></View><View style={{ flex: 1 }}><Text style={s.bodyStrong}>Bảo vệ quyền riêng tư</Text>
        <Text style={s.sub}>{allowTrackingWithoutShift ? `Tài khoản của bạn được bật theo dõi không cần ca: hệ thống tự động theo dõi vị trí trong ${H.morning} và ${H.afternoon} kể cả khi chưa vào ca; ngoài các khung này GPS luôn tắt.` : 'Hệ thống định vị hiện đang tắt. Vị trí của bạn chỉ được ghi nhận trong ca làm việc.'}</Text></View></View>
    </View></Card>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing, h = theme.hero;
const s = StyleSheet.create({
  page: { paddingHorizontal: sp.s4, gap: sp.s4 }, stack: { gap: sp.s3 }, row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  left: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  hero: { backgroundColor: h.ground, borderRadius: 28, padding: 20, gap: sp.s4 },
  heroNote: { ...t.caption, color: h.inkMuted },
  title: { ...t.pageTitle, color: h.ink },
  h2: { ...t.sectionTitle, color: c.ink }, sub: { ...t.dense, color: c.inkMuted }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  warn: { ...t.dense, color: h.pause, backgroundColor: h.chip, padding: sp.s3, borderRadius: 14 },
  kv: { flexDirection: 'row', alignItems: 'flex-start', gap: sp.s3 },
  kvIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  k: { ...t.captionBold, color: c.inkMuted }, v: { ...t.dense, color: c.ink },
  divider: { borderTopWidth: 1, borderColor: c.line, paddingTop: sp.s3, alignItems: 'flex-start', gap: sp.s3 },
});
