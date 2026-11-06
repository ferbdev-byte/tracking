import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import type { RingModel } from '../../utils/homeToday';
import { useReduceMotion } from '../../theme/motion';
import LivePulse from '../ui/LivePulse';
import { theme } from '../../theme';

/**
 * Hôm nay's own element (App v2): the working day as one rail on the navy band, 07:30 → 17:30 (22:00 with overtime).
 * The worked span fills from the left when the screen opens, lunch 11:30–13:00 is a darker gap, and while the shift is
 * live a pulsing dot marks now. Same model and spoken label as the old ring (utils/homeToday ringModel).
 */
export default function ShiftRail({ model, elapsed, active, live, marks }: {
  model: RingModel; elapsed: string; active: boolean; live: boolean; marks: { label: string; at: number }[];
}) {
  const reduceMotion = useReduceMotion();
  const grow = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { grow.setValue(1); return; }
    grow.setValue(0);
    const animation = Animated.timing(grow, { toValue: 1, duration: 900, delay: 150, easing: theme.motion.easing.taste, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [grow, reduceMotion, model.from, model.to]);
  const worked = Math.max(0, model.to - model.from);
  const label = `Ca hôm nay: ${active ? `đã làm ${elapsed}, ${model.caption}` : model.caption}. Vòng tính từ 07:30 tới ${model.endLabel}, nghỉ trưa 11:30–13:00.`;
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={s.root}>
    <View style={s.track}>
      <View style={[s.lunch, { left: `${model.lunchFrom}%`, width: `${model.lunchTo - model.lunchFrom}%` }]} />
      {worked > 0 && <Animated.View style={[s.fill, { left: `${model.from}%`, width: `${worked}%`, transform: [{ scaleX: grow }] }]} />}
    </View>
    {active && <View pointerEvents="none" style={[s.now, { left: `${model.to}%` }]}><LivePulse live={live} size={10} color={h.live} /></View>}
    <View style={s.marks}>
      {marks.map((m, i) => <Text key={m.label} style={[s.mark, { left: `${m.at}%` }, i === 0 ? s.markFirst : i === marks.length - 1 ? s.markLast : null]}>{m.label}</Text>)}
    </View>
  </View>;
}

const h = theme.hero;
const s = StyleSheet.create({
  root: { paddingTop: 8 },
  track: { height: 12, borderRadius: 6, backgroundColor: h.track, overflow: 'hidden' },
  lunch: { position: 'absolute', top: 0, bottom: 0, backgroundColor: h.groundDeep },
  // scaleX grows from the left edge of the worked span
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 6, backgroundColor: h.ink, transformOrigin: 'left' },
  now: { position: 'absolute', top: 1, width: 25, height: 25, marginLeft: -12.5, alignItems: 'center', justifyContent: 'center' },
  marks: { height: 20, marginTop: 8 },
  mark: { position: 'absolute', width: 48, marginLeft: -24, textAlign: 'center', fontSize: 13, lineHeight: 18, fontWeight: '500', color: h.inkMuted, fontVariant: ['tabular-nums'] },
  markFirst: { marginLeft: 0, textAlign: 'left' },
  markLast: { marginLeft: -48, textAlign: 'right' },
});
