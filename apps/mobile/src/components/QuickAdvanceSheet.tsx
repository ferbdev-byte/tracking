// Đề xuất B240f vòng 2 (C6): ứng lương bằng 1 chạm. Only the amounts within the limit the server gives are shown; one tap
// sends the request with an id made when the sheet opened, so a second send (lost answer, double tap) is the same request.
// The sheet says the request was sent, never that money was paid: the accountant confirms and records the transfer.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import uuid from 'react-native-uuid';
import { Button, Sheet } from './ui';
import { advancePicks, askAdvance, formatDong, getMyAdvanceLimit } from '../api/salaryAdvance';
import { theme } from '../theme';
import { hapticFeedback } from '../utils/haptics';

export default function QuickAdvanceSheet({ visible, onClose, onMore }: { visible: boolean; onClose: () => void; onMore: () => void }) {
  const [max, setMax] = useState<number | null | 'error'>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [answer, setAnswer] = useState<{ text: string; ok: boolean } | null>(null);
  const idRef = useRef('');
  const sending = useRef(false);

  useEffect(() => {
    if (!visible) return;
    idRef.current = String(uuid.v4());
    setMax(null); setAnswer(null);
    getMyAdvanceLimit().then(setMax, () => setMax('error'));
  }, [visible]);

  const send = async (amount: number) => {
    if (sending.current) return;
    sending.current = true; setBusy(amount); setAnswer(null);
    try {
      const kept = await askAdvance(idRef.current, amount);
      hapticFeedback.success();
      // the amount the server kept: a resend after a lost answer gets the first request back
      setAnswer({ text: `Đã gửi xin ứng ${formatDong(kept?.amount ?? amount)}. Kế toán sẽ xem và chuyển khoản.`, ok: true });
    } catch (e: any) {
      hapticFeedback.error();
      setAnswer({ text: e?.response?.status === 422 ? 'Số này vượt hạn mức. Chọn số nhỏ hơn.' : 'Chưa gửi được. Kiểm tra mạng rồi bấm lại.', ok: false });
    } finally { sending.current = false; setBusy(null); }
  };
  const picks = typeof max === 'number' ? advancePicks(max) : [];

  return (
    <Sheet visible={visible} onClose={onClose} title="Ứng lương" closeLabel="Đóng ứng lương">
      <View style={s.body}>
        {answer?.ok ? <>
          <Text style={s.done} accessibilityRole="alert">{answer.text}</Text>
          <Button size="lg" title="Xong" onPress={onClose} />
        </> : <>
          {max === null ? <Text style={s.hint}>Đang xem hạn mức…</Text> : null}
          {max === 'error' ? <Text style={s.error} accessibilityRole="alert">Chưa xin ứng trên app được. Báo kế toán giúp bạn.</Text> : null}
          {typeof max === 'number' ? <Text style={s.limit}>Còn được ứng: {formatDong(max)}</Text> : null}
          {typeof max === 'number' && !picks.length ? <Text style={s.hint}>Tháng này chưa ứng thêm được.</Text> : null}
          {picks.map(a => <Button key={a} size="lg" variant="secondary" title={formatDong(a)} loading={busy === a} disabled={busy !== null}
            accessibilityLabel={`Xin ứng ${formatDong(a)}`} onPress={() => void send(a)} />)}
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
  limit: { ...theme.typography.sectionTitle, color: c.ink },
  hint: { ...theme.typography.bodyLg, color: c.inkMuted },
  error: { ...theme.typography.bodyLg, color: c.dangerText },
  done: { ...theme.typography.sectionTitle, color: c.successText, paddingVertical: theme.spacing.md },
});
