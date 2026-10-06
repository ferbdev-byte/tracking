import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, TextInput, StyleSheet, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, ScrollView, Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapPin, ArrowRight, CheckCircle2 } from 'lucide-react-native';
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
  const [focusedInput, setFocusedInput] = useState<'username'|'password'|null>(null);
  const [rememberMe, setRememberMe] = useState(true);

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
    try {
      const response = await axios.post(`${API_URL}/api/v1/auth/login`, { username: username.trim(), password: password.trim() }, { timeout: 10000 });
      const { token, user } = response.data;
      if (!token || !user) throw new Error('Dữ liệu từ máy chủ không hợp lệ');

      await AsyncStorage.setItem('auth_token', token);
      await AsyncStorage.setItem('user', JSON.stringify(user));
      await AsyncStorage.setItem('remember_me', rememberMe ? 'true' : 'false');
      
      try { await connectSocket(); } catch (e) {}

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
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient 
        colors={['#E6F4FE', '#FFFFFF', '#E6F4FE']}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <ScrollView 
            contentContainerStyle={styles.scrollContent} 
            bounces={false} 
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
              
              {/* Brand Section */}
              <View style={styles.brandSection}>
                <LinearGradient 
                  colors={[theme.colors.primary, theme.colors.primaryDark]}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={styles.logoBox}
                >
                  <MapPin size={40} color="#FFFFFF" strokeWidth={2.5} />
                </LinearGradient>
                <Text style={styles.brandTitle}>FieldPulse</Text>
                <Text style={styles.brandSubtitle}>Command Center</Text>
              </View>

              {/* Glassmorphism Form Section */}
              <View style={styles.glassForm}>
                <View style={[styles.inputBox, focusedInput === 'username' && styles.inputBoxFocused]}>
                  <Text style={styles.inputLabel}>Tài khoản</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Nhập tên đăng nhập"
                    placeholderTextColor={theme.colors.textTertiary}
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    editable={!loading}
                    onFocus={() => setFocusedInput('username')}
                    onBlur={() => setFocusedInput(null)}
                  />
                </View>

                <View style={[styles.inputBox, focusedInput === 'password' && styles.inputBoxFocused]}>
                  <Text style={styles.inputLabel}>Mật khẩu</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Nhập mật khẩu"
                    placeholderTextColor={theme.colors.textTertiary}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    editable={!loading}
                    onFocus={() => setFocusedInput('password')}
                    onBlur={() => setFocusedInput(null)}
                  />
                </View>

                <View style={styles.rememberRow}>
                  <AnimatedButton 
                    style={styles.rememberBtn} 
                    onPress={() => setRememberMe(!rememberMe)}
                  >
                    <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
                      {rememberMe && <CheckCircle2 size={14} color="#FFFFFF" />}
                    </View>
                    <Text style={styles.rememberText}>Ghi nhớ đăng nhập</Text>
                  </AnimatedButton>
                </View>

                <AnimatedButton onPress={handleLogin} disabled={loading} style={styles.loginBtnWrapper}>
                  <LinearGradient 
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                    style={[styles.loginBtn, loading && { opacity: 0.7 }]}
                  >
                    {loading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Text style={styles.loginBtnText}>ĐĂNG NHẬP NGAY</Text>
                        <ArrowRight size={20} color="#FFFFFF" />
                      </>
                    )}
                  </LinearGradient>
                </AnimatedButton>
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
  scrollContent: { flexGrow: 1, paddingHorizontal: theme.spacing.xl, justifyContent: 'center', paddingBottom: 60 },
  
  brandSection: { marginBottom: theme.spacing.xxxl, alignItems: 'center' },
  logoBox: {
    width: 88, height: 88, 
    borderRadius: 24, 
    justifyContent: 'center', alignItems: 'center',
    marginBottom: theme.spacing.xl,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  brandTitle: { ...theme.typography.h1, color: theme.colors.textPrimary, marginBottom: 8, fontSize: 32 },
  brandSubtitle: { ...theme.typography.bodyLg, color: theme.colors.textSecondary, letterSpacing: 1.5 },

  glassForm: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 24,
    padding: theme.spacing.xl,
    gap: theme.spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 1)',
  },
  inputBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 16,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
  },
  inputBoxFocused: { 
    borderColor: theme.colors.primary,
    backgroundColor: '#FFFFFF',
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  inputLabel: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 6, fontWeight: '600' },
  input: { ...theme.typography.bodyLg, color: theme.colors.textPrimary, height: 32, padding: 0 },

  rememberRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  rememberBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  checkbox: { 
    width: 22, height: 22, borderRadius: 6, 
    borderWidth: 1.5, borderColor: theme.colors.textTertiary,
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#FFFFFF'
  },
  checkboxActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  rememberText: { ...theme.typography.body, color: theme.colors.textSecondary, fontWeight: '500' },

  loginBtnWrapper: {
    marginTop: theme.spacing.xl,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  loginBtn: {
    height: 60,
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
  },
  loginBtnText: { ...theme.typography.h3, color: '#FFFFFF', fontWeight: 'bold', letterSpacing: 0.5 },
});
