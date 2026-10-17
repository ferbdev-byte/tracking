import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, TextInput, StyleSheet, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, ScrollView, Animated, TouchableOpacity
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapPin, ArrowRight, Check, KeySquare, User } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { connectSocket, disconnectSocket } from '../services/SocketClient';
import { getAuthToken, setAuthToken, removeAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';

export default function LoginScreen({ navigation }: { navigation: any }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showSlowWarning, setShowSlowWarning] = useState(false);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      })
    ]).start();
  }, []);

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

  const handleLogin = async () => {
    if (!username || !password) {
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
      const response = await axios.post(`${API_URL}/api/v1/auth/login`, { username: username.trim(), password: password.trim() }, { timeout: 60000 });
      if (__DEV__) console.log(`[PERF][${Date.now()}] Login API responded in ${Date.now() - t0}ms`);
      const { token, user } = response.data;
      if (!token || !user) throw new Error('Dữ liệu từ máy chủ không hợp lệ');

      const tStorage = Date.now();
      await setAuthToken(token);
      await Promise.all([
        AsyncStorage.setItem('user', JSON.stringify(user)),
        AsyncStorage.setItem('remember_me', rememberMe ? 'true' : 'false')
      ]);
      if (__DEV__) console.log(`[PERF][${Date.now()}] AsyncStorage saved in ${Date.now() - tStorage}ms`);
      
      connectSocket()?.catch?.(() => {});

      navigation.replace('MainTabs');
    } catch (error: any) {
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
      <LinearGradient 
        colors={['#f8fafc', '#f1f5f9', '#e2e8f0']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView 
            contentContainerStyle={styles.scrollContent} 
            bounces={false} 
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
          >
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
              
              {/* Brand Section */}
              <View style={styles.brandSection}>
                <View style={styles.logoWrapper}>
                  <LinearGradient 
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={styles.logoBox}
                  >
                    <MapPin size={44} color="#FFFFFF" strokeWidth={2.4} />
                  </LinearGradient>
                  <View style={styles.logoGlow} />
                </View>
                <Text style={styles.brandTitle}>FieldPulse</Text>
                <Text style={styles.brandSubtitle}>HỆ THỐNG ĐIỀU HÀNH HIỆN TRƯỜNG</Text>
              </View>

              {/* Form Card */}
              <View style={styles.formCard}>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Tài khoản</Text>
                  <View style={styles.inputWrapper}>
                    <User size={20} color={theme.colors.textSecondary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Nhập tên đăng nhập..."
                      placeholderTextColor={theme.colors.textTertiary}
                      value={username}
                      onChangeText={setUsername}
                      autoCapitalize="none"
                      editable={!loading}
                      autoCorrect={false}
                      accessibilityLabel="Tên đăng nhập"
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Mật khẩu</Text>
                  <View style={styles.inputWrapper}>
                    <KeySquare size={20} color={theme.colors.textSecondary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Nhập mật khẩu..."
                      placeholderTextColor={theme.colors.textTertiary}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      editable={!loading}
                      autoCapitalize="none"
                      accessibilityLabel="Mật khẩu"
                    />
                  </View>
                </View>

                <TouchableOpacity 
                  style={styles.rememberRow} 
                  activeOpacity={0.7} 
                  onPress={() => setRememberMe(!rememberMe)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: rememberMe }}
                  accessibilityLabel="Duy trì đăng nhập"
                >
                  <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
                    {rememberMe && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                  <Text style={styles.rememberText}>Duy trì đăng nhập</Text>
                </TouchableOpacity>

                <AnimatedButton
                  onPress={handleLogin}
                  disabled={loading}
                  style={styles.loginBtnWrapper}
                  accessibilityRole="button"
                  accessibilityLabel="Đăng nhập"
                  accessibilityState={{ disabled: loading, busy: loading }}
                >
                  <LinearGradient 
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={[styles.loginBtn, loading && { opacity: 0.85 }]}
                  >
                    {loading ? (
                      <View style={styles.loadingRow}>
                        <ActivityIndicator color="#FFFFFF" size="small" style={{ marginRight: 10 }} />
                        <Text style={styles.loginBtnText}>ĐANG XÁC THỰC...</Text>
                      </View>
                    ) : (
                      <>
                        <Text style={styles.loginBtnText}>ĐĂNG NHẬP</Text>
                        <ArrowRight size={20} color="#FFFFFF" strokeWidth={2.4} />
                      </>
                    )}
                  </LinearGradient>
                </AnimatedButton>

                {/* Slow server warning — shown after 5s of waiting */}
                {showSlowWarning && (
                  <View style={styles.slowWarningBox}>
                    <Text style={styles.slowWarningText}>
                      Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)
                    </Text>
                  </View>
                )}
              </View>

            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: { 
    flexGrow: 1, 
    paddingHorizontal: 22, 
    justifyContent: 'center', 
    paddingBottom: 40 
  },
  
  brandSection: { 
    alignItems: 'center', 
    marginBottom: 36,
  },
  logoWrapper: {
    position: 'relative',
    marginBottom: 20,
  },
  logoBox: {
    width: 88, 
    height: 88, 
    borderRadius: 26, 
    justifyContent: 'center', 
    alignItems: 'center',
    zIndex: 2,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
    ...theme.shadows.float,
  },
  logoGlow: {
    position: 'absolute',
    top: 6, left: 6, right: -6, bottom: -6,
    backgroundColor: theme.colors.primary,
    opacity: 0.25,
    borderRadius: 26,
    zIndex: 1,
  },
  brandTitle: { 
    fontSize: 34, 
    fontWeight: '900', 
    color: theme.colors.textPrimary, 
    letterSpacing: -1,
    marginBottom: 6,
  },
  brandSubtitle: { 
    fontSize: 12.5, 
    fontWeight: '700', 
    color: theme.colors.textSecondary, 
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },

  formCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.xl,
    padding: 24,
    ...theme.shadows.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: { 
    fontSize: 13.5, 
    fontWeight: '700', 
    color: theme.colors.textPrimary, 
    marginBottom: 8,
    marginLeft: 2,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.md,
    height: theme.touchTarget.buttonHeight, // 52px
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: { 
    flex: 1,
    fontSize: 15.5, 
    fontWeight: '600',
    color: theme.colors.textPrimary,
    height: '100%',
  },

  rememberRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginBottom: 24,
    marginTop: 2,
    paddingVertical: 6,
    minHeight: 44,
  },
  checkbox: { 
    width: 24, 
    height: 24, 
    borderRadius: 7, 
    borderWidth: 2, 
    borderColor: theme.colors.textTertiary,
    justifyContent: 'center', 
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceElevated,
    marginRight: 12,
  },
  checkboxActive: { 
    backgroundColor: theme.colors.primary, 
    borderColor: theme.colors.primary,
  },
  rememberText: { 
    fontSize: 14.5, 
    fontWeight: '600',
    color: theme.colors.textSecondary, 
  },

  loginBtnWrapper: {
    ...theme.shadows.float,
  },
  loginBtn: {
    height: 56,
    borderRadius: theme.radius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtnText: { 
    fontSize: 15.5, 
    color: '#FFFFFF', 
    fontWeight: '800', 
    letterSpacing: 0.8,
  },
  slowWarningBox: {
    marginTop: 16,
    padding: 12,
    backgroundColor: theme.colors.warningLight,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.25)',
  },
  slowWarningText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: theme.colors.warningDark,
    textAlign: 'center',
    lineHeight: 18,
  },
});
