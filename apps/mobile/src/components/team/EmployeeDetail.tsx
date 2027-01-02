import React, { useEffect, useState } from 'react';
import { Dimensions, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import axios from 'axios';
import { Phone, MessageCircle } from 'lucide-react-native';
import { getAuthToken } from '../../services/TokenStorage';
import { theme, UI_HUONG, UI_KIEU } from '../../theme';
import { Button, Chip, ChipTone, Skeleton } from '../ui';
import { buildTimeline, routeModel, RouteModel, TimelineItem, vnTime, weekModel } from '../../utils/homeToday';
import { dialable, inShift, startsFromTimesheet, TeamEmployee, unitLabel, weekRange, workedText } from '../../utils/teamToday';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
export const DETAIL_W = 300, DETAIL_H = 96;
const km = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;

export interface DetailData { timeline: TimelineItem[]; route: RouteModel | null; starts: number[] | null; denied: boolean }

/** Today's timeline + route from GET /admin/employees/:id/history; this week from /admin/timesheet-range (both scoped by RBAC). */
export async function loadEmployeeDetail(id: string, now = Date.now()): Promise<DetailData> {
  const token = await getAuthToken();
  const headers = { Authorization: `Bearer ${token}` };
  const { startDate, endDate } = weekRange(now);
  const [history, week] = await Promise.allSettled([
    axios.get(`${API_URL}/api/v1/admin/employees/${encodeURIComponent(id)}/history`, { headers, params: { date: endDate }, timeout: 30000 }),
    axios.get(`${API_URL}/api/v1/admin/timesheet-range`, { headers, params: { startDate, endDate, userId: id }, timeout: 30000 }),
  ]);
  let timeline: TimelineItem[] = [], route: RouteModel | null = null, denied = false;
  if (history.status === 'fulfilled') {
    const { locations = [], checkins = [], attendances = [] } = history.value.data || {};
    timeline = buildTimeline({
      starts: attendances.map((a: any) => Date.parse(a.startTime)),
      ends: attendances.filter((a: any) => a.endTime).map((a: any) => Date.parse(a.endTime)),
      breaks: [], overtimeStart: null,
      checkins: checkins.map((c: any) => ({ deviceTime: c.deviceTime, type: c.type, synced: 1, locationUnavailable: c.latitude == null ? 1 : 0 })),
    }, now).map(item => ({ ...item, sub: item.sub?.replace(' · đã gửi', '') }));
    route = routeModel(locations, DETAIL_W, DETAIL_H, checkins.filter((c: any) => c.latitude != null));
  } else denied = (history.reason as any)?.response?.status === 403;
  if (history.status === 'rejected' && !denied) throw history.reason;
  const starts = week.status === 'fulfilled' ? startsFromTimesheet(week.value.data?.details || [], id) : null;
  return { timeline, route, starts, denied };
}

export function callPhone(phone?: string | null) { const p = dialable(phone); if (p) Linking.openURL(`tel:${p}`).catch(() => {}); }
export function openZalo(phone?: string | null) { const p = dialable(phone); if (p) Linking.openURL(`https://zalo.me/${p}`).catch(() => {}); }

/** Ý 5: liên hệ, số liệu hôm nay, lộ trình (ẩn khi đang tạm dừng riêng tư), dòng thời gian, tuần. */
export default function EmployeeDetail({ emp, chip, hidden, now = Date.now() }: { emp: TeamEmployee; chip: { label: string; tone: ChipTone }; hidden: boolean; now?: number }) {
  const [data, setData] = useState<DetailData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setData(null); setFailed(false);
    loadEmployeeDetail(emp.id, now).then(d => { if (alive) setData(d); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [emp.id]);
  return <EmployeeDetailView emp={emp} chip={chip} hidden={hidden} now={now} data={data} failed={failed} />;
}

/** The sheet body for given data (null = still loading). */
export function EmployeeDetailView({ emp, chip, hidden, now, data, failed }: { emp: TeamEmployee; chip: { label: string; tone: ChipTone }; hidden: boolean; now: number; data: DetailData | null; failed: boolean }) {

  const phone = dialable(emp.phone);
  const route = hidden ? null : data?.route ?? null;
  const hasRoute = !!route?.path;
  const week = data?.starts ? weekModel(data.starts, now, inShift(emp) ? 'ACTIVE' : 'NO_SHIFT') : null;
  const name = emp.fullName || emp.name || emp.username || 'nhân viên';

  return <ScrollView style={{ maxHeight: Math.max(360, Math.round(Dimensions.get('window').height * 0.72)) }} contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
    <View style={s.row}>
      <Text style={[s.hint, { flex: 1 }]}>{unitLabel(emp)}</Text>
      <Chip label={chip.label} tone={chip.tone} />
    </View>
    {phone ? <View style={s.row}>
      <Button title="Gọi" variant="secondary" size="sm" style={{ flex: 1 }} icon={<Phone size={18} color={c.navy} />} onPress={() => callPhone(phone)} accessibilityLabel={`Gọi ${name}`} />
      <Button title="Nhắn Zalo" variant="secondary" size="sm" style={{ flex: 1 }} icon={<MessageCircle size={18} color={c.navy} />} onPress={() => openZalo(phone)} accessibilityLabel={`Nhắn Zalo cho ${name}`} />
    </View> : <Text style={s.hint}>Chưa có số điện thoại.</Text>}

    <View style={[s.row, KIEU_D && s.stretch]}>
      {[['Đã làm', workedText(emp, now)], ['Check-in', String(Number(emp.checkinCountToday) || 0)], ['Quãng đường', hasRoute ? km(route!.km) : '—']].map(([k, v]) =>
        <View key={k} style={s.stat} accessible accessibilityLabel={`${k}: ${v}`}><Text style={s.statKey}>{k}</Text><Text style={s.statVal}>{v}</Text></View>)}
    </View>

    <View style={s.box}>
      <Text style={s.boxTitle}>Lộ trình hôm nay</Text>
      {hidden ? <Text style={s.hint}>Đang tạm dừng để bảo vệ riêng tư nên lộ trình được ẩn.</Text>
        : !data && !failed ? <Skeleton height={DETAIL_H} borderRadius={theme.radius.control} />
        : data?.denied ? <Text style={s.hint}>Bạn chưa có quyền xem lộ trình của người này.</Text>
        : hasRoute ? <Svg width="100%" height={DETAIL_H} viewBox={`0 0 ${DETAIL_W} ${DETAIL_H}`} accessibilityLabel={`Lộ trình hôm nay ${km(route!.km)}`}>
            <Path d={route!.path} fill="none" stroke={b.blue} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            {route!.marks.map((m, i) => <Circle key={i} cx={m.x} cy={m.y} r={4} fill={c.surface} stroke={b.blue} strokeWidth={2} />)}
            {route!.start && <Circle cx={route!.start.x} cy={route!.start.y} r={5} fill={H ? c.ink : c.successText} />}
            {route!.end && <Circle cx={route!.end.x} cy={route!.end.y} r={5} fill={b.coral} />}
          </Svg>
        : <Text style={s.hint}>{failed ? 'Chưa tải được lộ trình.' : 'Chưa có điểm GPS hôm nay.'}</Text>}
      {hasRoute ? <Text style={s.note}>{route!.count} điểm GPS ghi trong giờ được phép · không có bản đồ nền</Text> : null}
    </View>

    <View style={s.box}>
      <Text style={s.boxTitle}>Hôm nay</Text>
      {!data && !failed ? <Skeleton height={60} borderRadius={theme.radius.control} />
        : failed ? <Text style={s.hint}>Chưa tải được hoạt động hôm nay.</Text>
        : data!.denied ? <Text style={s.hint}>Bạn chưa có quyền xem hoạt động của người này.</Text>
        : data!.timeline.length === 0 ? <Text style={s.hint}>Chưa có hoạt động hôm nay.</Text>
        : data!.timeline.slice(-8).map((item, i) => <View key={`${item.at}-${i}`} style={s.item} accessible accessibilityLabel={`${vnTime(item.at)} ${item.title}${item.sub ? `, ${item.sub}` : ''}`}>
            <Text style={s.time}>{vnTime(item.at)}</Text>
            <View style={{ flex: 1 }}><Text style={s.itemTitle}>{item.title}</Text>{item.sub ? <Text style={s.note}>{item.sub}</Text> : null}</View>
          </View>)}
    </View>

    {week ? <View style={s.box} accessible accessibilityLabel={`Tuần này đã vào ca ${week.worked} trên ${week.elapsed} ngày`}>
      <Text style={s.boxTitle}>Tuần này · {week.worked}/{week.elapsed} ngày</Text>
      <View style={s.days}>{week.days.map(d => <View key={d.label} style={s.day}>
        <View style={[s.cell, CELL[d.state]]} /><Text style={s.dayLabel}>{d.label}</Text>
      </View>)}</View>
    </View> : null}
  </ScrollView>;
}

const c = theme.colors, b = theme.brand, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): the sheet's ground is white, so the three figures and the boxes are mist with no outline
const KIEU_D = UI_KIEU === 'd';
// H · ít màu (anh Cường 02:44): worked days in the main violet, today in the shift lime, a missed day pale violet
const H = KIEU_D && UI_HUONG === 'h';
const CELL = {
  worked: { backgroundColor: H ? b.coral : c.successText },
  live: H ? { backgroundColor: theme.hero.live, borderWidth: 2, borderColor: b.coral } : { backgroundColor: c.successTint, borderWidth: 2, borderColor: c.successText },
  today: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: c.inkSubtle },
  missed: { backgroundColor: H ? c.navyTint : c.warningTint },
  future: { backgroundColor: c.surfaceSunken },
};
const s = StyleSheet.create({
  body: { gap: sp.s3, paddingBottom: sp.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: sp.sm },
  // D: the three figure cells share one height when a label wraps to two lines
  stretch: { alignItems: 'stretch' },
  hint: { ...t.caption, color: c.inkMuted },
  note: { ...t.caption, color: c.inkSubtle },
  stat: { flex: 1, minWidth: 0, padding: KIEU_D ? sp.s3 : sp.sm, borderRadius: theme.radius.control, backgroundColor: KIEU_D ? c.surface : c.surfaceSunken, gap: 2 },
  statKey: { ...t.caption, color: c.inkMuted },
  statVal: { ...t.bodyStrong, color: c.ink, fontVariant: ['tabular-nums'] },
  box: KIEU_D ? { backgroundColor: c.surface, borderRadius: theme.radius.card, padding: sp.md, gap: sp.sm }
    : { borderWidth: 1, borderColor: c.line, borderRadius: theme.radius.card, padding: sp.s3, gap: sp.sm },
  boxTitle: { ...t.captionBold, color: c.inkMuted },
  item: { flexDirection: 'row', gap: sp.s3 },
  time: { width: KIEU_D ? 52 : 44, ...t.bodyStrong, color: c.inkMuted, fontVariant: ['tabular-nums'] },
  itemTitle: { ...t.body, color: c.ink },
  days: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, alignItems: 'center', gap: 4 },
  cell: { width: '100%', height: 12, borderRadius: 6 },
  dayLabel: KIEU_D ? { ...t.caption, color: c.inkMuted } : { fontSize: 13, lineHeight: 16, color: c.inkMuted },
});
