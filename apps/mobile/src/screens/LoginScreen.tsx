import { loginWithEmail, loginWithGoogle, resendVerification, identityError } from '../services/MobileIdentity';
import { sessionDeviceLabel } from '../services/AccountSessions';
import RegistrationPanel from '../components/login/RegistrationPanel';
import { clearDiagnosticData } from '../services/DiagnosticHelper';
import { applyDeveloperUser, getDeveloperGeneration } from '../services/DeveloperAccessState';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { connectSocket, disconnectSocket } from '../services/SocketClient';
import { getAuthToken, setAuthToken, removeAuthToken } from '../services/TokenStorage';
import ParticleNetwork from '../components/login/ParticleNetwork';
import LoginHeader from '../components/login/LoginHeader';
import LoginBlobs from '../components/login/LoginBlobs';
import LoginCard, { LoginCardRef, LoginNotice, form } from '../components/login/LoginCard';
import Button from '../components/ui/Button';
import ScreenReveal from '../components/ui/ScreenReveal';
import { theme, fresh, stateBlocks, UI_KIEU, TOI } from '../theme';
import { UI_HUONG } from '../theme/uiHuong';
import { LoginKeypad } from '../components/look/keypad';
import { LoginDayline } from '../components/look/dayline';
import { LoginExpressive } from '../components/look/bloomHome';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';

export default function LoginScreen({ navigation }: { navigation: any }) {
  const [registerOpen, setRegisterOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  // Mã hai lớp: chỉ hiện ô khi máy chủ báo tài khoản đã bật (TOTP_REQUIRED); null = chưa cần
  const [totpCode, setTotpCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showSlowWarning, setShowSlowWarning] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [notice, setNotice] = useState<LoginNotice | null>(null);

  const cardRef = useRef<LoginCardRef>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-login check (preserved 100% logic)
  useEffect(() => {
    const checkLoginState = async () => {
      try {
        const remember = await AsyncStorage.getItem('remember_me');
        if (remember === 'false') {
          await removeAuthToken();
          await AsyncStorage.removeItem('user');
          disconnectSocket();
          return;
        }

        const token = await getAuthToken();
        const userData = await AsyncStorage.getItem('user');
        if (token && userData) {
          navigation.replace('MainTabs');
        } else {
          disconnectSocket();
        }
      } catch (e) {}
    };
    checkLoginState();
  }, [navigation]);

  // Navigate after success explosion finishes (~650ms)
  const handleNavigateHome = useCallback(() => {
    navigation.replace('MainTabs');
  }, [navigation]);

  const acceptSession = async (data: any) => {
    const { token, user } = data;
      if (!token || !user) throw new Error('Dữ liệu từ máy chủ không hợp lệ');

      const tStorage = Date.now();
      if (await setAuthToken(token) !== true) throw new Error('Không thể lưu phiên đăng nhập an toàn. Vui lòng thử lại; bản cài thiếu SecureStore cần nâng cấp APK.');
      const authGeneration = getDeveloperGeneration();
      await clearDiagnosticData();
      await Promise.all([
        AsyncStorage.setItem('user', JSON.stringify({ ...user, isDeveloper: user.isDeveloper === true })),
        AsyncStorage.setItem('remember_me', rememberMe ? 'true' : 'false'),
      ]);
      if (__DEV__) console.log(`[PERF][${Date.now()}] AsyncStorage saved in ${Date.now() - tStorage}ms`);

      if (authGeneration !== getDeveloperGeneration() || await getAuthToken() !== token) return;
      applyDeveloperUser(user, authGeneration);
      connectSocket()?.catch?.(() => {});

      // Success animation trigger
      setIsSuccess(true);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}

      // Fallback navigation in case animation callback delayed
      setTimeout(async () => {
        if (authGeneration === getDeveloperGeneration() && await getAuthToken() === token) navigation.replace('MainTabs');
      }, 700);
  };

  const handleGoogle = async () => {
    if (loading) return;
    setLoading(true);
    setNotice(null);
    setShowSlowWarning(false);
    slowTimerRef.current = setTimeout(() => setShowSlowWarning(true), 5000);
    try { const data = await loginWithGoogle(); if (data) await acceptSession(data); }
    catch (error) { cardRef.current?.triggerShake(); setNotice({ tone: 'danger', title: 'Đăng nhập Google', message: identityError(error) }); }
    finally {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setShowSlowWarning(false);
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!username || !password) {
      cardRef.current?.triggerShake();
      setNotice({ tone: 'danger', message: 'Vui lòng nhập đầy đủ thông tin.' });
      return;
    }

    setLoading(true);
    setNotice(null);
    setShowSlowWarning(false);

    // Show "server is starting" warning after 5 seconds
    slowTimerRef.current = setTimeout(() => setShowSlowWarning(true), 5000);
    const t0 = Date.now();
    if (__DEV__) console.log(`[PERF][${t0}] Login API request sent`);

    try {
      const response = username.includes('@')
        ? { data: await loginWithEmail(username, password) }
        : await axios.post(`${API_URL}/api/v1/auth/login`,
          { username: username.trim(), password, ...(totpCode ? { totpCode: totpCode.trim() } : {}) }, { timeout: 60000, headers: { 'X-Device-Label': sessionDeviceLabel() } });
      await acceptSession(response.data);
    } catch (error: any) {
      cardRef.current?.triggerShake();

      let errorMsg = username.includes('@') ? identityError(error) : 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng.';
      if (error.response && !username.includes('@')) {
        const totp = ['TOTP_REQUIRED', 'TOTP_INVALID'].includes(error.response.data?.code);
        if (totp) { setTotpCode(''); errorMsg = error.response.data?.error || 'Nhập mã 6 số trong ứng dụng xác thực.'; }
        else if (error.response.status === 401) errorMsg = 'Tên đăng nhập hoặc mật khẩu không chính xác.';
        else if (error.response.status === 403) errorMsg = 'Tài khoản của bạn đã bị vô hiệu hóa.';
        else errorMsg = 'Đã có lỗi xảy ra từ hệ thống. Vui lòng thử lại sau.';
      } else if (error.code === 'ECONNABORTED') {
        errorMsg = 'Kết nối quá hạn. Vui lòng kiểm tra mạng (Wi-Fi/5G).';
      }
      setNotice({ tone: 'danger', title: 'Đăng nhập thất bại', message: errorMsg });
    } finally {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setShowSlowWarning(false);
      setLoading(false);
    }
  };

  const resendEmail = async () => {
    setLoading(true);
    setNotice(null);
    try { await resendVerification(); setNotice({ tone: 'ok', title: 'Đã gửi email', message: 'Kiểm tra hộp thư và thư mục spam.' }); }
    catch (error) { setNotice({ tone: 'danger', title: 'Xác minh email', message: identityError(error) }); }
    finally { setLoading(false); }
  };

  // B270 (theme/uiHuong.ts, two directions shown to the owner, none chosen yet): the same state and actions in the direction's own view
  const Moi = UI_HUONG === 'e' ? LoginKeypad : UI_HUONG === 'f' ? LoginDayline : UI_HUONG === 'h' ? LoginExpressive : null;
  if (Moi) return (
    <View style={[styles.container, { backgroundColor: theme.colors.screenGround }]}>
      <StatusBar style={TOI ? 'light' : 'dark'} />
      <ParticleNetwork isSuccess={isSuccess} onSuccessAnimationDone={handleNavigateHome} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Moi username={username} setUsername={value => { setUsername(value); setNotice(null); }} password={password} setPassword={value => { setPassword(value); setNotice(null); }}
              totpCode={totpCode} setTotpCode={setTotpCode} rememberMe={rememberMe} setRememberMe={setRememberMe} loading={loading} isSuccess={isSuccess} slow={showSlowWarning} notice={notice}
              onLogin={handleLogin} onGoogle={handleGoogle} onRegister={() => setRegisterOpen(true)} onResend={resendEmail} />
            <RegistrationPanel visible={registerOpen} onClose={() => setRegisterOpen(false)} onRegistered={(email: string) => { setUsername(email); setRegisterOpen(false); }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Direction B · Bạc hà tươi (Claude Design canvas): the mint ground with three drifting blobs, dark status-bar content. */}
      <StatusBar style={UI_KIEU === 'a' || UI_KIEU === 'c' ? 'light' : 'dark'} />
      <LoginBlobs />
      <ParticleNetwork isSuccess={isSuccess} onSuccessAnimationDone={handleNavigateHome} />
      <SafeAreaView style={styles.safeArea} edges={UI_KIEU === 'd' ? ['top', 'left', 'right'] : undefined}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={styles.scrollContent} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <ScreenReveal fill={false}><LoginHeader /></ScreenReveal>
              <View style={SHEET ? styles.sheet : undefined}>
              <ScreenReveal fill={false} delay={90}><LoginCard
                ref={cardRef}
                username={username}
                setUsername={value => { setUsername(value); setNotice(null); }}
                password={password}
                setPassword={value => { setPassword(value); setNotice(null); }}
                rememberMe={rememberMe}
                setRememberMe={setRememberMe}
                loading={loading}
                onLogin={handleLogin}
                showSlowWarning={showSlowWarning}
                isSuccess={isSuccess}
                notice={notice}
              >
                {totpCode !== null && <View style={form.field}>
                  <Text style={form.label}>Mã 6 số trong ứng dụng xác thực</Text>
                  <TextInput value={totpCode} onChangeText={setTotpCode} style={form.input} keyboardType="number-pad" autoComplete="one-time-code"
                    textContentType="oneTimeCode" accessibilityLabel="Mã 6 số trong ứng dụng xác thực" />
                  <Text style={form.note}>Gõ mã rồi bấm Đăng nhập lại. Mất điện thoại thì gõ một mã khôi phục.</Text>
                </View>}
                <View style={form.divider}><View style={form.rule} /><Text style={form.note}>hoặc</Text><View style={form.rule} /></View>
                <Button variant="secondary" title="Tiếp tục bằng Google" disabled={loading || isSuccess} onPress={handleGoogle} />
                <View style={styles.links}>
                  <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={() => setRegisterOpen(true)} style={form.link}>
                    <Text style={form.linkText}>Chưa có tài khoản? Đăng ký</Text>
                  </TouchableOpacity>
                  {username.includes('@') && <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={resendEmail} style={form.link}>
                    <Text style={form.linkText}>Gửi lại email xác minh</Text>
                  </TouchableOpacity>}
                </View>
              </LoginCard></ScreenReveal>
              <Text style={[form.note, styles.footnote]}>Đăng nhập bằng tên đăng nhập hoặc mã nhân viên (không phân biệt hoa thường) hoặc email.</Text>
              </View>
              <RegistrationPanel visible={registerOpen} onClose={() => setRegisterOpen(false)}
                onRegistered={(email: string) => { setUsername(email); setRegisterOpen(false); }} />
            </ScrollView>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </SafeAreaView>
    </View>
  );
}

// The form lies on a sheet that rises over the header: kiểu C and kiểu D.
const SHEET = UI_KIEU === 'c' || UI_KIEU === 'd';
const styles = StyleSheet.create({
  // B240b: kiểu A sets Đăng nhập on one cobalt field (white words, the white card), kiểu B on the sky
  // B240c kiểu C: the forest sign at the top (LoginHeader), the form on the mist ground that rises over it with 28 px corners
  // and runs to the bottom of the page
  // B270 kiểu D: the lime poster at the top (LoginHeader, the ring of LoginBlobs), the form on the ground sheet that rises
  // over it with the block's 36 px corners and runs under the gesture bar (no lime strip below it)
  container: { flex: 1, backgroundColor: UI_KIEU === 'a' ? stateBlocks.before.bg : UI_KIEU === 'c' ? fresh.teal : UI_KIEU === 'd' ? theme.colors.glow : theme.colors.screenGround },
  safeArea: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xl, paddingBottom: SHEET ? 0 : theme.spacing.xxl },
  sheet: { flexGrow: 1, marginHorizontal: -theme.spacing.md, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.xxl,
    backgroundColor: theme.colors.screenGround, borderTopLeftRadius: UI_KIEU === 'd' ? theme.radius.xl : 28, borderTopRightRadius: UI_KIEU === 'd' ? theme.radius.xl : 28 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.md },
  footnote: { marginTop: theme.spacing.s3, ...(UI_KIEU === 'a' ? { color: fresh.onTealMuted } : null) },
});
