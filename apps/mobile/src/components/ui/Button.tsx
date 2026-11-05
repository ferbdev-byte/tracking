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
  View,
} from 'react-native';
import { theme, motionSpec } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

// Direction A: primary = coral fill (brand.coral, white text); secondary = surface + control border;
// ghost = no chrome; danger = outlined in danger-text (status colours are never large fills). `accent` and
// `outline` are kept for existing callers and render as primary / navy-outlined.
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
  accessibilityHint?: string;
  testID?: string;
}

const c = theme.colors, b = theme.brand;
const FILLED: ButtonVariant[] = ['primary', 'accent'];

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
  accessibilityHint,
  testID,
}: ButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;

  // taste-skill press: settle to .985 in 90 ms on the one ease, no spring bounce; nothing moves under reduced motion
  const springTo = (toValue: number) => {
    if (isDisabled || isReduceMotionEnabled()) return;
    Animated.timing(scale, { toValue, duration: motionSpec.pressDuration, easing: theme.motion.easing.taste, useNativeDriver: true }).start();
  };

  const handlePressIn = () => {
    if (isDisabled) return;
    if (haptic) hapticFeedback.touch();
    springTo(motionSpec.pressScale);
  };

  const variantStyle = styles[variant] || styles.primary;
  const sizeStyle = styles[`size_${size}`] || styles.size_md;
  const textVariantStyle = styles[`text_${variant}`] || styles.text_primary;
  const textSizeStyle = styles[`textSize_${size}`] || styles.textSize_md;

  return (
    <TouchableWithoutFeedback
      onPress={isDisabled ? undefined : onPress}
      onPressIn={handlePressIn}
      onPressOut={() => springTo(1)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      testID={testID}
    >
      <Animated.View style={[styles.base, sizeStyle, variantStyle, isDisabled && styles.disabled, style, { transform: [{ scale }] }]}>
        {loading ? (
          <ActivityIndicator size="small" color={FILLED.includes(variant) ? b.onCoral : c.navy} />
        ) : (
          <View style={styles.contentRow}>
            {icon && iconPosition === 'left' && <View style={styles.iconLeft}>{icon}</View>}
            {title ? <Text style={[styles.textBase, textSizeStyle, textVariantStyle, textStyle]}>{title}</Text> : children}
            {icon && iconPosition === 'right' && <View style={styles.iconRight}>{icon}</View>}
          </View>
        )}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: theme.radius.control, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', borderWidth: 1, borderColor: 'transparent' },
  contentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  iconLeft: { marginRight: theme.spacing.sm },
  iconRight: { marginLeft: theme.spacing.sm },
  disabled: { opacity: 0.5 },
  // Sizes: every size keeps the 44 px mobile touch target; the main action is 48 px like the web's touch buttons.
  size_sm: { minHeight: theme.touchTarget.minHeight, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.xs },
  size_md: { minHeight: theme.touchTarget.buttonHeight, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
  size_lg: { minHeight: theme.touchTarget.largeButtonHeight, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.s3 },
  // Variants: one filled navy button (the web's primary), one white secondary with a control border, text-only ghost
  primary: { backgroundColor: b.coral, borderColor: b.coral },
  accent: { backgroundColor: b.coral, borderColor: b.coral },
  secondary: { backgroundColor: c.surface, borderColor: c.borderControl },
  outline: { backgroundColor: c.surface, borderColor: c.navy },
  danger: { backgroundColor: c.surface, borderColor: c.dangerText },
  ghost: { backgroundColor: 'transparent' },
  // Text
  textBase: { fontWeight: '600', textAlign: 'center' },
  textSize_sm: { fontSize: 14, lineHeight: 20 },
  textSize_md: { fontSize: 16, lineHeight: 22 },
  textSize_lg: { fontSize: 16, lineHeight: 22 },
  text_primary: { color: b.onCoral },
  text_accent: { color: b.onCoral },
  text_secondary: { color: c.ink },
  text_outline: { color: c.navy },
  text_danger: { color: c.dangerText },
  text_ghost: { color: c.navy },
});
