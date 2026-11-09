import React, { useRef, useEffect } from 'react';
import {
  TouchableWithoutFeedback,
  Animated,
  StyleProp,
  ViewStyle,
  AccessibilityRole,
  AccessibilityState,
} from 'react-native';
import { useReduceMotion } from '../theme/motion';
import { motionSpec } from '../theme/designTokens';
import { theme } from '../theme';

interface AnimatedButtonProps {
  onPress: () => void | Promise<void>;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  children: React.ReactNode;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  hitSlop?: any;
  testID?: string;
}

export default function AnimatedButton({
  onPress,
  onLongPress,
  style,
  disabled,
  children,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  testID,
}: AnimatedButtonProps) {
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => { if (reduceMotion || disabled) scale.setValue(1); }, [reduceMotion, disabled, scale]);

  // App v2 press: sinks to .96 quickly, springs back with a small overshoot; nothing moves under reduced motion.
  const spring = (toValue: number, config: { speed: number; bounciness: number }) => {
    if (disabled || reduceMotion) return;
    Animated.spring(scale, { toValue, ...config, useNativeDriver: true }).start();
  };
  const handlePressIn = () => spring(motionSpec.pressScale, theme.motion.spring.press);
  const handlePressOut = () => spring(1, theme.motion.spring.release);

  return (
    <TouchableWithoutFeedback
      onPress={disabled ? undefined : onPress}
      onLongPress={disabled ? undefined : onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      hitSlop={hitSlop}
      testID={testID}
    >
      <Animated.View style={[style, { transform: [{ scale }], opacity: disabled ? 0.6 : 1 }]}>
        {children}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}
