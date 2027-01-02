import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';
import { Camera, ImagePlus, Check } from 'lucide-react-native';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, ScreenHeader, StateView } from '../components/ui';
import DatePickerModal, { formatDay } from '../components/DatePickerModal';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import { bloomLook as B } from '../theme/bloom';
import { hapticFeedback } from '../utils/haptics';
import { pickReceiptPhoto, sendError } from '../utils/receiptPhoto';
import { FINANCE_ROLES } from '../api/finance';
import { getAdvanceEmployees, AdvanceEmployee } from '../api/salaryAdvance';
import {
  BankChoice, bankChoice, canPayNow, digitsOf, dropUnsent, formGoods, getCompanyBankAccounts, getEntry, groupDigits, isConnectionError, keepUnsent, loadUnsent,
  photoStillThere, QUICK_TEXT, QuickForm, QuickKind, quickProblems, QuickStep, quickSteps, quantityText, recordQuick, STEP_TEXT, vnToday,
} from '../api/accountingEntry';
import { cashPaymentWarning, goodsBody, goodsTotal, lineAmount } from '../accounting/goodsForm';
import GoodsLines from '../components/GoodsLines';
import { MOI } from '../components/desk/desk';
import { Denied, Pick } from '../components/desk/forms';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): the one "Ghi …" button carries the pearl; the choices are pills; rows of a list are cut by a
// strip of the ground colour.
const KIEU_D = UI_KIEU === 'd';
const H = KIEU_D && UI_HUONG === 'h';
const newIds =() => ({ entryId: String(uuid.v4()), payId: String(uuid.v4()) });
const blank = (kind: QuickKind): QuickForm => ({ kind, title: '', party: '', amount: '', date: vnToday(), paid: true, method: 'CASH', accountId: '', photoUri: '', goods: [] });

/** Two or three choices side by side (Chi/Thu, Đã chi/Chưa chi, Tiền mặt/Chuyển khoản). */
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  if (MOI) return <Pick value={value} options={options} onChange={onChange} label={label} />;
  return (
    <View style={s.choice} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(([v, text]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={text} style={[s.choiceItem, on && s.choiceOn]}>
            <Text style={[s.choiceText, on && { color: c.onNavy }]}>{text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Ghi khoản chi / khoản thu / ứng tiền công việc on one screen (Giai đoạn 3): amount, content, who, paid or not, an optional
 * receipt photo. One button saves the record, attaches the photo, records it and writes the payment, in that order; the ids
 * are made once, so pressing again after a dropped connection finishes the job without writing anything twice.
 */
export default function QuickEntryScreen({ navigation, route }: any) {
  const start: QuickKind = ['EXPENSE', 'INCOME', 'ADVANCE'].includes(route?.params?.kind) ? route.params.kind : 'EXPENSE';
  const resume: string | undefined = route?.params?.resume;
  const [role, setRole] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [form, setForm] = useState<QuickForm>(() => blank(start));
  const [ids, setIds] = useState(newIds);
  const [bank, setBank] = useState<BankChoice | null>(null);
  const [bankError, setBankError] = useState(false);
  const [people, setPeople] = useState<AdvanceEmployee[] | null>(null);
  const [search, setSearch] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [doneSteps, setDoneSteps] = useState<QuickStep[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [result, setResult] = useState<{ entryId: string; paymentWaiting: boolean; waitingOwner: boolean; form: QuickForm } | null>(null);
  const text = QUICK_TEXT[form.kind];
  const set = (patch: Partial<QuickForm>) => setForm(f => ({ ...f, ...patch }));

  useEffect(() => {
    AsyncStorage.getItem('user').then(async raw => {
      const u = JSON.parse(raw || 'null');
      setRole(String(u?.role || '').toUpperCase());
      setUserId(u?.id || null);
      // "Gửi tiếp": the entry kept on this phone when the connection dropped, with the same ids, so nothing is written twice
      const kept = resume ? (await loadUnsent(u?.id || null)).find(x => x.ids.entryId === resume) : undefined;
      if (kept) {
        const photoOk = !kept.form.photoUri || (await photoStillThere(kept.form.photoUri));
        setForm(photoOk ? kept.form : { ...kept.form, photoUri: '' });
        if (!photoOk) setPhotoError('Ảnh chụp lúc trước không còn trên máy: khoản này được ghi là thiếu chứng từ, chụp bổ sung sau.');
        setIds(kept.ids); setSaved(true);
      }
    }).catch(() => setRole(''));
    getCompanyBankAccounts().then(list => setBank(bankChoice(list))).catch(() => setBankError(true));
  }, [resume]);
  useEffect(() => {
    if (form.kind === 'ADVANCE' && people === null) getAdvanceEmployees().then(setPeople).catch(() => setPeople([]));
  }, [form.kind, people]);

  const problems = quickProblems(form, bank).concat(form.paid && form.date > vnToday() ? ['Ngày trong tương lai thì chưa ghi được là đã trả tiền.'] : []);
  const goods = formGoods(form);
  // R1: a purchase of 5 triệu or more paid in cash loses the VAT deduction; a warning only, what really happened is recorded
  const cashWarning = form.paid ? cashPaymentWarning(form.kind, form.method, form.amount) : null;
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (people || []).filter(p => !q || `${p.name} ${p.employeeCode || ''}`.toLowerCase().includes(q)).slice(0, 8);
  }, [people, search]);

  const photo = async (source: 'camera' | 'library') => {
    setPhotoError(null);
    const r = await pickReceiptPhoto(source);
    if (!r) return;
    if ('error' in r) setPhotoError(r.error); else set({ photoUri: r.uri });
  };

  const submit = useCallback(async () => {
    setTried(true);
    if (problems.length || busy) return;
    setBusy(true); setError(null);
    try {
      const out = await recordQuick(form, ids, bank, step => setDoneSteps(prev => [...prev.filter(x => x !== step), step]));
      hapticFeedback.success();
      await dropUnsent(ids.entryId).catch(() => undefined);
      setResult({ ...out, form });
    } catch (e: any) {
      if (isConnectionError(e) && userId) {
        // no answer at all: keep it on this phone (same ids), finished later from Kế toán › Chưa gửi xong
        await keepUnsent({ userId, form, ids, savedAt: Date.now() }).catch(() => undefined);
        setSaved(true);
        setError('Mất kết nối nên chưa ghi xong. Khoản này đã được giữ trên điện thoại: bấm lại khi có sóng, hoặc mở Kế toán › Chưa gửi xong. Gửi lại không bị ghi trùng.');
        return;
      }
      // Something was written before the failure: the fields stay as sent, so pressing again finishes the same record.
      const now = await getEntry(ids.entryId).catch(() => null);
      if (now) setSaved(true);
      setError(sendError(e, 'Chưa ghi xong'));
    } finally { setBusy(false); }
  }, [form, ids, bank, problems.length, busy, userId]);

  const again = () => { setForm(f => blank(f.kind)); setIds(newIds()); setResult(null); setSaved(false); setTried(false); setDoneSteps([]); setError(null); setSearch(''); };

  if (role !== null && !FINANCE_ROLES.includes(role)) {
    if (MOI) return <Denied title={text.title} head="Chỉ Kế toán và chủ được ghi tiền" text="Tài khoản của bạn không có quyền kế toán." onBack={() => navigation.goBack()} />;
    return <SafeAreaView style={s.container} edges={['left', 'right']}><ScreenHeader title={text.title} onBack={() => navigation.goBack()} />
      <View style={s.content}><StateView kind="noPermission" title="Chỉ Kế toán và chủ được ghi tiền" message="Tài khoản của bạn không có quyền kế toán." action={{ label: 'Quay lại', onPress: () => navigation.goBack() }} /></View></SafeAreaView>;
  }

  if (result) {
    const r = result.form;
    return (
      <SafeAreaView style={s.container} edges={['left', 'right']}>
        <ScreenHeader title={QUICK_TEXT[r.kind].title} onBack={() => navigation.goBack()} />
        <View style={s.content}>
          <Card style={s.gap}>
            <Text style={[s.h2, { color: c.successText }]} accessibilityRole="alert">{result.waitingOwner ? 'Đã gửi xin chi' : 'Đã ghi nhận'} {QUICK_TEXT[r.kind].title.replace('Ghi ', '').toLowerCase()} {groupDigits(r.amount)} đ</Text>
            <Text style={s.body}>{r.title}{r.party ? ` · ${r.party}` : ''} · {formatDay(r.date)}</Text>
            {goodsBody(formGoods(r)).map((g, i) => (
              <Text key={i} style={s.body}>{g.name}: {quantityText(g.quantity)} {g.unit} × {groupDigits(g.unitPrice)} đ = {groupDigits(lineAmount(g) || '0')} đ</Text>
            ))}
            <Text style={s.body}>{result.waitingOwner ? 'Khoản này trên mức phải duyệt. Chờ chủ công ty duyệt, rồi ghi tiền trong hồ sơ.' : !r.paid ?`${QUICK_TEXT[r.kind].unpaid}: ghi tiền sau trong hồ sơ.` : result.paymentWaiting ? 'Chưa ghi tiền: công ty chưa có tài khoản ngân hàng trong sổ. Ghi tiền sau trong hồ sơ.' : `${QUICK_TEXT[r.kind].paid} (${r.method === 'CASH' ? 'tiền mặt' : 'chuyển khoản'}).`}</Text>
            <Text style={s.hint}>{r.photoUri ? 'Ảnh chứng từ đã lưu vào hồ sơ; web Kế toán thấy ngay.' : r.kind === 'EXPENSE' ? 'Chưa có chứng từ: hồ sơ nằm trong “Chứng từ còn thiếu” để chụp bổ sung.' : 'Web Kế toán thấy hồ sơ này ngay.'}</Text>
          </Card>
          <Button title="Mở hồ sơ" variant="secondary" onPress={() => navigation.navigate('EntryDetail', { id: result.entryId })} />
          <Button title="Ghi khoản khác" pearl={KIEU_D && UI_HUONG !== 'h'} onPress={again} />
        </View>
      </SafeAreaView>
    );
  }

  const lock = saved || busy;
  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="QuickEntry" title={text.title} subtitle="Ghi một lần là vào sổ" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {form.kind !== 'ADVANCE' ? (
          <Choice label="Loại khoản" value={form.kind} options={[['EXPENSE', 'Khoản chi'], ['INCOME', 'Khoản thu']]} onChange={kind => !lock && set({ kind })} />
        ) : null}

        <Text style={s.label}>Số tiền{goods.length ? ' (tự tính từ hàng hóa)' : ''}</Text>
        <View style={s.amountRow}>
          <TextInput style={[s.input, s.amount, goods.length ? s.computed : null]} value={groupDigits(form.amount)} onChangeText={v => set({ amount: digitsOf(v) })} editable={!lock && !goods.length}
            keyboardType="number-pad" placeholder="0" placeholderTextColor={c.inkSubtle} accessibilityLabel={goods.length ? 'Số tiền, đồng, tự tính từ các dòng hàng' : 'Số tiền, đồng'} testID="quick-amount" />
          <Text style={s.unit}>đ</Text>
        </View>
        {form.kind !== 'ADVANCE' ? (
          <GoodsLines kind={form.kind} rows={goods} disabled={lock} showErrors={tried}
            onChange={rows => set({ goods: rows, amount: rows.length ? goodsTotal(rows) ?? '' : form.amount })} />
        ) : null}

        <Text style={s.label}>{form.kind === 'ADVANCE' ? 'Mục đích ứng' : 'Nội dung'}</Text>
        <TextInput style={s.input} value={form.title} onChangeText={title => set({ title })} editable={!lock} maxLength={200}
          placeholder={text.placeholder} placeholderTextColor={c.inkSubtle} accessibilityLabel={form.kind === 'ADVANCE' ? 'Mục đích ứng' : 'Nội dung khoản tiền'} />

        {form.kind === 'ADVANCE' ? (
          <View style={s.gap}>
            <Text style={s.label}>{text.party}</Text>
            {form.party ? (
              <View style={s.picked}>
                <Text style={[s.strong, { flex: 1 }]}>{form.party}</Text>
                {!lock ? <Button title="Đổi" variant="ghost" size="sm" onPress={() => set({ party: '' })} accessibilityLabel="Chọn nhân viên khác" /> : null}
              </View>
            ) : (
              <>
                <TextInput style={s.input} value={search} onChangeText={setSearch} placeholder="Tìm theo tên hoặc mã nhân viên" placeholderTextColor={c.inkSubtle} accessibilityLabel="Tìm nhân viên" />
                {people === null ? <Text style={s.hint}>Đang tải danh sách nhân viên…</Text>
                  : !people.length ? <Text style={s.error}>Chưa tải được danh sách nhân viên. Thử lại sau.</Text>
                  : <Card padding="xs">{matches.map((p, i) => (
                    <Pressable key={p.id} onPress={() => set({ party: p.name })} accessibilityRole="button" accessibilityLabel={`Chọn ${p.name}`} style={({ pressed }) => [s.person, i > 0 && s.line, pressed && { backgroundColor: c.surfaceSunken }]}>
                      <Text style={[s.strong, { flex: 1 }]}>{p.name}</Text>
                      <Text style={s.hint}>{p.employeeCode || p.username}</Text>
                    </Pressable>
                  ))}</Card>}
              </>
            )}
          </View>
        ) : (
          <>
            <Text style={s.label}>{text.party} (không bắt buộc)</Text>
            <TextInput style={s.input} value={form.party} onChangeText={party => set({ party })} editable={!lock} maxLength={200}
              placeholder={form.kind === 'EXPENSE' ? 'Ví dụ: Cửa hàng vật tư Minh Phát' : 'Ví dụ: Công ty Ánh Dương'} placeholderTextColor={c.inkSubtle} accessibilityLabel={text.party} />
          </>
        )}

        <Text style={s.label}>Tiền</Text>
        <Choice label="Đã trả tiền chưa" value={form.paid ? 'yes' : 'no'} options={[['yes', text.paid], ['no', text.unpaid]]} onChange={v => !lock && set({ paid: v === 'yes' })} />
        {form.paid ? (
          <>
            <Choice label="Hình thức" value={form.method || 'CASH'} options={[['CASH', 'Tiền mặt'], ['BANK', 'Chuyển khoản']]} onChange={method => !lock && set({ method })} />
            {form.method === 'BANK' ? (
              bankError ? <Text style={s.warn}>Chưa tải được tài khoản ngân hàng: hồ sơ vẫn được ghi, phần tiền ghi sau trên web.</Text>
                : bank === null ? <Text style={s.hint}>Đang tải tài khoản ngân hàng…</Text>
                : bank.state === 'none' ? <Text style={s.warn}>Công ty chưa khai báo tài khoản ngân hàng trong sổ: hồ sơ vẫn được ghi, phần tiền ghi sau khi chủ thiết lập tài khoản.</Text>
                : bank.state === 'one' ? <Text style={s.hint}>Qua tài khoản {bank.account.name}.</Text>
                : <Choice label="Tài khoản ngân hàng" value={form.accountId} options={bank.accounts.map(a => [a.id, a.name] as [string, string])} onChange={accountId => !lock && set({ accountId })} />
            ) : null}
            {cashWarning ? <Text style={s.warn} accessibilityRole="alert" testID="cash-r1-warning">{cashWarning}</Text> : null}
          </>
        ) : null}

        <View style={s.rowBetween}>
          <Text style={s.label}>Ngày: {form.date === vnToday() ? 'hôm nay, ' : ''}{formatDay(form.date)}</Text>
          {!lock ? <Button title="Đổi ngày" variant="ghost" size="sm" onPress={() => setDateOpen(true)} /> : null}
        </View>
        <DatePickerModal visible={dateOpen} onClose={() => setDateOpen(false)} onSelect={date => { set({ date }); setDateOpen(false); }} label="Ngày phát sinh" />

        <Text style={s.label}>Chứng từ (ảnh hóa đơn, biên nhận)</Text>
        {form.photoUri ? (
          <View style={s.gap}>
            <Image source={{ uri: form.photoUri }} style={s.preview} resizeMode="cover" accessibilityLabel="Ảnh chứng từ đã chọn" />
            {!lock ? <Button title="Bỏ ảnh" variant="ghost" size="sm" onPress={() => set({ photoUri: '' })} /> : null}
          </View>
        ) : (
          <View style={s.row}>
            <Button title="Chụp ảnh" variant="secondary" style={{ flex: 1 }} icon={<Camera size={18} color={c.ink} />} onPress={() => photo('camera')} disabled={lock} />
            <Button title="Chọn ảnh" variant="secondary" style={{ flex: 1 }} icon={<ImagePlus size={18} color={c.ink} />} onPress={() => photo('library')} disabled={lock} />
          </View>
        )}
        {photoError ? <Text style={s.error} accessibilityRole="alert">{photoError}</Text> : null}
        {!form.photoUri && form.kind === 'EXPENSE' ? <Text style={s.hint}>Chưa có chứng từ vẫn lưu được; hồ sơ hiện ở “Chứng từ còn thiếu” để chụp bổ sung.</Text> : null}

        {tried && problems.length ? <View style={s.problems} accessibilityRole="alert">{problems.map(p => <Text key={p} style={s.error}>• {p}</Text>)}</View> : null}
        {saved ? <Text style={s.warn}>Nội dung được giữ nguyên như lúc gửi để không ghi trùng. Bấm nút để hoàn tất phần còn lại; muốn sửa thì sửa trên web sau khi ghi xong.</Text> : null}
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {busy || doneSteps.length ? (
          <View style={s.gap} accessibilityLiveRegion="polite">
            {quickSteps(null, form, canPayNow(form, bank)).map(step => (
              <View key={step} style={s.row}>
                {doneSteps.includes(step) ? <Check size={16} color={c.successText} /> : <View style={s.dot} />}
                <Text style={s.hint}>{STEP_TEXT[step]}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Button title={busy ? 'Đang ghi…' : `${text.submit}${form.amount ? ` ${groupDigits(form.amount)} đ` : ''}`} size="lg" pearl={KIEU_D && UI_HUONG !== 'h'} onPress={submit} loading={busy} disabled={busy}
          accessibilityHint="Lưu hồ sơ, tải ảnh, ghi nhận vào sổ và ghi tiền nếu đã trả" />
        <Text style={s.hint}>Hệ thống không chuyển tiền ngân hàng: chỉ ghi lại việc bạn đã làm.</Text>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: sp.sm },
  h2: { ...t.sectionTitle, color: c.ink },
  label: { ...t.bodyStrong, color: c.ink, marginTop: sp.xs },
  body: { ...t.body, color: c.ink },
  strong: { ...t.bodyStrong, color: c.ink },
  hint: { ...t.caption, color: c.inkMuted },
  error: { ...t.bodyStrong, color: c.dangerText },
  // H · ít màu (anh Cường 02:45): notes and the missing list sit on glass, only the words carry a colour (like CashMove)
  warn: H ? { ...t.body, color: B.hue.plain.on, backgroundColor: B.hue.plain.bg, padding: 16, borderRadius: 24, overflow: 'hidden' }
    : { ...t.body, color: c.warningText, backgroundColor: c.warningTint, padding: sp.s3, borderRadius: theme.radius.control },
  input: { ...t.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  // D: the figure role carries its own face, so no weight is set on top of it
  amount: KIEU_D ? { ...t.figure, flex: 1, minWidth: 0, minHeight: 56 } : { flex: 1, minWidth: 0, fontSize: 24, lineHeight: 32, fontWeight: '600', fontVariant: ['tabular-nums'], minHeight: 56 },
  unit: { ...t.sectionTitle, color: c.inkMuted },
  computed: { backgroundColor: c.surfaceSunken },
  choice: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  choiceItem: { flexGrow: 1, flexBasis: '30%', minHeight: 48, borderRadius: KIEU_D ? theme.radius.pill : theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.borderControl, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: sp.s3 },
  choiceOn: { backgroundColor: c.navy, borderColor: c.navy },
  choiceText: { ...t.bodyStrong, color: c.ink },
  picked: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.navyTint },
  person: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, minHeight: 48, paddingHorizontal: sp.s3 },
  line: KIEU_D ? { borderTopWidth: 3, borderTopColor: c.canvas } : { borderTopWidth: 1, borderTopColor: c.line },
  preview: { width: '100%', height: 220, borderRadius: theme.radius.card, backgroundColor: c.surfaceSunken },
  problems: H ? { gap: 4, padding: 16, borderRadius: 24, backgroundColor: B.hue.plain.bg } : { gap: 4, padding: sp.s3, borderRadius: theme.radius.control, backgroundColor: c.dangerTint },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: c.line },
});
