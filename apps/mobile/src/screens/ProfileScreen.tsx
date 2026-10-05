import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogOut, Shield, ChevronRight, Settings, LifeBuoy, FileText, Calendar, User } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { LinearGradient } from 'expo-linear-gradient';
import { logout } from '../services/SyncService';
import { disconnectSocket } from '../services/SocketClient';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';
import EditProfileModal from './EditProfileModal';
import * as Updates from 'expo-updates';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function ProfileScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isEditModalVisible, setEditModalVisible] = useState(false);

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

  const roleText = profile?.role === 'ADMIN' ? 'Quản trị viên (Admin)' : (profile?.role === 'MANAGER' ? 'Quản lý (Manager)' : 'Nhân viên (Staff)');

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Giant Header Section */}
        <View style={styles.headerSection}>
          <LinearGradient 
            colors={[theme.colors.primary, theme.colors.primaryDark]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={styles.avatarGiant}
          >
            <Text style={styles.avatarTextGiant}>
              {(profile?.fullName || profile?.username || 'U').charAt(0).toUpperCase()}
            </Text>
          </LinearGradient>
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
            <View style={styles.linkLeft}>
              <User size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Chỉnh sửa hồ sơ & Mật khẩu</Text>
            </View>
            <ChevronRight size={20} color={theme.colors.textTertiary} />
          </AnimatedButton>
          <View style={styles.divider} />
          <AnimatedButton style={styles.linkItem} onPress={() => navigation.navigate('CheckinHistory')}>
            <View style={styles.linkLeft}>
              <Calendar size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Lịch sử Check-in</Text>
            </View>
            <ChevronRight size={20} color={theme.colors.textTertiary} />
          </AnimatedButton>
          <View style={styles.divider} />
          <AnimatedButton style={styles.linkItem} onPress={() => {}}>
            <View style={styles.linkLeft}>
              <Settings size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Cài đặt ứng dụng</Text>
            </View>
            <ChevronRight size={20} color={theme.colors.textTertiary} />
          </AnimatedButton>
          <View style={styles.divider} />
          <AnimatedButton style={styles.linkItem} onPress={() => {}}>
            <View style={styles.linkLeft}>
              <LifeBuoy size={20} color={theme.colors.textSecondary} />
              <Text style={styles.linkText}>Hỗ trợ / Báo lỗi</Text>
            </View>
            <ChevronRight size={20} color={theme.colors.textTertiary} />
          </AnimatedButton>
          <View style={styles.divider} />
          <View style={styles.divider} />
          <View style={styles.versionInfoContainer}>
            <Text style={styles.versionInfoText}>
              Kênh: {Updates.channel || 'N/A'} - Runtime: {Updates.runtimeVersion || 'N/A'}
            </Text>
            <Text style={styles.versionInfoText}>
              Bản: {Updates.isEmbeddedLaunch ? 'bản gốc trong APK' : (Updates.updateId ? Updates.updateId.substring(0,8) : 'N/A')}
            </Text>
            <Text style={styles.versionInfoText}>
              Ngày: {Updates.createdAt ? new Date(Updates.createdAt).toLocaleString() : 'N/A'}
            </Text>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { paddingHorizontal: theme.spacing.xl, paddingBottom: 100 },

  headerSection: { alignItems: 'center', marginTop: theme.spacing.xl, marginBottom: theme.spacing.xxxl },
  avatarGiant: { 
    width: 96, height: 96, borderRadius: 48, 
    justifyContent: 'center', alignItems: 'center',
    marginBottom: theme.spacing.lg,
    ...theme.shadows.float
  },
  avatarTextGiant: { ...theme.typography.h1, color: theme.colors.textPrimary, fontSize: 40 },
  nameGiant: { ...theme.typography.h1, color: theme.colors.textPrimary, textAlign: 'center', marginBottom: 4 },
  usernameSub: { ...theme.typography.bodyLg, color: theme.colors.textSecondary, textAlign: 'center' },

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
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: theme.spacing.xs,
  },
  linkLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkText: { ...theme.typography.bodyLg, color: theme.colors.textPrimary },

  logoutBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingVertical: theme.spacing.lg,
    borderRadius: theme.radius.full,
    borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  logoutBtnText: { ...theme.typography.h3, color: theme.colors.danger },
  versionInfoContainer: { paddingVertical: theme.spacing.xs, alignItems: 'center' },
  versionInfoText: { ...theme.typography.caption, color: theme.colors.textTertiary, textAlign: 'center' },
});
