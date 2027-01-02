import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import uuid from 'react-native-uuid';
import { Check } from 'lucide-react-native';
import { Button, ScreenHeader, Sheet, StateView } from '../components/ui';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { sendError } from '../utils/receiptPhoto';
import { vnd } from '../api/finance';
import { CashFlow, filterFlow, FLOW_TAGS, FlowFilter, FlowLine, FlowTag, getCashFlow, suggestTag, tagFlowLine, untagged, untaggedDay } from '../api/cashFlow';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';
import { MOI, Page, Board, Band, Block, Key, tx, look } from '../components/desk/desk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): "Đúng hết" is the screen's pearl button (else "Mở ngày …"); a filter not chosen is a mist
// pill; a line still to sort is told by its ground and its words, with no outline.
const KIEU_D = UI_KIEU === 'd';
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
  const [past, setPast] = useState<FlowLine[]>([]); // the day before, for "sorted like last time" (vòng 2, C7)

  const load = useCallback((d: string) => {
    getCashFlow(d).then(f => { setFlow(f); setError(null); }).catch(setError).finally(() => setRefreshing(false));
    getCashFlow(vnDay(Date.parse(d) - 86400000)).then(f => setPast(f.lines), () => setPast([]));
  }, []);
  useFocusEffect(useCallback(() => { load(day); }, [load, day]));
  useEffect(() => {
    // F2a (B258): Hôm nay's "Phân loại" also sends the day that still has a line to sort
    const asked = route?.params?.day;
    if (typeof asked === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today && asked !== day) { setFlow(null); setDay(asked); }
    if (route?.params?.filter) setFilter(route.params.filter);
    if (route?.params?.filter || asked) navigation.setParams?.({ filter: undefined, day: undefined });
  }, [route?.params?.filter, route?.params?.day, navigation]);

  const step = (days: number) => { const next = vnDay(Date.parse(day) + days * 86400000); if (next <= today) { setFlow(null); setDay(next); } };
  const put = async (line: FlowLine, tag: FlowTag | null, id: string) => {
    const r = await tagFlowLine(id, line, tag);
    setFlow(f => f && { ...f, lines: f.lines.map(l => l.id === r.lineId ? { ...l, tag: r.tag } : l) });
  };
  const choose = async (tag: FlowTag | null) => {
    if (!open || busy) return;
    setBusy(true);
    try {
      await put(open, tag, tapId.current);
      hapticFeedback.success();
      setOpen(null);
    } catch (e) { setError(sendError(e, 'Chưa phân loại được')); } finally { setBusy(false); }
  };
  // "Đúng" on one line, or "Đúng hết": the suggested tags, one line after the other (each line its own tap id)
  const accept = async (items: { line: FlowLine; tag: FlowTag }[]) => {
    if (busy) return;
    setBusy(true);
    try {
      for (const x of items) await put(x.line, x.tag, String(uuid.v4()));
      hapticFeedback.success();
    } catch (e) { setError(sendError(e, 'Chưa phân loại được')); } finally { setBusy(false); }
  };
  const history = [...(flow?.lines || []), ...past];
  const sure = (flow?.lines || []).flatMap(l => { const tag = suggestTag(l, history); return tag ? [{ line: l, tag }] : []; });
  const sugOf = (l: FlowLine) => sure.find(x => x.line.id === l.id)?.tag;

  const lines = flow ? filterFlow(flow.lines, filter) : [];
  const next = filter === 'untagged' ? untaggedDay(flow, day) : null;
  const sum = (dir: 'IN' | 'OUT') => (flow?.lines || []).filter(l => l.direction === dir).reduce((a, l) => a + Number(l.amount || 0), 0);
  // Hướng mới (B270-3, components/desk): the board is the count still to sort and is itself that filter; Thu and Chi are the
  // day's two figures and the two other filters; the day reads as one page of a ledger (hour, words, signed amount); the
  // keys that step a day, and "Đúng hết", stand on the deck under the thumb.
  if (MOI) {
    const left = (flow?.lines || []).filter(untagged).length, sorting = filter === 'untagged';
    return (
      <>
        <Page title="Dòng tiền" guide="CashFlow" tab
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(day); }} tintColor={look.ink} />}
          deck={<>
            {sure.length > 1 ? <Key big tone="main" label={`Đúng hết (${sure.length} dòng)`} loading={busy} onPress={() => void accept(sure)} a11y={`Đúng hết, phân loại ${sure.length} dòng theo gợi ý`} /> : null}
            <View style={s.stepper}>
              <Key label="‹ Trước" onPress={() => step(-1)} a11y="Ngày trước" style={s.stepKey} />
              <Text style={s.stepDay}>{dayWords(day, today)}</Text>
              <Key label="Sau ›" onPress={() => step(1)} disabled={day >= today} a11y="Ngày sau" style={s.stepKey} />
            </View>
          </>}>
          <Board tone={left ? 'live' : flow ? 'rest' : 'plain'} top={`Ngày ${dayWords(day, today).toLowerCase()}`} figure={left ? String(left) : null} tail={left ? ' dòng' : null}
            word={flow && !left ? 'Đã phân loại hết' : 'Chưa phân loại'} note={sorting ? 'Đang chỉ hiện dòng chưa phân loại. Chạm để bỏ lọc.' : left ? 'Chạm để chỉ xem các dòng này.' : null}
            onPress={() => setFilter(sorting ? 'all' : 'untagged')} a11y={`Lọc Chưa phân loại${sorting ? ', đang chọn' : ''}`} />
          <Band compact role="tab" on={filter === 'in'} title="Thu" value={`+${vnd(sum('IN'))}`} good bigValue onPress={() => setFilter(filter === 'in' ? 'all' : 'in')} a11y={`Lọc Thu${filter === 'in' ? ', đang chọn' : ''}`} />
          <Band compact role="tab" on={filter === 'out'} title="Chi" value={`−${vnd(sum('OUT'))}`} bigValue onPress={() => setFilter(filter === 'out' ? 'all' : 'out')} a11y={`Lọc Chi${filter === 'out' ? ', đang chọn' : ''}`} />
          {error && !flow ? <StateView kind="error" error={error} onRetry={() => load(day)} />
            : !flow ? <StateView kind="loading" title="Đang tải dòng tiền…" />
            : !lines.length ? <Block>
              <Text style={tx.body}>{!sorting ? 'Chưa có dòng tiền nào.' : next ? `Ngày này đã phân loại hết. Còn dòng chưa phân loại ngày ${dayWords(next, today)}.` : 'Ngày này đã phân loại hết.'}</Text>
              {next ? <Key big tone={sure.length < 2 ? 'main' : 'plain'} label={`Mở ngày ${dayWords(next, today)}`} onPress={() => { setFlow(null); setDay(next); }} /> : null}
            </Block>
            : lines.map(l => (
              <Band key={`${l.source}-${l.id}`} left={l.time || ''} title={l.text || '—'} sub={l.source === 'BANK' ? 'ACB' : 'Tiền mặt'} value={`${l.direction === 'IN' ? '+' : '−'}${vnd(l.amount)}`}
                good={l.direction === 'IN'} tone={untagged(l) ? 'mark' : 'plain'} onPress={l.canTag ? () => { tapId.current = String(uuid.v4()); setOpen(l); } : undefined}
                a11y={`${l.direction === 'IN' ? 'Thu' : 'Chi'} ${vnd(l.amount)}, ${l.text || ''}${untagged(l) ? ', chưa phân loại, chạm để phân loại' : tagLabel(l.tag) ? `, ${tagLabel(l.tag)}` : ''}`}>
                {sugOf(l) ? <View style={s.sug}>
                  <View style={s.sugWords}><Text style={tx.strong}>Gợi ý: {tagLabel(sugOf(l))}</Text><Text style={tx.hint}>Sai thì chạm dòng để chọn loại khác</Text></View>
                  <Key label="Đúng" disabled={busy} onPress={() => void accept([{ line: l, tag: sugOf(l)! }])} a11y={`Đúng, ${tagLabel(sugOf(l))}`} style={s.yes} />
                </View>
                : l.canTag ? <Text style={untagged(l) ? tx.strong : tx.mute}>{tagLabel(l.tag) || 'Chưa phân loại · chạm để chọn'}</Text> : null}
              </Band>
            ))}
          {error && flow ? <Block><Text style={tx.bad} accessibilityRole="alert">{typeof error === 'string' ? error : 'Chưa tải được, kéo xuống để thử lại.'}</Text></Block> : null}
        </Page>
        <Sheet visible={!!open} onClose={() => setOpen(null)} title="Khoản chi này là gì?" closeLabel="Đóng">
          {open ? <Text style={[tx.body, s.sheetGap]}>{vnd(open.amount)} · {open.text || ''}</Text> : null}
          <View style={s.tagKeys}>
            {FLOW_TAGS.map(tg => <Key key={tg.tag} big role="radio" label={tg.label} on={open?.tag === tg.tag} disabled={busy} onPress={() => choose(tg.tag)} />)}
            {open?.tag ? <Key label="Bỏ phân loại" disabled={busy} onPress={() => choose(null)} /> : null}
          </View>
        </Sheet>
      </>
    );
  }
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
          <View style={s.total}><Text style={s.label}>Thu</Text><Text style={[s.figure, { color: c.successText }]}>+{vnd(sum('IN'))}</Text></View>
          <View style={s.total}><Text style={s.label}>Chi</Text><Text style={s.figure}>−{vnd(sum('OUT'))}</Text></View>
        </View>
        <View style={s.filters} accessibilityRole="tablist">
          {FILTERS.map(f => <Button key={f.key} title={f.title} variant={filter === f.key ? 'primary' : 'secondary'} style={[s.filter, KIEU_D && filter !== f.key && s.filterOff]}
            onPress={() => setFilter(filter === f.key ? 'all' : f.key)} accessibilityLabel={`Lọc ${f.title}${filter === f.key ? ', đang chọn' : ''}`} />)}
        </View>
        {sure.length > 1 ? <Button title={`Đúng hết (${sure.length} dòng)`} size="lg" pearl={KIEU_D && UI_HUONG !== 'h' ? Check : undefined} loading={busy} onPress={() => void accept(sure)}
          accessibilityLabel={`Đúng hết, phân loại ${sure.length} dòng theo gợi ý`} /> : null}
        {error && !flow ? <StateView kind="error" error={error} onRetry={() => load(day)} />
          : !flow ? <StateView kind="loading" title="Đang tải dòng tiền…" />
          : !lines.length ? <View style={s.emptyBox}>
            <Text style={s.empty}>{filter !== 'untagged' ? 'Chưa có dòng tiền nào.' : next ? `Ngày này đã phân loại hết. Còn dòng chưa phân loại ngày ${dayWords(next, today)}.` : 'Ngày này đã phân loại hết.'}</Text>
            {next ? <Button title={`Mở ngày ${dayWords(next, today)}`} size="lg" pearl={KIEU_D && UI_HUONG !== 'h' && sure.length < 2} onPress={() => { setFlow(null); setDay(next); }} /> : null}
          </View>
          : lines.map(l => (
            <Pressable key={`${l.source}-${l.id}`} onPress={l.canTag ? () => { tapId.current = String(uuid.v4()); setOpen(l); } : undefined}
              style={[s.line, untagged(l) && s.needs]} accessibilityRole={l.canTag ? 'button' : undefined}
              accessibilityLabel={`${l.direction === 'IN' ? 'Thu' : 'Chi'} ${vnd(l.amount)}, ${l.text || ''}${untagged(l) ? ', chưa phân loại, chạm để phân loại' : tagLabel(l.tag) ? `, ${tagLabel(l.tag)}` : ''}`}>
              <View style={s.lineTop}>
                <Text style={s.time}>{l.time || ''} · {l.source === 'BANK' ? 'ACB' : 'Tiền mặt'}</Text>
                <Text style={[s.amount, l.direction === 'IN' && { color: c.successText }]}>{l.direction === 'IN' ? '+' : '−'}{vnd(l.amount)}</Text>
              </View>
              <Text style={s.text} numberOfLines={2}>{l.text || '—'}</Text>
              {sugOf(l) ? <View style={s.sug}>
                <View style={s.sugWords}><Text style={s.sugText}>Gợi ý: {tagLabel(sugOf(l))}</Text><Text style={s.time}>Sai thì chạm dòng để chọn loại khác</Text></View>
                <Button title="Đúng" size="sm" disabled={busy} onPress={() => void accept([{ line: l, tag: sugOf(l)! }])} accessibilityLabel={`Đúng, ${tagLabel(sugOf(l))}`} />
              </View>
              : l.canTag ? <Text style={[s.tag, untagged(l) && { color: c.warningText }]}>{tagLabel(l.tag) || 'Chưa phân loại · chạm để chọn'}</Text> : null}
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
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, gap: sp.s3 },
  days: { flexDirection: 'row', alignItems: 'center', gap: sp.s3 },
  dayBtn: { minWidth: 56 },
  day: { ...t.sectionTitle, color: c.ink, flex: 1, textAlign: 'center' },
  // one row each, label left and the whole amount right: two half-width cards cut a long amount (L2)
  totals: { gap: sp.xs },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: sp.s3, paddingHorizontal: sp.s3, paddingVertical: sp.sm, borderRadius: theme.radius.card, backgroundColor: c.surface },
  label: { ...t.caption, color: c.inkMuted },
  figure: { ...t.figure, color: c.ink },
  filters: { flexDirection: 'row', gap: sp.xs, flexWrap: 'wrap' },
  filter: { flexGrow: 1 },
  filterOff: { backgroundColor: c.surface, borderColor: c.surface },
  empty: { ...t.bodyLg, color: c.inkMuted, paddingVertical: sp.lg, textAlign: 'center' },
  emptyBox: { gap: sp.s3 },
  line: { padding: sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface, gap: 4, minHeight: 56 },
  needs: KIEU_D ? { backgroundColor: c.warningTint } : { borderWidth: 2, borderColor: c.warningText, backgroundColor: c.warningTint },
  lineTop: { flexDirection: 'row', justifyContent: 'space-between', gap: sp.s3 },
  time: { ...t.caption, color: c.inkMuted },
  amount: { ...t.amount, color: c.ink },
  text: { ...t.bodyLg, color: c.ink },
  tag: { ...t.bodyStrong, fontSize: 17, color: c.inkMuted },
  sug: { flexDirection: 'row', alignItems: 'center', gap: sp.s3 },
  sugWords: { flex: 1, minWidth: 0, gap: 2 },
  sugText: { ...t.bodyStrong, fontSize: 18, color: c.ink },
  error: { ...t.bodyStrong, fontSize: 17, color: c.dangerText },
  sheetLine: { ...t.bodyLg, color: c.ink, marginBottom: sp.s3 },
  tags: { gap: sp.xs },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepKey: { minWidth: 112 },
  stepDay: { ...tx.strong, flex: 1, textAlign: 'center' },
  yes: { minWidth: 104 },
  sheetGap: { marginBottom: 12 },
  tagKeys: { gap: 10 },
});
