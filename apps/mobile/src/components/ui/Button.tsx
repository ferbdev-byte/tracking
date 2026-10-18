import React, { useRef } from 'react';
import {
  TouchableWithoutFeedback,
  Animated,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
  ActivityIndicator,
  Vibration,
  Platform,
  View,
} from 'react-native';
import { theme } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  onPress: () => void | Promise<void>;
  title?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  children?: React.ReactNode;
  haptic?: boolean;
  accessibilityLabel?: string;
}

export default function Button({
  onPress,
  title,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  iconPosition = 'left',
  style,
  textStyle,
  children,
  haptic = true,
  accessibilityLabel,
}: ButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const triggerHaptic = () => {
    if (!haptic) return;
    try {
      if (Platform.OS === 'android') {
        Vibration.vibrate(12);
      } else {
        Vibration.vibrate(10);
      }
    } catch {
      // Ignore vibration errors if not permitted
    }
  };

  const handlePressIn = () => {
    if (disabled || loading) return;
    triggerHaptic();
    if (isReduceMotionEnabled()) return;
    Animated.spring(scale, {
      toValue: 0.96,
      useNativeDriver: true,
      friction: 8,
      tension: 60,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || loading) return;
    if (isReduceMotionEnabled()) return;
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 8,
      tension: 50,
    }).start();
  };

  const variantStyle = styles[variant] || styles.primary;
  const sizeStyle = styles[`size_${size}`] || styles.size_md;
  const textVariantStyle = styles[`text_${variant}`] || styles.text_primary;
  const textSizeStyle = styles[`textSize_${size}`] || styles.textSize_md;

  const isDisabled = disabled || loading;

  return (
    <TouchableWithoutFeedback
      onPress={isDisabled ? undefined : onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      <Animated.View
        style={[
          styles.base,
          sizeStyle,
          variantStyle,
          isDisabled && styles.disabled,
          style,
          { transform: [{ scale }] },
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'outline' || variant === 'ghost' ? theme.colors.primary : '#ffffff'}
          />
        ) : (
          <View style={styles.contentRow}>
            {icon && iconPosition === 'left' && <View style={styles.iconLeft}>{icon}</View>}
            {title ? (
              <Text style={[styles.textBase, textSizeStyle, textVariantStyle, textStyle]}>
                {title}
              </Text>
            ) : (
              children
            )}
            {icon && iconPosition === 'right' && <View style={styles.iconRight}>{icon}</View>}
          </View>
        )}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLeft: {
    marginRight: theme.spacing.sm,
  },
  iconRight: {
    marginLeft: theme.spacing.sm,
  },
  disabled: {
    opacity: 0.55,
  },
  // Sizes
  size_sm: {
    minHeight: 38,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  size_md: {
    minHeight: theme.touchTarget.buttonHeight,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm + 2,
  },
  size_lg: {
    minHeight: theme.touchTarget.largeButtonHeight,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
  },
  // Variants
  primary: {
    backgroundColor: theme.colors.primary,
    ...theme.shadows.soft,
  },
  secondary: {
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
  },
  accent: {
    backgroundColor: theme.colors.accent,
    ...theme.shadows.accent,
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
  },
  danger: {
    backgroundColor: theme.colors.danger,
    ...theme.shadows.danger,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  // Text Styles
  textBase: {
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  textSize_sm: {
    fontSize: 13,
  },
  textSize_md: {
    fontSize: 15,
  },
  textSize_lg: {
    fontSize: 16.5,
  },
  text_primary: {
    color: '#ffffff',
  },
  text_secondary: {
    color: theme.colors.textPrimary,
  },
  text_accent: {
    color: '#ffffff',
  },
  text_outline: {
    color: theme.colors.primary,
  },
  text_danger: {
    color: '#ffffff',
  },
  text_ghost: {
    color: theme.colors.textPrimary,
  },
});
