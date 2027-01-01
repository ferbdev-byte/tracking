import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useReduceMotion } from '../theme/motion';
import { fresh, theme, UI_KIEU } from '../theme';

// Kiểu D · Vòng Ngọc (B270-3): a still, solid ring in the action colour. Lime is no line on a light ground, and motion in D
// only answers a touch, so the ring does not turn.
const KIEU_D = UI_KIEU === 'd';

/**
 * Tôi's avatar ring (direction "B · Bạc hà tươi", Claude Design canvas artboard B-Toi): a dashed bright-teal halo turning
 * slowly around the avatar while the screen is in front. Decorative; still under Reduce Motion.
 */
export default function AvatarHalo({ size = 92, children }: { size?: number; children: React.ReactNode }) {
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (KIEU_D || reduceMotion || !focused) { turn.stopAnimation(); return; }
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 12000, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
    loop.start(); return () => loop.stop();
  }, [turn, reduceMotion, focused]);
  return <View style={[s.root, { width: size, height: size }]}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.halo, { borderRadius: size / 2, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
    {children}
  </View>;
}
const s = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  halo: KIEU_D ? { borderWidth: 2, borderColor: theme.colors.navy } : { borderWidth: 3, borderStyle: 'dashed', borderColor: fresh.glow },
});
