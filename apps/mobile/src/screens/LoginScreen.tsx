import { clearDiagnosticData } from '../services/DiagnosticHelper';
import { applyDeveloperUser, getDeveloperGeneration } from '../services/DeveloperAccessState';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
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
      const response = await axios.post(
        `${API_URL}/api/v1/auth/login`,
        { username: username.trim(), password: password.trim() },
        { timeout: 60000 }
      );
      if (__DEV__) console.log(`[PERF][${Date.now()}] Login API responded in ${Date.now() - t0}ms`);
      const { token, user } = response.data;
      if (!token || !user) throw new Error('Dữ liệu từ máy chủ không hợp lệ');

      const tStorage = Date.now();
      await setAuthToken(token);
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
      setTimeout(() => {
        navigation.replace('MainTabs');
      }, 700);
    } catch (error: any) {
      cardRef.current?.triggerShake();

      let errorMsg = 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng.';
      if (error.response) {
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
