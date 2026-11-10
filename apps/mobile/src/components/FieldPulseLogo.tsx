import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { theme, fresh } from '../theme';
import { useReduceMotion } from '../theme/motion';

// The app's mark (direction "C · Giấy & Mực", owner 10/11/2026: "làm lại logo ứng dụng, yêu cầu animation"): the working day
// as three rising ticks — the ruler on Hôm nay — the tallest one lime, and a cobalt dot for the place where the shift
// starts. The same drawing as the launcher icon (scripts/generate-mobile-brand.cjs, viewBox 64). Here it moves: the ticks
// rise one after another and the dot drops in when the app opens; under Reduce Motion it is simply shown.
const TICKS = [{ x: 14, h: 16 }, { x: 28, h: 28 }, { x: 42, h: 40 }];

export default function FieldPulseLogo({ size = 32, color = fresh.onDock, animated = true }: { size?: number; color?: string; animated?: boolean }) {
  const reduceMotion = useReduceMotion();
  const still = !animated || reduceMotion;
  const rise = useRef(TICKS.map(() => new Animated.Value(still ? 1 : 0))).current;
  const dot = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { rise.forEach(value => value.setValue(1)); dot.setValue(1); return; }
    const animation = Animated.sequence([
      Animated.stagger(110, rise.map(value => Animated.timing(value, { toValue: 1, duration: 380, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true, isInteraction: false }))),
      Animated.spring(dot, { toValue: 1, speed: 14, bounciness: 12, useNativeDriver: true, isInteraction: false }),
    ]);
    animation.start(); return () => animation.stop();
  }, [still, rise, dot]);
  const u = size / 64;
  return <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {TICKS.map((tick, i) => <Animated.View key={tick.x} style={[s.tick, {
      left: tick.x * u, bottom: 14 * u, width: 8 * u, height: tick.h * u, borderRadius: 3 * u,
      backgroundColor: i === TICKS.length - 1 ? theme.colors.glow : color, transformOrigin: 'bottom', transform: [{ scaleY: rise[i] }],
    }]} />)}
    <Animated.View style={[s.tick, {
      left: 13 * u, top: 15 * u, width: 10 * u, height: 10 * u, borderRadius: 5 * u, backgroundColor: fresh.ring,
      opacity: dot, transform: [{ translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [-8 * u, 0] }) }],
    }]} />
  </View>;
}

const s = StyleSheet.create({ tick: { position: 'absolute' } });
