import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import HeroFigure from '../ui/HeroFigure';
import LivePulse from '../ui/LivePulse';
import { routeModel, RoutePoint } from '../../utils/homeToday';
import { useReduceMotion } from '../../theme/motion';
import { theme, fresh, glass, UI_KIEU } from '../../theme';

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
export default function RouteSheet({ points, checkins = [], live, paused, full = false, top = 0 }: {
  points: RoutePoint[]; checkins?: RoutePoint[]; live: boolean; paused: boolean;
  /** Đề xuất B240b kiểu B: the route fills the screen behind Ca làm's glass sheet, on a quiet street map; `top` keeps the
   *  route and its label below the screen's header. */
  full?: boolean; top?: number;
}) {
  const reduceMotion = useReduceMotion();
  const [{ w, h }, setBox] = useState({ w: 0, h: 0 });
  // full: the route keeps to the part of the screen the sheet leaves open at rest
  const routeH = full ? Math.max(H, Math.round(h * 0.34)) : H;
  const route = useMemo(() => (w > 0 ? routeModel(points, w, routeH, checkins, INSET) : null), [points, checkins, w, routeH]);
  const pin = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const placed = useRef(false);
  const end = route?.end;
  const dy = full ? top : 0;
  useEffect(() => {
    if (!end) return;
    const to = { x: end.x - PIN / 2, y: end.y + dy - PIN / 2 };
    if (!placed.current || reduceMotion) { placed.current = true; pin.setValue(to); return; }
    const glide = Animated.spring(pin, { toValue: to, ...theme.motion.spring.spatial, useNativeDriver: true, isInteraction: false });
    glide.start(); return () => glide.stop();
  }, [end?.x, end?.y, dy, reduceMotion, pin]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawn = !!route?.path;
  const routeLines = <>
    {/* kiểu B: a white casing under a cobalt line, like a route on a map */}
    {drawn && full && <Path d={route!.path} stroke={c.surface} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" fill="none" />}
    {drawn && <Path d={route!.path} stroke={full ? fresh.teal : c.ink} strokeWidth={full ? 5 : 4} strokeLinecap="round" strokeLinejoin="round" fill="none" />}
    {drawn && route!.marks.length > 0 && <Path d={rings(route!.marks)} stroke={c.ink} strokeWidth={2.5} fill={c.surface} />}
    {drawn && route!.start && <Path d={rings([route!.start])} stroke={c.successText} strokeWidth={4} fill={c.successText} />}
  </>;
  return (
    <View style={full ? s.full : s.sheet} onLayout={e => setBox({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })} accessible
      accessibilityLabel={drawn ? `Lộ trình hôm nay ${kmText(route!.km)} km, ${route!.count} điểm, ${checkins.length} check-in` : 'Chưa có lộ trình hôm nay'}>
      {w > 0 && <Svg width={w} height={full ? h : H} style={StyleSheet.absoluteFill}>
        {full ? <><Streets w={w} h={h} /><G transform={`translate(0 ${dy})`}>{routeLines}</G></>
          : <><Path d={dots(w, H)} stroke={c.line} strokeWidth={2.5} strokeLinecap="round" fill="none" />{routeLines}</>}
      </Svg>}
      <View style={[s.top, full && [s.topGlass, { top: dy + sp.s2 }]]} pointerEvents="none">
        <Text style={s.k}>Lộ trình hôm nay</Text>
        <HeroFigure size="sm" value={drawn ? kmText(route!.km) : '—'} tail={drawn ? ' km' : undefined} />
      </View>
      {/* after the label: my position is never hidden under it */}
      {drawn && end && <Animated.View pointerEvents="none" style={[s.pin, { transform: pin.getTranslateTransform() }]}>
        <LivePulse live={live && !paused} color={paused ? c.borderControl : fresh.teal} size={14} />
      </Animated.View>}
      {!drawn && <Text style={full ? [s.emptyGlass, { top: dy + 96 }] : s.empty}>Lộ trình hiện khi GPS ghi trong ca</Text>}
    </View>
  );
}

/** Kiểu B's map ground: quiet blocks between white streets, a park and a river, the same on every phone (no map tiles). */
function Streets({ w, h }: { w: number; h: number }) {
  const rows = Array.from({ length: Math.ceil(h / 118) + 1 }, (_, i) => 52 + i * 118);
  const cols = Array.from({ length: Math.ceil(w / 104) + 1 }, (_, i) => 36 + i * 104);
  const grid = rows.map(y => `M0 ${y}H${w}`).join('') + cols.map(x => `M${x} 0V${h}`).join('');
  return <>
    <Rect x={0} y={0} width={w} height={h} fill={c.surfaceSunken} />
    <Path d={`M0 ${h * 0.62} C${w * 0.3} ${h * 0.55} ${w * 0.55} ${h * 0.78} ${w} ${h * 0.7} V${h * 0.78} C${w * 0.55} ${h * 0.86} ${w * 0.3} ${h * 0.63} 0 ${h * 0.7} Z`} fill={fresh.skyTint} />
    <Rect x={cols[1] + 8} y={rows[1] + 8} width={88} height={102} rx={14} fill={fresh.blobMint} opacity={0.7} />
    <Path d={grid} stroke={c.surface} strokeWidth={9} fill="none" />
    <Path d={`M0 ${h * 0.9} L${w} ${h * 0.18}`} stroke={c.surface} strokeWidth={15} fill="none" />
  </>;
}

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const s = StyleSheet.create({
  // B240b: kiểu A draws the sheet as a big white tile without the ink line
  sheet: { height: H, borderRadius: UI_KIEU === 'hien-tai' ? 20 : theme.radius.card, borderWidth: UI_KIEU === 'hien-tai' ? 1.5 : 0, borderColor: c.ink, backgroundColor: c.surface, overflow: 'hidden' },
  full: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.surfaceSunken, overflow: 'hidden' },
  topGlass: { left: sp.s4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, backgroundColor: glass.sheet, borderWidth: 1, borderColor: glass.edge },
  emptyGlass: { ...t.body, color: c.inkMuted, position: 'absolute', left: sp.s4, right: sp.s4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, overflow: 'hidden', backgroundColor: glass.sheet },
  pin: { position: 'absolute', left: 0, top: 0, width: PIN, height: PIN, alignItems: 'center', justifyContent: 'center' },
  // the label sits on its own scrap of paper, so the ink of the route passes behind the words, never through them
  top: { position: 'absolute', top: sp.s3, left: sp.s4 - 8, maxWidth: '80%', paddingHorizontal: 8, paddingBottom: 2, borderRadius: 12, backgroundColor: c.surface, alignItems: 'flex-start' },
  k: { ...t.caption, color: c.inkMuted },
  empty: { ...t.body, color: c.inkMuted, position: 'absolute', left: sp.s4, right: sp.s4, bottom: sp.s4 },
});
