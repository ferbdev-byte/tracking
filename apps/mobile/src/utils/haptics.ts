import * as Haptics from 'expo-haptics';
import { isReduceMotionEnabled } from '../theme/motion';

/**
 * Centralized Haptic Feedback helper
 * Respects Reduce Motion / disabled vibration settings
 */
export const hapticFeedback = {
  /**
   * Chạm nút/thẻ thường, quick action
   */
  touch: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
  },

  /**
   * Đổi tab, chọn mục, bật/tắt switch
   */
  selection: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.selectionAsync();
    } catch {}
  },

  /**
   * Check-in/Check-out/Kết thúc ca lúc nhấn
   */
  action: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
  },

  /**
   * Thành công khi hoàn thành thao tác
   */
  success: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
  },

  /**
   * Lỗi hoặc từ chối thao tác
   */
  error: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {}
  },

  /**
   * Cảnh báo quan trọng
   */
  warning: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch {}
  },

  /**
   * Mở/đóng bottom sheet
   */
  sheet: async () => {
    if (isReduceMotionEnabled()) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
  },
};

export default hapticFeedback;
