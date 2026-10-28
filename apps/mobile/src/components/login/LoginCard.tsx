import { useReduceMotion } from '../../theme/motion';
import React, { useState, forwardRef, useImperativeHandle } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from 'react-native';
import Animated, {
  FadeInDown,
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import { User, KeySquare, Eye, EyeOff, Check, ArrowRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { theme } from '../../theme';
import Button from '../ui/Button';

export interface LoginCardProps {
  username: string;
  setUsername: (val: string) => void;
  password: string;
  setPassword: (val: string) => void;
  rememberMe: boolean;
  setRememberMe: (val: boolean) => void;
  loading: boolean;
  onLogin: () => void;
  showSlowWarning?: boolean;
  isSuccess?: boolean;
}

export interface LoginCardRef {
  triggerShake: () => void;
}

const LoginCard = forwardRef<LoginCardRef, LoginCardProps>(function LoginCard(
  {
    username,
    setUsername,
    password,
    setPassword,
    rememberMe,
    setRememberMe,
    loading,
    onLogin,
    showSlowWarning = false,
    isSuccess = false,
  },
  ref
) {
  const reduceMotion = useReduceMotion();
  const [showPassword, setShowPassword] = useState(false);
  const [userFocused, setUserFocused] = useState(false);
  const [passFocused, setPassFocused] = useState(false);

  // Shake animation for error
  const shakeX = useSharedValue(0);

  // Shimmer effect for button when loading
  const shimmerPos = useSharedValue(-100);

  React.useEffect(() => {
    if (loading && !reduceMotion) {
      shimmerPos.value = withRepeat(
        withTiming(300, { duration: 1100, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      shimmerPos.value = -100;
    }
  }, [loading, reduceMotion]);

  const animatedShimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerPos.value }],
  }));

  const animatedShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  useImperativeHandle(ref, () => ({
    triggerShake: () => {
      // Haptic error
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } catch {}

      // Shake animation sequence
      if (reduceMotion) return;
      shakeX.value = withSequence(
        withTiming(-12, { duration: 50 }),
        withTiming(12, { duration: 50 }),
        withTiming(-9, { duration: 50 }),
        withTiming(9, { duration: 50 }),
        withTiming(-4, { duration: 50 }),
        withTiming(0, { duration: 50 })
      );
    },
  }));

  const handlePressLogin = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    onLogin();
  };

  return (
    <Animated.View style={[styles.cardOuter, animatedShakeStyle]}>
      <View style={styles.blurCard}>
        <View style={styles.formHeading}><Text style={styles.formEyebrow}>ĐĂNG NHẬP</Text><Text style={styles.formCaption}>Tài khoản nhân sự</Text></View>
        {/* Username Field */}
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(160).duration(450)}
          style={styles.inputGroup}
        >
          <Text style={styles.inputLabel}>Tài khoản</Text>
          <View
            style={[
              styles.inputWrapper,
              userFocused && styles.inputWrapperFocused,
            ]}
          >
            <User
              size={19}
              color={userFocused ? theme.colors.primary : 'rgba(255, 255, 255, 0.5)'}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Tên đăng nhập hoặc email"
              placeholderTextColor={theme.colors.textMuted}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              editable={!loading && !isSuccess}
              autoCorrect={false}
              onFocus={() => setUserFocused(true)}
              onBlur={() => setUserFocused(false)}
              accessibilityLabel="Tên đăng nhập hoặc email"
            />
          </View>
        </Animated.View>

        {/* Password Field */}
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.delay(240).duration(450)}
          style={styles.inputGroup}
        >
          <Text style={styles.inputLabel}>Mật khẩu</Text>
          <View
            style={[
              styles.inputWrapper,
              passFocused && styles.inputWrapperFocused,
            ]}
          >
            <KeySquare
              size={19}
              color={passFocused ? theme.colors.primary : 'rgba(255, 255, 255, 0.5)'}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Nhập mật khẩu..."
              placeholderTextColor={theme.colors.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              editable={!loading && !isSuccess}
              autoCapitalize="none"
              onFocus={() => setPassFocused(true)}
              onBlur={() => setPassFocused(false)}
              accessibilityLabel="Mật khẩu"
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              {showPassword ? (
                <EyeOff size={19} color="rgba(255, 255, 255, 0.65)" />
              ) : (
                <Eye size={19} color="rgba(255, 255, 255, 0.65)" />
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* Remember Me Checkbox */}
        <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(320).duration(450)}>
          <TouchableOpacity
            style={styles.rememberRow}
            activeOpacity={0.75}
            onPress={() => setRememberMe(!rememberMe)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: rememberMe }}
            accessibilityLabel="Duy trì đăng nhập"
          >
            <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
              {rememberMe && <Check size={14} color={theme.colors.textInverted} strokeWidth={3} />}
            </View>
            <Text style={styles.rememberText}>Duy trì đăng nhập</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Login Button with Shimmer Sweep and Success Tick */}
        <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(400).duration(450)}>
          {isSuccess ? (
            <View style={styles.successBtn}>
              <Check size={24} color={theme.colors.textInverted} strokeWidth={3} style={{ marginRight: 8 }} />
              <Text style={styles.loginBtnText}>ĐĂNG NHẬP THÀNH CÔNG</Text>
            </View>
          ) : (
            <View style={styles.buttonContainer}>
              <Button
                onPress={handlePressLogin}
                disabled={loading}
                loading={false}
                variant="primary"
                size="lg"
                style={styles.submitBtn}
                accessibilityLabel="Đăng nhập"
              >
                {loading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={theme.colors.textInverted} size="small" style={{ marginRight: 10 }} />
                    <Text style={styles.loginBtnText}>ĐANG XÁC THỰC...</Text>
                  </View>
                ) : (
                  <View style={styles.loadingRow}>
                    <Text style={styles.loginBtnText}>Đăng nhập</Text>
                    <ArrowRight size={20} color={theme.colors.textInverted} strokeWidth={2.4} style={{ marginLeft: 8 }} />
                  </View>
                )}
              </Button>

              {/* Shimmer sweep effect when loading */}
              {loading && (
                <View style={styles.shimmerTrack} pointerEvents="none">
                  <Animated.View style={[styles.shimmerBar, animatedShimmerStyle]} />
                </View>
              )}
            </View>
          )}
        </Animated.View>

        {/* Slow Server Warning */}
        {showSlowWarning && (
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(300)} style={styles.slowWarningBox}>
            <Text style={styles.slowWarningText}>
              Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)
            </Text>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
});

export default LoginCard;

const styles = StyleSheet.create({
  cardOuter: {
    borderRadius: 0,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  blurCard: {
    padding: 0,
    borderRadius: 0,
  },
  formHeading: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 16, marginBottom: 22, borderTopWidth: 1, borderTopColor: theme.colors.borderStrong },
  formEyebrow: { color: theme.colors.primary, fontSize: 10, letterSpacing: 1.1 },
  formCaption: { color: theme.colors.textTertiary, fontSize: 11 },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    marginLeft: 2,
    letterSpacing: 0.2,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.backgroundSubtle,
    borderWidth: 0,
    borderBottomWidth: 1,
    borderColor: theme.colors.borderStrong,
    borderRadius: 17,
    minHeight: 56,
    paddingHorizontal: 16,
  },
  inputWrapperFocused: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.accentSubtle,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '600',
    color: '#FFFFFF',
    height: '100%',
  },
  eyeBtn: {
    padding: 6,
    marginLeft: 4,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 2,
    paddingVertical: 6,
    minHeight: 48,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginRight: 12,
  },
  checkboxActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  rememberText: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.75)',
  },
  buttonContainer: {
    position: 'relative',
    borderRadius: 17,
    overflow: 'hidden',
  },
  submitBtn: {
    height: 54,
    borderRadius: 17,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtnText: {
    fontSize: 16,
    color: theme.colors.textInverted,
    fontWeight: '800',
    letterSpacing: 0,
  },
  shimmerTrack: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    borderRadius: 17,
  },
  shimmerBar: {
    width: 80,
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    transform: [{ skewX: '-25deg' }],
  },
  successBtn: {
    height: 54,
    borderRadius: 17,
    backgroundColor: theme.colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.float,
  },
  slowWarningBox: {
    marginTop: 16,
    padding: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  slowWarningText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#fbbf24',
    textAlign: 'center',
    lineHeight: 18,
  },
});
