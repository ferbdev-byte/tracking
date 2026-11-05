import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity, Platform } from 'react-native';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react-native';
import { theme } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import AnimatedCheck from './AnimatedCheck';

// Calm toast: surface + hairline + shadow-drawer; status shown by a tinted icon and words,
// never by a coloured left border. Danger toasts are announced as alerts.
export type ToastType = 'success' | 'warning' | 'danger' | 'info';

export interface ToastProps {
  visible: boolean;
  message: string;
  type?: ToastType;
  duration?: number;
  onDismiss: () => void;
  position?: 'top' | 'bottom';
}

const c = theme.colors;
const TONES = {
  success: { bg: c.successTint, fg: c.successText, icon: CheckCircle2 },
  warning: { bg: c.warningTint, fg: c.warningText, icon: AlertTriangle },
  danger: { bg: c.dangerTint, fg: c.dangerText, icon: AlertCircle },
  info: { bg: c.navyTint, fg: c.navy, icon: Info },
};

export default function Toast({ visible, message, type = 'info', duration = 3000, onDismiss, position = 'top' }: ToastProps) {
  const offscreen = position === 'top' ? -100 : 100;
  const translateY = useRef(new Animated.Value(offscreen)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const handleDismiss = () => {
    const animDuration = isReduceMotionEnabled() ? 0 : theme.motion.durations.fast;
    Animated.parallel([
      Animated.timing(translateY, { toValue: offscreen, duration: animDuration, easing: theme.motion.easing.accelerate, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: animDuration, useNativeDriver: true }),
    ]).start(() => onDismiss());
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (visible) {
      const animDuration = isReduceMotionEnabled() ? 0 : theme.motion.durations.normal;
      Animated.parallel([
        Animated.timing(translateY, { toValue: 0, duration: animDuration, easing: theme.motion.easing.taste, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: animDuration, useNativeDriver: true }),
      ]).start();
      if (duration > 0) timer = setTimeout(handleDismiss, duration);
    } else {
      translateY.setValue(offscreen);
      opacity.setValue(0);
    }
    return () => { if (timer) clearTimeout(timer); };
  }, [visible, duration, position]);

  if (!visible) return null;

  const tone = TONES[type] || TONES.info;
  const IconComponent = tone.icon;

  return (
    <Animated.View
      style={[styles.toastWrapper, position === 'top' ? styles.topPosition : styles.bottomPosition, { opacity, transform: [{ translateY }] }]}
      accessibilityRole={type === 'danger' ? 'alert' : undefined}
      accessibilityLiveRegion={type === 'danger' ? 'assertive' : 'polite'}
    >
      <View style={styles.container}>
        <View style={[styles.iconBox, { backgroundColor: tone.bg }]}>
          {type === 'success' ? <AnimatedCheck size={20} color={tone.fg} delay={theme.motion.durations.fast} /> : <IconComponent size={18} color={tone.fg} strokeWidth={2} />}
        </View>
        <Text style={styles.message} numberOfLines={3}>{message}</Text>
        <TouchableOpacity onPress={handleDismiss} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Đóng thông báo">
          <X size={18} color={c.inkMuted} />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toastWrapper: { position: 'absolute', left: theme.spacing.md, right: theme.spacing.md, zIndex: 9999 },
  topPosition: { top: Platform.OS === 'ios' ? 56 : 24 },
  bottomPosition: { bottom: Platform.OS === 'ios' ? 100 : 80 },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    paddingLeft: theme.spacing.s3,
    paddingRight: theme.spacing.xs,
    borderRadius: theme.radius.card,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.surface,
    ...theme.shadows.drawer,
  },
  iconBox: { width: 32, height: 32, borderRadius: theme.radius.sm, justifyContent: 'center', alignItems: 'center', marginRight: theme.spacing.s3 },
  message: { flex: 1, ...theme.typography.body, color: c.ink },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
