import { useReduceMotion } from '../theme/motion';
import { motionSpec } from '../theme/designTokens';
import { theme } from '../theme';
import React, { useRef, useEffect } from 'react';
import {
  TouchableWithoutFeedback,
  Animated,
  StyleProp,
  ViewStyle,
  AccessibilityRole,
  AccessibilityState,
} from 'react-native';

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
}: AnimatedButtonProps) {
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => { if (reduceMotion || disabled) scale.setValue(1); }, [reduceMotion, disabled, scale]);

  // taste-skill press: .985 in 90 ms on the one ease, back the same way; no bounce
  const settle = (toValue: number) => {
    if (disabled || reduceMotion) return;
    Animated.timing(scale, { toValue, duration: motionSpec.pressDuration, easing: theme.motion.easing.taste, useNativeDriver: true }).start();
  };
  const handlePressIn = () => settle(motionSpec.pressScale);
  const handlePressOut = () => settle(1);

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
    >
      <Animated.View style={[style, { transform: [{ scale }], opacity: disabled ? 0.7 : 1 }]}>
        {children}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}
