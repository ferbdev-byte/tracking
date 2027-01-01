// Đề xuất B240f vòng 2 (C5): xin nghỉ trong 2 chạm. The day is tomorrow until tapped, the reason is one tap (Ốm, Việc nhà)
// or one short optional line (Khác); nothing must be typed. The company has no annual leave (owner 26/12 10:38): Ốm goes
// as SICK, Việc nhà and Khác as OTHER with the reason in words. Same POST /leaves as LeaveScreen; many days and the
// list of sent requests stay on LeaveScreen. "Đã báo quản lý" is said only when the server answers that it recorded the
// day (B247); a server that still keeps the request waiting gets the plain "Đã gửi".
import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import axios from 'axios';
import { Check } from 'lucide-react-native';
import { Button, Sheet } from './ui';
import { vnDateKey } from './DatePickerModal';
import { getAuthToken } from '../services/TokenStorage';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { T } from './look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** "2026-12-27" → "Thứ Bảy 27/12" */
export function dayText(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return `${WEEKDAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

/** The answer line after a send: recorded (server says APPROVED), sent, or why not. */
export function leaveAnswer(day: string, status?: string | null, httpStatus?: number) {
  if (httpStatus === 409) return `Ngày ${dayText(day)} đã có đơn nghỉ rồi.`;
  if (httpStatus) return 'Chưa gửi được. Kiểm tra mạng rồi bấm lại.';
  return status === 'APPROVED' ? `Đã ghi nghỉ ${dayText(day)}, đã báo quản lý.` : `Đã gửi đơn nghỉ ${dayText(day)}.`;
}

const REASONS = [{ key: 'om', label: 'Ốm', type: 'SICK' }, { key: 'nha', label: 'Việc nhà', type: 'OTHER' }, { key: 'khac', label: 'Khác', type: 'OTHER' }] as const;

// D: the field being typed in wears the action colour, 2 px (he-thong.md 7.5); the state ends with the field
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput {...p} style={[p.style, KIEU_D && on && s.inputOn]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
}

export default function QuickLeaveSheet({ visible, onClose, onMore }: { visible: boolean; onClose: () => void; onMore: () => void }) {
  const tomorrow = vnDateKey(Date.now() + 86400000);
  const [day, setDay] = useState<string | null>(null);
  const [pickDay, setPickDay] = useState(false);
  const [other, setOther] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; ok: boolean } | null>(null);
  const sending = useRef(false); // a second tap before the screen redraws does not send twice
  const shown = day ?? tomorrow;

  const close = () => { setDay(null); setPickDay(false); setOther(false); setText(''); setAnswer(null); onClose(); };
  const send = async (type: 'SICK' | 'OTHER', reason: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setAnswer(null);
    try {
      const token = await getAuthToken();
      const res = await axios.post(`${API_URL}/api/v1/leaves`, { type, startDate: shown, endDate: shown, reason },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 60000 });
      hapticFeedback.success();
      setAnswer({ text: leaveAnswer(shown, res.data?.data?.status), ok: true }); // the server answers { data: leave }
    } catch (e: any) {
      hapticFeedback.error();
      setAnswer({ text: leaveAnswer(shown, null, e?.response?.status || 1), ok: false });
    } finally { sending.current = false; setBusy(false); }
  };
  const days = Array.from({ length: 7 }, (_, i) => vnDateKey(Date.now() + i * 86400000));

  return (
    <Sheet visible={visible} onClose={close} title="Xin nghỉ" closeLabel="Đóng xin nghỉ">
      {answer?.ok ? <View style={s.body}>
        <Text style={s.done} accessibilityRole="alert">{answer.text}</Text>
        <Button size="lg" title="Xong" pearl={KIEU_D && Check} onPress={close} />
      </View> : <View style={s.body}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Nghỉ ${dayText(shown)}. Chạm để đổi ngày`} onPress={() => setPickDay(v => !v)} style={s.day}>
          <Text style={s.dayLabel}>Nghỉ ngày</Text>
          <Text style={s.dayValue}>{shown === tomorrow ? 'Ngày mai · ' : ''}{dayText(shown)}</Text>
          <Text style={s.dayHint}>{pickDay ? 'Chọn ngày bên dưới' : 'Chạm để đổi ngày'}</Text>
        </TouchableOpacity>
        {pickDay ? <View style={s.chips}>
          {days.map(k => <TouchableOpacity key={k} accessibilityRole="button" accessibilityState={{ selected: k === shown }} onPress={() => { setDay(k); setPickDay(false); }}
            style={[s.chip, k === shown && s.chipOn]}><Text style={[s.chipText, k === shown && s.chipTextOn]}>{k === days[0] ? 'Hôm nay' : dayText(k)}</Text></TouchableOpacity>)}
        </View> : null}
        <Text style={s.ask}>Lý do</Text>
        <View style={s.reasons}>
          {REASONS.map(r => <Button key={r.key} size="lg" variant={r.key === 'khac' && other ? 'primary' : 'secondary'} title={r.label} style={s.reason} disabled={busy}
            onPress={() => r.key === 'khac' ? setOther(true) : void send(r.type, r.label)} />)}
        </View>
        {other ? <View style={s.other}>
          <Field value={text} onChangeText={setText} placeholder="Ghi ngắn, có thể bỏ trống" style={s.input} maxLength={120}
            returnKeyType="send" onSubmitEditing={() => void send('OTHER', text.trim() || 'Khác')} accessibilityLabel="Lý do khác, có thể bỏ trống" />
          <Button size="lg" title="Gửi" pearl={KIEU_D} loading={busy} onPress={() => void send('OTHER', text.trim() || 'Khác')} />
        </View> : null}
        {busy && !other ? <Text style={s.hint} accessibilityRole="alert">Đang gửi…</Text> : null}
        {answer ? <Text style={s.error} accessibilityRole="alert">{answer.text}</Text> : null}
        <Button variant="ghost" title="Nghỉ nhiều ngày, xem đơn đã gửi" onPress={() => { close(); onMore(); }} />
      </View>}
    </Sheet>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  // D: a mist tile without an outline; the day chips are mist pills and the chosen one takes the action colour
  day: { backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, borderRadius: theme.radius.card, padding: theme.spacing.md, gap: 2 },
  dayLabel: { ...theme.typography.bodyLg, color: c.inkMuted },
  dayValue: { ...theme.typography.sectionTitle, color: c.ink },
  dayHint: { ...theme.typography.bodyLg, color: c.navy },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  chip: { minHeight: 48, paddingHorizontal: KIEU_D ? theme.spacing.md : theme.spacing.s3, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: KIEU_D ? c.surface : c.line, backgroundColor: c.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: KIEU_D ? c.navy : c.navyTint, borderColor: c.navy },
  chipText: { ...theme.typography.bodyStrong, color: c.ink },
  chipTextOn: { color: KIEU_D ? c.onNavy : c.navy },
  ask: { ...(KIEU_D ? theme.typography.captionBold : theme.typography.bodyStrong), color: KIEU_D ? c.inkMuted : c.ink, marginTop: theme.spacing.xs },
  reasons: { flexDirection: 'row', gap: theme.spacing.sm },
  reason: { flex: 1 },
  other: { gap: theme.spacing.sm },
  // D: what is typed is set in the look's reading type, not in the system font
  input: { minHeight: 52, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, ...(KIEU_D ? theme.typography.body : { fontSize: 18 }), color: c.ink, backgroundColor: c.surface },
  inputOn: { borderColor: c.navy, borderWidth: 2 },
  hint: { ...theme.typography.bodyLg, color: c.inkMuted },
  error: { ...theme.typography.bodyLg, color: c.dangerText },
  done: { ...theme.typography.sectionTitle, color: c.successText, paddingVertical: theme.spacing.md },
  // hướng H (B270-2o): the day a sky block round 36 with the day big, the day chips round plates (the chosen one the action
  // key), the field round 22 with a heavy line; no word under 15
  ...(BLOOM ? {
    day: { backgroundColor: B.hue.sky.bg, borderRadius: 36, padding: 20, gap: 4 },
    dayLabel: { ...T.small, color: B.hue.sky.mute },
    dayValue: { ...T.title, color: B.hue.sky.on },
    dayHint: { ...T.small, color: B.hue.sky.mute },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    chip: { minHeight: 56, paddingHorizontal: 20, borderRadius: 28, backgroundColor: B.hue.plain.bg, justifyContent: 'center' },
    chipOn: { backgroundColor: B.key.bg },
    chipText: { ...T.strong, color: B.ink },
    chipTextOn: { color: B.key.on },
    ask: { ...T.small, color: B.mute, marginTop: 6 },
    reasons: { flexDirection: 'row', gap: 10 },
    input: { minHeight: 64, borderWidth: 2, borderColor: B.fieldLine, borderRadius: 22, paddingHorizontal: 18, ...T.body, color: B.ink, backgroundColor: B.field },
    inputOn: { borderColor: B.key.bg, borderWidth: 3 },
    hint: { ...T.body, color: B.mute },
    error: { ...T.body, color: B.bad },
    done: { ...T.title, color: B.good, paddingVertical: 16 },
  } as const : {}),
});
