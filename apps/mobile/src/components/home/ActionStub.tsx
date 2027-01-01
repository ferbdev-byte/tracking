import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BlurView } from 'expo-blur';
import { theme, fresh, glass, UI_KIEU } from '../../theme';
import { useReduceMotion } from '../../theme/motion';
import type { ButtonVariant } from '../ui/Button';

// Đề xuất B240b (theme/uiKieu.ts): kiểu A draws the stub as one big ink block with 32 px corners (no ticket bites), joined to
// the ink dock under it; kiểu B as a sheet of glass (blur, a dense light veil, a bright rim) with ink words and solid buttons.
// Đề xuất B240c kiểu C: the top of the forest slab — 28 px top corners, square below, laid so it runs on under the tab bar
// (the screen slides it under by `slab.overlap`), so the action and the tabs read as one block in the thumb zone.
// Kiểu D · Vòng Ngọc (B270): one flat block with 36 px corners floating above the ink dock, in the colour the caller gives
// (`fill`: the shift's state, theme stateBlocks); no tear, no live line — the colour is the state. Without `fill` it is
// the forest of the running shift, and the exports below are its words and buttons (white, lime).
const KIEU_A = UI_KIEU === 'a', KIEU_B = UI_KIEU === 'b', KIEU_C = UI_KIEU === 'c', KIEU_D = UI_KIEU === 'd';
const R = KIEU_D ? theme.radius.xl : KIEU_A ? 32 : KIEU_B || KIEU_C ? 28 : 20, BITE = 9, PAD = KIEU_A || KIEU_D ? 14 : KIEU_C ? 16 : 12, GAP = KIEU_C || KIEU_D ? 14 : 18;
const FILL = KIEU_A ? fresh.dock : KIEU_D ? theme.hero.ground : fresh.teal;
/** What the stub's words, marks and buttons are drawn in: white on cobalt or ink; ink and cobalt on kiểu B's glass. */
export const stubInk = KIEU_B ? fresh.ink : KIEU_D ? theme.hero.ink : fresh.onTeal;
export const stubInkMuted = KIEU_B ? fresh.inkMuted : KIEU_A ? fresh.onDockMuted : KIEU_D ? theme.hero.inkMuted : fresh.onTealMuted;
export const stubMark = KIEU_B ? fresh.teal : fresh.glow;
export const stubMain: ButtonVariant = KIEU_B ? 'primary' : 'inverse';
export const stubMainIcon = KIEU_B ? fresh.onTeal : KIEU_D ? theme.colors.onGlow : fresh.teal;
export const stubSide: ButtonVariant = KIEU_B ? 'secondary' : 'onDark';
export const stubSlide = KIEU_B ? 'solid' as const : 'cobalt' as const;

/** The stub's outline: a block with 20 px corners; with a tear line at `seam` it is a ticket, bitten on both edges there. */
export function stubPath(w: number, h: number, seam: number | null, r = R, n = BITE) {
  const edge = (x: number, down: boolean) => seam == null ? '' : `V${seam + (down ? -n : n)} A${n} ${n} 0 0 0 ${x} ${seam + (down ? n : -n)} `;
  return `M${r} 0 H${w - r} A${r} ${r} 0 0 1 ${w} ${r} ${edge(w, true)}V${h - r} A${r} ${r} 0 0 1 ${w - r} ${h} H${r} A${r} ${r} 0 0 1 0 ${h - r} ${edge(0, false)}V${r} A${r} ${r} 0 0 1 ${r} 0 Z`;
}

/**
 * The action stub (đề xuất B240, 25/12/2026 · "Expressive vẽ bằng Giấy & Mực"): the screen's one main action as a cobalt
 * ticket stub in the thumb zone, just above the ink dock. It is the only shape in the app that changes: while it waits it is
 * a ticket, bitten on both edges along a dashed tear line under `head`; once the shift is `live` the bites close into a
 * plain block and a lime line draws in along the top. Each time `shape` changes the block springs up from a squashed
 * state and its content fades in. Transforms and opacity only (native driver); still under Reduce Motion.
 */
export default function ActionStub({ shape, live = false, head, children, style, onHeight, fill }: {
  /** Names the state shown; a new name plays the change. */
  shape: string; live?: boolean;
  /** Kiểu D: the block's colour (the shift's state, theme stateBlocks). */
  fill?: string;
  /** The line above the tear: which state the shift is in. */
  head?: React.ReactNode; children: React.ReactNode; style?: StyleProp<ViewStyle>; onHeight?: (height: number) => void;
}) {
  const reduceMotion = useReduceMotion();
  const [box, setBox] = useState({ w: 0, h: 0 }), [seam, setSeam] = useState(0);
  const settle = useRef(new Animated.Value(1)).current, line = useRef(new Animated.Value(live ? 1 : 0)).current;
  const drawn = useRef(false);
  useLayoutEffect(() => {
    if (!drawn.current) { drawn.current = true; return; }
    if (reduceMotion) { settle.setValue(1); return; }
    settle.setValue(0);
    const animation = Animated.spring(settle, { toValue: 1, ...theme.motion.spring.spatial, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => { animation.stop(); settle.setValue(1); };
  }, [shape, reduceMotion, settle]);
  useEffect(() => {
    if (reduceMotion) { line.setValue(live ? 1 : 0); return; }
    const animation = Animated.spring(line, { toValue: live ? 1 : 0, ...theme.motion.spring.spatial, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => animation.stop();
  }, [live, reduceMotion, line]);
  const tear = !KIEU_A && !KIEU_B && !KIEU_C && !KIEU_D && head && !live && seam > 0 ? seam : null;
  return (
    <View style={[s.root, style]} onLayout={e => { const { width: w, height: h } = e.nativeEvent.layout; setBox({ w, h }); onHeight?.(h); }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.ground, { transform: [
        { scaleY: settle.interpolate({ inputRange: [0, 1], outputRange: [KIEU_A ? 0.72 : 0.8, 1] }) }, { scaleX: settle.interpolate({ inputRange: [0, 1], outputRange: [KIEU_A ? 1.06 : 1.03, 1] }) }] }]}>
        {KIEU_D ? <><View style={s.halo} /><View style={[StyleSheet.absoluteFill, s.block, fill ? { backgroundColor: fill } : null]} /></>
          : KIEU_B ? <View style={[StyleSheet.absoluteFill, s.glass]}><BlurView intensity={50} tint="default" style={StyleSheet.absoluteFill} /><View style={[StyleSheet.absoluteFill, s.veil]} /></View>
          : KIEU_C ? <View style={[StyleSheet.absoluteFill, s.slabTop]} />
          : box.w > 0 ? <Svg width={box.w} height={box.h}>
          <Path d={stubPath(box.w, box.h, tear)} fill={FILL} />
          {tear != null && <Path d={`M${BITE + 8} ${tear} H${box.w - BITE - 8}`} stroke={fresh.glassLine} strokeWidth={1.5} strokeDasharray="1 7" strokeLinecap="round" fill="none" />}
        </Svg> : <View style={[StyleSheet.absoluteFill, s.block]} />}
        {!KIEU_D && <Animated.View style={[s.live, { transform: [{ scaleX: line }] }]} />}
      </Animated.View>
      <Animated.View style={[s.content, { opacity: settle.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }) }]}>
        {head ? <View onLayout={e => setSeam(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height + GAP / 2))}>{head}</View> : null}
        {children}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { alignSelf: 'stretch' },
  ground: { transformOrigin: 'bottom' },
  block: { backgroundColor: FILL, borderRadius: R },
  // D: a 4 px ring of the ground cuts the floating block out of the cards that scroll under it (as the pearl is cut out of
  // its ring); the dock has the same ring (navigation/TabBar)
  halo: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: R + 4, backgroundColor: theme.colors.screenGround },
  slabTop: { backgroundColor: FILL, borderTopLeftRadius: R, borderTopRightRadius: R },
  glass: { borderRadius: R, overflow: 'hidden', borderWidth: 1, borderColor: glass.edge, ...theme.shadows.drawer },
  veil: { backgroundColor: glass.sheet },
  // what is live: a lime line along the top edge, between the corners (cobalt on kiểu B's light glass)
  live: { position: 'absolute', top: 0, left: R, right: R, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: stubMark, transformOrigin: 'left' },
  content: { padding: PAD, gap: GAP },
});
