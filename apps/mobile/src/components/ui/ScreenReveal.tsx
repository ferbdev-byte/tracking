import React, { useCallback, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useReduceMotion } from '../../theme/motion';
import { motionSpec } from '../../theme/designTokens';

/** Rises into place when the screen comes to the front; `pop` also grows from 90 % (tiles, owner 09/11/2026 "nhiều animation"). */
export default function ScreenReveal({ children, delay = 0, fill = true, pop = false, style }: { children: React.ReactNode; delay?: number; fill?: boolean; pop?: boolean; style?: any }) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(1)).current;
  useFocusEffect(useCallback(() => {
    if (reduceMotion) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: motionSpec.revealDuration, delay, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => { animation.stop(); progress.setValue(1); };
  }, [progress, reduceMotion, delay]));
  const transform: any[] = [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.revealOffset, 0] }) }];
  if (pop) transform.push({ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) });
  return <Animated.View style={[fill && styles.root, style, { opacity: progress, transform }]}>{children}</Animated.View>;
}
const styles = StyleSheet.create({ root: { flex: 1 } });
