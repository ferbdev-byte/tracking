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
import { theme } from '../../theme';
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
      const duration = isReduceMotionEnabled() ? 0 : theme.motion.durations.normal;
      Animated.parallel([
        Animated.timing(translateY, { toValue: 0, duration, easing: theme.motion.easing.taste, useNativeDriver: true }),
        Animated.timing(backdropOpacity, { toValue: 1, duration, useNativeDriver: true }),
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
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.overlay },
  sheetContainer: {
    backgroundColor: c.surface,
    borderTopLeftRadius: theme.radius.sheet,
    borderTopRightRadius: theme.radius.sheet,
    maxHeight: SCREEN_HEIGHT * 0.88,
    ...theme.shadows.drawer,
  },
  handleContainer: { width: '100%', alignItems: 'center', paddingVertical: theme.spacing.sm },
  handleBar: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.borderControl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.s3,
    paddingLeft: theme.spacing.md,
    paddingRight: theme.spacing.sm,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  headerTitle: { flex: 1, ...theme.typography.sectionTitle, color: c.ink },
  closeButton: { width: 44, height: 44, borderRadius: theme.radius.sm, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md },
});
