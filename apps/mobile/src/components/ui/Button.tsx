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
import { theme, motionSpec, UI_KIEU, slab } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import { scaled } from '../../theme/textScale';
import { UI_GON } from '../../navigation/uiGon';
import { hapticFeedback } from '../../utils/haptics';

// Buttons (direction C · Giấy & Mực, owner 10/11/2026): 12 px corners; primary = cobalt fill on a short ink shadow, white
// text; secondary = cream with an ink outline and ink text;
// ghost = navy text only; danger = outlined in danger-text (status colours are never large fills). `accent` and
// `outline` are kept for existing callers and render as primary / navy-outlined.
// On the navy band: `inverse` = white fill with navy text (the band's main action), `onDark` = white outline and text.
export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'danger' | 'ghost' | 'inverse' | 'onDark';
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
// Đề xuất B240b kiểu A (Expressive đậm): a pressed button also changes shape, its round ends squaring to 12 px corners and
// springing back round (Material 3 Expressive shape morph). Corners cannot run on the native driver, so in A the press runs
// on the JS driver; the other looks keep the native-driven sink.
const MORPH = UI_KIEU === 'a';
const OUTDOOR = UI_KIEU === 'c';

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

  // App v2 press: sinks to .96 and springs back with a small overshoot; nothing moves under reduced motion
  const springTo = (toValue: number) => {
    if (isDisabled || isReduceMotionEnabled()) return;
    Animated.spring(scale, { toValue, ...(toValue < 1 ? theme.motion.spring.press : theme.motion.spring.release), useNativeDriver: !MORPH }).start();
  };
  const morph = MORPH ? { borderRadius: scale.interpolate({ inputRange: [motionSpec.pressScale, 1], outputRange: [12, 28], extrapolate: 'clamp' }) } : null;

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
      <Animated.View style={[styles.base, sizeStyle, variantStyle, isDisabled && styles.disabled, style, morph, { transform: [{ scale }] }]}>
        {loading ? (
          <ActivityIndicator size="small" color={FILLED.includes(variant) || variant === 'onDark' ? b.onCoral : c.navy} />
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
  base: { borderRadius: theme.radius.pill, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', borderWidth: 1, borderColor: 'transparent' },
  contentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  iconLeft: { marginRight: theme.spacing.sm },
  iconRight: { marginLeft: theme.spacing.sm },
  disabled: { opacity: 0.45 },
  // Sizes: every size keeps the 44 px touch target; the main action (Vào ca / Ra ca) is 56 px tall.
  size_sm: { minHeight: theme.touchTarget.minHeight, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, ...(UI_GON ? { minHeight: 56 } : null) },
  // B240c kiểu C: taller for gloves and sun (52 / 60)
  size_md: { minHeight: UI_GON ? 56 : OUTDOOR ? 52 : theme.touchTarget.buttonHeight, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.sm },
  size_lg: { minHeight: OUTDOOR ? 60 : theme.touchTarget.largeButtonHeight, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.s3 },
  // Variants: one filled navy button (the web's primary), one white secondary with a control border, text-only ghost
  primary: { backgroundColor: b.coral, borderColor: b.coral, ...(OUTDOOR ? null : theme.shadows.elevated) },
  accent: { backgroundColor: b.coral, borderColor: b.coral, ...(OUTDOOR ? null : theme.shadows.elevated) },
  // Đề xuất B240b: kiểu A a tonal cobalt tint, kiểu B a white lens with the soft shadow (no ink outline in either); B240c
  // kiểu C a pale forest plate with forest words
  secondary: UI_KIEU === 'a' || OUTDOOR ? { backgroundColor: c.navyTint, borderColor: c.navyTint }
    : UI_KIEU === 'b' ? { backgroundColor: c.surface, ...theme.shadows.card, borderColor: c.line, borderWidth: 1 }
    : { backgroundColor: c.surface, borderColor: c.ink, borderWidth: 1.5 },
  outline: { backgroundColor: c.surface, borderColor: c.navy, ...(OUTDOOR ? { borderWidth: 2 } : null) },
  danger: { backgroundColor: c.surface, borderColor: c.dangerText, ...(OUTDOOR ? { borderWidth: 2 } : null) },
  ghost: { backgroundColor: 'transparent' },
  // C: on the forest slab the main action is the gold plate (forest words, 7.5:1)
  inverse: OUTDOOR ? { backgroundColor: slab.plate, borderColor: slab.plate } : { backgroundColor: c.surface, borderColor: c.surface, ...theme.shadows.float },
  onDark: { backgroundColor: 'transparent', borderColor: theme.hero.inkMuted, ...(OUTDOOR ? { borderWidth: 1.5 } : null) },
  // Text (C: '800' is the signage face; button words stay Work Sans bold)
  textBase: { fontWeight: OUTDOOR ? '700' : '800', textAlign: 'center', letterSpacing: OUTDOOR ? 0 : -0.2 },
  // B116: button words are 16 px at least (18 on the main action) and grow with A+
  textSize_sm: scaled(16, 22),
  textSize_md: scaled(16, 22),
  textSize_lg: scaled(18, 24),
  text_primary: { color: b.onCoral },
  text_accent: { color: b.onCoral },
  text_secondary: { color: c.ink },
  text_outline: { color: c.navy },
  text_danger: { color: c.dangerText },
  text_ghost: { color: c.navy },
  text_inverse: { color: c.navy },
  text_onDark: { color: theme.hero.ink },
});
