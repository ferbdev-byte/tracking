import React, { useRef } from 'react';
import { View, StyleSheet, ViewStyle, StyleProp, TouchableWithoutFeedback, Animated } from 'react-native';
import { BlurView } from 'expo-blur';
import { theme, UI_KIEU, UI_HUONG, bloomLook } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import { hapticFeedback } from '../../utils/haptics';

// Panel (direction C · Giấy & Mực): a cream sheet with 16 px corners lying flat on the paper ground, drawn with a sand hairline. `outlined` marks a selected card (navy border); `subtle`
// sits on surface-sunken. `elevated`/`glass` are legacy aliases of surface.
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
  // App v2 press: a tapped card sinks a little less than a button (.98) and springs back.
  const springTo = (toValue: number) => {
    if (!onPress || isReduceMotionEnabled()) return;
    Animated.spring(scale, { toValue, ...(toValue < 1 ? theme.motion.spring.press : theme.motion.spring.release), useNativeDriver: true }).start();
  };

  // a `gap` in `style` is meant for the card's children, and they sit in the inner view (no StyleSheet.flatten: tests stub it away)
  const gap = Object.assign({}, ...([style] as any[]).flat(9)).gap;
  const inner = <View style={[styles.innerContainer, { padding: theme.spacing[padding] ?? theme.spacing.md, gap }]}>{children}</View>;
  const content = (
    <Animated.View style={[styles.base, styles[variant] || styles.surface, style, onPress ? { transform: [{ scale }] } : undefined]}>
      {useBlur ? <BlurView intensity={30} tint="light" style={styles.blurWrapper}>{inner}</BlurView> : inner}
    </Animated.View>
  );

  if (!onPress) return content;
  return (
    <TouchableWithoutFeedback
      onPress={onPress}
      onPressIn={() => { hapticFeedback.touch(); springTo(0.98); }}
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
// Hướng H (Liquid Glass ít màu): a card is a pane of glass on the violet-to-blue band (theme/bloom.ts)
const GLASS_H = UI_KIEU === 'd' && UI_HUONG === 'h' ? { backgroundColor: bloomLook.hue.plain.bg, ...bloomLook.glass } : null;
const styles = StyleSheet.create({
  base: { borderRadius: theme.radius.card, borderWidth: 1, borderColor: 'transparent', overflow: 'hidden' },
  innerContainer: { width: '100%' },
  blurWrapper: { width: '100%', borderRadius: theme.radius.card, overflow: 'hidden' },
  surface: { backgroundColor: c.surface, ...theme.shadows.card, ...GLASS_H },
  glass: { backgroundColor: c.surface, ...theme.shadows.card, ...GLASS_H },
  elevated: { backgroundColor: c.surface, ...theme.shadows.elevated, ...GLASS_H },
  outlined: { backgroundColor: c.surface, ...theme.shadows.card, ...GLASS_H, borderColor: c.navy, borderWidth: 1.5 },
  subtle: { backgroundColor: c.surfaceSunken },
});
