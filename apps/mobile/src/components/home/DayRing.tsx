import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { RingModel } from '../../utils/homeToday';
import { useReduceMotion } from '../../theme/motion';
import { theme, fresh } from '../../theme';

/**
 * The working day as a ring (direction "B · Bạc hà tươi", Claude Design canvas designs/fieldpulse-app-tre-trung): 07:30 at the
 * top, clockwise to 17:30 (22:00 with overtime); the worked span in bright teal, lunch 11:30–13:00 as a pale gap; the clock or
 * the time worked sits in the middle (children). It grows into place when the screen opens. Same model and spoken label as the
 * old rail (utils/homeToday ringModel). react-native-svg is loaded lazily, so Node tests that render Hôm nay need no stub.
 */
let Svg: any;
function svg() {
  if (Svg === undefined) { try { Svg = require('react-native-svg'); } catch { Svg = null; } }
  return Svg;
}

export default function DayRing({ model, elapsed, active, size = 196, stroke = 12, children }: {
  model: RingModel; elapsed: string; active: boolean; size?: number; stroke?: number; children?: React.ReactNode;
}) {
  const reduceMotion = useReduceMotion();
  const grow = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) { grow.setValue(1); return; }
    grow.setValue(0);
    const animation = Animated.timing(grow, { toValue: 1, duration: 700, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [grow, reduceMotion, model.from, model.to]);
  const label = `Ca hôm nay: ${active ? `đã làm ${elapsed}, ${model.caption}` : model.caption}. Vòng tính từ 07:30 tới ${model.endLabel}, nghỉ trưa 11:30–13:00.`;
  const r = (size - stroke) / 2, C = 2 * Math.PI * r, mid = size / 2;
  const arc = (from: number, to: number) => ({ strokeDasharray: `${Math.max(0, (to - from) / 100) * C} ${C}`, rotation: -90 + from * 3.6 });
  const worked = arc(model.from, Math.max(model.from, model.to)), lunch = arc(model.lunchFrom, model.lunchTo);
  const S = svg();
  return <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    style={[s.root, { width: size, height: size, opacity: grow, transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }]}>
    {S ? <S.default width={size} height={size} style={StyleSheet.absoluteFill}>
      <S.Circle cx={mid} cy={mid} r={r} stroke={fresh.tealTint} strokeWidth={stroke} fill="none" />
      <S.Circle cx={mid} cy={mid} r={r} stroke={fresh.sunken} strokeWidth={stroke} fill="none" strokeDasharray={lunch.strokeDasharray} rotation={lunch.rotation} origin={`${mid}, ${mid}`} />
      {model.to > model.from && <S.Circle cx={mid} cy={mid} r={r} stroke={fresh.ring} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={worked.strokeDasharray} rotation={worked.rotation} origin={`${mid}, ${mid}`} />}
    </S.default> : <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: stroke, borderColor: fresh.tealTint }]} />}
    <View style={s.center}>{children}</View>
  </Animated.View>;
}

const s = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: theme.spacing.md },
});
