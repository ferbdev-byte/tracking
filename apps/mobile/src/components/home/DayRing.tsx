import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { RingModel } from '../../utils/homeToday';
import { useReduceMotion } from '../../theme/motion';
import { theme, fresh, UI_KIEU } from '../../theme';
import { SHIFT_HOURS, SHIFT_TIMES } from '../../services/ShiftPrivacy';
import PearlRing from '../ui/PearlRing';

const TICKS = 40;

/**
 * The working day as a ruler (direction "C · Giấy & Mực", owner 10/11/2026; it replaces B's ring and keeps its name, model
 * and spoken label — utils/homeToday ringModel): the clock or the time worked stands on top (children), and under it 40
 * ticks run from 07:30 on the left to 17:30 on the right (22:00 with overtime). Worked ticks are lime and tall, lunch
 * 11:30–13:00 is a row of short faint ticks, the rest wait in a quiet grey. The ticks rise one after another when the screen
 * opens. Drawn with plain views on the ink attendance card: no SVG.
 */
export default function DayRing({ model, elapsed, active, children, tone }: {
  model: RingModel; elapsed: string; active: boolean; size?: number; stroke?: number; children?: React.ReactNode;
  /** Đề xuất B240b kiểu A: the ruler drawn on a colour block (theme stateBlocks) instead of the ink card. */
  tone?: { tick: string; lunch: string; worked: string; text: string; ground?: string };
}) {
  const reduceMotion = useReduceMotion();
  const grow = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { grow.setValue(1); return; }
    grow.setValue(0);
    const animation = Animated.timing(grow, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [grow, reduceMotion, model.from, model.to]);
  const lunchText = SHIFT_TIMES.lunch < SHIFT_TIMES.afternoon ? `, nghỉ trưa ${SHIFT_HOURS.lunch}` : '';
  const label = `Ca hôm nay: ${active ? `đã làm ${elapsed}, ${model.caption}` : model.caption}. Vòng tính từ ${SHIFT_HOURS.start} tới ${model.endLabel}${lunchText}.`;
  // Kiểu D · Vòng Ngọc (B270): the day is a ring beside the clock, the pearl at now (ui/PearlRing); one line says what the
  // ring counts. Same model and spoken label.
  if (UI_KIEU === 'd' && tone) return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={s.root}>
    <View style={s.beside}>
      <View style={[s.center, s.grow]}>{children}</View>
      <PearlRing size={88} stroke={12} from={model.from} to={model.to} rest={[model.lunchFrom, model.lunchTo]} track={tone.tick} fill={tone.worked} pearl={tone.worked} ground={tone.ground || theme.colors.surface} />
    </View>
    <Text style={[s.end, { color: tone.text }]}>Vòng tính từ {SHIFT_HOURS.start} tới {model.endLabel}{lunchText}.</Text>
  </View>;
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const at = ((i + 0.5) / TICKS) * 100;
    const lunch = at >= model.lunchFrom && at < model.lunchTo;
    const worked = !lunch && model.to > model.from && at >= model.from && at <= model.to;
    return { key: i, lunch, worked };
  });
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={s.root}>
    <View style={s.center}>{children}</View>
    <Animated.View style={[s.ruler, { opacity: grow, transform: [{ scaleY: grow.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}>
      {ticks.map(tick => <View key={tick.key} style={[s.tick, tick.lunch && s.tickLunch, tick.worked && s.tickWorked,
        tone && { backgroundColor: tick.worked ? tone.worked : tick.lunch ? tone.lunch : tone.tick }]} />)}
    </Animated.View>
    <View style={s.ends}>
      <Text style={[s.end, tone && { color: tone.text }]}>{SHIFT_HOURS.start}</Text>
      {SHIFT_TIMES.lunch < SHIFT_TIMES.afternoon && <Text style={[s.end, tone && { color: tone.text }]}>nghỉ trưa</Text>}
      <Text style={[s.end, tone && { color: tone.text }]}>{model.endLabel}</Text>
    </View>
  </View>;
}

const s = StyleSheet.create({
  root: { alignSelf: 'stretch', gap: 10 },
  center: { alignItems: 'flex-start', justifyContent: 'center', gap: 2 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  ruler: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 34 },
  tick: { width: 3, height: 20, borderRadius: 2, backgroundColor: 'rgba(255, 253, 248, 0.22)' },
  tickLunch: { height: 10, backgroundColor: 'rgba(255, 253, 248, 0.12)' },
  tickWorked: { height: 34, backgroundColor: fresh.glow },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  end: { ...theme.typography.caption, color: fresh.onDockMuted, fontVariant: ['tabular-nums'] },
});
