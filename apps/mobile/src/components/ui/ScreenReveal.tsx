import React, { useCallback, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useReduceMotion } from '../../theme/motion';
import { motionSpec } from '../../theme/designTokens';

export default function ScreenReveal({ children, delay = 0, fill = true }: { children: React.ReactNode; delay?: number; fill?: boolean }) {
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(1)).current;
  useFocusEffect(useCallback(() => {
    if (reduceMotion) { progress.setValue(1); return; }
    progress.setValue(0);
    const animation = Animated.timing(progress, { toValue: 1, duration: motionSpec.revealDuration, delay, useNativeDriver: true, isInteraction: false });
    animation.start(); return () => { animation.stop(); progress.setValue(1); };
  }, [progress, reduceMotion, delay]));
  return <Animated.View style={[fill && styles.root, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [motionSpec.revealOffset, 0] }) }] }]}>{children}</Animated.View>;
}
const styles = StyleSheet.create({ root: { flex: 1 } });
