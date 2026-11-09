import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useReduceMotion } from '../../theme/motion';
import { theme } from '../../theme';

/**
 * A live sign, only where something is really live (an open shift, GPS sending): a still dot and one ring that grows
 * and fades every 2.4 s. The ring rests (dot only) when `live` is false, under reduced motion, while the app is in the
 * background or the screen is not in front. Decorative: the words next to it say the state.
 */
function LivePulse({ live = true, size = 8, color = theme.colors.successText }: { live?: boolean; size?: number; color?: string }) {
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!live || reduceMotion || !active || !focused) { ring.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: theme.motion.durations.livePulse, easing: theme.motion.easing.taste, useNativeDriver: true, isInteraction: false }));
    loop.start(); return () => loop.stop();
  }, [ring, live, reduceMotion, active, focused]);
  const box = size * 2.5;
  const dot = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.box, { width: box, height: box }]}>
      {live ? <Animated.View testID="live-pulse-ring" style={[styles.ring, dot, { backgroundColor: color, opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] }) }] }]} /> : null}
      <View style={[dot, { backgroundColor: live ? color : theme.colors.borderControl }]} />
    </View>
  );
}
const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
});
export default memo(LivePulse);
