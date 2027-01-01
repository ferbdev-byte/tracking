import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput } from 'react-native';
import { Button } from './ui';
import DatePickerModal, { formatDay } from './DatePickerModal';
import { theme, UI_KIEU } from '../theme';
import { MOI, Key, tx, look } from './desk/desk';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { digitsOf, groupDigits, vnToday } from '../api/accountingEntry';
import { recordOpening } from '../api/cash';
import { openingDoneText, openingProblems, OPENING_HELP, OPENING_TITLE } from '../accounting/cashOpening';

const c = theme.colors, t = theme.typography, sp = theme.spacing;

/**
 * "Khai tiền mặt đầu kỳ" on the cash card (SUPER_ADMIN, 09/11/2026): the cash counted at the start of a day. From that day,
 * Tiền mặt theo sổ = the count + the cash recorded from then on. "Đã khai" shows only after the server answers.
 */
export default function CashOpeningForm({ current, onDone, onCancel }: {
  current: { amount: string; date: string } | null; onDone: (text: string) => void; onCancel: () => void;
}) {
  const [amount, setAmount] = useState(current?.amount ?? '');
  const [date, setDate] = useState(current?.date ?? vnToday());
  const [dateOpen, setDateOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problems = openingProblems({ amount, date }, vnToday());

  const save = async () => {
    setTried(true);
    if (problems.length || busy) return;
    setBusy(true); setError(null);
    try {
      await recordOpening(amount, date);
      hapticFeedback.success();
      onDone(openingDoneText(amount, date));
    } catch (e) { setError(sendError(e, 'Chưa khai được tiền mặt đầu kỳ')); } finally { setBusy(false); }
  };

  // Hướng mới (B270-3, components/desk): the count is the largest type of the box; the two keys are stacked, full width
  if (MOI) return (
    <View style={s.stack} accessibilityLabel={OPENING_TITLE}>
      <Text style={tx.strong}>{OPENING_TITLE}</Text>
      <Text style={tx.mute}>{OPENING_HELP}</Text>
      <Text style={tx.label}>Tiền mặt đếm được</Text>
      <View style={s.row}>
        <TextInput style={[tx.inputBig, s.grow]} value={amount === '0' ? '0' : groupDigits(amount)} editable={!busy} keyboardType="number-pad"
          onChangeText={v => setAmount(digitsOf(v) || (v.trim() === '0' ? '0' : ''))} placeholder="0" placeholderTextColor={look.mute}
          accessibilityLabel="Tiền mặt đếm được, đồng" testID="cash-opening-amount" />
        <Text style={tx.amount}>đ</Text>
      </View>
      <Text style={tx.label}>Đếm vào đầu ngày {date === vnToday() ? 'hôm nay, ' : ''}{formatDay(date)}</Text>
      {!busy ? <Key label="Đổi ngày" onPress={() => setDateOpen(true)} /> : null}
      <DatePickerModal visible={dateOpen} onClose={() => setDateOpen(false)} onSelect={d => { setDate(d); setDateOpen(false); }} label="Ngày đếm tiền mặt" />
      {tried && problems.length ? <Text style={tx.bad} accessibilityRole="alert">{problems.join(' ')}</Text> : null}
      {error ? <Text style={tx.bad} accessibilityRole="alert">{error}</Text> : null}
      <Key big tone="main" label={busy ? 'Đang ghi…' : 'Ghi tiền mặt đầu kỳ'} onPress={save} loading={busy} disabled={busy} haptic={false} testID="cash-opening-save" />
      <Key label="Hủy" onPress={onCancel} disabled={busy} />
    </View>
  );

  return (
    <View style={s.box} accessibilityLabel={OPENING_TITLE}>
      <Text style={s.strong}>{OPENING_TITLE}</Text>
      <Text style={s.hint}>{OPENING_HELP}</Text>
      <Text style={s.label}>Tiền mặt đếm được</Text>
      <View style={s.row}>
        <TextInput style={[s.input, s.amount]} value={amount === '0' ? '0' : groupDigits(amount)} editable={!busy} keyboardType="number-pad"
          onChangeText={v => setAmount(digitsOf(v) || (v.trim() === '0' ? '0' : ''))} placeholder="0" placeholderTextColor={c.inkSubtle}
          accessibilityLabel="Tiền mặt đếm được, đồng" testID="cash-opening-amount" />
        <Text style={s.unit}>đ</Text>
      </View>
      <View style={s.between}>
        <Text style={s.label}>Đếm vào đầu ngày {date === vnToday() ? 'hôm nay, ' : ''}{formatDay(date)}</Text>
        {!busy ? <Button title="Đổi ngày" variant="ghost" size="sm" onPress={() => setDateOpen(true)} /> : null}
      </View>
      <DatePickerModal visible={dateOpen} onClose={() => setDateOpen(false)} onSelect={d => { setDate(d); setDateOpen(false); }} label="Ngày đếm tiền mặt" />
      {tried && problems.length ? <Text style={s.error} accessibilityRole="alert">{problems.join(' ')}</Text> : null}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      <View style={s.row}>
        <Button title="Hủy" variant="ghost" style={{ flex: 1 }} onPress={onCancel} disabled={busy} />
        <Button title={busy ? 'Đang ghi…' : 'Ghi tiền mặt đầu kỳ'} style={{ flex: 2 }} onPress={save} loading={busy} disabled={busy} testID="cash-opening-save" />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // Kiểu D (B270-3): a cell on the ground colour inside the hub's Thu chi block, no outline; the field in it stays tonal with its edge
  box: { gap: sp.sm, padding: sp.s3, borderRadius: UI_KIEU === 'd' ? 16 : theme.radius.control, borderWidth: UI_KIEU === 'd' ? 0 : 1, borderColor: c.line, backgroundColor: UI_KIEU === 'd' ? c.canvas : c.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.sm },
  strong: { ...t.bodyStrong, color: c.ink },
  label: { ...t.bodyStrong, color: c.ink, flexShrink: 1 },
  hint: { ...t.caption, color: c.inkMuted },
  error: { ...t.bodyStrong, color: c.dangerText },
  input: { ...t.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface },
  amount: UI_KIEU === 'd' ? { ...t.figure, flex: 1, minWidth: 0, minHeight: 56 } : { flex: 1, minWidth: 0, fontSize: 22, lineHeight: 30, fontWeight: '600', fontVariant: ['tabular-nums'] },
  unit: { ...t.sectionTitle, color: c.inkMuted },
  stack: { gap: 10 },
  grow: { flex: 1, minWidth: 0 },
});
