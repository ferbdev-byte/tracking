import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Animated, Easing, Modal, TextInput, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { LogOut, User, MapPin, Calendar, Clock, ShieldCheck, ChevronRight, Bell, Settings, UserCog, Lock, X, Save, Mail, Phone, IdCard } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import axios from 'axios';
import EditProfileModal from './EditProfileModal';

export default function ProfileScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState(false);
  
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  const reloadProfile = async () => {
    try {
      const data = await AsyncStorage.getItem('user');
      if (data) setProfile(JSON.parse(data));
      const token = await AsyncStorage.getItem('auth_token');
      if (token) {
        const res = await axios.get(`${process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com'}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const serverUser = res.data?.user || res.data;
        const newData = { ...(data ? JSON.parse(data) : {}), ...serverUser };
        setProfile(newData);
          await AsyncStorage.setItem('user', JSON.stringify(newData));
      }
    } catch (e) {}
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.ease) }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.ease) })
    ]).start();

    reloadProfile();
  }, [fadeAnim, slideAnim]);

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Lỗi', 'Vui lòng nhập đầy đủ thông tin');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Lỗi', 'Mật khẩu mới không khớp');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Lỗi', 'Mật khẩu mới phải có ít nhất 8 ký tự');
      return;
    }
    try {
      setPasswordLoading(true);
      const token = await AsyncStorage.getItem('auth_token');
      await axios.post(`${process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com'}/api/v1/auth/password/change`, {
        currentPassword, newPassword
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });
      Alert.alert('Thành công', 'Đổi mật khẩu thành công');
      setIsPasswordModalVisible(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể đổi mật khẩu');
    } finally {
      setPasswordLoading(false);
    }
  };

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
          <View style={[styles.profileCard, { backgroundColor: '#FFFFFF', shadowColor: C.shadow }]}>
            <View style={styles.profileHeader}>
              <View style={[styles.avatarBig, { backgroundColor: C.accentLight, overflow: "hidden" }]}>
                {profile?.avatarUrl ? (
                  <Image 
                    source={{ uri: profile.avatarUrl + (profile.avatarUrl.includes("token=") ? "" : (profile.avatarUrl.includes("?") ? "&" : "?") + "v=" + (profile.avatarVersion || "1")) }} 
                    style={{ width: "100%", height: "100%" }} 
                  />
                ) : (
                  <Text style={[styles.avatarTextBig, { color: C.accent }]}>
                    {profile?.fullName?.charAt(0) || profile?.username?.charAt(0) || "U"}
                  </Text>
                )}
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
            <Text style={[styles.sectionTitle, { color: C.subText }]}>TÀI KHOẢN & BẢO MẬT</Text>
            <View style={[styles.sectionCard, { backgroundColor: '#FFFFFF' }]}>
              {renderSettingItem(<UserCog size={20} color='#000000' />, 'Chỉnh sửa hồ sơ', 'Cập nhật thông tin cá nhân', undefined, () => setIsEditModalVisible(true))}
              {renderSettingItem(<Lock size={20} color='#000000' />, 'Đổi mật khẩu', 'Tăng cường bảo mật', undefined, () => setIsPasswordModalVisible(true))}
            </View>
          </View>


          {/* Contact Info Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>THÔNG TIN LIÊN HỆ</Text>
            <View style={[styles.sectionCard, { backgroundColor: '#FFFFFF' }]}>
              {renderSettingItem(<Mail size={20} color={C.accent} />, 'Email', undefined, profile?.email || 'Chưa cập nhật')}
              {renderSettingItem(<Phone size={20} color={C.accent} />, 'Số điện thoại', undefined, profile?.phone || 'Chưa cập nhật')}
              {renderSettingItem(<IdCard size={20} color={C.accent} />, 'Mã nhân viên', undefined, profile?.employeeCode || 'Chưa cập nhật')}
            </View>
          </View>
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>THÔNG TIN CÔNG VIỆC</Text>
            <View style={[styles.sectionCard, { backgroundColor: '#FFFFFF' }]}>
              {renderSettingItem(<MapPin size={20} color={C.accent} />, 'Khu vực hoạt động', 'Rạch Giá - An Giang')}
              {renderSettingItem(<Calendar size={20} color={C.accent} />, 'Lịch làm việc', 'Thứ 2 - Thứ 6')}
              {renderSettingItem(<Clock size={20} color={C.accent} />, 'Giờ tiêu chuẩn', undefined, '08:00 - 17:30')}
            </View>
          </View>

          {/* Settings Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>CÀI ĐẶT ỨNG DỤNG</Text>
            <View style={[styles.sectionCard, { backgroundColor: '#FFFFFF' }]}>
              {renderSettingItem(<Bell size={20} color='#000000' />, 'Thông báo đẩy', undefined, 'Bật')}
              {renderSettingItem(<ShieldCheck size={20} color='#000000' />, 'Quyền riêng tư', 'Bảo vệ vị trí sau giờ làm')}
              {renderSettingItem(<Settings size={20} color='#000000' />, 'Phiên bản ứng dụng', undefined, 'v2.0.1')}
            </View>
          </View>

          {/* Logout Section */}
          <View style={[styles.section, { marginTop: 12 }]}>
            <View style={[styles.sectionCard, { backgroundColor: '#FFFFFF' }]}>
              {renderSettingItem(<LogOut size={20} color={C.danger} />, 'Đăng xuất khỏi thiết bị', 'Dữ liệu chưa đồng bộ sẽ được giữ lại', undefined, handleLogout, true)}
            </View>
          </View>
          
        </Animated.View>
      </ScrollView>

      {/* Edit Profile Modal */}
      {isEditModalVisible && (
        <EditProfileModal
          visible={isEditModalVisible}
          onClose={() => setIsEditModalVisible(false)}
          profile={profile}
          onSuccess={() => {
            reloadProfile();
            setIsEditModalVisible(false);
          }}
        />
      )}

      {/* Password Change Modal */}
      <Modal visible={isPasswordModalVisible} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: '#FFFFFF' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Đổi mật khẩu</Text>
              <TouchableOpacity onPress={() => setIsPasswordModalVisible(false)} style={styles.closeBtn}>
                <X size={24} color='#000000' />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20 }}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Mật khẩu hiện tại</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Nhập mật khẩu hiện tại"
                  secureTextEntry
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Mật khẩu mới</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Nhập mật khẩu mới (tối thiểu 8 ký tự)"
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Nhập lại mật khẩu mới</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Nhập lại mật khẩu mới"
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
              </View>
              <TouchableOpacity 
                style={[styles.saveBtn, { backgroundColor: C.accent, opacity: passwordLoading ? 0.7 : 1 }]}
                onPress={handleChangePassword}
                disabled={passwordLoading}
              >
                {passwordLoading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <Save size={20} color="#FFF" />
                    <Text style={styles.saveBtnText}>CẬP NHẬT MẬT KHẨU</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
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

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.05)' },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#000000' },
  closeBtn: { padding: 4 },
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 14, fontWeight: '600', marginBottom: 8, color: '#333333' },
  input: { borderWidth: 1, borderColor: '#DDD', borderRadius: 12, padding: 16, fontSize: 16, backgroundColor: '#F9F9F9', color: '#000000' },
  saveBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', padding: 16, borderRadius: 12, marginTop: 12, gap: 8 },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' }
});






