import { useReduceMotion } from '../../theme/motion';
import React, { useState, forwardRef, useImperativeHandle } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSequence, withTiming } from 'react-native-reanimated';
import { Eye, EyeOff, Check } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { theme, UI_KIEU } from '../../theme';
import Button from '../ui/Button';
import AnimatedCheck from '../ui/AnimatedCheck';

export interface LoginNotice { tone: 'danger' | 'warn' | 'ok' | 'info'; title?: string; message: string }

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
  /** Inline result of the last attempt (replaces the old Alert boxes). */
  notice?: LoginNotice | null;
  /** Google / Đăng ký / Gửi lại email xác minh, rendered inside the card under the main button. */
  children?: React.ReactNode;
}

export interface LoginCardRef {
  triggerShake: () => void;
}

/** Calm inline message box (alert role for errors, status otherwise). */
export function NoticeBox({ notice }: { notice: LoginNotice }) {
  const tone = noticeTone[notice.tone];
  return (
    <View style={[form.notice, { backgroundColor: tone.bg }]} accessibilityRole={notice.tone === 'danger' ? 'alert' : undefined} accessibilityLiveRegion={notice.tone === 'danger' ? 'assertive' : 'polite'}>
      {notice.tone === 'ok' ? <AnimatedCheck size={22} color={tone.fg} /> : null}
      <View style={form.grow}>
        {notice.title ? <Text style={[form.noticeTitle, { color: tone.fg }]}>{notice.title}</Text> : null}
        <Text style={[form.noticeText, { color: tone.fg }]}>{notice.message}</Text>
      </View>
    </View>
  );
}

const LoginCard = forwardRef<LoginCardRef, LoginCardProps>(function LoginCard(
  { username, setUsername, password, setPassword, rememberMe, setRememberMe, loading, onLogin, showSlowWarning = false, isSuccess = false, notice, children },
  ref
) {
  const reduceMotion = useReduceMotion();
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'user' | 'pass' | null>(null);
  const shakeX = useSharedValue(0);
  const animatedShakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shakeX.value }] }));

  useImperativeHandle(ref, () => ({
    triggerShake: () => {
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); } catch {}
      if (reduceMotion) return;
      shakeX.value = withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 50 }), withTiming(-4, { duration: 50 }), withTiming(0, { duration: 50 }));
    },
  }));

  const handlePressLogin = () => {
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
    onLogin();
  };
  const editable = !loading && !isSuccess;

  return (
    <Animated.View style={[form.card, animatedShakeStyle]}>
      <Text accessibilityRole="header" style={form.h2}>Đăng nhập</Text>
      {notice ? <NoticeBox notice={notice} /> : null}

      <View style={form.field}>
        <Text style={form.label} nativeID="login-user-label">Tài khoản</Text>
        <TextInput
          style={[form.input, focused === 'user' && form.inputFocused]}
          placeholder="Tên đăng nhập hoặc email"
          placeholderTextColor={theme.colors.inkSubtle}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoComplete="username"
          editable={editable}
          autoCorrect={false}
          onFocus={() => setFocused('user')}
          onBlur={() => setFocused(null)}
          accessibilityLabel="Tên đăng nhập hoặc email"
        />
        {username.includes('@') ? <Text style={form.note}>Có "@": đăng nhập bằng email đã xác minh.</Text> : null}
      </View>

      <View style={form.field}>
        <Text style={form.label}>Mật khẩu</Text>
        <View style={form.inline}>
          <TextInput
            style={[form.input, form.grow, form.passInput, focused === 'pass' && form.inputFocused]}
            placeholder="Nhập mật khẩu..."
            placeholderTextColor={theme.colors.inkSubtle}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            editable={editable}
            autoCapitalize="none"
            autoComplete="current-password"
            onFocus={() => setFocused('pass')}
            onBlur={() => setFocused(null)}
            accessibilityLabel="Mật khẩu"
          />
          <TouchableOpacity
            onPress={() => setShowPassword(!showPassword)}
            style={[form.iconButton, form.eye]}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            accessibilityState={{ selected: showPassword }}
          >
            {showPassword ? <EyeOff size={20} color={theme.colors.inkMuted} /> : <Eye size={20} color={theme.colors.inkMuted} />}
          </TouchableOpacity>
        </View>
      </View>

      <View>
        <TouchableOpacity
          style={form.checkRow}
          activeOpacity={0.75}
          disabled={!editable}
          onPress={() => setRememberMe(!rememberMe)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: rememberMe, disabled: !editable }}
          accessibilityLabel="Duy trì đăng nhập"
        >
          <View style={[form.checkbox, rememberMe && form.checkboxOn]}>
            {rememberMe ? <Check size={14} color={theme.colors.onNavy} strokeWidth={3} /> : null}
          </View>
          <Text style={form.checkLabel}>Duy trì đăng nhập</Text>
        </TouchableOpacity>
        <Text style={form.note}>{rememberMe
          ? 'Bật: lần sau mở app sẽ vào thẳng, không cần đăng nhập lại.'
          : 'Tắt: khi đóng hẳn app và mở lại, phiên trên máy này bị xoá và phải đăng nhập lại. Đang có ca hoặc dữ liệu chờ gửi thì giữ phiên tới khi xong.'}</Text>
      </View>

      {isSuccess ? (
        <NoticeBox notice={{ tone: 'ok', message: 'Đăng nhập thành công' }} />
      ) : (
        <Button onPress={handlePressLogin} disabled={loading} variant="primary" size="lg" accessibilityLabel="Đăng nhập" haptic={false} pearl={UI_KIEU === 'd'}>
          {loading ? (
            <View style={form.inline}>
              <ActivityIndicator color={theme.colors.onNavy} size="small" />
              <Text style={form.buttonText}>Đang xác thực…</Text>
            </View>
          ) : <Text style={form.buttonText}>Đăng nhập</Text>}
        </Button>
      )}

      {showSlowWarning ? <NoticeBox notice={{ tone: 'warn', message: 'Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)' }} /> : null}
      {children}
    </Animated.View>
  );
});

export default LoginCard;

const c = theme.colors;
const noticeTone = {
  danger: { bg: c.dangerTint, fg: c.dangerText },
  warn: { bg: c.warningTint, fg: c.warningText },
  ok: { bg: c.successTint, fg: c.successText },
  info: { bg: c.navyTint, fg: c.navy },
};

/** Shared Calm form styles for the login and registration panels. */
export const form = StyleSheet.create({
  // Đề xuất B240: paper does not float; the card is drawn in ink on the paper ground.
  // B240b: kiểu A a 32 white card on the cobalt field, kiểu B a solid white card with a soft shadow over the sky
  // B240c kiểu C: no card — the fields lie on the mist ground (white, a 2 px edge at 3.9:1), like a form on a sign board
  // B270 kiểu D: no card either — tonal fields with a 3.7:1 edge on the white sheet
  card: UI_KIEU === 'c' || UI_KIEU === 'd' ? { gap: 14 }
    : UI_KIEU === 'a' || UI_KIEU === 'b'
    ? { backgroundColor: c.surface, borderRadius: UI_KIEU === 'a' ? 32 : theme.radius.card, padding: UI_KIEU === 'a' ? 24 : 20, gap: 14, ...theme.shadows.card }
    : { backgroundColor: c.surface, borderRadius: 20, padding: 20, gap: 14, borderWidth: 1.5, borderColor: c.ink },
  h2: UI_KIEU === 'c' || UI_KIEU === 'd' ? { ...theme.typography.sectionTitle, color: c.ink } : { ...theme.typography.sectionTitle, fontSize: 22, lineHeight: 30, color: c.ink },
  field: { gap: 6 },
  label: { ...theme.typography.bodyStrong, color: c.ink },
  // the field's edge holds 3.6:1 on the card (the old cobalt tint was 1.2:1, too faint in sun)
  input: { minHeight: 52, borderWidth: 2, borderColor: c.borderControl, borderRadius: theme.radius.control, backgroundColor: UI_KIEU === 'c' || UI_KIEU === 'd' ? c.surface : c.canvas, paddingHorizontal: theme.spacing.s3, ...theme.typography.body, fontSize: 16, color: c.ink },
  inputFocused: { borderColor: c.navy, borderWidth: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  grow: { flex: 1 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  // D: the eye sits inside the password field, so both fields end on the same edge
  passInput: UI_KIEU === 'd' ? { paddingRight: 52 } : {},
  eye: UI_KIEU === 'd' ? { position: 'absolute', right: 4, top: 4 } : {},
  note: { ...theme.typography.caption, color: c.inkMuted },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 44 },
  checkbox: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: c.borderControl, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
  checkboxOn: { backgroundColor: c.navy, borderColor: c.navy },
  checkLabel: { ...theme.typography.body, color: c.ink, flex: 1 },
  buttonText: { ...theme.typography.bodyStrong, fontSize: 16, color: c.onNavy, marginLeft: theme.spacing.xs },
  notice: { flexDirection: 'row', alignItems: 'center', borderRadius: theme.radius.control, paddingVertical: 10, paddingHorizontal: theme.spacing.s3, gap: theme.spacing.sm },
  noticeTitle: { ...theme.typography.bodyStrong },
  noticeText: { ...theme.typography.body },
  divider: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  rule: { flex: 1, height: 1, backgroundColor: c.line },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { ...theme.typography.bodyStrong, color: c.navy },
});
