import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Platform, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogOut, Shield, ChevronRight, Settings, LifeBuoy, FileText, Calendar, User, Crown, Terminal } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { LinearGradient } from 'expo-linear-gradient';
import { logout } from '../services/SyncService';
import { disconnectSocket } from '../services/SocketClient';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';
import EditProfileModal from './EditProfileModal';
import SupportModal from './SupportModal';
import * as Updates from 'expo-updates';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function ProfileScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isEditModalVisible, setEditModalVisible] = useState(false);
  const [isSupportModalVisible, setSupportModalVisible] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      setLoading(true);
      const cached = await AsyncStorage.getItem('user');
      if (cached) setProfile(JSON.parse(cached));

      const token = await AsyncStorage.getItem('auth_token');
      if (!token) return;

      const res = await axios.get(`${API_URL}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.data?.user) {
        setProfile(res.data.user);
        await AsyncStorage.setItem('user', JSON.stringify(res.data.user));
      }
    } catch (err: any) {
    } finally {
      setLoading(false);
    }
  };

  const performLogout = async () => {
    await logout();
    disconnectSocket();
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Bạn có chắc chắn muốn đăng xuất khỏi ca làm việc hiện tại?')) {
        performLogout();
      }
    } else {
      Alert.alert(
        'Đăng xuất',
        'Bạn có chắc chắn muốn đăng xuất khỏi ca làm việc hiện tại?',
        [
          { text: 'Hủy', style: 'cancel' },
          {
            text: 'Đăng xuất',
            style: 'destructive',
            onPress: performLogout
          }
        ]
      );
    }
  };

  const roleText = profile?.role === 'SUPER_ADMIN' ? 'Quản trị cấp cao' : 
                   profile?.role === 'IT' ? 'IT / Hệ thống' :
                   profile?.role === 'ADMIN' ? 'Quản trị viên (Admin)' : 
                   profile?.role === 'MANAGER' ? 'Quản lý (Manager)' : 'Nhân viên (Staff)';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Giant Header Section */}
        <View style={styles.headerSection}>
          <View style={{ position: 'relative' }}>
            <LinearGradient 
              colors={
                profile?.role === 'SUPER_ADMIN' ? ['#fcd34d', '#f59e0b'] : // Vàng/Amber
                profile?.role === 'IT' ? ['#60a5fa', '#3b82f6'] : // Xanh/Blue
                [theme.colors.primary, theme.colors.primaryDark]
              }
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={styles.avatarGiant}
            >
              <Text style={styles.avatarTextGiant}>
                {(profile?.fullName || profile?.username || 'U').charAt(0).toUpperCase()}
              </Text>
            </LinearGradient>
            
            {/* Role Badge */}
            {(profile?.role === 'SUPER_ADMIN' || profile?.role === 'IT') && (
              <View style={[
                styles.roleBadge, 
                { backgroundColor: profile?.role === 'SUPER_ADMIN' ? '#f59e0b' : '#3b82f6' }
              ]}>
                {profile?.role === 'SUPER_ADMIN' 
                  ? <Image source={require('../../assets/icons/admin-icon.png')} style={{ width: 14, height: 14, tintColor: '#ffffff' }} />
                  : <Image source={require('../../assets/icons/dev-icon.png')} style={{ width: 14, height: 14, tintColor: '#ffffff' }} />
                }
              </View>
            )}
          </View>
          <Text style={styles.nameGiant}>{profile?.fullName || profile?.username || 'Đang tải...'}</Text>
          <Text style={styles.usernameSub}>@{profile?.username}</Text>
        </View>

        <View style={styles.bentoBox}>
          <Text style={styles.sectionTitle}>THÔNG TIN TÀI KHOẢN</Text>
          
          <View style={styles.infoRow}>
            <View>
              <Text style={styles.infoLabel}>Phân quyền</Text>
              <Text style={styles.infoValue}>{roleText}</Text>
            </View>
            <Shield size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <View>
              <Text style={styles.infoLabel}>Trạng thái</Text>
              <Text style={styles.infoValue}>Đang hoạt động</Text>
            </View>
            <View style={styles.statusDot} />
          </View>
        </View>

        {/* Profile Action Links */}
        <View style={styles.bentoBox}>
          <AnimatedButton style={styles.linkItem} onPress={() => setEditModalVisible(true)}>
            <View style={styles.linkCenter}>
              <User size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Chỉnh sửa hồ sơ & Mật khẩu</Text>
            </View>
            <View style={styles.linkRight}>
              <ChevronRight size={20} color={theme.colors.textTertiary} />
            </View>
          </AnimatedButton>
          <View style={styles.divider} />
          <AnimatedButton style={styles.linkItem} onPress={() => navigation.navigate('CheckinHistory')}>
            <View style={styles.linkCenter}>
              <Calendar size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Lịch sử Check-in</Text>
            </View>
            <View style={styles.linkRight}>
              <ChevronRight size={20} color={theme.colors.textTertiary} />
            </View>
          </AnimatedButton>
          <View style={styles.divider} />
          <AnimatedButton style={styles.linkItem} onPress={() => Alert.alert('Thông báo', 'Tính năng đang được phát triển!')}>
            <View style={styles.linkCenter}>
              <Settings size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Cài đặt ứng dụng</Text>
            </View>
            <View style={styles.linkRight}>
              <ChevronRight size={20} color={theme.colors.textTertiary} />
            </View>
          </AnimatedButton>
          <View style={styles.divider} />
          <AnimatedButton style={styles.linkItem} onPress={() => setSupportModalVisible(true)}>
            <View style={styles.linkCenter}>
              <LifeBuoy size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Hỗ trợ / Báo lỗi</Text>
            </View>
            <View style={styles.linkRight}>
              <ChevronRight size={20} color={theme.colors.textTertiary} />
            </View>
          </AnimatedButton>
          <View style={styles.divider} />
        </View>

        {/* Enhanced Version Info */}
        <View style={styles.envBox}>
          <Text style={styles.envTitle}>THÔNG TIN HỆ THỐNG</Text>
          <View style={styles.envRow}>
            <Text style={styles.envLabel}>Hệ điều hành</Text>
            <Text style={styles.envValue}>{Platform.OS.toUpperCase()} {Platform.Version}</Text>
          </View>
          <View style={styles.envRow}>
            <Text style={styles.envLabel}>Kênh phát hành</Text>
            <Text style={styles.envValue}>{Updates.channel || 'Development'}</Text>
          </View>
          <View style={styles.envRow}>
            <Text style={styles.envLabel}>Phiên bản Runtime</Text>
            <Text style={styles.envValue}>{Updates.runtimeVersion || 'N/A'}</Text>
          </View>
          <View style={styles.envRow}>
            <Text style={styles.envLabel}>Bản vá OTA</Text>
            <Text style={styles.envValue}>{Updates.isEmbeddedLaunch ? 'Bản gốc (APK)' : (Updates.updateId ? Updates.updateId.substring(0,8) : 'N/A')}</Text>
          </View>
        </View>

        <AnimatedButton style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutBtnText}>ĐĂNG XUẤT</Text>
          <LogOut size={20} color={theme.colors.danger} />
        </AnimatedButton>

      </ScrollView>

      <EditProfileModal 
        visible={isEditModalVisible}
        onClose={() => setEditModalVisible(false)}
        profile={profile}
        onSuccess={loadProfile}
      />
      <SupportModal 
        visible={isSupportModalVisible}
        onClose={() => setSupportModalVisible(false)}
        profile={profile}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { paddingHorizontal: theme.spacing.xl, paddingBottom: 100 },

  headerSection: { width: '100%', alignItems: 'center', marginTop: theme.spacing.xl, marginBottom: theme.spacing.xxxl },
  avatarGiant: { 
    width: 96, height: 96, borderRadius: 48, 
    justifyContent: 'center', alignItems: 'center',
    marginBottom: theme.spacing.lg,
    ...theme.shadows.float
  },
  avatarTextGiant: { 
    ...theme.typography.h1, 
    color: theme.colors.textPrimary, 
    fontSize: 40,
    includeFontPadding: false,
    textAlign: 'center',
    textAlignVertical: 'center',
    marginLeft: 2 // Offset negative letterSpacing for single character
  },
  roleBadge: {
    position: 'absolute',
    bottom: 20, right: -4,
    width: 28, height: 28,
    borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: theme.colors.background,
    ...theme.shadows.soft
  },
  nameGiant: { ...theme.typography.h1, color: theme.colors.textPrimary, textAlign: 'center', marginBottom: 4, includeFontPadding: false },
  usernameSub: { ...theme.typography.bodyLg, color: theme.colors.textSecondary, textAlign: 'center', includeFontPadding: false },

  bentoBox: { 
    marginBottom: theme.spacing.xxl,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.colors.border,
    padding: theme.spacing.xl,
    ...theme.shadows.soft
  },
  sectionTitle: { ...theme.typography.caption, color: theme.colors.textTertiary, marginBottom: theme.spacing.lg },
  
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: theme.spacing.xs },
  infoLabel: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 4 },
  infoValue: { ...theme.typography.h3, color: theme.colors.textPrimary },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: theme.spacing.lg },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.success },

  linkItem: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    position: 'relative',
    width: '100%'
  },
  linkCenter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkRight: { position: 'absolute', right: 0 },
  linkText: { ...theme.typography.bodyLg, color: theme.colors.textPrimary },

  logoutBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingVertical: theme.spacing.lg,
    borderRadius: theme.radius.full,
    borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  logoutBtnText: { ...theme.typography.h3, color: theme.colors.danger },
  
  envBox: { 
    marginBottom: theme.spacing.xxl,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.xl,
    padding: theme.spacing.xl,
    borderWidth: 1, borderColor: theme.colors.border,
    alignItems: 'center'
  },
  envTitle: { ...theme.typography.caption, color: theme.colors.textTertiary, marginBottom: theme.spacing.md },
  envRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 6 },
  envLabel: { ...theme.typography.caption, color: theme.colors.textSecondary },
  envValue: { ...theme.typography.caption, color: theme.colors.textPrimary, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
});
