import React, { useRef } from 'react';
import { View, StyleSheet, ViewStyle, StyleProp, TouchableWithoutFeedback, Animated } from 'react-native';
import { BlurView } from 'expo-blur';
import { theme, motionSpec } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

// Calm panel: surface + `line` hairline, radius 12 (the web's card), no shadow. `outlined` marks a selected card
// (navy border); `subtle` sits on surface-sunken. `elevated`/`glass` are legacy aliases of surface.
export interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  variant?: 'surface' | 'elevated' | 'outlined' | 'subtle' | 'glass';
  padding?: keyof typeof theme.spacing;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  useBlur?: boolean;
}

export default function Card({
  children,
  style,
  onPress,
  variant = 'surface',
  padding = 'md',
  accessibilityLabel,
  accessibilityHint,
  useBlur = false,
}: CardProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const springTo = (toValue: number) => {
    if (!onPress || isReduceMotionEnabled()) return;
    Animated.timing(scale, { toValue, duration: motionSpec.pressDuration, easing: theme.motion.easing.taste, useNativeDriver: true }).start();
  };

  const inner = <View style={[styles.innerContainer, { padding: theme.spacing[padding] ?? theme.spacing.md }]}>{children}</View>;
  const content = (
    <Animated.View style={[styles.base, styles[variant] || styles.surface, style, onPress ? { transform: [{ scale }] } : undefined]}>
      {useBlur ? <BlurView intensity={30} tint="light" style={styles.blurWrapper}>{inner}</BlurView> : inner}
    </Animated.View>
  );

  if (!onPress) return content;
  return (
    <TouchableWithoutFeedback
      onPress={onPress}
      onPressIn={() => { hapticFeedback.touch(); springTo(motionSpec.pressScale); }}
      onPressOut={() => springTo(1)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
    >
      {content}
    </TouchableWithoutFeedback>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  base: { borderRadius: theme.radius.card, overflow: 'hidden', borderWidth: 1 },
  innerContainer: { width: '100%' },
  blurWrapper: { width: '100%', borderRadius: theme.radius.card, overflow: 'hidden' },
  surface: { backgroundColor: c.surface, borderColor: c.line },
  glass: { backgroundColor: c.surface, borderColor: c.line },
  elevated: { backgroundColor: c.surface, borderColor: c.line },
  outlined: { backgroundColor: c.surface, borderColor: c.navy },
  subtle: { backgroundColor: c.surfaceSunken, borderColor: c.line },
});
