import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, ScreenHeader, StateView } from '../components/ui';
import DatePickerModal, { formatDay } from '../components/DatePickerModal';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { FINANCE_ROLES } from '../api/finance';
import { BankChoice, bankChoice, digitsOf, getCompanyBankAccounts, groupDigits, transferAccount, vnToday } from '../api/accountingEntry';
import { cashMoveBody, cashMoveProblems, CashMoveForm, CashOnHand, getCash, isPossibleDuplicate, recordCashMove } from '../api/cash';
import { cashMoveWords, type CashMoveKind } from '../accounting/cashMove';
import { Choice } from './QuickEntryScreen';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): the one "Ghi …" button carries the pearl
const KIEU_D = UI_KIEU === 'd';
// ui/Card keeps the `gap` of its `style` on the outer layer, away from the children: D stacks them in a box of its own (the other looks keep the old spacing)
const Stack = ({ children }: { children: React.ReactNode }) => (KIEU_D ? <View style={s.gap}>{children}</View> : <>{children}</>);
// a no-break space keeps "đ" on the line of its number (the button title wraps on a 360 dp phone)
const money = (digits: string) => `${groupDigits(digits)} đ`;
const fresh = (): CashMoveForm => ({ id: String(uuid.v4()), amount: '', date: vnToday(), accountId: '', reference: '' });

/**
 * Nộp tiền mặt vào tài khoản / Rút tiền mặt từ tài khoản on one screen (09/11/2026), the app's version of the web's cash card
 * form. The transfer id is made once when the form opens and sent again on every press, so a retry after a dropped connection
 * never records it twice. When the server finds the same amount within 7 days it asks whether this is another one: the person
 * writes why and presses again. "Đã ghi" shows only after the server answers.
 */
export default function CashMoveScreen({ navigation, route }: any) {
  const kind: CashMoveKind = route?.params?.kind === 'WITHDRAWAL' ? 'WITHDRAWAL' : 'DEPOSIT';
  const w = cashMoveWords(kind);
  const [role, setRole] = useState<string | null>(null);
  const [form, setForm] = useState<CashMoveForm>(fresh);
  const [bank, setBank] = useState<BankChoice | null>(null);
  const [bankError, setBankError] = useState(false);
  const [cash, setCash] = useState<CashOnHand | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // no answer, or an unexpected one: it may have been recorded, so the next press must send exactly the same
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dupAsk, setDupAsk] = useState(false);
  const [dupReason, setDupReason] = useState('');
  const [done, setDone] = useState<{ text: string } | null>(null);
  const set = (patch: Partial<CashMoveForm>) => setForm(f => ({ ...f, ...patch }));

  useEffect(() => {
    AsyncStorage.getItem('user').then(raw => setRole(String(JSON.parse(raw || 'null')?.role || '').toUpperCase())).catch(() => setRole(''));
    getCompanyBankAccounts().then(list => setBank(bankChoice(list))).catch(() => setBankError(true));
    getCash().then(setCash).catch(() => undefined);
  }, []);

  const problems = bankError ? ['Chưa tải được tài khoản ngân hàng. Quay lại rồi mở lại.'] : cashMoveProblems(kind, form, bank, vnToday());
  const over = kind === 'DEPOSIT' && !!cash && /^[1-9]\d*$/.test(form.amount) && BigInt(form.amount) > BigInt(cash.balance || '0');
  const lock = busy || sent || dupAsk;
  const accountName = bank?.state === 'one' ? bank.account.name : bank?.state === 'many' ? bank.accounts.find(a => a.id === transferAccount(bank, form.accountId))?.name : undefined;

  const submit = useCallback(async () => {
    setTried(true);
    if (problems.length || busy || (dupAsk && !dupReason.trim())) return;
    setBusy(true); setError(null);
    try {
      const d = await recordCashMove(kind, cashMoveBody(form, bank, dupAsk ? dupReason : undefined));
      hapticFeedback.success();
      setDone({
        text: `${w.done} ${money(form.amount)}${accountName ? ` ${w.preposition} ${accountName}` : ''}, ngày ${formatDay(form.date)}. Tiền mặt theo sổ: ${money(String(d?.balance ?? '0'))}. Khi ACB báo tiền ${kind === 'DEPOSIT' ? 'vào' : 'ra'}, dòng đó khớp với lần này (không tính là ${kind === 'DEPOSIT' ? 'doanh thu' : 'chi phí'}).`,
      });
    } catch (e: any) {
      const dup = isPossibleDuplicate(e);
      if (dup) setDupAsk(true);
      else if (!e?.response || e.response.status >= 500) setSent(true);
      // with no answer at all sendError already says that pressing again records nothing twice
      setError(sendError(e, `Chưa ghi được lần ${w.verb}`) + (e?.response && !dup ? ' Bấm lại để thử: lần này không bị ghi hai lần.' : ''));
    } finally { setBusy(false); }
  }, [problems.length, busy, dupAsk, dupReason, kind, form, bank, w, accountName]);

  const again = () => { setForm(fresh()); setDone(null); setTried(false); setSent(false); setError(null); setDupAsk(false); setDupReason(''); setMoreOpen(false); getCash().then(setCash).catch(() => undefined); };

  if (role !== null && !FINANCE_ROLES.includes(role)) {
    return <SafeAreaView style={s.container} edges={['left', 'right']}><ScreenHeader title={w.title} onBack={() => navigation.goBack()} />
      <View style={s.content}><StateView kind="noPermission" title="Chỉ Kế toán và chủ được ghi tiền" message="Tài khoản của bạn không có quyền kế toán." action={{ label: 'Quay lại', onPress: () => navigation.goBack() }} /></View></SafeAreaView>;
  }

  if (done) {
    return (
      <SafeAreaView style={s.container} edges={['left', 'right']}>
        <ScreenHeader title={w.title} onBack={() => navigation.goBack()} />
        <View style={s.content}>
          <Card style={s.gap}><Stack>
            <Text style={[s.h2, { color: c.successText }]} accessibilityRole="alert">{w.done} {money(form.amount)}</Text>
            <Text style={s.body}>{done.text}</Text>
          </Stack></Card>
          <Button title="Về Kế toán" variant="secondary" onPress={() => navigation.goBack()} />
          <Button title={`Ghi lần ${w.verb} khác`} pearl={KIEU_D} onPress={again} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="CashMove" title={w.title} subtitle="Chuyển nội bộ, không phải thu chi" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={s.hint}>{w.help}</Text>
        {cash ? <Text style={s.body}>Tiền mặt theo sổ hiện có: <Text style={s.strong}>{money(cash.balance)}</Text></Text> : null}

        <Text style={s.label}>Số tiền đã {w.verb}</Text>
        <View style={s.amountRow}>
          <TextInput style={[s.input, s.amount]} value={groupDigits(form.amount)} onChangeText={v => set({ amount: digitsOf(v) })} editable={!lock}
            keyboardType="number-pad" placeholder="0" placeholderTextColor={c.inkSubtle} accessibilityLabel={`Số tiền đã ${w.verb}, đồng`} testID="cash-amount" />
          <Text style={s.unit}>đ</Text>
        </View>
        <Text style={over ? s.warnText : s.hint}>{over ? 'Lớn hơn tiền mặt theo sổ: có thể còn khoản thu tiền mặt chưa ghi. Vẫn ghi được nếu đúng số đã nộp.' : 'Gõ đúng số trên giấy nộp / phiếu rút.'}</Text>

        <View style={s.rowBetween}>
          <Text style={s.label}>Ngày {w.verb}: {form.date === vnToday() ? 'hôm nay, ' : ''}{formatDay(form.date)}</Text>
          {!lock ? <Button title="Đổi ngày" variant="ghost" size="sm" onPress={() => setDateOpen(true)} /> : null}
        </View>
        <DatePickerModal visible={dateOpen} onClose={() => setDateOpen(false)} onSelect={date => { set({ date }); setDateOpen(false); }} label={`Ngày ${w.verb}`} />

        <Text style={s.label}>{w.accountLabel}</Text>
        {bankError ? <Text style={s.warn}>Chưa tải được tài khoản ngân hàng. Quay lại rồi mở lại.</Text>
          : bank === null ? <Text style={s.hint}>Đang tải tài khoản ngân hàng…</Text>
          : bank.state === 'none' ? <Text style={s.warn}>Công ty chưa khai báo tài khoản ngân hàng trong sổ: chủ thiết lập ở web Kế toán › Thiết lập › Tài khoản & quỹ.</Text>
          : bank.state === 'one' ? <Text style={s.strong}>{bank.account.name}</Text>
          : <Choice label={w.accountLabel} value={form.accountId} options={bank.accounts.map(a => [a.id, a.name] as [string, string])} onChange={accountId => !lock && set({ accountId })} />}

        {moreOpen || form.reference ? (
          <>
            <Text style={s.label}>Mã giao dịch / số phiếu (không bắt buộc)</Text>
            <TextInput style={s.input} value={form.reference} onChangeText={reference => set({ reference })} editable={!lock} maxLength={80}
              placeholder="Để trống: hệ thống tự đánh số" placeholderTextColor={c.inkSubtle} accessibilityLabel="Mã giao dịch hoặc số phiếu" />
          </>
        ) : !lock ? <Button title="Thêm mã giao dịch / số phiếu" variant="ghost" size="sm" onPress={() => setMoreOpen(true)} style={{ alignSelf: 'flex-start' }} /> : null}

        {tried && problems.length ? <View style={s.problems} accessibilityRole="alert">{problems.map(p => <Text key={p} style={s.error}>• {p}</Text>)}</View> : null}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {sent && !dupAsk ? <Text style={s.warn}>Nội dung được giữ nguyên như lúc gửi để không ghi trùng. Bấm nút để hoàn tất.</Text> : null}
        {dupAsk ? (
          <View style={s.gap}>
            <Text style={s.label}>Đây là một lần {w.verb} khác? Ghi lý do (ví dụ: có hai giấy nộp tiền)</Text>
            <TextInput style={[s.input, s.multi]} value={dupReason} onChangeText={setDupReason} editable={!busy} maxLength={300} multiline
              placeholder="Lý do" placeholderTextColor={c.inkSubtle} accessibilityLabel={`Lý do đây là một lần ${w.verb} khác`} testID="cash-dup-reason" />
            <Text style={s.hint}>Nếu đó chính là lần này thì không ghi nữa: bấm Hủy.</Text>
          </View>
        ) : null}

        <Button title={busy ? 'Đang ghi…' : `${w.button}${/^[1-9]/.test(form.amount) ? ` ${money(form.amount)}` : ''}`} size="lg" pearl={KIEU_D} onPress={submit} loading={busy}
          disabled={busy || (dupAsk && !dupReason.trim())} accessibilityHint={`Ghi một lần ${w.verb} tiền mặt, chuyển nội bộ`} testID="cash-submit" />
        <Button title="Hủy" variant="ghost" onPress={() => navigation.goBack()} disabled={busy} />
        <Text style={s.hint}>Hệ thống không chuyển tiền ngân hàng: chỉ ghi lại việc bạn đã làm.</Text>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.sm },
  h2: { ...t.sectionTitle, color: c.ink },
  label: { ...t.bodyStrong, color: c.ink, marginTop: sp.xs },
  body: { ...t.body, color: c.ink },
  strong: { ...t.bodyStrong, color: c.ink },
  hint: { ...t.caption, color: c.inkMuted },
  warnText: { ...t.caption, color: c.warningText },
  error: { ...t.bodyStrong, color: c.dangerText },
  warn: { ...t.body, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  input: { ...t.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface },
  multi: { minHeight: 72, textAlignVertical: 'top', paddingTop: sp.sm },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  // D: the figure role carries its own face, so no weight is set on top of it
  amount: KIEU_D ? { ...t.figure, flex: 1, minWidth: 0, minHeight: 56 } : { flex: 1, minWidth: 0, fontSize: 24, lineHeight: 32, fontWeight: '600', fontVariant: ['tabular-nums'], minHeight: 56 },
  unit: { ...t.sectionTitle, color: c.inkMuted },
  problems: { gap: 4, padding: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.dangerTint },
});
