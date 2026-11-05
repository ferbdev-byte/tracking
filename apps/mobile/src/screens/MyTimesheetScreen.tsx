import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import { Card, ScreenHeader, StateView, Skeleton } from '../components/ui';
import { hapticFeedback } from '../utils/haptics';
import {
  calendarCells, DAY_LABEL, DayState, dayTitle, hours, initialDay, monthRange, shiftMonth, TimesheetDay, TimesheetSummary, vnToday,
} from '../utils/myTimesheet';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const c = theme.colors;
// Day states are real states, so they keep status colours (small calendar cells). "Quên kết ca" is the only light cell
// with danger text so it never reads like an ordinary day off.
export const DAY_COLOR: Record<DayState, { bg: string; fg: string }> = {
  ok: { bg: c.successText, fg: c.onNavy }, late: { bg: c.warningTint, fg: c.warningText }, leave: { bg: c.navy, fg: c.onNavy },
  absent: { bg: c.dangerText, fg: c.onNavy }, forgot: { bg: c.dangerTint, fg: c.dangerText }, off: { bg: c.surfaceSunken, fg: c.inkMuted }, future: { bg: c.surface, fg: c.inkSubtle },
};

interface Data { summary: TimesheetSummary | null; details: TimesheetDay[] }

/** The month in figures: a hairline 3 × 2 grid (no tinted boxes); a small dot in the day colour links each figure to the calendar. */
export function SummaryTiles({ s }: { s: TimesheetSummary | null }) {
  const t: [string, string, string][] = [
    ['Ngày công', String(s?.totalWorkDays ?? 0), DAY_COLOR.ok.bg],
    ['Đi trễ', String(s?.lateCount ?? 0), c.warningText],
    ['Tăng ca', s?.totalOvertimeHours ? `${(Math.round(s.totalOvertimeHours * 10) / 10).toLocaleString('vi-VN')}h` : '0h', c.inkSubtle],
    ['Nghỉ phép', String(s?.approvedLeaveDays ?? 0), DAY_COLOR.leave.bg],
    ['Vắng', String(s?.unauthorizedLeaveDays ?? 0), DAY_COLOR.absent.bg],
    ['Quên kết ca', String(s?.forgotEndShiftDays ?? 0), DAY_COLOR.forgot.fg],
  ];
  return (
    <View style={st.tiles}>
      {t.map(([k, v, dot], i) => (
        <View key={k} style={[st.tile, i % 3 > 0 && st.tileLeft, i > 2 && st.tileTop]} accessible accessibilityLabel={`${k}: ${v}`}>
          <View style={st.tileHead}><View style={[st.tileDot, { backgroundColor: dot }]} /><Text style={st.tileKey} numberOfLines={1}>{k}</Text></View>
          <Text style={st.tileVal}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

export default function MyTimesheetScreen({ navigation }: any) {
  const t = vnToday();
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [day, setDay] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (y: number, m: number) => {
    const range = monthRange(y, m);
    if (!range) return;
    setError(null);
    try {
      const token = await getAuthToken();
      const res = await axios.get(`${API_URL}/api/v1/me/timesheet`, { headers: { Authorization: `Bearer ${token}` }, params: range, timeout: 30000 });
      const details: TimesheetDay[] = res.data?.details || [];
      setData({ summary: res.data?.summary?.[0] || null, details });
      setDay(d => (d && d.startsWith(`${y}-${String(m).padStart(2, '0')}`) ? d : initialDay(y, m, details)));
    } catch (e) { setError(e); } finally { setRefreshing(false); }
  }, []);
  useEffect(() => { setData(null); setDay(null); load(ym.y, ym.m); }, [ym, load]);

  const go = (by: number) => { hapticFeedback.selection(); setYm(shiftMonth(ym.y, ym.m, by)); };
  const canNext = !!monthRange(shiftMonth(ym.y, ym.m, 1).y, shiftMonth(ym.y, ym.m, 1).m);
  const cells = data ? calendarCells(ym.y, ym.m, data.details) : [];
  const sel = day && data ? data.details.find(d => d.date === day) : undefined;
  const selState = day ? cells.find(x => x.date === day)?.state || 'off' : null;
  const current = ym.y === t.y && ym.m === t.m;

  return (
    <ScreenReveal><SafeAreaView style={st.container} edges={['left', 'right']}>
      <ScreenHeader title="Ngày công của tôi" subtitle="Đi làm, đi trễ, tăng ca theo từng ngày" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(ym.y, ym.m); }} tintColor={c.navy} />}>
        <View style={st.monthRow}>
          <TouchableOpacity onPress={() => go(-1)} style={st.monthBtn} accessibilityRole="button" accessibilityLabel="Tháng trước"><ChevronLeft size={22} color={c.ink} /></TouchableOpacity>
          <Text style={st.month} accessibilityLiveRegion="polite">Tháng {ym.m}/{ym.y}{current ? ' (đến hôm nay)' : ''}</Text>
          <TouchableOpacity onPress={() => canNext && go(1)} style={[st.monthBtn, !canNext && { opacity: 0.4 }]} accessibilityRole="button" accessibilityState={{ disabled: !canNext }} accessibilityLabel="Tháng sau"><ChevronRight size={22} color={c.ink} /></TouchableOpacity>
        </View>

        {error && !data ? <StateView kind="error" error={error} title="Không tải được ngày công" onRetry={() => load(ym.y, ym.m)} />
          : !data ? <View style={{ gap: theme.spacing.s3 }}><Skeleton height={132} borderRadius={theme.radius.card} /><Skeleton height={260} borderRadius={theme.radius.card} /></View>
          : <>
            <SummaryTiles s={data.summary} />
            <Card style={{ gap: theme.spacing.s3 }}>
              <View style={st.grid}>
                {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <Text key={d} style={st.dow}>{d}</Text>)}
                {cells.map(cell => cell.day === null ? <View key={cell.key} style={st.cellWrap} /> : (
                  <View key={cell.key} style={st.cellWrap}>
                    <TouchableOpacity onPress={() => setDay(cell.date)} accessibilityRole="button" accessibilityState={{ selected: cell.date === day }} aria-selected={cell.date === day}
                      accessibilityLabel={`Ngày ${cell.day}, ${DAY_LABEL[cell.state!]}`}
                      style={[st.cell, { backgroundColor: DAY_COLOR[cell.state!].bg }, cell.state === 'future' && st.cellFuture, cell.date === day && st.cellOn]}>
                      <Text style={[st.cellText, { color: DAY_COLOR[cell.state!].fg }]}>{cell.day}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
              <View style={st.key}>
                {(['ok', 'late', 'leave', 'absent', 'forgot', 'off'] as DayState[]).map(k => (
                  <View key={k} style={st.keyItem}><View style={[st.keyDot, { backgroundColor: DAY_COLOR[k].bg }]} /><Text style={st.hint}>{DAY_LABEL[k]}</Text></View>
                ))}
              </View>
            </Card>

            {day && selState ? (
              <Card style={{ gap: theme.spacing.xs }}>
                <View style={st.rowBetween}>
                  <Text style={st.dayTitle} accessibilityRole="header">{dayTitle(day)}</Text>
                  <View style={[st.badge, { backgroundColor: DAY_COLOR[selState].bg }]}><Text style={[st.badgeText, { color: DAY_COLOR[selState].fg }]}>{DAY_LABEL[selState]}</Text></View>
                </View>
                {[['Vào ca', sel?.checkinTime && sel.checkinTime !== '-' ? sel.checkinTime : '—'], ['Kết thúc ca', sel?.checkoutTime && sel.checkoutTime !== '-' ? sel.checkoutTime : '—'],
                  ['Giờ làm', hours(sel?.workHours)], ['Tăng ca', hours(sel?.overtimeHours)], ['Nơi check-in', sel?.locationName && sel.locationName !== '-' ? sel.locationName : '—']].map(([k, v]) => (
                  <View key={k} style={st.kv}><Text style={st.hint}>{k}</Text><Text style={st.val}>{v}</Text></View>
                ))}
                {sel?.statusNote ? <Text style={st.hint}>{sel.statusNote}</Text> : null}
              </Card>
            ) : null}
            <Text style={st.hint}>Số liệu tạm tính từ chấm công trên app. Bảng công chốt để tính lương do kế toán gửi ở mục Bảng công của tôi.</Text>
          </>}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  monthBtn: { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  month: { flex: 1, textAlign: 'center', ...theme.typography.sectionTitle, color: c.ink },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card, overflow: 'hidden' },
  tile: { width: '33.333%', padding: theme.spacing.s3, gap: 2 },
  tileLeft: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.line },
  tileTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileDot: { width: 8, height: 8, borderRadius: 4 },
  tileKey: { ...theme.typography.caption, color: c.inkMuted, flexShrink: 1 },
  tileVal: { fontSize: 22, lineHeight: 28, fontWeight: '600', color: c.ink, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dow: { width: `${100 / 7}%`, textAlign: 'center', ...theme.typography.captionBold, color: c.inkMuted, paddingBottom: 4 },
  cellWrap: { width: `${100 / 7}%`, padding: 3 },
  cell: { aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  cellFuture: { borderWidth: 1, borderColor: c.line },
  cellOn: { borderWidth: 2, borderColor: c.navy },
  cellText: { ...theme.typography.bodyStrong, fontVariant: ['tabular-nums'] },
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s3 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyDot: { width: 12, height: 12, borderRadius: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, marginBottom: theme.spacing.xs },
  dayTitle: { ...theme.typography.sectionTitle, color: c.ink },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: theme.radius.full },
  badgeText: { ...theme.typography.captionBold },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.s3, paddingVertical: theme.spacing.xs, borderTopWidth: 1, borderTopColor: c.line },
  val: { ...theme.typography.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
});
