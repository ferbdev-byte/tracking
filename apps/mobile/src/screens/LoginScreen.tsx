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
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { connectSocket, disconnectSocket } from '../services/SocketClient';
import { getAuthToken, setAuthToken, removeAuthToken } from '../services/TokenStorage';
import ParticleNetwork from '../components/login/ParticleNetwork';
import LoginHeader from '../components/login/LoginHeader';
import LoginCard, { LoginCardRef } from '../components/login/LoginCard';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
    ? process.env.EXPO_PUBLIC_API_URL
    : 'https://tracking-ih70.onrender.com';

export default function LoginScreen({ navigation }: { navigation: any }) {
  const [registerOpen, setRegisterOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showSlowWarning, setShowSlowWarning] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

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
    setShowSlowWarning(false);
    slowTimerRef.current = setTimeout(() => setShowSlowWarning(true), 5000);
    try { const data = await loginWithGoogle(); if (data) await acceptSession(data); }
    catch (error) { Alert.alert("Đăng nhập Google", identityError(error)); }
    finally {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setShowSlowWarning(false);
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!username || !password) {
      cardRef.current?.triggerShake();
      Alert.alert('Lỗi', 'Vui lòng nhập đầy đủ thông tin.');
      return;
    }

    setLoading(true);
    setShowSlowWarning(false);

    // Show "server is starting" warning after 5 seconds
    slowTimerRef.current = setTimeout(() => setShowSlowWarning(true), 5000);
    const t0 = Date.now();
    if (__DEV__) console.log(`[PERF][${t0}] Login API request sent`);

    try {
      const response = username.includes('@')
        ? { data: await loginWithEmail(username, password) }
        : await axios.post(`${API_URL}/api/v1/auth/login`,
          { username: username.trim(), password }, { timeout: 60000, headers: { 'X-Device-Label': sessionDeviceLabel() } });
      await acceptSession(response.data);
    } catch (error: any) {
      cardRef.current?.triggerShake();

      let errorMsg = username.includes('@') ? identityError(error) : 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng.';
      if (error.response && !username.includes('@')) {
        if (error.response.status === 401) errorMsg = 'Tên đăng nhập hoặc mật khẩu không chính xác.';
        else if (error.response.status === 403) errorMsg = 'Tài khoản của bạn đã bị vô hiệu hóa.';
        else errorMsg = 'Đã có lỗi xảy ra từ hệ thống. Vui lòng thử lại sau.';
      } else if (error.code === 'ECONNABORTED') {
        errorMsg = 'Kết nối quá hạn. Vui lòng kiểm tra mạng (Wi-Fi/5G).';
      }
      Alert.alert('Đăng nhập thất bại', errorMsg);
    } finally {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setShowSlowWarning(false);
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Skia Particle Network Background */}
      <ParticleNetwork
        isSuccess={isSuccess}
        onSuccessAnimationDone={handleNavigateHome}
      />

      <SafeAreaView style={styles.safeArea}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={{ flex: 1 }}
          >
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              bounces={false}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <LoginHeader />

              <LoginCard
                ref={cardRef}
                username={username}
                setUsername={setUsername}
                password={password}
                setPassword={setPassword}
                rememberMe={rememberMe}
                setRememberMe={setRememberMe}
                loading={loading}
                onLogin={handleLogin}
                showSlowWarning={showSlowWarning}
                isSuccess={isSuccess}
              />
              <View style={{ gap: 12, marginTop: 16 }}>
                <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={handleGoogle}
                  style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#465268', borderRadius: 14 }}>
                  <Text style={{ color: '#f5f7fa', fontWeight: '600' }}>Tiếp tục bằng Google</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={() => setRegisterOpen(true)} style={{ padding: 12 }}>
                  <Text style={{ color: '#f6a679', textAlign: 'center' }}>Chưa có tài khoản? Đăng ký</Text>
                </TouchableOpacity>
              </View>
              {username.includes('@') && <TouchableOpacity accessibilityRole="button" disabled={loading} onPress={async () => {
                setLoading(true);
                try { await resendVerification(); Alert.alert('Đã gửi email', 'Kiểm tra hộp thư và thư mục spam.'); }
                catch (error) { Alert.alert('Xác minh email', identityError(error)); }
                finally { setLoading(false); }
              }} style={{ minHeight: 48, justifyContent: 'center' }}>
                <Text style={{ color: '#b4bfd0', textAlign: 'center' }}>Gửi lại email xác minh</Text>
              </TouchableOpacity>}
              <RegistrationPanel visible={registerOpen} onClose={() => setRegisterOpen(false)}
                onRegistered={(email: string) => { setUsername(email); setRegisterOpen(false); }} />
            </ScrollView>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    justifyContent: 'flex-start',
    paddingVertical: 18,
  },
});
