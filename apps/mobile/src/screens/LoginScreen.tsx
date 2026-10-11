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
          await AsyncStorage.removeItem('auth_token');
          await AsyncStorage.removeItem('user');
          disconnectSocket();
          return;
        }

        const token = await AsyncStorage.getItem('auth_token');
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
      await Promise.all([
        AsyncStorage.setItem('auth_token', token),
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
        colors={['#f8fafc', '#eff6ff', '#e0e7ff']}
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
                    <MapPin size={42} color="#FFFFFF" strokeWidth={2.5} />
                  </LinearGradient>
                  <View style={styles.logoGlow} />
                </View>
                <Text style={styles.brandTitle}>FieldPulse</Text>
                <Text style={styles.brandSubtitle}>Intelligent Workspace</Text>
              </View>

              {/* Form Section */}
              <View style={styles.formCard}>
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Tài khoản</Text>
                  <View style={styles.inputWrapper}>
                    <User size={20} color={theme.colors.textTertiary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Nhập tên đăng nhập..."
                      placeholderTextColor={theme.colors.textTertiary}
                      value={username}
                      onChangeText={setUsername}
                      autoCapitalize="none"
                      editable={!loading}
                      autoCorrect={false}
                    />
                  </View>
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Mật khẩu</Text>
                  <View style={styles.inputWrapper}>
                    <KeySquare size={20} color={theme.colors.textTertiary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Nhập mật khẩu..."
                      placeholderTextColor={theme.colors.textTertiary}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      editable={!loading}
                      autoCapitalize="none"
                    />
                  </View>
                </View>

                <TouchableOpacity 
                  style={styles.rememberRow} 
                  activeOpacity={0.7} 
                  onPress={() => setRememberMe(!rememberMe)}
                >
                  <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
                    {rememberMe && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                  <Text style={styles.rememberText}>Duy trì đăng nhập</Text>
                </TouchableOpacity>

                <AnimatedButton onPress={handleLogin} disabled={loading} style={styles.loginBtnWrapper}>
                  <LinearGradient 
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={[styles.loginBtn, loading && { opacity: 0.8 }]}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Text style={styles.loginBtnText}>ĐĂNG NHẬP</Text>
                        <ArrowRight size={20} color="#FFFFFF" />
                      </>
                    )}
                  </LinearGradient>
                </AnimatedButton>

                {/* Slow server warning — shown after 5s of waiting */}
                {showSlowWarning && (
                  <Text style={styles.slowWarningText}>
                    Máy chủ đang khởi động, vui lòng đợi (có thể mất tới 1 phút)
                  </Text>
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
    paddingHorizontal: 24, 
    justifyContent: 'center', 
    paddingBottom: 40 
  },
  
  brandSection: { 
    alignItems: 'center', 
    marginBottom: 48 
  },
  logoWrapper: {
    position: 'relative',
    marginBottom: 24,
  },
  logoBox: {
    width: 96, 
    height: 96, 
    borderRadius: 32, 
    justifyContent: 'center', 
    alignItems: 'center',
    zIndex: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  logoGlow: {
    position: 'absolute',
    top: 10, left: 10, right: -10, bottom: -10,
    backgroundColor: theme.colors.primary,
    opacity: 0.3,
    borderRadius: 32,
    zIndex: 1,
    filter: 'blur(15px)',
  },
  brandTitle: { 
    fontSize: 36, 
    fontWeight: '900', 
    color: '#0f172a', 
    letterSpacing: -1,
    marginBottom: 8 
  },
  brandSubtitle: { 
    fontSize: 15, 
    fontWeight: '600',
    color: '#64748b', 
    letterSpacing: 2,
    textTransform: 'uppercase'
  },

  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    shadowColor: '#64748b',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.08,
    shadowRadius: 40,
    elevation: 10,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
  },
  
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: { 
    fontSize: 14, 
    fontWeight: '700', 
    color: '#334155', 
    marginBottom: 8,
    marginLeft: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    height: 56,
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: { 
    flex: 1,
    fontSize: 16, 
    fontWeight: '500',
    color: '#0f172a',
    height: '100%',
  },

  rememberRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginBottom: 28,
    marginTop: 4,
    paddingVertical: 8,
  },
  checkbox: { 
    width: 24, 
    height: 24, 
    borderRadius: 8, 
    borderWidth: 2, 
    borderColor: '#cbd5e1',
    justifyContent: 'center', 
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    marginRight: 12,
  },
  checkboxActive: { 
    backgroundColor: theme.colors.primary, 
    borderColor: theme.colors.primary 
  },
  rememberText: { 
    fontSize: 15, 
    fontWeight: '600',
    color: '#475569', 
  },

  loginBtnWrapper: {
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 8,
  },
  loginBtn: {
    height: 60,
    borderRadius: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loginBtnText: { 
    fontSize: 16, 
    color: '#FFFFFF', 
    fontWeight: '800', 
    letterSpacing: 1 
  },
  slowWarningText: {
    marginTop: 16,
    fontSize: 13,
    fontWeight: '500',
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
  },
});
