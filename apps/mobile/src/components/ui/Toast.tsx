import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react-native';
import { theme } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';

export type ToastType = 'success' | 'warning' | 'danger' | 'info';

export interface ToastProps {
  visible: boolean;
  message: string;
  type?: ToastType;
  duration?: number;
  onDismiss: () => void;
  position?: 'top' | 'bottom';
}

export default function Toast({
  visible,
  message,
  type = 'info',
  duration = 3000,
  onDismiss,
  position = 'top',
}: ToastProps) {
  const translateY = useRef(new Animated.Value(position === 'top' ? -100 : 100)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let timer: any;
    if (visible) {
      const animDuration = isReduceMotionEnabled() ? 0 : theme.motion.durations.normal;
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: animDuration,
          easing: theme.motion.easing.decelerate,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: animDuration,
          useNativeDriver: true,
        }),
      ]).start();

      if (duration > 0) {
        timer = setTimeout(() => {
          handleDismiss();
        }, duration);
      }
    } else {
      translateY.setValue(position === 'top' ? -100 : 100);
      opacity.setValue(0);
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [visible, duration, position]);

  const handleDismiss = () => {
    const animDuration = isReduceMotionEnabled() ? 0 : theme.motion.durations.fast;
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: position === 'top' ? -100 : 100,
        duration: animDuration,
        easing: theme.motion.easing.accelerate,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: animDuration,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  if (!visible) return null;

  const colorConfig = {
    success: { bg: theme.colors.successLight, border: theme.colors.success, text: theme.colors.successDark, icon: CheckCircle2 },
    warning: { bg: theme.colors.warningLight, border: theme.colors.warning, text: theme.colors.warningDark, icon: AlertTriangle },
    danger: { bg: theme.colors.dangerLight, border: theme.colors.danger, text: theme.colors.dangerDark, icon: AlertCircle },
    info: { bg: theme.colors.infoLight, border: theme.colors.info, text: theme.colors.info, icon: Info },
  }[type];

  const IconComponent = colorConfig.icon;

  return (
    <Animated.View
      style={[
        styles.toastWrapper,
        position === 'top' ? styles.topPosition : styles.bottomPosition,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.colors.surface,
            borderLeftColor: colorConfig.border,
          },
        ]}
      >
        <View style={[styles.iconBox, { backgroundColor: colorConfig.bg }]}>
          <IconComponent size={18} color={colorConfig.border} strokeWidth={2.4} />
        </View>

        <Text style={[styles.message, { color: theme.colors.textPrimary }]} numberOfLines={3}>
          {message}
        </Text>

        <TouchableOpacity onPress={handleDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.closeBtn}>
          <X size={16} color={theme.colors.textTertiary} />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toastWrapper: {
    position: 'absolute',
    left: theme.spacing.lg,
    right: theme.spacing.lg,
    zIndex: 9999,
  },
  topPosition: {
    top: Platform.OS === 'ios' ? 56 : 24,
  },
  bottomPosition: {
    bottom: Platform.OS === 'ios' ? 100 : 80,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    ...theme.shadows.elevated,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  message: {
    flex: 1,
    ...theme.typography.body,
    fontSize: 13.5,
  },
  closeBtn: {
    marginLeft: theme.spacing.sm,
    padding: theme.spacing.xs,
  },
});
