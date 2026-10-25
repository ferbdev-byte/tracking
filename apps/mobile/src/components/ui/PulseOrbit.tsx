import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useReduceMotion } from '../../theme/motion';
import { theme } from '../../theme';
import { MapPin } from 'lucide-react-native';

function PulseOrbit({ size = 180, muted = false }: { size?: number; muted?: boolean }) {
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (reduceMotion || !active || !focused || muted) { rotation.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(rotation, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
    loop.start(); return () => loop.stop();
  }, [rotation, reduceMotion, active, focused, muted]);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, opacity: muted ? 0.5 : 1 }}>
    <View style={[styles.guide, { width: size * 0.78, height: size * 0.78, borderRadius: size / 2, top: size * 0.11, left: size * 0.11 }]} />
    <View style={[styles.axis, { width: size * 0.9, top: size / 2, left: size * 0.05 }]} />
    <View style={[styles.axis, { width: size * 0.9, top: size / 2, left: size * 0.05, transform: [{ rotate: '90deg' }] }]} />
    <Animated.View testID="orbit-motion" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', transform: [{ translateY: rotation.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -3, 0] }) }] }]}>
      <View style={[styles.pin, { width: size * 0.48, height: size * 0.48, borderRadius: size * 0.24 }]}><MapPin size={size * 0.28} color={theme.colors.primary} strokeWidth={1.6} /></View>
    </Animated.View>
  </View>;
}
const styles = StyleSheet.create({
  guide: { position: 'absolute', borderWidth: 1, borderColor: theme.colors.border },
  axis: { position: 'absolute', height: 1, backgroundColor: theme.colors.border, opacity: 0.45 },
  pin: { backgroundColor: theme.colors.workSurface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.borderStrong },
});
export default memo(PulseOrbit);
