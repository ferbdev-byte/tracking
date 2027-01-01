// B259 (the owner, 27/12 16:05): the employee types the amount to ask for (number keys, dots added while typing) and an
// optional note; no limit and no preset amount. A request already waiting takes the form's place with Hủy đề nghị: one waits
// at a time. The id made when the sheet opened makes a second send (lost answer, double tap) the same request; after a cancel
// the next send gets a new id. The sheet says the request was sent, never that money was paid.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import uuid from 'react-native-uuid';
import { Check } from 'lucide-react-native';
import { Button, Sheet } from './ui';
import { askAdvance, cancelAdvanceRequest, formatDong, getMyAdvanceRequests, MyAdvanceRequest, requestStateText } from '../api/salaryAdvance';
import { digitsOf, groupDigits } from '../api/accountingEntry';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { T } from './look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';

// D: the field being typed in wears the action colour, 2 px (he-thong.md 7.5); the state ends with the field
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput {...p} style={[p.style, KIEU_D && on && s.inputOn]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
}

export default function QuickAdvanceSheet({ visible, onClose, onMore }: { visible: boolean; onClose: () => void; onMore: () => void }) {
  const [mine, setMine] = useState<MyAdvanceRequest[] | null | 'error'>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; ok: boolean } | null>(null);
  const idRef = useRef('');
  const sending = useRef(false);
  const load = () => getMyAdvanceRequests().then(setMine, () => setMine('error'));

  useEffect(() => {
    if (!visible) return;
    idRef.current = String(uuid.v4());
    setMine(null); setAmount(''); setNote(''); setAnswer(null);
    void load();
  }, [visible]);

  const send = async () => {
    if (sending.current || !amount) return;
    sending.current = true; setBusy(true); setAnswer(null);
    try {
      const kept = await askAdvance(idRef.current, amount, note);
      hapticFeedback.success();
      // the amount the server kept: a resend after a lost answer gets the first request back
      setAnswer({ text: `Đã gửi đề nghị ứng ${formatDong(kept?.amount ?? amount)}. Kế toán duyệt hoặc từ chối, bạn sẽ nhận thông báo.`, ok: true });
    } catch (e: any) {
      hapticFeedback.error();
      const waits = e?.response?.data?.code === 'REQUEST_WAITING';
      setAnswer({ text: waits ? 'Bạn đang có đề nghị chờ duyệt. Muốn đổi số tiền thì hủy đề nghị đó trước.' : 'Chưa gửi được. Kiểm tra mạng rồi bấm lại.', ok: false });
      // one sent from another phone: it takes the form's place, with its Hủy đề nghị
      if (waits) void load();
    } finally { sending.current = false; setBusy(false); }
  };

  const cancel = async (r: MyAdvanceRequest) => {
    if (sending.current) return;
    sending.current = true; setBusy(true); setAnswer(null);
    try {
      await cancelAdvanceRequest(r.id);
      hapticFeedback.success();
      // the old id answers the cancelled request: the next send is a new one
      idRef.current = String(uuid.v4());
      await load();
    } catch (e: any) {
      hapticFeedback.error();
      // the accountant decided it a moment ago: the server's words, and the list shows what it is now
      setAnswer({ text: e?.response?.data?.error || 'Chưa hủy được. Kiểm tra mạng rồi bấm lại.', ok: false });
      if (e?.response) void load();
    } finally { sending.current = false; setBusy(false); }
  };

  const waiting = Array.isArray(mine) ? mine.find(r => r.status === 'WAITING') : undefined;
  const last = Array.isArray(mine) ? mine.find(r => r.status !== 'WAITING') : undefined;

  return (
    <Sheet visible={visible} onClose={onClose} title="Ứng lương" closeLabel="Đóng ứng lương">
      <View style={s.body}>
        {answer?.ok ? <>
          <Text style={s.done} accessibilityRole="alert">{answer.text}</Text>
          <Button size="lg" title="Xong" pearl={KIEU_D && Check} onPress={onClose} />
        </> : <>
          {mine === null ? <Text style={s.hint}>Đang tải…</Text> : null}
          {mine === 'error' ? <Text style={s.error} accessibilityRole="alert">Chưa xin ứng trên app được. Báo kế toán giúp bạn.</Text> : null}
          {waiting ? <>
            <View style={s.wait}>
              <Text style={s.title}>Đề nghị ứng {formatDong(waiting.amount)}</Text>
              <Text style={s.hint}>{requestStateText(waiting)}. Muốn đổi số tiền thì hủy rồi gửi lại.</Text>
              {waiting.note ? <Text style={s.hint}>Ghi chú: {waiting.note}</Text> : null}
            </View>
            <Button size="lg" variant="secondary" title="Hủy đề nghị" loading={busy} disabled={busy} onPress={() => void cancel(waiting)} />
          </> : null}
          {Array.isArray(mine) && !waiting ? <>
            <Text style={s.label}>Số tiền muốn ứng</Text>
            <View style={s.row}>
              <Field style={[s.input, s.amount]} value={groupDigits(amount)} onChangeText={v => setAmount(digitsOf(v))} keyboardType="number-pad"
                editable={!busy} placeholder="0" placeholderTextColor={c.inkSubtle} accessibilityLabel="Số tiền muốn ứng, đồng" />
              <Text style={s.unit}>đ</Text>
            </View>
            <Field style={s.input} value={note} onChangeText={setNote} maxLength={500} editable={!busy}
              placeholder="Ghi chú (không bắt buộc)" placeholderTextColor={c.inkSubtle} accessibilityLabel="Ghi chú cho kế toán, có thể bỏ trống" />
            <Button size="lg" title="Gửi đề nghị" pearl={KIEU_D} loading={busy} disabled={busy || !amount} onPress={() => void send()} />
            {last ? <Text style={s.hint}>Lần trước: {formatDong(last.amount)}. {requestStateText(last)}</Text> : null}
          </> : null}
          {answer ? <Text style={s.error} accessibilityRole="alert">{answer.text}</Text> : null}
        </>}
        <Button variant="ghost" title="Xem khoản đã ứng" onPress={() => { onClose(); onMore(); }} />
      </View>
    </Sheet>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  // the request that waits: the same gap as the sheet's body; D: the sheet is the white ground, so it stands in a mist tile
  wait: { gap: theme.spacing.s3, ...(KIEU_D ? { padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.surface } : null) },
  title: { ...theme.typography.sectionTitle, color: c.ink },
  label: KIEU_D ? { ...theme.typography.captionBold, color: c.inkMuted } : { ...theme.typography.bodyStrong, color: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  // D: what is typed is set in the look's type (reading text; the amount in the figure role), not in the system font
  input: { minHeight: 52, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, ...(KIEU_D ? theme.typography.body : { fontSize: 18 }), color: c.ink, backgroundColor: c.surface },
  inputOn: { borderColor: c.navy, borderWidth: 2 },
  amount: KIEU_D ? { flex: 1, minWidth: 0, ...theme.typography.figure } : { flex: 1, minWidth: 0, fontSize: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  unit: { ...theme.typography.sectionTitle, color: c.inkMuted },
  hint: { ...theme.typography.bodyLg, color: c.inkMuted },
  error: { ...theme.typography.bodyLg, color: c.dangerText },
  done: { ...theme.typography.sectionTitle, color: c.successText, paddingVertical: theme.spacing.md },
  // hướng H (B270-2o): the waiting request a quiet block round 36, fields round 22 with a heavy line, the amount in the
  // money size; no word under 15
  ...(BLOOM ? {
    wait: { gap: 14, padding: 20, borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass },
    title: { ...T.title, color: B.ink },
    label: { ...T.small, color: B.mute },
    input: { minHeight: 64, borderWidth: 2, borderColor: B.fieldLine, borderRadius: 22, paddingHorizontal: 18, ...T.body, color: B.ink, backgroundColor: B.field },
    inputOn: { borderColor: B.key.bg, borderWidth: 3 },
    amount: { flex: 1, minWidth: 0, ...T.money },
    unit: { ...T.title, color: B.mute },
    hint: { ...T.body, color: B.mute },
    error: { ...T.body, color: B.bad },
    done: { ...T.title, color: B.good, paddingVertical: 16 },
  } as const : {}),
});
