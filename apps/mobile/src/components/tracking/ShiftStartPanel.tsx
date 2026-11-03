import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { Button, Card, Chip } from '../ui';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme } from '../../theme';

export default function ShiftStartPanel({ loading, loadingStep, allowTrackingWithoutShift, canStart = true, isIT = false, ended = false, bottomInset, onStart, onHistory }: {
  loading: boolean; loadingStep: string; allowTrackingWithoutShift: boolean;
  /** Khung vào ca 07:30–08:15 đang mở (IT luôn mở). */
  canStart?: boolean; isIT?: boolean; ended?: boolean;
  motion?: boolean; bottomInset: number; onStart: () => void | Promise<void>; onHistory?: () => void;
}) {
  const H = SHIFT_HOURS;
  const rows: [string, string][] = [
    ['Vào ca', `${H.admission} · ${isIT ? 'IT không giới hạn' : 'sau 08:15 tính đi muộn (chấm công linh hoạt không tính)'}`],
    ['GPS ghi', `${H.morning}, ${H.afternoon}`],
    ['Nghỉ trưa', `${H.lunch} · GPS và chấm công tạm nghỉ; buổi chiều cần bấm "Tiếp tục làm việc"`],
    ['Kết thúc', `${H.end} · ca tự kết thúc, GPS dừng`],
    ['Tăng ca', `đăng ký ${H.overtime}, GPS ghi tới ${H.overtimeEnd}`],
  ];
  return <View style={[s.page, { paddingBottom: bottomInset + 24 }]}>
    {ended && <Card><View style={s.stack}>
      <View style={s.row}><Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Ca gần nhất đã kết thúc</Text><Chip label="Đã kết thúc" tone="mute" /></View>
      {onHistory && <Button title="Xem lịch sử check-in & ca" variant="ghost" size="sm" style={s.left} onPress={onHistory} />}
    </View></Card>}
    <Card><View style={s.stack}>
      <View><Text style={s.note}>Ca làm của bạn</Text><Text style={s.title} accessibilityRole="header">Bắt đầu ca khi bạn sẵn sàng.</Text></View>
      <Button title={loading ? loadingStep || 'Đang xử lý…' : 'Bắt đầu ca làm'} onPress={onStart} disabled={loading || !canStart} accessibilityLabel="Bắt đầu ca làm" size="lg" />
      {canStart ? <Text style={s.note}>{isIT ? 'Vai trò IT không bị giới hạn khung vào ca; GPS vẫn chỉ ghi trong khung giờ.' : 'Cần quyền vị trí "Luôn cho phép" để vào ca trong giờ GPS; app hỏi quyền khi bấm. Ngoại tuyến: yêu cầu vào ca được lưu trên máy và gửi khi có mạng.'}</Text>
        : <Text style={s.warn} accessibilityRole="alert">Chỉ được bắt đầu ca từ {H.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.</Text>}
    </View></Card>
    <Card><View style={s.stack} testID="shift-privacy-card">
      <Text style={s.h2} accessibilityRole="header">Ca làm & quyền riêng tư</Text>
      {rows.map(([k, v]) => <View key={k} style={s.kv}><Text style={s.k}>{k}</Text><Text style={s.v}>{v}</Text></View>)}
      <View style={[s.row, s.divider]}><ShieldCheck size={20} color={c.successText} /><View style={{ flex: 1 }}><Text style={s.bodyStrong}>Bảo vệ quyền riêng tư</Text>
        <Text style={s.sub}>{allowTrackingWithoutShift ? `Tài khoản của bạn được bật theo dõi không cần ca: hệ thống tự động theo dõi vị trí trong ${H.morning} và ${H.afternoon} kể cả khi chưa vào ca; ngoài các khung này GPS luôn tắt.` : 'Hệ thống định vị hiện đang tắt. Vị trí của bạn chỉ được ghi nhận trong ca làm việc.'}</Text></View></View>
    </View></Card>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  page: { paddingHorizontal: sp.s4, gap: sp.s4 }, stack: { gap: sp.s3 }, row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  left: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  title: { ...t.pageTitle, color: c.ink }, h2: { ...t.sectionTitle, color: c.ink }, note: { ...t.caption, color: c.inkSubtle }, sub: { ...t.body, color: c.inkMuted }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  warn: { ...t.body, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  kv: { flexDirection: 'row', gap: sp.s3 }, k: { ...t.caption, color: c.inkSubtle, width: 72, paddingTop: 2 }, v: { ...t.body, color: c.ink, flex: 1 },
  divider: { borderTopWidth: 1, borderColor: c.line, paddingTop: sp.s3, alignItems: 'flex-start' },
});
