import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { RouteModel, WeekDay } from '../../utils/homeToday';
import { theme, UI_KIEU, UI_HUONG } from '../../theme';

export const ROUTE_W = 140, ROUTE_H = 64;
const km = (n: number) => `${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;

/** Two tiles: today's route drawn from this phone's GPS points (no map tiles), and the Mon–Sat week strip. */
export default function RouteWeek({ route, checkins, week }: { route: RouteModel | null; checkins: number; week: { days: WeekDay[]; worked: number; elapsed: number } }) {
  const hasRoute = !!route && !!route.path;
  return <View style={s.row}>
    <View style={s.tile} accessible accessibilityLabel={hasRoute ? `Lộ trình hôm nay ${km(route!.km)}, ${checkins} check-in` : 'Chưa có lộ trình hôm nay'}>
      <Text style={s.key}>Lộ trình hôm nay</Text>
      <View style={s.canvas}>
        {hasRoute ? <Svg width="100%" height={ROUTE_H} viewBox={`0 0 ${ROUTE_W} ${ROUTE_H}`}>
          <Path d={route!.path} fill="none" stroke={c.navy} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          {route!.marks.map((m, i) => <Circle key={i} cx={m.x} cy={m.y} r={3.5} fill={c.surface} stroke={c.navy} strokeWidth={2} />)}
          {route!.start && <Circle cx={route!.start.x} cy={route!.start.y} r={4.5} fill={c.successText} />}
          {route!.end && <Circle cx={route!.end.x} cy={route!.end.y} r={4.5} fill={c.navy} />}
        </Svg> : <Text style={s.empty}>Lộ trình hiện khi GPS ghi trong ca</Text>}
      </View>
      <Text style={s.val}>{hasRoute ? km(route!.km) : '—'}</Text>
      <Text style={s.note}>{checkins} check-in{hasRoute ? ` · ${route!.count} điểm` : ''}</Text>
    </View>
    <View style={s.tile} accessible accessibilityLabel={`Tuần này đã vào ca ${week.worked} trên ${week.elapsed} ngày`}>
      <Text style={s.key}>Tuần này</Text>
      <View style={s.days}>{week.days.map(d => <View key={d.label} style={s.day}>
        <View style={[s.cell, CELL[d.state]]} />
        <Text style={[s.dayLabel, (d.state === 'live' || d.state === 'today') && { color: c.ink, fontWeight: '600' }]}>{d.label}</Text>
      </View>)}</View>
      <Text style={s.val}>{week.worked}/{week.elapsed} ngày</Text>
      <Text style={s.note}>đã vào ca trên máy này</Text>
    </View>
  </View>;
}
const c = theme.colors, t = theme.typography, sp = theme.spacing;
const CELL = {
  worked: { backgroundColor: c.successText },
  live: { backgroundColor: c.successTint, borderWidth: 2, borderColor: c.successText },
  today: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: c.inkSubtle },
  // hướng H: the warning tint is clear glass, so a missed day keeps a thin ring in the warning colour
  missed: { backgroundColor: c.warningTint, borderWidth: UI_KIEU === 'd' && UI_HUONG === 'h' ? 1.5 : 0, borderColor: c.warningText },
  future: { backgroundColor: c.surfaceSunken },
};
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: sp.s3 },
  tile: { flex: 1, minWidth: 0, padding: sp.s3, borderRadius: theme.radius.card, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, gap: 4 },
  key: { ...t.caption, color: c.inkMuted },
  canvas: { height: ROUTE_H, justifyContent: 'center' },
  empty: { ...t.caption, color: c.inkMuted },
  val: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: c.ink, fontVariant: ['tabular-nums'] },
  note: { ...t.caption, color: c.inkMuted },
  days: { height: ROUTE_H, flexDirection: 'row', alignItems: 'center', gap: 4 },
  day: { flex: 1, alignItems: 'center', gap: 4 },
  cell: { width: '100%', height: 26, borderRadius: theme.radius.sm },
  dayLabel: { fontSize: 13, lineHeight: 16, color: c.inkMuted },
});
