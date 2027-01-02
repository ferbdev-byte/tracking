import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ShieldCheck, Clock, MapPin, Coffee, Flag, Moon } from 'lucide-react-native';
import LiveClock from '../home/LiveClock';
import SlideToStart from '../home/SlideToStart';
import MorphStart from '../home/MorphStart';
import HoldPlate from '../home/HoldPlate';
import { Button, Card, Chip } from '../ui';
import PearlRing from '../ui/PearlRing';
import { BloomKey, Cookie, Spin, T, s as bs } from '../look/bloom';
import { BLOOM_HOLD } from '../look/bloomShift';
import { SHIFT_HOURS } from '../../services/ShiftPrivacy';
import { theme, fresh, stateBlocks, UI_KIEU } from '../../theme';
import { bloomLook as B } from '../../theme/bloom';
import { UI_HUONG } from '../../theme/uiHuong';
import { ringModel } from '../../utils/homeToday';

// Kiểu D · Vòng Ngọc (B270): the start card is the state's block — lime while the hold is open ("your move"), mist while it
// is not — with the day ring beside the clock.
const KIEU_D = UI_KIEU === 'd';
// Hướng H (chosen 02/01/2027 01:45): a violet block with the clock set giant and Hôm nay's lime hold inside it; closed, the
// block goes quiet and the rule stands on coral. The same words, the same one action.
const BLOOM = KIEU_D && UI_HUONG === 'h';

// The start card is the web's white card (owner 09/11/2026: the web's look, an attendance app's language): the shift and
// its hours, then the one action as a full-width navy button; the hours and privacy rules below read as a short list.
export default function ShiftStartPanel({ loading, loadingStep, allowTrackingWithoutShift, canStart = true, isIT = false, ended = false, bottomInset, onStart, onHistory }: {
  loading: boolean; loadingStep: string; allowTrackingWithoutShift: boolean;
  /** Khung vào ca 07:30–08:15 đang mở (IT luôn mở). */
  canStart?: boolean; isIT?: boolean; ended?: boolean;
  motion?: boolean; bottomInset: number; onStart: () => void | Promise<void>; onHistory?: () => void;
}) {
  const H = SHIFT_HOURS;
  const rows: [string, string, typeof Clock][] = [
    ['Vào ca', `${H.admission} · ${isIT ? 'IT không giới hạn' : `sau ${H.late} tính đi muộn (chấm công linh hoạt không tính)`}`, Clock],
    ['GPS ghi', `${H.morning}, ${H.afternoon}`, MapPin],
    ['Nghỉ trưa', `${H.lunch} · GPS và chấm công tạm nghỉ; buổi chiều cần bấm "Tiếp tục làm việc"`, Coffee],
    ['Kết thúc', `${H.end} · ca tự kết thúc, GPS dừng`, Flag],
    ['Tăng ca', `đăng ký ${H.overtime}, GPS ghi tới ${H.overtimeEnd}`, Moon],
  ];
  const note = isIT ? 'Vai trò IT không bị giới hạn khung vào ca; GPS vẫn chỉ ghi trong khung giờ.' : 'Cần quyền vị trí "Luôn cho phép" để vào ca trong giờ GPS; app hỏi quyền khi bấm. Ngoại tuyến: yêu cầu vào ca được lưu trên máy và gửi khi có mạng.';
  const closed = `Chỉ được bắt đầu ca từ ${H.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.`;
  const privacy = allowTrackingWithoutShift ? `Tài khoản của bạn được bật theo dõi không cần ca: hệ thống tự động theo dõi vị trí trong ${H.morning} và ${H.afternoon} kể cả khi chưa vào ca; ngoài các khung này GPS luôn tắt.` : 'Hệ thống định vị hiện đang tắt. Vị trí của bạn chỉ được ghi nhận trong ca làm việc.';
  if (BLOOM) {
    const h = B.hue[canStart && !loading ? 'violet' : 'plain'];
    return <View style={[s.page, { paddingBottom: bottomInset + 24 }]}>
      {ended && <View style={[bs.block, { backgroundColor: B.hue.plain.bg }]}>
        <Text style={[T.small, { color: B.hue.plain.mute }]}>Đã kết thúc</Text>
        <Text style={[T.title, { color: B.hue.plain.on }]} accessibilityRole="header">Ca gần nhất đã kết thúc</Text>
        {onHistory && <BloomKey tone="ink" label="Xem lịch sử check-in & ca" onPress={onHistory} />}
      </View>}
      <View style={[bs.hero, x.start, { backgroundColor: h.bg }]}>
        <Spin style={bs.heroShape}><Cookie size={230} color={h.shape} /></Spin>
        <Text style={[T.small, { color: h.mute }]}>Bây giờ · ca {H.morning.split('–')[0]} – {H.end}</Text>
        <LiveClock style={[T.giant, { color: h.on }]} secondsStyle={[T.title, { color: h.mute }]} />
        <Text style={[T.title, { color: h.on }]} accessibilityRole="header">Bắt đầu ca khi bạn sẵn sàng.</Text>
        <HoldPlate skin={BLOOM_HOLD} label={loading ? loadingStep || 'Đang xử lý…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={onStart} disabled={loading || !canStart} accessibilityLabel="Bắt đầu ca làm" />
        {canStart ? <Text style={[T.small, { color: h.mute }]}>{note}</Text> : <Text style={[T.strong, x.warn]} accessibilityRole="alert">{closed}</Text>}
      </View>
      <View style={[bs.block, { backgroundColor: B.hue.plain.bg }]} testID="shift-privacy-card">
        <Text style={[T.title, { color: B.ink }]} accessibilityRole="header">Ca làm & quyền riêng tư</Text>
        {rows.map(([k, v, Icon]) => <View key={k} style={s.kv}>
          <View style={[x.icon, { backgroundColor: B.tint }]}><Icon size={22} color={B.ink} strokeWidth={2.4} /></View>
          <View style={x.grow}><Text style={[T.small, { color: B.mute }]}>{k}</Text><Text style={[T.body, { color: B.ink }]}>{v}</Text></View>
        </View>)}
        <View style={s.kv}>
          <View style={[x.icon, { backgroundColor: B.tint }]}><ShieldCheck size={22} color={B.ink} strokeWidth={2.4} /></View>
          <View style={x.grow}><Text style={[T.strong, { color: B.ink }]}>Bảo vệ quyền riêng tư</Text><Text style={[T.body, { color: B.mute }]}>{privacy}</Text></View>
        </View>
      </View>
    </View>;
  }
  const tone = KIEU_D ? stateBlocks[canStart && !loading ? 'before' : 'ended'] : null;
  const ink = tone && { color: tone.on }, muted = tone && { color: tone.onMuted };
  const day = tone ? ringModel(ended ? 'ENDED' : 'NO_SHIFT', Date.now(), false) : null;
  return <View style={[s.page, { paddingBottom: bottomInset + 24 }]}>
    {ended && <Card><View style={s.stack}>
      <View style={s.row}><Text style={[s.h2, { flex: 1 }]} accessibilityRole="header">Ca gần nhất đã kết thúc</Text><Chip label="Đã kết thúc" tone="mute" /></View>
      {onHistory && <Button title="Xem lịch sử check-in & ca" variant={KIEU_D ? 'secondary' : 'ghost'} size={KIEU_D ? 'md' : 'sm'} style={KIEU_D ? undefined : s.left} onPress={onHistory} />}
    </View></Card>}
    <View style={[s.start, tone && { backgroundColor: tone.bg }]}>
      <View style={day ? s.beside : undefined}>
        <View style={[s.startHead, day && s.grow]}>
          <Text style={[s.startNote, muted]}>Bây giờ · ca {H.morning.split('–')[0]} – {H.end}</Text>
          <LiveClock style={[s.clock, ink]} secondsStyle={[s.clockSeconds, muted]} />
          <Text style={[s.title, ink]} accessibilityRole="header">Bắt đầu ca khi bạn sẵn sàng.</Text>
        </View>
        {day && tone ? <PearlRing size={72} stroke={10} from={day.from} to={day.to} rest={[day.lunchFrom, day.lunchTo]} track={tone.track} fill={tone.accent} pearl={tone.accent} ground={tone.bg} /> : null}
      </View>
      {/* B240b kiểu A: the same hold-to-start cookie as Hôm nay; B240c kiểu C: the same gold hold plate as Hôm nay; D: the pearl hold */}
      {UI_KIEU === 'a' ? <MorphStart label={loading ? loadingStep || 'Đang xử lý…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={onStart} disabled={loading || !canStart} accessibilityLabel="Bắt đầu ca làm" />
        : UI_KIEU === 'c' || KIEU_D ? <HoldPlate label={loading ? loadingStep || 'Đang xử lý…' : 'Giữ để vào ca'} sub="Giữ nút khoảng 1 giây" onComplete={onStart} disabled={loading || !canStart} accessibilityLabel="Bắt đầu ca làm" />
        : <SlideToStart label={loading ? loadingStep || 'Đang xử lý…' : 'Trượt để vào ca'} onComplete={onStart} disabled={loading || !canStart} accessibilityLabel="Bắt đầu ca làm" />}
      {canStart ? <Text style={[s.startNote, muted]}>{note}</Text>
        : <Text style={s.warn} accessibilityRole="alert">{closed}</Text>}
    </View>
    <Card><View style={s.stack} testID="shift-privacy-card">
      <Text style={s.h2} accessibilityRole="header">Ca làm & quyền riêng tư</Text>
      {rows.map(([k, v, Icon]) => <View key={k} style={s.kv}>
        <View style={s.kvIcon}><Icon size={18} color={c.navy} strokeWidth={2} /></View>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={s.k}>{k}</Text><Text style={s.v}>{v}</Text></View>
      </View>)}
      <View style={[s.row, s.divider]}><View style={[s.kvIcon, { backgroundColor: theme.tints.green.bg }]}><ShieldCheck size={18} color={theme.tints.green.fg} /></View><View style={{ flex: 1 }}><Text style={s.bodyStrong}>Bảo vệ quyền riêng tư</Text>
        <Text style={s.sub}>{privacy}</Text></View></View>
    </View></Card>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  page: { paddingHorizontal: sp.s4, gap: sp.s4 }, stack: { gap: sp.s3 }, row: { flexDirection: 'row', alignItems: 'center', gap: sp.s2 },
  left: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  // the start card (direction C · Giấy & Mực): the same ink ticket as on Hôm nay — the time now ticking, "Trượt để vào ca"
  // kiểu C: a forest board lying on the ground, no shadow
  start: { backgroundColor: fresh.dock, borderRadius: UI_KIEU === 'hien-tai' ? 20 : KIEU_D ? theme.radius.xl : theme.radius.card, padding: 20, gap: 14, ...(UI_KIEU === 'c' || KIEU_D ? theme.shadows.card : theme.shadows.elevated) },
  startHead: { alignItems: 'flex-start', gap: 2 },
  // D: the clock on the left, the day ring on the right
  beside: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  startNote: { ...t.caption, color: fresh.onDockMuted },
  clock: { ...t.display, color: fresh.onDock },
  clockSeconds: { fontSize: 22, lineHeight: 56, color: fresh.onDockMuted },
  title: { ...t.bodyStrong, color: fresh.glow },
  h2: { ...t.sectionTitle, color: c.ink }, sub: { ...t.dense, color: c.inkMuted }, bodyStrong: { ...t.bodyStrong, color: c.ink },
  warn: { ...t.dense, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: KIEU_D ? 16 : 12 },
  kv: { flexDirection: 'row', alignItems: 'flex-start', gap: sp.s3 },
  kvIcon: { width: 38, height: 38, borderRadius: KIEU_D ? 19 : 13, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  k: { ...t.captionBold, color: c.inkMuted }, v: { ...t.dense, color: c.ink },
  divider: { borderTopWidth: 1, borderColor: c.line, paddingTop: sp.s3, alignItems: 'flex-start', gap: sp.s3 },
});
// hướng H
const x = StyleSheet.create({
  start: { gap: 12 },
  // Liquid Glass ít màu: a warning colours its words only
  warn: { color: B.bad, backgroundColor: B.hue.plain.bg, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden' },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: 0, gap: 2 },
});
