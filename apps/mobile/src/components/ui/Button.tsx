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
import { ArrowRight } from 'lucide-react-native';
import { theme, motionSpec, UI_KIEU, slab } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import { scaled } from '../../theme/textScale';
import { UI_GON } from '../../navigation/uiGon';
import { UI_HUONG } from '../../theme/uiHuong';
import { hapticFeedback } from '../../utils/haptics';

// Buttons (direction C · Giấy & Mực, owner 10/11/2026): 12 px corners; primary = cobalt fill on a short ink shadow, white
// text; secondary = cream with an ink outline and ink text;
// ghost = navy text only; danger = outlined in danger-text (status colours are never large fills). `accent` and
// `outline` are kept for existing callers and render as primary / navy-outlined.
// On the navy band: `inverse` = white fill with navy text (the band's main action), `onDark` = white outline and text.
export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'danger' | 'ghost' | 'inverse' | 'onDark';
export type ButtonSize = 'sm' | 'md' | 'lg';
type PearlIcon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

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
  /**
   * Kiểu D (B270): the ONE main action of a screen. The filled primary, 64 px tall, with a round pearl at its left end
   * holding an arrow, or the lucide icon given here (the button colours it). Other looks draw a plain primary with that icon.
   * On the forest block pass `variant="inverse"` too: the lime pill with an ink pearl.
   */
  pearl?: boolean | PearlIcon;
  /**
   * Kiểu D, with `pearl`: the pearl button that floats over a list («Giao việc», «Tạo đơn»). It is as wide as its words and,
   * like the dock, wears a 4 px ring of the ground instead of a shadow. Place it with `style` (position, right, bottom).
   */
  hug?: boolean;
}

const c = theme.colors, b = theme.brand;
const FILLED: ButtonVariant[] = ['primary', 'accent'];
// Đề xuất B240b kiểu A (Expressive đậm): a pressed button also changes shape, its round ends squaring to 12 px corners and
// springing back round (Material 3 Expressive shape morph). Corners cannot run on the native driver, so in A the press runs
// on the JS driver; the other looks keep the native-driven sink.
const OUTDOOR = UI_KIEU === 'c';
// Kiểu D · Vòng Ngọc (B270): pills with flat fills — forest primary (lime in the dark), a pale lime tonal secondary, a
// danger tint, lime on the forest band — and bold (not rounded-heavy) words so a long label still fits.
const PEARL = UI_KIEU === 'd';
// Hướng H · Expressive (chosen 02/01/2027 01:45): D's pills in H's colours (theme/bloom via `fresh`), the rounded heavy
// words of look/bloom, 64 px for the large size, and the press squares the pill's ends and springs them round (as kiểu A)
const BLOOM = PEARL && UI_HUONG === 'h';
const MORPH = UI_KIEU === 'a' || BLOOM;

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
  pearl,
  hug,
}: ButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;
  const Pearl = pearl ? (pearl === true ? ArrowRight : pearl) : null;
  const asPearl = PEARL && !!Pearl;
  // D, on the forest block: the pearl button is the lime pill (`inverse`) with an ink pearl
  const onBand = asPearl && variant === 'inverse';
  if (Pearl && !onBand) variant = 'primary';
  if (Pearl && !PEARL && !icon) icon = <Pearl size={20} color={b.onCoral} strokeWidth={2.2} />;

  // App v2 press: sinks to .96 and springs back with a small overshoot; nothing moves under reduced motion
  const springTo = (toValue: number) => {
    if (isDisabled || isReduceMotionEnabled()) return;
    Animated.spring(scale, { toValue, ...(toValue < 1 ? theme.motion.spring.press : theme.motion.spring.release), useNativeDriver: !MORPH }).start();
  };
  const morph = MORPH ? { borderRadius: scale.interpolate({ inputRange: [motionSpec.pressScale, 1], outputRange: BLOOM ? [14, 32] : [12, 28], extrapolate: 'clamp' }) } : null;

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
      <Animated.View style={[styles.base, asPearl ? styles.size_pearl : sizeStyle, variantStyle, isDisabled && styles.disabled, style, morph, { transform: [{ scale }] }]}>
        {asPearl && hug ? <View pointerEvents="none" style={styles.halo} /> : null}
        {loading ? (
          <ActivityIndicator size="small" style={asPearl ? styles.pearlBusy : undefined}
            color={variant === 'onDark' ? theme.hero.ink : FILLED.includes(variant) ? b.onCoral : PEARL && variant === 'inverse' ? c.onGlow : c.navy} />
        ) : asPearl && Pearl ? (
          <>
            <View style={[styles.pearl, onBand && styles.pearlOnBand]}><Pearl size={24} color={onBand ? c.glow : c.onPearl} strokeWidth={2.4} /></View>
            {title ? <Text style={[styles.textBase, styles.textSize_lg, onBand ? styles.text_inverse : styles.text_primary, styles.pearlTitle, hug && styles.pearlTitleHug, textStyle]}>{title}</Text>
              : <View style={[styles.contentRow, styles.pearlTitle, hug && styles.pearlTitleHug]}>{children}</View>}
          </>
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
  size_lg: { minHeight: BLOOM ? 64 : OUTDOOR || PEARL ? 60 : theme.touchTarget.largeButtonHeight, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.s3 },
  // D: the pearl button — 6 px of the pill shows around a 52 px pearl; the title is centred on the whole pill (the pearl's
  // width is given back on its right)
  size_pearl: { minHeight: 64, padding: 6, justifyContent: 'flex-start' },
  pearl: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.pearl, alignItems: 'center', justifyContent: 'center' },
  pearlOnBand: { backgroundColor: c.onGlow },
  pearlTitle: { flex: 1, marginRight: 52, paddingHorizontal: theme.spacing.sm },
  pearlBusy: { flex: 1 },
  // D, `hug`: the floating pearl button — as wide as its words (the explicit grow, shrink and basis keep the words on one
  // line on the web); a 4 px ring of the ground cuts it out of the list under it, as the dock (navigation/TabBar).
  // -5 = the ring's 4 px and the pill's own 1 px border
  pearlTitleHug: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', marginRight: theme.spacing.s3 },
  halo: { position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderRadius: theme.radius.pill, borderWidth: 4, borderColor: c.screenGround },
  // Variants: one filled navy button (the web's primary), one white secondary with a control border, text-only ghost
  primary: { backgroundColor: b.coral, borderColor: b.coral, ...(OUTDOOR || PEARL ? null : theme.shadows.elevated) },
  accent: { backgroundColor: b.coral, borderColor: b.coral, ...(OUTDOOR || PEARL ? null : theme.shadows.elevated) },
  // Đề xuất B240b: kiểu A a tonal cobalt tint, kiểu B a white lens with the soft shadow (no ink outline in either); B240c
  // kiểu C a pale forest plate with forest words; D a pale lime pill with ink words (it shows on the white ground and on a
  // mist card alike, which a mist pill would not)
  secondary: UI_KIEU === 'a' || OUTDOOR || PEARL ? { backgroundColor: c.navyTint, borderColor: c.navyTint }
    : UI_KIEU === 'b' ? { backgroundColor: c.surface, ...theme.shadows.card, borderColor: c.line, borderWidth: 1 }
    : { backgroundColor: c.surface, borderColor: c.ink, borderWidth: 1.5 },
  outline: PEARL ? { backgroundColor: 'transparent', borderColor: c.navy, borderWidth: 1.5 } : { backgroundColor: c.surface, borderColor: c.navy, ...(OUTDOOR ? { borderWidth: 2 } : null) },
  danger: PEARL ? { backgroundColor: c.dangerTint, borderColor: c.dangerTint } : { backgroundColor: c.surface, borderColor: c.dangerText, ...(OUTDOOR ? { borderWidth: 2 } : null) },
  ghost: { backgroundColor: 'transparent' },
  // C: on the forest slab the main action is the gold plate (forest words, 7.5:1); D: on the forest band it is the lime
  inverse: OUTDOOR ? { backgroundColor: slab.plate, borderColor: slab.plate } : PEARL ? { backgroundColor: c.glow, borderColor: c.glow }
    : { backgroundColor: c.surface, borderColor: c.surface, ...theme.shadows.float },
  onDark: PEARL ? { backgroundColor: theme.hero.chip, borderColor: theme.hero.chip } : { backgroundColor: 'transparent', borderColor: theme.hero.inkMuted, ...(OUTDOOR ? { borderWidth: 1.5 } : null) },
  // Text (C: '800' is the signage face; button words stay Work Sans bold. D: '800' is the rounded title face; button words stay bold)
  textBase: { fontWeight: OUTDOOR || (PEARL && !BLOOM) ? '700' : '800', textAlign: 'center', letterSpacing: OUTDOOR || (PEARL && !BLOOM) ? 0 : -0.2 },
  // B116: button words are 16 px at least (18 on the main action) and grow with A+; H: 17 and 19, as look/bloom's keys
  textSize_sm: scaled(16, 22),
  textSize_md: BLOOM ? scaled(17, 22) : scaled(16, 22),
  textSize_lg: BLOOM ? scaled(19, 24) : scaled(18, 24),
  text_primary: { color: b.onCoral },
  text_accent: { color: b.onCoral },
  text_secondary: { color: c.ink },
  text_outline: { color: c.navy },
  text_danger: { color: c.dangerText },
  text_ghost: { color: c.navy },
  text_inverse: { color: PEARL ? c.onGlow : c.navy },
  text_onDark: { color: theme.hero.ink },
});
