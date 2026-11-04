import { useReduceMotion } from '../theme/motion';
import { motionSpec } from '../theme/designTokens';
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

  const handlePressIn = () => {
    if (disabled || reduceMotion) return;
    Animated.spring(scale, {
      toValue: motionSpec.pressScale,
      useNativeDriver: true,
      speed: 20,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || reduceMotion) return;
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 0,
    }).start();
  };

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
