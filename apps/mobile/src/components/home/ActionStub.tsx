import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { theme, fresh } from '../../theme';
import { useReduceMotion } from '../../theme/motion';

const R = 20, BITE = 9, PAD = 12, GAP = 18;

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
export default function ActionStub({ shape, live = false, head, children, style, onHeight }: {
  /** Names the state shown; a new name plays the change. */
  shape: string; live?: boolean;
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
  const tear = head && !live && seam > 0 ? seam : null;
  return (
    <View style={[s.root, style]} onLayout={e => { const { width: w, height: h } = e.nativeEvent.layout; setBox({ w, h }); onHeight?.(h); }}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.ground, { transform: [
        { scaleY: settle.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }, { scaleX: settle.interpolate({ inputRange: [0, 1], outputRange: [1.03, 1] }) }] }]}>
        {box.w > 0 ? <Svg width={box.w} height={box.h}>
          <Path d={stubPath(box.w, box.h, tear)} fill={fresh.teal} />
          {tear != null && <Path d={`M${BITE + 8} ${tear} H${box.w - BITE - 8}`} stroke={fresh.glassLine} strokeWidth={1.5} strokeDasharray="1 7" strokeLinecap="round" fill="none" />}
        </Svg> : <View style={[StyleSheet.absoluteFill, s.block]} />}
        <Animated.View style={[s.live, { transform: [{ scaleX: line }] }]} />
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
  block: { backgroundColor: fresh.teal, borderRadius: R },
  // what is live: a lime line along the top edge, between the corners
  live: { position: 'absolute', top: 0, left: R, right: R, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: fresh.glow, transformOrigin: 'left' },
  content: { padding: PAD, gap: GAP },
});
