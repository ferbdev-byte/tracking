import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';
import { DAY_LABEL, DayCell, DayState, hours, TimesheetDay, vnToday } from '../../utils/myTimesheet';
import { useReduceMotion } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';
import { theme, UI_KIEU } from '../../theme';
import { T } from '../look/bloom';
import { bloomLook as B } from '../../theme/bloom';
import { UI_HUONG } from '../../theme/uiHuong';

const H = 176;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
type Day = { date: string; day: number; state: DayState };

/** How tall a day stands: worked days by their hours (10 h fills the chart), the other states at a fixed height so each shows. */
export function barRatio(state: DayState, workHours = 0) {
  if (state === 'ok' || state === 'late') return Math.max(0.18, Math.min(1, workHours / 10));
  return state === 'leave' || state === 'absent' || state === 'forgot' ? 0.5 : 0.07;
}

/**
 * Ngày công as one chart (đề xuất B240, 25/12/2026, after Tide Guide's full-screen charts): every day of the month a bar across
 * the full width, its height the hours worked, its colour the day's state, today underlined in lime. Touch or drag along the
 * chart to pick a day (the whole chart is the touch target, so thin bars need no 48 dp each); a screen reader swipes up/down.
 * The bars rise left to right when a month opens (scale, native driver); still under Reduce Motion.
 */
export default function DayBars({ cells, details, selected, colors, onSelect }: {
  cells: DayCell[]; details: TimesheetDay[]; selected: string | null;
  colors: Record<DayState, { bg: string; fg: string }>; onSelect: (date: string) => void;
}) {
  const days = useMemo(() => cells.filter(x => x.day != null && x.date && x.state) as Day[], [cells]);
  const workHours = useMemo(() => new Map(details.map(d => [d.date, d.workHours])), [details]);
  const today = vnToday().iso;
  const [w, setW] = useState(0);
  const latest = useRef({ days, selected, onSelect });
  latest.current = { days, selected, onSelect };
  const pick = (x: number) => {
    const { days: list, selected: now, onSelect: select } = latest.current;
    if (!w || !list.length) return;
    const d = list[Math.max(0, Math.min(list.length - 1, Math.floor((x / w) * list.length)))];
    if (d.date !== now) { hapticFeedback.selection(); select(d.date); }
  };
  const step = (by: number) => {
    const i = days.findIndex(d => d.date === selected), next = days[Math.max(0, Math.min(days.length - 1, (i < 0 ? 0 : i) + by))];
    if (next) onSelect(next.date);
  };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    // a sideways drag scrubs; an up/down drag stays with the page's scroll
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: e => pick(e.nativeEvent.locationX),
    onPanResponderMove: e => pick(e.nativeEvent.locationX),
    onPanResponderTerminationRequest: () => true,
  }), [w]); // eslint-disable-line react-hooks/exhaustive-deps

  const reduceMotion = useReduceMotion();
  const grow = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const month = days[0]?.date.slice(0, 7);
  useEffect(() => {
    if (reduceMotion) { grow.setValue(1); return; }
    grow.setValue(0);
    const rise = Animated.timing(grow, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    rise.start(); return () => rise.stop();
  }, [month, reduceMotion, grow]);

  const sel = days.find(d => d.date === selected);
  const selHours = sel ? workHours.get(sel.date) : undefined;
  const n = Math.max(days.length, 1);
  return (
    <View style={s.root}>
      <View style={s.chart} onLayout={e => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}
        accessible accessibilityRole="adjustable" accessibilityLabel="Giờ làm theo từng ngày"
        accessibilityValue={{ text: sel ? `Ngày ${sel.day}, ${DAY_LABEL[sel.state]}${selHours ? `, ${hours(selHours)}` : ''}` : 'Chưa chọn ngày' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        <View pointerEvents="none" style={s.bars}>
          {days.map((d, i) => {
            const start = (i / n) * 0.55;
            const on = d.date === selected;
            return <View key={d.date} style={s.slot}>
              <Animated.View style={[s.bar, { height: H * barRatio(d.state, workHours.get(d.date)), backgroundColor: colors[d.state].bg },
                d.state === 'future' && s.future, d.state === 'forgot' && s.forgot, on && s.on,
                { transform: [{ scaleY: grow.interpolate({ inputRange: [start, start + 0.45], outputRange: [0, 1], extrapolate: 'clamp' }) }] }]} />
              <View style={[s.tick, d.date === today && s.today]} />
            </View>;
          })}
        </View>
      </View>
      <View style={s.axis} pointerEvents="none">
        {w > 0 && days.filter(d => d.day === 1 || d.day % 5 === 0).map(d => (
          <Text key={d.date} style={[s.label, { left: ((d.day - 0.5) / n) * w - 14 }]}>{d.day}</Text>
        ))}
      </View>
    </View>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  root: { gap: 4 },
  chart: { height: H + 8, justifyContent: 'flex-end' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: H + 8 },
  slot: { flex: 1, alignItems: 'stretch', justifyContent: 'flex-end', gap: 3 },
  // D: round-ended bars on a mist card; a day to come is a white gap (no outline), an unclosed shift keeps a danger edge
  // (its tint is lost on the mist), and today's mark is the action colour (lime is only legible on dark grounds)
  bar: { borderRadius: KIEU_D ? 5 : 3, transformOrigin: 'bottom' },
  future: KIEU_D ? {} : { borderWidth: 1, borderColor: c.line },
  forgot: KIEU_D ? { borderWidth: 2, borderColor: c.dangerText } : {},
  on: { borderWidth: 2, borderColor: c.ink },
  tick: { height: 4, borderRadius: 2 },
  today: { backgroundColor: KIEU_D ? c.navy : c.glow },
  axis: { height: 20 },
  label: { ...theme.typography.caption, position: 'absolute', width: 28, textAlign: 'center', color: c.inkMuted, fontVariant: ['tabular-nums'] },
  // hướng H (B270-2o): no word under 15, the day numbers too
  ...(UI_KIEU === 'd' && UI_HUONG === 'h' ? { label: { ...T.small, position: 'absolute', width: 28, textAlign: 'center', color: B.mute, fontVariant: ['tabular-nums'] } } as const : {}),
});
