import React, { useEffect, useRef } from 'react';
import { StyleSheet, Animated, DimensionValue, ViewStyle, StyleProp } from 'react-native';
import { theme } from '../../theme';
import { useReduceMotion } from '../../theme/motion';

// Calm skeleton bar in surface-sunken. Decorative: the surrounding container (e.g. StateView
// kind="loading") carries the busy state and the spoken label.
export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  variant?: 'rect' | 'circle' | 'text';
  style?: StyleProp<ViewStyle>;
}

export default function Skeleton({ width = '100%', height = 20, borderRadius, variant = 'rect', style }: SkeletonProps) {
  const reduceMotion = useReduceMotion();
  const shimmerAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      shimmerAnim.setValue(1);
      return;
    }
    const half = theme.motion.durations.shimmer / 2;
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, { toValue: 0.55, duration: half, easing: theme.motion.easing.linear, useNativeDriver: true, isInteraction: false }),
        Animated.timing(shimmerAnim, { toValue: 1, duration: half, easing: theme.motion.easing.linear, useNativeDriver: true, isInteraction: false }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [shimmerAnim, reduceMotion]);

  const computedRadius = borderRadius ?? (variant === 'circle' ? 9999 : theme.radius.sm);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.skeleton,
        {
          width,
          height: variant === 'text' && typeof height === 'number' ? Math.min(height, 12) : height,
          borderRadius: computedRadius,
          opacity: shimmerAnim,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  skeleton: { overflow: 'hidden', backgroundColor: theme.colors.skeletonBase },
});
