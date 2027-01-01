import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { getAuthToken } from '../services/TokenStorage';
import { theme, UI_KIEU } from '../theme';
import { Card, FigureTile, HeroFigure, ScreenHeader, StateView, Skeleton } from '../components/ui';
import DayBars from '../components/timesheet/DayBars';
import type { TintName } from '../theme/designTokens';
import { hapticFeedback } from '../utils/haptics';
import { Lead } from '../components/look/parts';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';
import {
  calendarCells, DAY_LABEL, DayState, dayTitle, hours, initialDay, monthRange, shiftMonth, TimesheetDay, TimesheetSummary, vnToday,
} from '../utils/myTimesheet';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';
// Day states are real states, so they keep status colours (small calendar cells). "Quên kết ca" is the only light cell
// with danger text so it never reads like an ordinary day off.
// D: the days stand on a mist card, so a late day takes the full warning colour (its tint is lost on the mist), a leave day
// the plum of the "Nghỉ phép" tile (the forest is too close to the worked green), a day off the line colour (one tone
// under the card) and a day to come is a white gap.
// H, one family (owner 02/01 02:44): a worked day is the violet, a late one the ink, leave the tint; only an unexcused absence
// and an unclosed shift take the refusal colour.
export const DAY_COLOR: Record<DayState, { bg: string; fg: string }> = BLOOM ? {
  ok: { bg: B.key.bg, fg: B.key.on }, late: { bg: B.ink, fg: B.ground }, leave: { bg: B.tint, fg: B.ink },
  absent: { bg: B.bad, fg: B.onBad }, forgot: { bg: B.hue.plain.bg, fg: B.bad }, off: { bg: B.fieldLine, fg: B.mute }, future: { bg: B.glass.borderColor, fg: B.mute }, // glass white: the ground drew black dots at night
} : {
  ok: { bg: c.successText, fg: c.onNavy }, late: KIEU_D ? { bg: c.warningText, fg: c.onNavy } : { bg: c.warningTint, fg: c.warningText },
  leave: { bg: KIEU_D ? theme.tints.violet.fg : c.navy, fg: c.onNavy },
  absent: { bg: c.dangerText, fg: c.onNavy }, forgot: { bg: c.dangerTint, fg: c.dangerText }, off: { bg: KIEU_D ? c.line : c.surfaceSunken, fg: c.inkMuted }, future: { bg: KIEU_D ? c.canvas : c.surface, fg: c.inkSubtle },
};

interface Data { summary: TimesheetSummary | null; details: TimesheetDay[] }

/** The month in figures, 3 × 2, as the web's HR tiles (owner 06/11/2026, option 3): work time blue, overtime amber, leave and
 *  absence violet. Late arrivals and unclosed shifts have no web tile, so they stay white; a count that is not zero takes the
 *  status colour, as the web's notes do (late, unexcused absence: danger; unclosed shift: warning). */
export function SummaryTiles({ s }: { s: TimesheetSummary | null }) {
  const late = s?.lateCount ?? 0, absent = s?.unauthorizedLeaveDays ?? 0, forgot = s?.forgotEndShiftDays ?? 0;
  const t: [string, string, TintName | undefined, 'warn' | 'danger' | undefined][] = [
    ['Ngày công', String(s?.totalWorkDays ?? 0), 'blue', undefined],
    ['Đi trễ', String(late), undefined, late ? 'danger' : undefined],
    ['Tăng ca', s?.totalOvertimeHours ? `${(Math.round(s.totalOvertimeHours * 10) / 10).toLocaleString('vi-VN')}h` : '0h', 'amber', undefined],
    ['Nghỉ phép', String(s?.approvedLeaveDays ?? 0), 'violet', undefined],
    ['Vắng', String(absent), 'violet', absent ? 'danger' : undefined],
    ['Quên kết ca', String(forgot), undefined, forgot ? 'warn' : undefined],
  ];
  return (
    <View style={st.tiles}>
      {[t.slice(0, 3), t.slice(3)].map((row, r) => (
        <View key={r} style={st.tileRow}>
          {row.map(([k, v, tint, tone]) => {
            if (!BLOOM) return <FigureTile key={k} label={k} value={v} tint={tint} valueTone={tone} accessibilityLabel={`${k}: ${v}`} style={st.tileCell} />;
            // H, one family (owner 02/01 02:44): every count on the quiet block; one that needs a look says it in the refusal colour
            return (
              <View key={k} accessible accessibilityLabel={`${k}: ${v}`} style={[st.hTile, { backgroundColor: B.hue.plain.bg }]}>
                <Text style={[T.title, { color: tone ? B.bad : B.ink }]} numberOfLines={1}>{v}</Text>
                <Text style={[T.small, { color: B.mute }]} numberOfLines={2}>{k}</Text>
              </View>
            );
          })}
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
      <ScreenHeader guide="MyTimesheet" title="Ngày công của tôi" subtitle="Đi làm, đi trễ, tăng ca theo từng ngày" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={st.content} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(ym.y, ym.m); }} tintColor={c.navy} />}>
        <View style={st.monthRow}>
          <TouchableOpacity onPress={() => go(-1)} style={st.monthBtn} accessibilityRole="button" accessibilityLabel="Tháng trước"><ChevronLeft size={22} color={c.ink} /></TouchableOpacity>
          <Text style={st.month} accessibilityLiveRegion="polite">{`Tháng ${ym.m}/${ym.y}${current ? ' (đến hôm nay)' : ''}`}</Text>
          <TouchableOpacity onPress={() => canNext && go(1)} style={[st.monthBtn, !canNext && { opacity: 0.4 }]} accessibilityRole="button" accessibilityState={{ disabled: !canNext }} accessibilityLabel="Tháng sau"><ChevronRight size={22} color={c.ink} /></TouchableOpacity>
        </View>

        {error && !data ? <StateView kind="error" error={error} title="Không tải được ngày công" onRetry={() => load(ym.y, ym.m)} />
          : !data ? <View style={{ gap: theme.spacing.s3 }}><Skeleton height={132} borderRadius={theme.radius.card} /><Skeleton height={260} borderRadius={theme.radius.card} /></View>
          : <>
            {/* Đề xuất B240: the month's one big number, then every day as a bar across the full width (tap or drag to pick a day) */}
            <View accessible accessibilityLabel={`Ngày công tháng ${ym.m}: ${data.summary?.totalWorkDays ?? 0}`}>
              {BLOOM ? <Lead tone="fill" top={`Ngày công tháng ${ym.m} (tạm tính)`} word={`${data.summary?.totalWorkDays ?? 0} công`} /> : <>
                <Text style={st.hint}>Ngày công tháng {ym.m} (tạm tính)</Text>
                <HeroFigure value={String(data.summary?.totalWorkDays ?? 0)} tail=" công" />
              </>}
            </View>
            {/* H: the six counts go under the picked day, so a tap on the chart shows its day on the same screen */}
            {!BLOOM ? <SummaryTiles s={data.summary} /> : null}
            <Card style={[{ gap: theme.spacing.s3 }, BLOOM && st.hCard]} padding={BLOOM ? 'xl' : undefined}>
              <DayBars cells={cells} details={data.details} selected={day} colors={DAY_COLOR} onSelect={setDay} />
              <View style={st.key}>
                {(['ok', 'late', 'leave', 'absent', 'forgot', 'off'] as DayState[]).map(k => (
                  <View key={k} style={st.keyItem}><View style={[st.keyDot, { backgroundColor: DAY_COLOR[k].bg }, k === 'forgot' && st.keyDotForgot]} /><Text style={st.hint}>{DAY_LABEL[k]}</Text></View>
                ))}
              </View>
            </Card>

            {day && selState ? (
              <Card style={[{ gap: theme.spacing.xs }, BLOOM && st.hCard]} padding={BLOOM ? 'xl' : undefined}>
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
            {BLOOM ? <SummaryTiles s={data.summary} /> : null}
            <Text style={st.hint}>Số liệu tạm tính từ chấm công trên app. Bảng công chốt để tính lương do kế toán gửi ở mục Bảng công của tôi.</Text>
          </>}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  monthBtn: KIEU_D
    ? { width: 48, height: 48, borderRadius: theme.radius.full, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }
    : { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  // D: the heavy section title breaks "Tháng 1/2027 (đến hôm nay)" into two lines between the round buttons
  month: { flex: 1, textAlign: 'center', ...(KIEU_D ? theme.typography.bodyStrong : theme.typography.sectionTitle), color: c.ink },
  tiles: { gap: theme.spacing.sm },
  tileRow: { flexDirection: 'row', gap: theme.spacing.sm },
  tileCell: { flex: 1 },
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s3 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyDot: { width: 12, height: 12, borderRadius: KIEU_D ? 6 : 4 },
  keyDotForgot: KIEU_D ? { borderWidth: 2, borderColor: c.dangerText } : {}, // as its bar in D (timesheet/DayBars)
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, marginBottom: theme.spacing.xs },
  dayTitle: { ...theme.typography.sectionTitle, color: c.ink },
  badge: { paddingHorizontal: KIEU_D ? 12 : 10, paddingVertical: KIEU_D ? 4 : 3, borderRadius: theme.radius.full },
  badgeText: { ...theme.typography.captionBold },
  // D: rows of a mist card are cut by strips of the ground, not by a hairline
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.s3, paddingVertical: KIEU_D ? theme.spacing.sm : theme.spacing.xs, borderTopWidth: KIEU_D ? 2 : 1, borderTopColor: KIEU_D ? c.canvas : c.line },
  val: { ...theme.typography.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  hTile: { flex: 1, minWidth: 0, minHeight: 88, borderRadius: 28, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'flex-end', gap: 2, ...B.glass },
  hCard: {},
  // hướng H (B270-2o): the month's count on a violet lead (look/parts Lead), the six counts fields of colour round 28, the
  // chart and the day on quiet blocks round 36; no word under 15
  ...(BLOOM ? {
    content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 120, gap: 16 },
    hint: { ...T.small, color: B.mute },
    monthBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass, alignItems: 'center', justifyContent: 'center' },
    month: { flex: 1, textAlign: 'center', ...T.key, color: B.ink },
    tiles: { gap: 10 },
    tileRow: { flexDirection: 'row', gap: 10 },
    dayTitle: { ...T.title, color: B.ink },
    badge: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
    badgeText: { ...T.small },
    kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 14, paddingVertical: 12, borderTopWidth: 2, borderTopColor: B.glass.borderColor },
    val: { ...T.strong, color: B.ink, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
    hCard: { borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass },
  } as const : {}),
});
