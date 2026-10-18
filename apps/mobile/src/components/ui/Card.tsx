import React, { useRef } from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  StyleProp,
  TouchableWithoutFeedback,
  Animated,
} from 'react-native';
import { theme } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';

export interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  variant?: 'surface' | 'elevated' | 'outlined' | 'subtle';
  padding?: keyof typeof theme.spacing;
  accessibilityLabel?: string;
}

export default function Card({
  children,
  style,
  onPress,
  variant = 'surface',
  padding = 'md',
  accessibilityLabel,
}: CardProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (!onPress || isReduceMotionEnabled()) return;
    Animated.spring(scale, {
      toValue: 0.98,
      useNativeDriver: true,
      friction: 8,
      tension: 50,
    }).start();
  };

  const handlePressOut = () => {
    if (!onPress || isReduceMotionEnabled()) return;
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 8,
      tension: 40,
    }).start();
  };

  const variantStyle = styles[variant] || styles.surface;
  const paddingStyle = { padding: theme.spacing[padding] ?? theme.spacing.md };

  const content = (
    <Animated.View
      style={[
        styles.base,
        variantStyle,
        paddingStyle,
        style,
        onPress ? { transform: [{ scale }] } : undefined,
      ]}
    >
      {children}
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableWithoutFeedback
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {content}
      </TouchableWithoutFeedback>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
  },
  surface: {
    backgroundColor: theme.colors.surfaceCard,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.card,
  },
  elevated: {
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    ...theme.shadows.elevated,
  },
  outlined: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5,
    borderColor: theme.colors.borderStrong,
  },
  subtle: {
    backgroundColor: theme.colors.backgroundSubtle,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
});
