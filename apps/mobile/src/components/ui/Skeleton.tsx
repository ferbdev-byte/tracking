import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, DimensionValue, ViewStyle, StyleProp } from 'react-native';
import { theme } from '../../theme';
import { useReduceMotion } from '../../theme/motion';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  variant?: 'rect' | 'circle' | 'text';
  style?: StyleProp<ViewStyle>;
}

export default function Skeleton({
  width = '100%',
  height = 20,
  borderRadius,
  variant = 'rect',
  style,
}: SkeletonProps) {
  const reduceMotion = useReduceMotion();
  const shimmerAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    if (reduceMotion) {
      shimmerAnim.setValue(0.5);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 0.9,
          duration: theme.motion.durations.shimmer / 2,
          easing: theme.motion.easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0.35,
          duration: theme.motion.durations.shimmer / 2,
          easing: theme.motion.easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }),
      ])
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [shimmerAnim, reduceMotion]);

  let computedRadius = borderRadius;
  if (computedRadius === undefined) {
    if (variant === 'circle') {
      computedRadius = 9999;
    } else if (variant === 'text') {
      computedRadius = theme.radius.xs;
    } else {
      computedRadius = theme.radius.md;
    }
  }

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height: variant === 'text' && typeof height === 'number' ? Math.min(height, 16) : height,
          borderRadius: computedRadius,
          opacity: shimmerAnim,
          backgroundColor: theme.colors.skeletonBase,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  skeleton: {
    overflow: 'hidden',
  },
});
