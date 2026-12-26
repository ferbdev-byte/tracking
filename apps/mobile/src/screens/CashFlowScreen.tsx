import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import uuid from 'react-native-uuid';
import { Button, ScreenHeader, Sheet, StateView } from '../components/ui';
import { theme } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { vnd } from '../api/finance';
import { CashFlow, filterFlow, FLOW_TAGS, FlowFilter, FlowLine, FlowTag, getCashFlow, tagFlowLine, untagged } from '../api/cashFlow';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const FILTERS: { key: FlowFilter; title: string }[] = [{ key: 'in', title: 'Thu' }, { key: 'out', title: 'Chi' }, { key: 'untagged', title: 'Chưa phân loại' }];
const tagLabel = (tag?: FlowTag | null) => FLOW_TAGS.find(x => x.tag === tag)?.label;
const vnDay = (ms: number) => new Date(ms + 7 * 3600000).toISOString().slice(0, 10);
const dayWords = (day: string, today: string) => day === today ? 'Hôm nay' : `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Dòng tiền (đề xuất B240f, kế toán): the day's money in and out as it arrives; one tap on a line sorts it (B242 tags). */
export default function CashFlowScreen({ navigation, route }: any) {
  const today = vnDay(Date.now());
  const [day, setDay] = useState(today);
  const [flow, setFlow] = useState<CashFlow | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState<FlowFilter>('all');
  const [open, setOpen] = useState<FlowLine | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const tapId = useRef<string>('');

  const load = useCallback((d: string) => {
    getCashFlow(d).then(f => { setFlow(f); setError(null); }).catch(setError).finally(() => setRefreshing(false));
  }, []);
  useFocusEffect(useCallback(() => { load(day); }, [load, day]));
  useEffect(() => {
    if (route?.params?.filter) { setFilter(route.params.filter); navigation.setParams?.({ filter: undefined }); }
  }, [route?.params?.filter, navigation]);

  const step = (days: number) => { const next = vnDay(Date.parse(day) + days * 86400000); if (next <= today) { setFlow(null); setDay(next); } };
  const choose = async (tag: FlowTag | null) => {
    if (!open || busy) return;
    setBusy(true);
    try {
      const r = await tagFlowLine(tapId.current, open, tag);
      hapticFeedback.success();
      setFlow(f => f && { ...f, lines: f.lines.map(l => l.id === r.lineId ? { ...l, tag: r.tag } : l) });
      setOpen(null);
    } catch (e) { setError(sendError(e, 'Chưa phân loại được')); } finally { setBusy(false); }
  };

  const lines = flow ? filterFlow(flow.lines, filter) : [];
  const sum = (dir: 'IN' | 'OUT') => (flow?.lines || []).filter(l => l.direction === dir).reduce((a, l) => a + Number(l.amount || 0), 0);
  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <ScreenHeader guide="CashFlow" title="Dòng tiền" inset={false} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 40 }]} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(day); }} tintColor={c.navy} />}>
        <View style={s.days}>
          <Button title="‹" variant="secondary" onPress={() => step(-1)} accessibilityLabel="Ngày trước" style={s.dayBtn} />
          <Text style={s.day}>{dayWords(day, today)}</Text>
          <Button title="›" variant="secondary" onPress={() => step(1)} disabled={day >= today} accessibilityLabel="Ngày sau" style={s.dayBtn} />
        </View>
        <View style={s.totals}>
          <View style={s.total}><Text style={s.label}>Thu</Text><Text style={[s.figure, { color: c.successText }]} numberOfLines={1} adjustsFontSizeToFit>+{vnd(sum('IN'))}</Text></View>
          <View style={s.total}><Text style={s.label}>Chi</Text><Text style={s.figure} numberOfLines={1} adjustsFontSizeToFit>−{vnd(sum('OUT'))}</Text></View>
        </View>
        <View style={s.filters} accessibilityRole="tablist">
          {FILTERS.map(f => <Button key={f.key} title={f.title} variant={filter === f.key ? 'primary' : 'secondary'} style={s.filter}
            onPress={() => setFilter(filter === f.key ? 'all' : f.key)} accessibilityLabel={`Lọc ${f.title}${filter === f.key ? ', đang chọn' : ''}`} />)}
        </View>
        {error && !flow ? <StateView kind="error" error={error} onRetry={() => load(day)} />
          : !flow ? <StateView kind="loading" title="Đang tải dòng tiền…" />
          : !lines.length ? <Text style={s.empty}>{filter === 'untagged' ? 'Ngày này đã phân loại hết.' : 'Chưa có dòng tiền nào.'}</Text>
          : lines.map(l => (
            <Pressable key={`${l.source}-${l.id}`} onPress={l.canTag ? () => { tapId.current = String(uuid.v4()); setOpen(l); } : undefined}
              style={[s.line, untagged(l) && s.needs]} accessibilityRole={l.canTag ? 'button' : undefined}
              accessibilityLabel={`${l.direction === 'IN' ? 'Thu' : 'Chi'} ${vnd(l.amount)}, ${l.text || ''}${untagged(l) ? ', chưa phân loại, chạm để phân loại' : tagLabel(l.tag) ? `, ${tagLabel(l.tag)}` : ''}`}>
              <View style={s.lineTop}>
                <Text style={s.time}>{l.time || ''} · {l.source === 'BANK' ? 'ACB' : 'Tiền mặt'}</Text>
                <Text style={[s.amount, l.direction === 'IN' && { color: c.successText }]}>{l.direction === 'IN' ? '+' : '−'}{vnd(l.amount)}</Text>
              </View>
              <Text style={s.text} numberOfLines={2}>{l.text || '—'}</Text>
              {l.canTag ? <Text style={[s.tag, untagged(l) && { color: c.warningText }]}>{tagLabel(l.tag) || 'Chưa phân loại · chạm để chọn'}</Text> : null}
            </Pressable>
          ))}
        {error && flow ? <Text style={s.error} accessibilityRole="alert">{typeof error === 'string' ? error : 'Chưa tải được, kéo xuống để thử lại.'}</Text> : null}
      </ScrollView>
      <Sheet visible={!!open} onClose={() => setOpen(null)} title="Khoản chi này là gì?" closeLabel="Đóng">
        {open ? <Text style={s.sheetLine}>{vnd(open.amount)} · {open.text || ''}</Text> : null}
        <View style={s.tags}>
          {FLOW_TAGS.map(x => <Button key={x.tag} title={x.label} size="lg" variant={open?.tag === x.tag ? 'primary' : 'secondary'} disabled={busy} onPress={() => choose(x.tag)} />)}
          {open?.tag ? <Button title="Bỏ phân loại" variant="ghost" disabled={busy} onPress={() => choose(null)} /> : null}
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: sp.md, gap: sp.s3 },
  days: { flexDirection: 'row', alignItems: 'center', gap: sp.s3 },
  dayBtn: { minWidth: 56 },
  day: { ...t.sectionTitle, color: c.ink, flex: 1, textAlign: 'center' },
  totals: { flexDirection: 'row', gap: sp.s3 },
  total: { flex: 1, padding: sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface },
  label: { ...t.caption, color: c.inkMuted },
  figure: { ...t.figure, color: c.ink },
  filters: { flexDirection: 'row', gap: sp.xs, flexWrap: 'wrap' },
  filter: { flexGrow: 1 },
  empty: { ...t.bodyLg, color: c.inkMuted, paddingVertical: sp.lg, textAlign: 'center' },
  line: { padding: sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface, gap: 4, minHeight: 56 },
  needs: { borderWidth: 2, borderColor: c.warningText, backgroundColor: c.warningTint },
  lineTop: { flexDirection: 'row', justifyContent: 'space-between', gap: sp.s3 },
  time: { ...t.caption, color: c.inkMuted },
  amount: { ...t.amount, color: c.ink },
  text: { ...t.bodyLg, color: c.ink },
  tag: { ...t.bodyStrong, fontSize: 17, color: c.inkMuted },
  error: { ...t.bodyStrong, fontSize: 17, color: c.dangerText },
  sheetLine: { ...t.bodyLg, color: c.ink, marginBottom: sp.s3 },
  tags: { gap: sp.xs },
});
