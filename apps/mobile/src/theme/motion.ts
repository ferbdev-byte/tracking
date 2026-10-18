// Design Tokens - Motion Durations, Easings, and Accessibility helpers
import { AccessibilityInfo, Easing, Animated } from 'react-native';
import { useEffect, useState } from 'react';

export const motion = {
  durations: {
    instant: 0,
    fast: 150,
    normal: 250,
    smooth: 350,
    slow: 500,
    pulse: 1800,
    shimmer: 1200,
  },
  easing: {
    standard: Easing.bezier(0.4, 0.0, 0.2, 1),
    decelerate: Easing.out(Easing.cubic),
    accelerate: Easing.in(Easing.cubic),
    sharp: Easing.bezier(0.4, 0.0, 0.6, 1),
    linear: Easing.linear,
  },
  spring: {
    gentle: { friction: 8, tension: 40 },
    bouncy: { friction: 5, tension: 50 },
    snappy: { friction: 7, tension: 70 },
  },
} as const;

let reduceMotionCache = false;

// Check OS reduce motion setting
AccessibilityInfo.isReduceMotionEnabled()
  .then((enabled) => {
    reduceMotionCache = enabled;
  })
  .catch(() => {});

AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
  reduceMotionCache = enabled;
});

export const isReduceMotionEnabled = () => reduceMotionCache;

export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(reduceMotionCache);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      subscription?.remove?.();
    };
  }, []);

  return reduceMotion;
}

/**
 * Helper to adjust timing based on Reduce Motion setting
 */
export function getMotionDuration(duration: number, forceReduce?: boolean): number {
  if (forceReduce || reduceMotionCache) return 0;
  return duration;
}
