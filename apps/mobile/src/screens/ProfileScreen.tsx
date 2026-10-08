import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Animated, Easing, Modal, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions } from '@react-navigation/native';
import { LogOut, User, MapPin, Calendar, Clock, ShieldCheck, ChevronRight, Bell, Settings, Lock } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { LinearGradient } from 'expo-linear-gradient';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

export default function ProfileScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);

  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetStep, setResetStep] = useState(1);
  const [resetEmailMasked, setResetEmailMasked] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [cooldownTimer, setCooldownTimer] = useState(0);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (cooldownTimer > 0) {
      timer = setTimeout(() => setCooldownTimer(c => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [cooldownTimer]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.ease) }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.ease) })
    ]).start();

    AsyncStorage.getItem('user').then(data => {
      if (data) {
        try { setProfile(JSON.parse(data)); } catch (e) {}
      }
    });
  }, [fadeAnim, slideAnim]);

  const handleLogout = async () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: async () => {
        await AsyncStorage.removeItem('user');
        await AsyncStorage.removeItem('auth_token');
        await AsyncStorage.removeItem('remember_me');
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          })
        );
      }}
    ]);
  };

  const handleRequestCode = async () => {
    try {
      setResetLoading(true);
      const token = await AsyncStorage.getItem('auth_token');
      const res = await axios.post(`${API_URL}/api/v1/auth/password/request-code`, {}, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });
      setResetToken(res.data.resetToken);
      setResetEmailMasked(res.data.maskedEmail);
      setResetStep(2);
      setCooldownTimer(60);
    } catch (err: any) {
      let msg = 'Lỗi kết nối';
      if (err.response?.status === 429) msg = err.response.data?.error || 'Thử lại sau 60 giây';
      else if (err.response?.status === 503 || err.response?.status === 400) msg = err.response.data?.error || msg;
      Alert.alert('Lỗi', msg);
    } finally {
      setResetLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!resetCode || !newPassword || !confirmPassword) {
      return Alert.alert('Lỗi', 'Vui lòng điền đầy đủ thông tin');
    }
    if (newPassword.length < 8) {
      return Alert.alert('Lỗi', 'Mật khẩu mới phải có ít nhất 8 ký tự');
    }
    if (newPassword !== confirmPassword) {
      return Alert.alert('Lỗi', 'Mật khẩu xác nhận không khớp');
    }
    try {
      setResetLoading(true);
      const token = await AsyncStorage.getItem('auth_token');
      await axios.post(`${API_URL}/api/v1/auth/password/confirm`, {
        code: resetCode,
        newPassword,
        resetToken
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });
      Alert.alert('Thành công', 'Đã đổi mật khẩu');
      setResetModalVisible(false);
      setResetStep(1);
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setResetToken('');
    } catch (err: any) {
      let msg = 'Lỗi kết nối';
      if (err.response?.status === 429 || err.response?.status === 400) {
        msg = err.response.data?.error || msg;
      }
      Alert.alert('Lỗi', msg);
    } finally {
      setResetLoading(false);
    }
  };

  const C = {
    bg: '#FBFBFC',
    surface: '#FFFFFF',
    text: '#1C1C1E',
    subText: '#8E8E93',
    border: 'rgba(0,0,0,0.05)',
    accent: '#0A7EA4',
    accentLight: 'rgba(10, 126, 164, 0.08)',
    danger: '#FF3B30',
    dangerLight: 'rgba(255, 59, 48, 0.1)',
    shadow: 'rgba(0, 0, 0, 0.04)'
  };

  const renderSettingItem = (icon: any, title: string, subtitle?: string, value?: string, onPress?: () => void, isDestructive = false) => (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[styles.settingItem, { borderBottomColor: C.border }]}>
      <View style={styles.settingItemLeft}>
        <View style={[styles.iconBox, { backgroundColor: isDestructive ? C.dangerLight : C.bg }]}>
          {icon}
        </View>
        <View>
          <Text style={[styles.settingTitle, { color: isDestructive ? C.danger : C.text }]}>{title}</Text>
          {subtitle && <Text style={[styles.settingSubtitle, { color: C.subText }]}>{subtitle}</Text>}
        </View>
      </View>
      <View style={styles.settingItemRight}>
        {value && <Text style={[styles.settingValue, { color: C.subText }]}>{value}</Text>}
        {!isDestructive && <ChevronRight size={18} color={C.border} />}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: C.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          
          <Text style={[styles.screenTitle, { color: C.text }]}>Hồ sơ của tôi</Text>

          {/* Profile Header Card */}
          <View style={[styles.profileCard, { backgroundColor: C.surface, shadowColor: C.shadow }]}>
            <View style={styles.profileHeader}>
              <View style={[styles.avatarBig, { backgroundColor: C.accentLight }]}>
                <Text style={[styles.avatarTextBig, { color: C.accent }]}>
                  {profile?.fullName?.charAt(0) || profile?.username?.charAt(0) || 'U'}
                </Text>
              </View>
              <View style={styles.profileInfo}>
                <Text style={[styles.profileName, { color: C.text }]}>{profile?.fullName || profile?.username || 'Chưa cập nhật'}</Text>
                <Text style={[styles.profileRole, { color: C.accent }]}>{profile?.role === 'admin' ? 'Quản trị viên' : 'Nhân viên'}</Text>
                <View style={[styles.idBadge, { backgroundColor: C.bg }]}>
                  <Text style={[styles.idBadgeText, { color: C.subText }]}>ID: {profile?.id || 'N/A'}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Info Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>THÔNG TIN CÔNG VIỆC</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface }]}>
              {renderSettingItem(<MapPin size={20} color={C.accent} />, 'Khu vực hoạt động', 'Rạch Giá - An Giang')}
              {renderSettingItem(<Calendar size={20} color={C.accent} />, 'Lịch làm việc', 'Thứ 2 - Thứ 6')}
              {renderSettingItem(<Clock size={20} color={C.accent} />, 'Giờ tiêu chuẩn', undefined, '08:00 - 17:30')}
            </View>
          </View>

          {/* Settings Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>CÀI ĐẶT ỨNG DỤNG</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface }]}>
              {renderSettingItem(<Bell size={20} color={C.text} />, 'Thông báo đẩy', undefined, 'Bật')}
              {renderSettingItem(<ShieldCheck size={20} color={C.text} />, 'Quyền riêng tư', 'Bảo vệ vị trí sau giờ làm')}
              {renderSettingItem(<Settings size={20} color={C.text} />, 'Phiên bản ứng dụng', undefined, 'v2.0.1')}
            </View>
          </View>

          {/* Security Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>BẢO MẬT</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface }]}>
              {renderSettingItem(<Lock size={20} color={C.text} />, 'Đổi mật khẩu', 'Xác nhận qua email', undefined, () => {
                setResetStep(1);
                setResetModalVisible(true);
              })}
            </View>
          </View>

          {/* Logout Section */}
          <View style={[styles.section, { marginTop: 12 }]}>
            <View style={[styles.sectionCard, { backgroundColor: C.surface }]}>
              {renderSettingItem(<LogOut size={20} color={C.danger} />, 'Đăng xuất khỏi thiết bị', 'Dữ liệu chưa đồng bộ sẽ được giữ lại', undefined, handleLogout, true)}
            </View>
          </View>
          
        </Animated.View>
      </ScrollView>

      {/* Password Reset Modal */}
      <Modal visible={resetModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: C.surface }]}>
            <Text style={[styles.modalTitle, { color: C.text }]}>Đổi mật khẩu</Text>
            {resetStep === 1 ? (
              <View>
                <Text style={{ marginBottom: 16, color: C.text }}>Mã xác nhận sẽ được gửi về email của bạn.</Text>
                <TouchableOpacity 
                  style={[styles.modalButton, (resetLoading || cooldownTimer > 0) && { opacity: 0.5 }]} 
                  onPress={handleRequestCode}
                  disabled={resetLoading || cooldownTimer > 0}
                >
                  {resetLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalButtonText}>{cooldownTimer > 0 ? `Thử lại sau ${cooldownTimer}s` : 'Gửi mã về email'}</Text>}
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <Text style={{ marginBottom: 16, color: C.text }}>Đã gửi mã đến: {resetEmailMasked}</Text>
                <TextInput style={[styles.input, { color: C.text }]} placeholder="Mã 6 số" placeholderTextColor={C.subText} value={resetCode} onChangeText={setResetCode} keyboardType="number-pad" />
                <TextInput style={[styles.input, { color: C.text }]} placeholder="Mật khẩu mới" placeholderTextColor={C.subText} value={newPassword} onChangeText={setNewPassword} secureTextEntry />
                <TextInput style={[styles.input, { color: C.text }]} placeholder="Nhập lại mật khẩu" placeholderTextColor={C.subText} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
                <TouchableOpacity style={[styles.modalButton, resetLoading && { opacity: 0.5 }]} onPress={handleConfirmReset} disabled={resetLoading}>
                  {resetLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalButtonText}>Xác nhận</Text>}
                </TouchableOpacity>
              </View>
            )}
            <TouchableOpacity style={styles.modalCloseButton} onPress={() => setResetModalVisible(false)} disabled={resetLoading}>
              <Text style={{ color: C.subText }}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 100 },
  screenTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -1, marginBottom: 24 },
  
  profileCard: { borderRadius: 24, padding: 24, marginBottom: 32, elevation: 4, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 1, shadowRadius: 20 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  avatarBig: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center' },
  avatarTextBig: { fontSize: 32, fontWeight: '800' },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 20, fontWeight: '700', marginBottom: 4 },
  profileRole: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  idBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  idBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginBottom: 12, marginLeft: 16 },
  sectionCard: { borderRadius: 20, overflow: 'hidden' },
  
  settingItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1 },
  settingItemLeft: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconBox: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  settingTitle: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
  settingSubtitle: { fontSize: 12, fontWeight: '400' },
  settingItemRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  settingValue: { fontSize: 14, fontWeight: '500' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '85%', borderRadius: 20, padding: 24, elevation: 5 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 16 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 16 },
  modalButton: { backgroundColor: '#0A7EA4', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 8 },
  modalButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  modalCloseButton: { alignItems: 'center', marginTop: 16, padding: 8 }
});
