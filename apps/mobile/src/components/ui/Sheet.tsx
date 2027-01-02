import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Animated,
  TouchableWithoutFeedback,
  PanResponder,
  Dimensions,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme, UI_KIEU } from '../../theme';
import { isReduceMotionEnabled } from '../../theme/motion';
import AnimatedButton from '../AnimatedButton';
import { X } from 'lucide-react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

// Calm bottom sheet: surface, radius 16 on the top corners, shadow-drawer, ink scrim; slides up in 220 ms on the one ease.
export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  snapPoints?: number[]; // e.g. [300] or fraction
  style?: StyleProp<ViewStyle>;
  closeLabel?: string;
}

export default function Sheet({
  visible,
  onClose,
  title,
  children,
  style,
  closeLabel = 'Đóng bảng chi tiết',
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      if (isReduceMotionEnabled()) { translateY.setValue(0); backdropOpacity.setValue(1); return; }
      // App v2: the sheet springs up with a small settle; the scrim fades in beside it.
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, speed: 14, bounciness: 4, useNativeDriver: true }),
        Animated.timing(backdropOpacity, { toValue: 1, duration: theme.motion.durations.normal, useNativeDriver: true }),
      ]).start();
    } else {
      translateY.setValue(SCREEN_HEIGHT);
      backdropOpacity.setValue(0);
    }
  }, [visible, translateY, backdropOpacity]);

  const handleClose = () => {
    const duration = isReduceMotionEnabled() ? 0 : theme.motion.durations.fast;
    Animated.parallel([
      Animated.timing(translateY, { toValue: SCREEN_HEIGHT, duration, easing: theme.motion.easing.accelerate, useNativeDriver: true }),
      Animated.timing(backdropOpacity, { toValue: 0, duration, useNativeDriver: true }),
    ]).start(() => {
      onClose();
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => gestureState.dy > 5,
      onPanResponderMove: (_, gestureState) => {
        if (gestureState.dy > 0) translateY.setValue(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 120 || gestureState.vy > 0.6) {
          handleClose();
        } else if (isReduceMotionEnabled()) {
          translateY.setValue(0);
        } else {
          // settle back without a bounce
          Animated.timing(translateY, { toValue: 0, duration: theme.motion.durations.fast, easing: theme.motion.easing.taste, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={handleClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableWithoutFeedback onPress={handleClose} accessibilityRole="button" accessibilityLabel={closeLabel}>
          <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
        </TouchableWithoutFeedback>

        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheetContainer, { transform: [{ translateY }], paddingBottom: Math.max(insets.bottom, theme.spacing.xl) }, style]}
        >
          <View {...panResponder.panHandlers} style={styles.handleContainer} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.handleBar} />
          </View>

          {title ? (
            <View style={styles.header}>
              <Text style={styles.headerTitle} accessibilityRole="header">{title}</Text>
              <AnimatedButton onPress={handleClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel={closeLabel}>
                <X size={22} color={theme.colors.ink} />
              </AnimatedButton>
            </View>
          ) : null}

          <View style={styles.body}>{children}</View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const c = theme.colors;
const PEARL = UI_KIEU === 'd';
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.overlay },
  sheetContainer: {
    // Kiểu D (B270): a sheet is the ground itself, so the tonal cards inside it still read; a hairline marks its top edge
    // (in the dark the scrim alone would not part it from the screen behind)
    backgroundColor: PEARL ? c.canvas : c.surface,
    borderTopLeftRadius: theme.radius.sheet,
    borderTopRightRadius: theme.radius.sheet,
    maxHeight: SCREEN_HEIGHT * 0.88,
    ...theme.shadows.drawer,
    ...(PEARL ? { borderTopWidth: 1, borderColor: c.line } : null),
  },
  handleContainer: { width: '100%', alignItems: 'center', paddingVertical: theme.spacing.sm },
  handleBar: { width: 44, height: 5, borderRadius: 3, backgroundColor: c.line },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.s3,
    paddingLeft: theme.spacing.xl,
    paddingRight: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  headerTitle: { flex: 1, ...theme.typography.sectionTitle, fontSize: 20, lineHeight: 28, color: c.ink },
  closeButton: { width: 44, height: 44, borderRadius: PEARL ? 22 : 16, backgroundColor: c.surfaceSunken, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.sm },
});
