import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { theme } from '../theme';
import { Button, Card, ScreenHeader, StateView, Skeleton, errorStatus } from '../components/ui';
import { hapticFeedback } from '../utils/haptics';
import { formatVnTime } from '../components/DatePickerModal';
import {
  Adjustment, canDecide, cashTotals, CashRow, decideAdjustment, getAccountingTasks, getCashBalance, getMonthSummary, getPendingAdjustments,
  monthKey, OpenFigures, rejectError, signedVnd, TaskGroup, vnd,
} from '../api/finance';

const c = theme.colors, b = theme.brand;
type Me = { id: string | null; role: string | null };
type Load<T> = { ok: true; value: T } | { ok: false; error: unknown } | null;
const settle = <T,>(p: Promise<T>): Promise<Load<T>> => p.then(value => ({ ok: true as const, value }), error => ({ ok: false as const, error }));

/** One payroll adjustment: who, which period, before → after, reason; Duyệt / Từ chối (with a reason) for SUPER_ADMIN. */
export function AdjustmentCard({ a, me, onDone }: { a: Adjustment; me: Me; onDone: (id: string, msg: string) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mayDecide = canDecide(a, me);
  const who = `${a.employeeName || 'Nhân viên'}${a.periodName ? ` · ${a.periodName}` : ''}`;
  const act = async (decision: 'approve' | 'reject') => {
    setError(null);
    if (decision === 'reject') {
      if (!rejecting) { setRejecting(true); return; }
      const e = rejectError(note); if (e) { setError(e); return; }
    }
    setBusy(decision);
    try {
      await decideAdjustment(a.id, decision, decision === 'reject' ? note.trim() : undefined);
      hapticFeedback.success();
      onDone(a.id, decision === 'approve' ? `Đã duyệt điều chỉnh của ${a.employeeName || 'nhân viên'}.` : `Đã từ chối điều chỉnh của ${a.employeeName || 'nhân viên'}.`);
    } catch (e: any) {
      setError(e?.response?.data?.error || (errorStatus(e) ? `Máy chủ trả ${errorStatus(e)}.` : 'Không có mạng, thử lại.'));
    } finally { setBusy(null); }
  };
  return (
    <Card style={s.gap} accessibilityLabel={`Điều chỉnh lương ${who}, ${signedVnd(a.deltaNetSalary)} đồng`}>
      <View style={s.rowBetween}>
        <Text style={[s.strong, { flex: 1 }]}>{who}</Text>
        <Text style={[s.money, { color: a.deltaNetSalary >= 0 ? c.successText : c.dangerText }]}>{signedVnd(a.deltaNetSalary)}</Text>
      </View>
      <Text style={s.hint}>Thực nhận {vnd(a.originalNetSalary, false)} → {vnd(a.proposedNetSalary, false)} · {a.requesterName || 'kế toán'} lập lúc {formatVnTime(a.createdAt)}</Text>
      <Text style={s.body}>"{a.reason}"</Text>
      {rejecting ? (
        <TextInput style={s.input} value={note} onChangeText={setNote} multiline maxLength={500} placeholder="Lý do từ chối (ít nhất 5 ký tự)" placeholderTextColor={c.inkSubtle} accessibilityLabel="Lý do từ chối" />
      ) : null}
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      {mayDecide ? (
        <View style={s.actions}>
          <Button title={rejecting ? 'Gửi từ chối' : 'Từ chối'} variant="outline" style={{ flex: 1 }} onPress={() => act('reject')} loading={busy === 'reject'} disabled={!!busy} accessibilityLabel={`${rejecting ? 'Gửi từ chối' : 'Từ chối'} điều chỉnh của ${a.employeeName || 'nhân viên'}`} />
          <Button title="Duyệt" style={{ flex: 1 }} onPress={() => act('approve')} loading={busy === 'approve'} disabled={!!busy} accessibilityLabel={`Duyệt điều chỉnh của ${a.employeeName || 'nhân viên'}`} />
        </View>
      ) : <Text style={s.hint}>{me.role === 'SUPER_ADMIN' ? 'Bạn lập yêu cầu này nên không tự duyệt được.' : 'Chờ chủ (SUPER_ADMIN) duyệt.'}</Text>}
    </Card>
  );
}

export function MonthTiles({ cash, open }: { cash: CashRow[]; open: OpenFigures | null }) {
  const t = cashTotals(cash);
  const tiles: [string, string, string, string][] = [
    ['Thu tháng này', vnd(t.in, false), c.successTint, c.successText],
    ['Chi tháng này', vnd(t.out, false), c.dangerTint, c.dangerText],
    ['Còn phải thu', vnd(open?.receivable, false), b.blueTint, b.blue],
    [`Còn phải trả${open?.overdue ? ` · ${open.overdue} quá hạn` : ''}`, vnd(open?.payable, false), c.warningTint, c.warningText],
  ];
  return (
    <View style={s.tiles}>
      {tiles.map(([k, v, bg, fg]) => (
        <View key={k} style={[s.tile, { backgroundColor: bg }]} accessible accessibilityLabel={`${k}: ${v} đồng`}>
          <Text style={[s.tileKey, { color: fg }]}>{k}</Text><Text style={s.tileVal}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

export function TaskGroups({ groups }: { groups: TaskGroup[] }) {
  if (!groups.length) return <Card><Text style={[s.strong, { color: c.successText }]}>Không có việc kế toán nào đang chờ.</Text></Card>;
  return (
    <Card padding="xs">
      {groups.map((g, i) => (
        <View key={g.id} style={[s.task, i > 0 && s.taskLine]} accessible accessibilityLabel={`${g.title}: ${g.total}`}>
          <View style={s.count}><Text style={s.countText}>{g.total}</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.strong}>{g.title}</Text>
            {g.items[0] ? <Text style={s.hint} numberOfLines={1}>Gần nhất: {g.items[0].title}{g.items[0].amount ? ` · ${vnd(g.items[0].amount, false)}` : ''}</Text> : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

export default function FinanceScreen({ navigation }: any) {
  const [me, setMe] = useState<Me>({ id: null, role: null });
  const [balance, setBalance] = useState<Load<string | null>>(null);
  const [summary, setSummary] = useState<Load<{ cash: CashRow[]; open: OpenFigures | null }>>(null);
  const [tasks, setTasks] = useState<Load<TaskGroup[]>>(null);
  const [adj, setAdj] = useState<Load<Adjustment[]>>(null);
  const [done, setDone] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { const raw = await AsyncStorage.getItem('user'); const u = raw ? JSON.parse(raw) : null; setMe({ id: u?.id || null, role: u?.role ? String(u.role).toUpperCase() : null }); } catch {}
    const [bl, sm, tk, ad] = await Promise.all([settle(getCashBalance()), settle(getMonthSummary(monthKey())), settle(getAccountingTasks()), settle(getPendingAdjustments())]);
    setBalance(bl); setSummary(sm); setTasks(tk); setAdj(ad); setUpdated(Date.now()); setRefreshing(false);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onDone = (id: string, msg: string) => { setDone(msg); setAdj(prev => (prev?.ok ? { ok: true, value: prev.value.filter(a => a.id !== id) } : prev)); };
  const denied = [balance, summary, tasks].every(x => x && !x.ok && errorStatus((x as any).error) === 403);
  const month = monthKey().split('-');

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader title="Kế toán nhanh" subtitle={`Tháng ${Number(month[1])}/${month[0]} · chỉ xem, trừ duyệt lương`} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={c.navy} />}>
        {denied ? <StateView kind="noPermission" title="Chỉ Kế toán và chủ được xem" message="Tài khoản của bạn không có quyền kế toán." action={{ label: 'Quay lại', onPress: () => navigation.goBack() }} /> : <>
          <Card style={{ gap: 4 }}>
            <Text style={s.hint}>Số dư Sổ quỹ ACB (tính từ số dư đầu kỳ)</Text>
            {balance === null ? <Skeleton height={38} borderRadius={theme.radius.control} />
              : !balance.ok ? <Text style={s.error}>Chưa tải được số dư.</Text>
              : balance.value === null ? <Text style={s.body}>Chưa thiết lập số dư đầu kỳ (làm trên web Kế toán › Sổ quỹ).</Text>
              : <Text style={s.balance} accessibilityLabel={`Số dư ${vnd(balance.value)}`}>{vnd(balance.value)}</Text>}
            {updated ? <Text style={s.hint}>Cập nhật {formatVnTime(updated)}</Text> : null}
          </Card>

          {summary === null ? <Skeleton height={140} borderRadius={theme.radius.card} />
            : summary.ok ? <MonthTiles cash={summary.value.cash} open={summary.value.open} /> : <Text style={s.error}>Chưa tải được số liệu tháng.</Text>}

          <Text style={s.section} accessibilityRole="header">Điều chỉnh lương chờ {me.role === 'SUPER_ADMIN' ? 'bạn ' : ''}duyệt{adj?.ok ? ` (${adj.value.length})` : ''}</Text>
          {done ? <Text style={[s.strong, { color: c.successText }]} accessibilityRole="alert">{done}</Text> : null}
          {adj === null ? <Skeleton height={140} borderRadius={theme.radius.card} />
            : !adj.ok ? <StateView kind={errorStatus(adj.error) === 403 ? 'noPermission' : 'error'} error={adj.error} title="Không tải được điều chỉnh lương" onRetry={load} />
            : adj.value.length === 0 ? <Card><Text style={[s.strong, { color: c.successText }]}>Không còn điều chỉnh nào chờ duyệt.</Text></Card>
            : adj.value.map(a => <AdjustmentCard key={a.id} a={a} me={me} onDone={onDone} />)}

          <Text style={s.section} accessibilityRole="header">Việc kế toán đang có</Text>
          {tasks === null ? <Skeleton height={120} borderRadius={theme.radius.card} />
            : tasks.ok ? <TaskGroups groups={tasks.value} /> : <Text style={s.error}>Chưa tải được việc kế toán.</Text>}
          <Text style={s.hint}>Ghi sổ, đối soát và sửa hồ sơ vẫn làm trên web Kế toán.</Text>
        </>}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  gap: { gap: theme.spacing.sm },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  body: { ...theme.typography.body, color: c.ink },
  strong: { ...theme.typography.bodyStrong, color: c.ink },
  error: { ...theme.typography.bodyStrong, color: c.dangerText },
  section: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  balance: { fontSize: 28, lineHeight: 36, fontWeight: '700', color: c.navy, fontVariant: ['tabular-nums'] },
  money: { ...theme.typography.bodyStrong, fontVariant: ['tabular-nums'] },
  rowBetween: { flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm },
  actions: { flexDirection: 'row', gap: theme.spacing.sm },
  input: { ...theme.typography.body, color: c.ink, minHeight: 72, textAlignVertical: 'top', borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, padding: theme.spacing.s3, backgroundColor: c.surface },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  tile: { flexBasis: '47%', flexGrow: 1, borderRadius: theme.radius.control, padding: theme.spacing.s3, gap: 2 },
  tileKey: { ...theme.typography.captionBold },
  tileVal: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: c.ink, fontVariant: ['tabular-nums'] },
  task: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, padding: theme.spacing.s3, minHeight: 56 },
  taskLine: { borderTopWidth: 1, borderTopColor: c.line },
  count: { minWidth: 32, height: 32, borderRadius: 10, paddingHorizontal: 6, backgroundColor: c.warningTint, alignItems: 'center', justifyContent: 'center' },
  countText: { ...theme.typography.bodyStrong, color: c.warningText },
});
