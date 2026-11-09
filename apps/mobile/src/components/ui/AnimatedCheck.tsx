import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { theme } from '../../theme';
import { useReduceMotion } from '../../theme/motion';

// Length of the tick below in its 24-unit box (6.4 + 13.4), rounded up so the dash hides it fully.
const LENGTH = 20;
let parts: { Svg: React.ComponentType<any>; Tick: React.ComponentType<any> } | null = null;
// Loaded on first draw (same pattern as the other optional native parts), so importing the ui kit stays light.
function svgParts() {
  if (!parts) {
    const svg = require('react-native-svg');
    parts = { Svg: svg.default, Tick: Animated.createAnimatedComponent(svg.Path) };
  }
  return parts;
}

/** A line check that draws itself once (300 ms, the one ease) when a success state appears; already drawn under reduced motion. */
export default function AnimatedCheck({ size = 24, color = theme.colors.successText, strokeWidth = 2.4, delay = 0 }: { size?: number; color?: string; strokeWidth?: number; delay?: number }) {
  const reduceMotion = useReduceMotion();
  const offset = useRef(new Animated.Value(reduceMotion ? 0 : LENGTH)).current;
  useEffect(() => {
    if (reduceMotion) { offset.setValue(0); return; }
    offset.setValue(LENGTH);
    const draw = Animated.timing(offset, { toValue: 0, duration: theme.motion.durations.smooth, delay, easing: theme.motion.easing.taste, useNativeDriver: false, isInteraction: false });
    draw.start(); return () => draw.stop();
  }, [offset, reduceMotion, delay]);
  const { Svg, Tick } = svgParts();
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Tick d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${LENGTH} ${LENGTH}`} strokeDashoffset={offset} />
      </Svg>
    </View>
  );
}
