import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import HeroFigure from '../ui/HeroFigure';
import LivePulse from '../ui/LivePulse';
import { routeModel, RoutePoint } from '../../utils/homeToday';
import { useReduceMotion } from '../../theme/motion';
import { theme, fresh } from '../../theme';

const H = 248, INSET = 30, PIN = 36;
export const kmText = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const dots = (w: number, h: number, step = 22) => {
  let d = '';
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) d += `M${x} ${y}h0.01`;
  return d;
};
const rings = (marks: { x: number; y: number }[]) => marks.map(m => `M${m.x - 4} ${m.y}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`).join('');

/**
 * Theo dõi (đề xuất B240, 25/12/2026): today's route from this phone's GPS points, drawn in ink across a full-width paper
 * sheet with a faint dot grid, no map tiles. Check-ins are hollow rings, the start a green dot; my dot is the cobalt pin at
 * the end, which glides (spring, native driver) to each new fix; still under Reduce Motion, grey while GPS is paused.
 */
export default function RouteSheet({ points, checkins = [], live, paused }: {
  points: RoutePoint[]; checkins?: RoutePoint[]; live: boolean; paused: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const [w, setW] = useState(0);
  const route = useMemo(() => (w > 0 ? routeModel(points, w, H, checkins, INSET) : null), [points, checkins, w]);
  const pin = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const placed = useRef(false);
  const end = route?.end;
  useEffect(() => {
    if (!end) return;
    const to = { x: end.x - PIN / 2, y: end.y - PIN / 2 };
    if (!placed.current || reduceMotion) { placed.current = true; pin.setValue(to); return; }
    const glide = Animated.spring(pin, { toValue: to, ...theme.motion.spring.spatial, useNativeDriver: true, isInteraction: false });
    glide.start(); return () => glide.stop();
  }, [end?.x, end?.y, reduceMotion, pin]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = !!route?.path;
  return (
    <View style={s.sheet} onLayout={e => setW(Math.round(e.nativeEvent.layout.width))} accessible
      accessibilityLabel={drawn ? `Lộ trình hôm nay ${kmText(route!.km)} km, ${route!.count} điểm, ${checkins.length} check-in` : 'Chưa có lộ trình hôm nay'}>
      {w > 0 && <Svg width={w} height={H} style={StyleSheet.absoluteFill}>
        <Path d={dots(w, H)} stroke={c.line} strokeWidth={2.5} strokeLinecap="round" fill="none" />
        {drawn && <Path d={route!.path} stroke={c.ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />}
        {drawn && route!.marks.length > 0 && <Path d={rings(route!.marks)} stroke={c.ink} strokeWidth={2.5} fill={c.surface} />}
        {drawn && route!.start && <Path d={rings([route!.start])} stroke={c.successText} strokeWidth={4} fill={c.successText} />}
      </Svg>}
      <View style={s.top} pointerEvents="none">
        <Text style={s.k}>Lộ trình hôm nay</Text>
        <HeroFigure size="sm" value={drawn ? kmText(route!.km) : '—'} tail={drawn ? ' km' : undefined} />
      </View>
      {/* after the label: my position is never hidden under it */}
      {drawn && end && <Animated.View pointerEvents="none" style={[s.pin, { transform: pin.getTranslateTransform() }]}>
        <LivePulse live={live && !paused} color={paused ? c.borderControl : fresh.teal} size={14} />
      </Animated.View>}
      {!drawn && <Text style={s.empty}>Lộ trình hiện khi GPS ghi trong ca</Text>}
    </View>
  );
}

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  sheet: { height: H, borderRadius: 20, borderWidth: 1.5, borderColor: c.ink, backgroundColor: c.surface, overflow: 'hidden' },
  pin: { position: 'absolute', left: 0, top: 0, width: PIN, height: PIN, alignItems: 'center', justifyContent: 'center' },
  // the label sits on its own scrap of paper, so the ink of the route passes behind the words, never through them
  top: { position: 'absolute', top: sp.s3, left: sp.s4 - 8, maxWidth: '80%', paddingHorizontal: 8, paddingBottom: 2, borderRadius: 12, backgroundColor: c.surface, alignItems: 'flex-start' },
  k: { ...t.caption, color: c.inkMuted },
  empty: { ...t.body, color: c.inkMuted, position: 'absolute', left: sp.s4, right: sp.s4, bottom: sp.s4 },
});
