import React, { useState } from 'react';
import { 
  View, Text, TextInput, StyleSheet, ActivityIndicator, Alert,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapPin, ArrowRight, CheckCircle2 } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { connectSocket, disconnectSocket } from '../services/SocketClient';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function LoginScreen({ navigation }: { navigation: any }) {
  const [username, setUsername] = useState('user1');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [focusedInput, setFocusedInput] = useState<'username'|'password'|null>(null);
  const [rememberMe, setRememberMe] = useState(true);

  React.useEffect(() => {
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
          Alert.alert(
            'System Features Temporarily Restricted',
            'Some features are currently restricted based on the system configuration. New account creation and GPS Tracking are temporarily unavailable while the system is undergoing operational configuration adjustments.',
            [{ text: 'OK', onPress: () => navigation.replace('MainTabs') }]
          );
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
      const response = await axios.post(`${API_URL}/api/v1/auth/login`, { username, password }, { timeout: 10000 });
      const { token, user } = response.data;
      if (!token || !user) throw new Error('Dữ liệu từ máy chủ không hợp lệ');

      await AsyncStorage.setItem('auth_token', token);
      await AsyncStorage.setItem('user', JSON.stringify(user));
      await AsyncStorage.setItem('remember_me', rememberMe ? 'true' : 'false');
      
      try { await connectSocket(); } catch (e) {}

      Alert.alert(
        'System Features Temporarily Restricted',
        'Some features are currently restricted based on the system configuration. New account creation and GPS Tracking are temporarily unavailable while the system is undergoing operational configuration adjustments.',
        [{ text: 'OK', onPress: () => navigation.replace('MainTabs') }]
      );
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
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView 
          contentContainerStyle={styles.scrollContent} 
          bounces={false} 
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandSection}>
            <LinearGradient 
              colors={[theme.colors.primary, theme.colors.primaryDark]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={styles.logoBox}
            >
              <MapPin size={36} color={theme.colors.textPrimary} strokeWidth={2.5} />
            </LinearGradient>
            <Text style={styles.brandTitle}>FieldPulse</Text>
            <Text style={styles.brandSubtitle}>Command Center</Text>
          </View>

          <View style={styles.formSection}>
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

            {/* Remember Me Checkbox */}
            <View style={styles.rememberRow}>
              <AnimatedButton 
                style={styles.rememberBtn} 
                onPress={() => setRememberMe(!rememberMe)}
              >
                <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
                  {rememberMe && <CheckCircle2 size={14} color={theme.colors.background} />}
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
                  <ActivityIndicator color={theme.colors.textPrimary} size="small" />
                ) : (
                  <>
                    <Text style={styles.loginBtnText}>ĐĂNG NHẬP NGAY</Text>
                    <ArrowRight size={20} color={theme.colors.textPrimary} />
                  </>
                )}
              </LinearGradient>
            </AnimatedButton>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { flexGrow: 1, paddingHorizontal: theme.spacing.xl, justifyContent: 'center', paddingBottom: theme.spacing.xxxl * 2 },
  
  brandSection: { marginBottom: theme.spacing.xxxl, alignItems: 'center' },
  logoBox: {
    width: 80, height: 80, 
    borderRadius: theme.radius.xl, 
    justifyContent: 'center', alignItems: 'center',
    marginBottom: theme.spacing.xl,
    ...theme.shadows.float
  },
  brandTitle: { ...theme.typography.h1, color: theme.colors.textPrimary, marginBottom: 8 },
  brandSubtitle: { ...theme.typography.bodyLg, color: theme.colors.textSecondary },

  formSection: { gap: theme.spacing.lg },
  inputBox: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  inputBoxFocused: { 
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surfaceElevated
  },
  inputLabel: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 4 },
  input: { ...theme.typography.bodyLg, color: theme.colors.textPrimary, height: 28, padding: 0 },

  rememberRow: { flexDirection: 'row', alignItems: 'center', marginTop: -theme.spacing.sm },
  rememberBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  checkbox: { 
    width: 20, height: 20, borderRadius: 6, 
    borderWidth: 1.5, borderColor: theme.colors.textTertiary,
    justifyContent: 'center', alignItems: 'center'
  },
  checkboxActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  rememberText: { ...theme.typography.body, color: theme.colors.textSecondary },

  loginBtnWrapper: {
    marginTop: theme.spacing.xl,
    ...theme.shadows.float
  },
  loginBtn: {
    height: 64,
    borderRadius: theme.radius.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
  },
  loginBtnText: { ...theme.typography.h3, color: theme.colors.textPrimary },
});
