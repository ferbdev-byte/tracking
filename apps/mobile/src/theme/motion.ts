// Design Tokens - Motion Durations, Easings, and Accessibility helpers
import { AccessibilityInfo, Easing } from 'react-native';
import { useSyncExternalStore } from 'react';

export const motion = {
  durations: {
    instant: 0,
    press: 90,
    fast: 150,
    normal: 220,
    smooth: 300,
    slow: 500,
    pulse: 1800,
    // a live sign (open shift, GPS on): one ring grows and fades, never faster, never longer than 4 s
    livePulse: 2400,
    shimmer: 1200,
  },
  easing: {
    // taste-skill's one ease: quick start, soft landing, no bounce
    taste: Easing.bezier(0.2, 0.8, 0.2, 1),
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
    // App v2: a press sinks fast and springs back with a small, friendly overshoot; the tab pill slides on the same feel.
    press: { speed: 40, bounciness: 6 },
    release: { speed: 18, bounciness: 10 },
    slide: { speed: 16, bounciness: 6 },
    // Expressive (đề xuất B240, 25/12/2026; Material 3 Expressive's motion scheme as physics for Animated.spring): what
    // moves or changes shape overshoots a little (damping ratio 0.8, fast 0.6); what only fades never does (ratio 1).
    spatial: { stiffness: 380, damping: 31, mass: 1 },
    spatialFast: { stiffness: 800, damping: 34, mass: 1 },
    effect: { stiffness: 1600, damping: 80, mass: 1 },
  },
} as const;

// Fail closed until the OS preference is known.
let reduceMotionCache = true;
let receivedMotionEvent = false;
const motionListeners = new Set<() => void>();

function updateMotionPreference(enabled: boolean) {
  if (reduceMotionCache === enabled) return;
  reduceMotionCache = enabled;
  motionListeners.forEach(listener => listener());
}

function subscribeMotion(listener: () => void) {
  motionListeners.add(listener);
  return () => { motionListeners.delete(listener); };
}

// Check OS reduce motion setting
AccessibilityInfo.isReduceMotionEnabled()
  .then((enabled) => {
    // An OS event can arrive before the initial async query returns.
    if (!receivedMotionEvent) updateMotionPreference(enabled);
  })
  .catch(() => {});

AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
  receivedMotionEvent = true;
  updateMotionPreference(enabled);
});

export const isReduceMotionEnabled = () => reduceMotionCache;

export function useReduceMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, isReduceMotionEnabled, () => true);
}

/**
 * Helper to adjust timing based on Reduce Motion setting
 */
export function getMotionDuration(duration: number, forceReduce?: boolean): number {
  if (forceReduce || reduceMotionCache) return 0;
  return duration;
}
