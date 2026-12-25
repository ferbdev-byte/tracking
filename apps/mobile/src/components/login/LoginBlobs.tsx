import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReduceMotion } from '../../theme/motion';
import { fresh, UI_KIEU } from '../../theme';
import { cookiePath } from '../home/MorphStart';

const COOKIE = 300;

/**
 * Đăng nhập's ground (direction "B · Bạc hà tươi", Claude Design canvas artboard B-DangNhap): three soft blobs — mint, sky,
 * lilac — drifting slowly behind the greeting. Decorative only; still under Reduce Motion.
 */
export default function LoginBlobs() {
  const reduceMotion = useReduceMotion();
  const drift = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    if (reduceMotion) { drift.forEach(d => d.setValue(0)); return; }
    const loops = drift.map((d, i) => Animated.loop(Animated.sequence([
      Animated.timing(d, { toValue: 1, duration: 3500 + i * 500, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(d, { toValue: 0, duration: 3500 + i * 500, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ])));
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [reduceMotion]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = (d: Animated.Value, x: number, y: number, grow = 0) => ({ transform: [
    { translateX: d.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
    { translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
    { scale: d.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + grow] }) },
  ] });
  // B240c kiểu C: nothing drifts; the forest sign of LoginHeader is the picture
  if (UI_KIEU === 'c') return null;
  // B240b kiểu A: one big lime cookie turning slowly in the top-right corner of the cobalt field, clear of every word
  if (UI_KIEU === 'a') return <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    <Animated.View style={[s.cookie, { transform: [{ rotate: drift[0].interpolate({ inputRange: [0, 1], outputRange: ['0deg', '28deg'] }) }] }]}>
      <Svg width={COOKIE} height={COOKIE}><Path d={cookiePath(COOKIE, 0.07, COOKIE / 2, 12)} fill={fresh.glow} /></Svg>
    </Animated.View>
  </View>;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    <Animated.View style={[s.blob, { left: -70, top: -60, width: 260, height: 260, borderRadius: 130, backgroundColor: fresh.blobMint }, move(drift[0], 18, -14, 0.06)]} />
    <Animated.View style={[s.blob, { right: -80, top: 120, width: 220, height: 220, borderRadius: 110, backgroundColor: fresh.blobSky }, move(drift[1], -16, 12)]} />
    <Animated.View style={[s.blob, { left: 196, top: 150, width: 90, height: 90, borderRadius: 45, backgroundColor: fresh.blobLilac }, move(drift[0], 12, 10)]} />
  </View>;
}
const s = StyleSheet.create({ blob: { position: 'absolute' }, cookie: { position: 'absolute', right: -110, top: -130, width: COOKIE, height: COOKIE } });
