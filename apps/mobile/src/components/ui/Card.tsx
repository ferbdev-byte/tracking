import React, { useRef } from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  StyleProp,
  TouchableWithoutFeedback,
  Animated,
  Platform,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { theme } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

export interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  variant?: 'surface' | 'elevated' | 'outlined' | 'subtle' | 'glass';
  padding?: keyof typeof theme.spacing;
  accessibilityLabel?: string;
  useBlur?: boolean;
}

export default function Card({
  children,
  style,
  onPress,
  variant = 'surface',
  padding = 'md',
  accessibilityLabel,
  useBlur = false,
}: CardProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (!onPress) return;
    hapticFeedback.touch();
    if (isReduceMotionEnabled()) return;
    Animated.spring(scale, {
      toValue: 0.98,
      useNativeDriver: true,
      friction: 8,
      tension: 60,
    }).start();
  };

  const handlePressOut = () => {
    if (!onPress || isReduceMotionEnabled()) return;
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 8,
      tension: 50,
    }).start();
  };

  const variantStyle = styles[variant] || styles.surface;
  const paddingStyle = { padding: theme.spacing[padding] ?? theme.spacing.md };

  const innerContent = (
    <View style={[styles.innerContainer, paddingStyle]}>
      {children}
    </View>
  );

  const cardBody = useBlur ? (
    <BlurView intensity={30} tint="dark" style={styles.blurWrapper}>
      {innerContent}
    </BlurView>
  ) : (
    innerContent
  );

  const content = (
    <Animated.View
      style={[
        styles.base,
        variantStyle,
        style,
        onPress ? { transform: [{ scale }] } : undefined,
      ]}
    >
      {cardBody}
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
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
  },
  innerContainer: {
    width: '100%',
  },
  blurWrapper: {
    width: '100%',
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
  },
  // Dark Glass Cards (WCAG AA compliant contrast, tech 1px highlight border)
  surface: {
    backgroundColor: 'rgba(24, 24, 27, 0.78)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    ...theme.shadows.card,
  },
  glass: {
    backgroundColor: 'rgba(18, 18, 24, 0.65)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    ...theme.shadows.float,
  },
  elevated: {
    backgroundColor: 'rgba(39, 39, 42, 0.85)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
    ...theme.shadows.elevated,
  },
  outlined: {
    backgroundColor: 'rgba(24, 24, 27, 0.50)',
    borderColor: theme.colors.primary,
    borderWidth: 1.2,
  },
  subtle: {
    backgroundColor: 'rgba(24, 24, 27, 0.60)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
});
