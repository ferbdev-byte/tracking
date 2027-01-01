import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';
import ScreenReveal from '../components/ui/ScreenReveal';
import { Button, Card, Chip, ScreenHeader, StateView } from '../components/ui';
import { theme, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { FINANCE_ROLES, monthKey } from '../api/finance';
import { digitsOf, groupDigits } from '../api/accountingEntry';
import { formatVnDate } from '../components/DatePickerModal';
import {
  AdvanceAsk, AdvanceEmployee, AdvanceRow, advanceItems, advanceStateText, advanceTotal, approveAdvanceAsk, confirmAdvances, dayLabel, formatDong,
  getAdvanceAsks, getAdvanceEmployees, getAdvances, markAdvanceTransferred, refuseAdvanceAsk,
} from '../api/salaryAdvance';
import { bloomLook as B } from '../theme/bloom';
import { BloomDock, BloomKey, T } from '../components/look/bloom';
import { DESK_H as H, Field } from '../components/look/bloomDesk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): "Xác nhận ứng lương" is the screen's pearl button; the people are rows cut from one mist card
// by a strip of the ground colour, and the amount field in a row takes the ground colour.
const KIEU_D = UI_KIEU === 'd';
// Hướng H (B270-3o): each request is a pane of glass with its amount large and Duyệt as the ink key on it (he-thong: one
// violet block a screen at most, and there can be many requests); a person with an amount typed takes the main colour;
// "Xác nhận ứng lương" floats on a plate at the foot of the screen.
const ASK = B.hue.plain;

/** One advance waiting for its transfer: "Đã chuyển khoản" asks once more, then records it (the system moves no money). */
export function WaitingRow({ a, onDone }: { a: AdvanceRow; onDone: (msg: string) => void }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const st = advanceStateText(a.state);
  const mark = async () => {
    if (!sure) { setSure(true); return; }
    setBusy(true); setError(null);
    try {
      const r = await markAdvanceTransferred(a.id);
      hapticFeedback.success();
      onDone(r.already ? `Khoản của ${a.employeeName} đã được ghi chuyển khoản trước đó.`
        : r.inBooks ? `Đã ghi chuyển khoản ${formatDong(a.amount)} cho ${a.employeeName}; nhân viên nhận thông báo.`
        : `Đã ghi chuyển khoản ${formatDong(a.amount)} cho ${a.employeeName}; nhân viên nhận thông báo. Khoản này vào sổ tiền khi chủ thiết lập tài khoản ngân hàng.`);
    } catch (e) { setError(sendError(e, 'Chưa ghi được chuyển khoản')); setSure(false); } finally { setBusy(false); }
  };
  return (
    <Card style={s.gap} accessibilityLabel={`${a.employeeName}, ${formatDong(a.amount)}, ngày ${dayLabel(a.advanceDate)}, ${st.label}`}>
      <View style={[s.row, KIEU_D && s.stack]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.strong}>{a.employeeName}</Text>
          <Text style={s.hint}>{formatDong(a.amount)} · ngày {dayLabel(a.advanceDate)}</Text>
          {a.note ? <Text style={s.hint}>Ghi chú: {a.note}</Text> : null}
        </View>
        <Chip label={st.label} tone={st.tone} />
      </View>
      {a.state === 'WAITING_TRANSFER' ? (
        <Button title={sure ? 'Xác nhận đã chuyển' : 'Đã chuyển khoản'} variant={sure ? 'primary' : 'secondary'} onPress={mark} loading={busy} disabled={busy}
          accessibilityLabel={`${sure ? 'Xác nhận đã chuyển khoản' : 'Đã chuyển khoản'} cho ${a.employeeName}`} />
      ) : null}
      {sure && !busy ? <Text style={s.hint}>Chỉ bấm khi đã chuyển khoản thật trong ứng dụng ngân hàng.</Text> : null}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    </Card>
  );
}

/** B259: one employee's request. Duyệt makes the usual advance waiting for the transfer; Từ chối asks the reason first. */
export function AskRow({ a, onDone }: { a: AdvanceAsk; onDone: (msg: string) => void }) {
  const [reason, setReason] = useState<string | null>(null); // null: the reason box is closed
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const act = async (job: () => Promise<string>, failed: string) => {
    if (sending.current) return;
    sending.current = true; setBusy(true); setError(null);
    try { const msg = await job(); hapticFeedback.success(); onDone(msg); }
    catch (e) { setError(sendError(e, failed)); }
    finally { sending.current = false; setBusy(false); }
  };
  const approve = () => act(async () => ((await approveAdvanceAsk(a.id)).already
    ? `Đề nghị của ${a.employeeName} đã được duyệt trước đó.`
    : `Đã duyệt ${formatDong(a.amount)} cho ${a.employeeName}. Nhân viên đã có thông báo. Chuyển khoản xong thì bấm “Đã chuyển khoản” bên dưới.`), 'Chưa duyệt được');
  const refuse = () => act(async () => { await refuseAdvanceAsk(a.id, reason || ''); return `Đã từ chối đề nghị của ${a.employeeName}. Nhân viên đã có thông báo kèm lý do.`; }, 'Chưa từ chối được');
  if (H) return (
    <Field hue="plain">
      <View style={hs.gap} accessibilityLabel={`Đề nghị của ${a.employeeName}, ${formatDong(a.amount)}, gửi ngày ${formatVnDate(a.createdAt)}`}>
        <Text style={[T.title, { color: ASK.on }]}>{a.employeeName}</Text>
        <Text style={[T.money, hs.figures, { color: ASK.on }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{formatDong(a.amount)}</Text>
        <Text style={[T.strong, { color: ASK.mute }]}>{`Gửi ngày ${formatVnDate(a.createdAt)}${a.note ? ` · ${a.note}` : ''}`}</Text>
        {reason === null ? <View style={s.row}>
          <BloomKey tone="ink" label="Duyệt" style={hs.grow} onPress={() => void approve()} loading={busy} disabled={busy} a11y={`Duyệt đề nghị của ${a.employeeName}`} />
          <BloomKey tone="plain" label="Từ chối" style={hs.grow} onPress={() => setReason('')} disabled={busy} a11y={`Từ chối đề nghị của ${a.employeeName}`} />
        </View> : <>
          <TextInput style={hs.input} value={reason} onChangeText={setReason} maxLength={500} editable={!busy} placeholder="Lý do từ chối, nhân viên sẽ thấy"
            placeholderTextColor={B.mute} accessibilityLabel={`Lý do từ chối đề nghị của ${a.employeeName}`} />
          <View style={s.row}>
            <BloomKey tone="plain" label="Thôi" style={hs.grow} onPress={() => setReason(null)} disabled={busy} />
            <BloomKey tone="ink" label="Gửi từ chối" style={hs.grow2} onPress={() => void refuse()} loading={busy} disabled={busy || !reason.trim()} />
          </View>
        </>}
        {error ? <Text style={hs.bad} accessibilityRole="alert">{error}</Text> : null}
      </View>
    </Field>
  );
  return (
    <Card style={s.gap} accessibilityLabel={`Đề nghị của ${a.employeeName}, ${formatDong(a.amount)}, gửi ngày ${formatVnDate(a.createdAt)}`}>
      <Text style={s.strong}>{`${a.employeeName} · ${formatDong(a.amount)}`}</Text>
      <Text style={s.hint}>{`Gửi ngày ${formatVnDate(a.createdAt)}${a.note ? ` · ${a.note}` : ''}`}</Text>
      {reason === null ? <View style={s.row}>
        <Button title="Duyệt" style={{ flex: 1 }} onPress={() => void approve()} loading={busy} disabled={busy} accessibilityLabel={`Duyệt đề nghị của ${a.employeeName}`} />
        <Button title="Từ chối" variant="secondary" style={{ flex: 1 }} onPress={() => setReason('')} disabled={busy} accessibilityLabel={`Từ chối đề nghị của ${a.employeeName}`} />
      </View> : <>
        <TextInput style={[s.input, KIEU_D && s.onCard]} value={reason} onChangeText={setReason} maxLength={500} editable={!busy} placeholder="Lý do từ chối, nhân viên sẽ thấy"
          placeholderTextColor={c.inkSubtle} accessibilityLabel={`Lý do từ chối đề nghị của ${a.employeeName}`} />
        <View style={s.row}>
          <Button title="Thôi" variant="ghost" style={{ flex: 1 }} onPress={() => setReason(null)} disabled={busy} />
          <Button title="Gửi từ chối" style={{ flex: 2 }} onPress={() => void refuse()} loading={busy} disabled={busy || !reason.trim()} />
        </View>
      </>}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    </Card>
  );
}

/**
 * Ứng lương on the phone (Giai đoạn 3), the same job as the web screen: type an amount next to each person, confirm once.
 * Each employee gets one in-app notification (and push); the list below shows what still waits for the transfer.
 */
export default function AdvancePayScreen({ navigation }: any) {
  const [role, setRole] = useState<string | null>(null);
  const [people, setPeople] = useState<AdvanceEmployee[] | null>(null);
  const [peopleError, setPeopleError] = useState<unknown>(null);
  const [rows, setRows] = useState<AdvanceRow[] | null>(null);
  const [asks, setAsks] = useState<AdvanceAsk[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [batchId, setBatchId] = useState(() => String(uuid.v4()));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setRole(String(JSON.parse((await AsyncStorage.getItem('user')) || 'null')?.role || '').toUpperCase()); } catch { setRole(''); }
    const [p, r, q] = await Promise.allSettled([getAdvanceEmployees(), getAdvances(monthKey()), getAdvanceAsks()]);
    if (p.status === 'fulfilled') { setPeople(p.value); setPeopleError(null); } else { setPeople(prev => prev || []); setPeopleError(p.reason); }
    setRows(r.status === 'fulfilled' ? r.value : []);
    setAsks(q.status === 'fulfilled' ? q.value : []);
    setRefreshing(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  // the server has answered this request: it leaves now with its reason box and buttons, then the list is read again
  const answered = (id: string, msg: string) => { setNotice(msg); setAsks(prev => prev.filter(x => x.id !== id)); void load(); };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (people || []).filter(p => !q || `${p.name} ${p.employeeCode || ''}`.toLowerCase().includes(q)).slice(0, 60);
  }, [people, search]);
  const items = advanceItems(amounts);
  const total = advanceTotal(amounts);
  const waiting = (rows || []).filter(r => r.state === 'WAITING_TRANSFER');

  const confirm = async () => {
    if (!items.length || busy) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await confirmAdvances(batchId, items, note);
      hapticFeedback.success();
      const n = r.created.length + r.existing.length;
      setNotice(`Đã ghi nhận ứng lương cho ${n} người, tổng ${formatDong(total)}. Mỗi người nhận một thông báo trên app.`);
      setAmounts({}); setNote(''); setBatchId(String(uuid.v4()));
      setRows(await getAdvances(monthKey()).catch(() => rows));
    } catch (e) { setError(sendError(e, 'Chưa ghi nhận được ứng lương')); } finally { setBusy(false); }
  };

  if (role !== null && role !== '' && !FINANCE_ROLES.includes(role)) {
    return <SafeAreaView style={s.container} edges={['left', 'right']}><ScreenHeader title="Ứng lương" onBack={() => navigation.goBack()} />
      <View style={s.content}><StateView kind="noPermission" title="Chỉ Kế toán và chủ được ghi ứng lương" action={{ label: 'Quay lại', onPress: () => navigation.goBack() }} /></View></SafeAreaView>;
  }

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="AdvancePay" title="Ứng lương" subtitle="Nhập tiền cạnh tên người cần ứng, xác nhận một lần" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[s.content, H && hs.content]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={c.navy} />}>
        <Text style={s.hint}>Sau khi xác nhận, nhân viên nhận thông báo. Chuyển khoản xong thì bấm “Đã chuyển khoản” ở danh sách bên dưới.</Text>
        {notice ? H ? <Field hue="plain"><Text style={[T.strong, { color: B.hue.plain.on }]} accessibilityRole="alert">{notice}</Text></Field>
          : <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{notice}</Text> : null}
        {asks.length ? <>
          <Text style={s.section} accessibilityRole="header">Đề nghị của nhân viên ({asks.length})</Text>
          <Text style={s.hint}>Duyệt thì khoản ứng chờ chuyển khoản như thường. Từ chối thì ghi lý do, nhân viên sẽ thấy.</Text>
          {asks.map(a => <AskRow key={a.id} a={a} onDone={msg => answered(a.id, msg)} />)}
        </> : null}

        <TextInput style={s.input} value={search} onChangeText={setSearch} placeholder="Tìm theo tên hoặc mã nhân viên" placeholderTextColor={c.inkSubtle} accessibilityLabel="Tìm nhân viên" />
        {people === null ? <StateView kind="loading" title="Đang tải danh sách nhân viên…" skeletonRows={3} />
          : peopleError && !people.length ? <StateView kind="error" error={peopleError} title="Chưa tải được danh sách nhân viên" onRetry={() => { setPeople(null); void load(); }} />
          : !shown.length ? <Text style={s.hint}>Không có nhân viên khớp “{search}”.</Text>
          : <Card padding="xs">{shown.map((p, i) => (
            <View key={p.id} style={[s.person, i > 0 && s.line, amounts[p.id] ? s.picked : null]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.strong, H && amounts[p.id] ? hs.onPick : null]} numberOfLines={1}>{p.name}</Text>
                <Text style={[s.hint, H && amounts[p.id] ? hs.onPickMute : null]} numberOfLines={1}>{p.employeeCode || p.username}{Number(p.openAdvance) > 0 ? ` · đang ứng ${formatDong(p.openAdvance)}` : ''}</Text>
              </View>
              <TextInput style={[s.input, s.amount]} value={groupDigits(amounts[p.id] || '')} keyboardType="number-pad" placeholder="0" placeholderTextColor={c.inkSubtle}
                onChangeText={v => setAmounts(prev => { const d = digitsOf(v); const next = { ...prev }; if (d) next[p.id] = d; else delete next[p.id]; return next; })}
                editable={!busy} accessibilityLabel={`Số tiền ứng cho ${p.name}, đồng`} />
            </View>
          ))}</Card>}

        <TextInput style={s.input} value={note} onChangeText={setNote} maxLength={500} editable={!busy} placeholder="Ghi chú (không bắt buộc), ví dụ: ứng giữa tháng 11"
          placeholderTextColor={c.inkSubtle} accessibilityLabel="Ghi chú cho lần ứng lương này" accessibilityHint="Chỉ kế toán và chủ thấy, nhân viên không thấy" />
        {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
        {H ? null : <Button title={items.length ? `Xác nhận ứng lương ${formatDong(total)} (${items.length} người)` : 'Nhập số tiền để xác nhận'} size="lg" pearl={KIEU_D} onPress={confirm}
          loading={busy} disabled={busy || !items.length} accessibilityHint="Ghi nhận khoản ứng cho từng người đã nhập tiền và gửi thông báo cho họ" />}

        <Text style={s.section} accessibilityRole="header">Chờ chuyển khoản{rows ? ` (${waiting.length})` : ''}</Text>
        {rows === null ? <StateView kind="loading" skeletonRows={2} title="Đang tải khoản ứng…" />
          : !waiting.length ? H ? <Field hue="plain"><Text style={[T.strong, { color: B.hue.plain.on }]}>Không có khoản ứng nào chờ chuyển khoản trong tháng này.</Text></Field>
          : <Card><Text style={[s.strong, { color: c.successText }]}>Không có khoản ứng nào chờ chuyển khoản trong tháng này.</Text></Card>
          : waiting.map(a => <WaitingRow key={a.id} a={a} onDone={msg => { setNotice(msg); void getAdvances(monthKey()).then(setRows).catch(() => undefined); }} />)}
        {rows && rows.length > waiting.length ? <Text style={s.hint}>{rows.length - waiting.length} khoản khác trong tháng đã ghi chuyển khoản hoặc đã trừ lương.</Text> : null}
      </ScrollView>
      {/* H: the one solid key floats over the foot of the screen, in reach of the thumb; the list keeps room under it (hs.content) */}
      {H ? <BloomDock><BloomKey big label={items.length ? `Xác nhận ứng lương ${formatDong(total)} (${items.length} người)` : 'Nhập số tiền để xác nhận'} onPress={confirm}
        loading={busy} disabled={busy || !items.length} hint="Ghi nhận khoản ứng cho từng người đã nhập tiền và gửi thông báo cho họ" /></BloomDock> : null}
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, paddingTop: sp.xs, paddingBottom: 120, gap: sp.s3 },
  gap: { gap: sp.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  // D: the state chip goes under the words; beside them it broke "1.500.000 đ · ngày 01/01/2027" in two
  stack: { flexDirection: 'column', alignItems: 'flex-start', gap: sp.xs },
  section: H ? { ...T.title, color: B.ink, marginTop: sp.sm } : { ...t.sectionTitle, color: c.ink, marginTop: sp.sm },
  strong: H ? { ...T.strong, color: B.ink } : { ...t.bodyStrong, color: c.ink },
  hint: H ? { ...T.body, color: B.mute } : { ...t.caption, color: c.inkMuted },
  error: H ? { ...T.strong, color: B.bad } : { ...t.bodyStrong, color: c.dangerText },
  input: H ? { ...T.body, color: B.ink, minHeight: 64, borderWidth: 3, borderColor: B.fieldLine, borderRadius: 24, paddingHorizontal: 18, backgroundColor: B.field }
    : { ...t.body, color: c.ink, minHeight: 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: sp.s3, backgroundColor: c.surface },
  onCard: { backgroundColor: c.canvas },
  // D: the amount role carries its own face, so no weight is set on top of it
  amount: H ? { ...T.key, width: 148, minHeight: 56, textAlign: 'right', backgroundColor: B.float, fontVariant: ['tabular-nums'] }
    : KIEU_D ? { ...t.amount, width: 140, textAlign: 'right', backgroundColor: c.canvas } : { width: 140, textAlign: 'right', fontWeight: '600', fontVariant: ['tabular-nums'] },
  person: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, minHeight: H ? 76 : 64, paddingHorizontal: sp.s3, paddingVertical: sp.sm },
  picked: { backgroundColor: H ? B.hue.violet.bg : c.navyTint },
  line: H ? { borderTopWidth: 4, borderTopColor: B.ground } : KIEU_D ? { borderTopWidth: 3, borderTopColor: c.canvas } : { borderTopWidth: 1, borderTopColor: c.line },
});

// H only (B270-3o): the request field and the room the floating plate needs under the list
const hs = StyleSheet.create({
  content: { paddingBottom: 168 },
  gap: { gap: 10 },
  figures: { fontVariant: ['tabular-nums'] },
  grow: { flex: 1 },
  grow2: { flex: 2 },
  onPick: { color: B.hue.violet.on },
  onPickMute: { color: B.hue.violet.mute },
  input: { ...T.body, color: B.ink, minHeight: 64, borderWidth: 3, borderColor: B.fieldLine, borderRadius: 24, paddingHorizontal: 18, backgroundColor: B.float },
  // an error on the field: only its words are coloured, on a white plate so they read
  bad: { ...T.strong, color: B.bad, backgroundColor: B.float, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
});
