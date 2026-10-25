import DiagnosticModal from '../components/DiagnosticModal';
import AccountSessionsSheet from '../components/AccountSessionsSheet';
import { useDeveloperAccess } from '../hooks/useDeveloperAccess';
import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import { logout } from '../services/SyncService';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Animated, Easing, Modal, TextInput, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import { LogOut, User, MapPin, Calendar, Clock, ShieldCheck, ChevronRight, Bell, Settings, UserCog, Lock, X, Save, Mail, Phone, IdCard, Building2, Briefcase, Users, Banknote, FileSpreadsheet } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { getMyPayrollSlips, getMySalarySlips } from '../api/payroll';
import EditProfileModal from './EditProfileModal';
import ExemptDaysModal from './ExemptDaysModal';
import { theme } from '../theme';
import Sheet from '../components/ui/Sheet';
import Button from '../components/ui/Button';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { AppUpdateAction } from '../components/AppUpdateNotice';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';

export default function ProfileScreen({ navigation }: any) {
  const isDeveloper = useDeveloperAccess();
  const [developerToolsVisible, setDeveloperToolsVisible] = useState(false);
  const [accountSessionsVisible, setAccountSessionsVisible] = useState(false);
  useEffect(() => { if (!isDeveloper) setDeveloperToolsVisible(false); }, [isDeveloper]);
  const [profile, setProfile] = useState<any>(null);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState(false);
  const [isExemptDaysModalVisible, setIsExemptDaysModalVisible] = useState(false);
  
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [hasUnreadSlip, setHasUnreadSlip] = useState(false);
  const [hasUnreadSalarySlip, setHasUnreadSalarySlip] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  const checkPayrollUnread = async () => {
    try {
      const [slips, salarySlips, lastSeenId, lastSeenSalaryId] = await Promise.all([
        getMyPayrollSlips().catch(() => []),
        getMySalarySlips().catch(() => []),
        AsyncStorage.getItem('last_seen_payroll_slip_id').catch(() => null),
        AsyncStorage.getItem('last_seen_salary_slip_id').catch(() => null),
      ]);
      setHasUnreadSlip(Array.isArray(slips) && slips.length > 0 && slips[0].id !== lastSeenId);
      setHasUnreadSalarySlip(Array.isArray(salarySlips) && salarySlips.length > 0 && salarySlips[0].id !== lastSeenSalaryId);
    } catch (e) {}
  };

  const reloadProfile = async () => {
    const authGeneration = getDeveloperGeneration();
    try {
      const data = await AsyncStorage.getItem('user');
      if (data) setProfile(JSON.parse(data));
      const token = await getAuthToken();
      if (token) {
        const res = await axios.get(`${process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com'}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const serverUser = res.data?.user || res.data;
        if (authGeneration !== getDeveloperGeneration()) return;
        const newData = { ...(data ? JSON.parse(data) : {}), ...serverUser, isDeveloper: serverUser.isDeveloper === true };
        setProfile(newData);
        await AsyncStorage.setItem('user', JSON.stringify(newData));
      }
    } catch (e) {}
    checkPayrollUnread();
  };

  useFocusEffect(
    useCallback(() => {
      checkPayrollUnread();
    }, [])
  );

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.ease) }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true, easing: Easing.out(Easing.ease) })
    ]).start();

    reloadProfile();
  }, [fadeAnim, slideAnim]);

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Vui lòng nhập đầy đủ thông tin');
      return;
    }
    if (newPassword !== confirmPassword) {
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Mật khẩu mới không khớp');
      return;
    }
    if (newPassword.length < 8) {
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Mật khẩu mới phải có ít nhất 8 ký tự');
      return;
    }
    try {
      hapticFeedback.action();
      setPasswordLoading(true);
      const token = await getAuthToken();
      await axios.post(`${process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com'}/api/v1/auth/password/change`, {
        currentPassword, newPassword
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000
      });
      hapticFeedback.success();
      Alert.alert('Thành công', 'Đổi mật khẩu thành công');
      setIsPasswordModalVisible(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      hapticFeedback.error();
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể đổi mật khẩu');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleLogout = async () => {
    hapticFeedback.warning();
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: async () => {
        hapticFeedback.action();
        await logout();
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
    bg: 'transparent',
    surface: '#1A2030',
    text: theme.colors.textPrimary,
    subText: theme.colors.textSecondary,
    border: 'rgba(255, 255, 255, 0.12)',
    borderStrong: 'rgba(255, 255, 255, 0.22)',
    accent: theme.colors.primary,
    accentLight: 'rgba(255, 130, 72, 0.18)',
    danger: theme.colors.danger,
    dangerLight: 'rgba(255, 69, 58, 0.18)',
    shadow: '#000000'
  };

  const renderSettingItem = (icon: any, title: string, subtitle?: string, value?: string, onPress?: () => void, isDestructive = false) => (
    <TouchableOpacity
      activeOpacity={onPress ? 0.7 : 1}
      onPress={() => {
        if (onPress) {
          hapticFeedback.touch();
          onPress();
        }
      }}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={title}
      style={[styles.settingItem, { borderBottomColor: C.border }]}
    >
      <View style={styles.settingItemLeft}>
        <View style={[styles.iconBox, { backgroundColor: isDestructive ? C.dangerLight : (onPress ? C.accentLight : 'rgba(255, 255, 255, 0.05)') }]}>
          {icon}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.settingTitle, { color: isDestructive ? C.danger : C.text }]}>{title}</Text>
          {subtitle && <Text style={[styles.settingSubtitle, { color: C.subText }]}>{subtitle}</Text>}
        </View>
      </View>
      <View style={styles.settingItemRight}>
        {value && <Text style={[styles.settingValue, { color: C.text }]}>{value}</Text>}
        {onPress && !isDestructive && <ChevronRight size={18} color={C.subText} />}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: C.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          
          <Text style={[styles.screenTitle, { color: C.text }]}>Hồ sơ cá nhân</Text>

          {/* Profile Header Card */}
          <View style={[styles.profileCard, { backgroundColor: C.surface, borderColor: C.border, shadowColor: C.shadow }]}>
            <View style={styles.profileHeader}>
              <View style={[styles.avatarBig, { backgroundColor: C.accentLight, borderColor: C.borderStrong, borderWidth: 1, overflow: "hidden" }]}>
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
                <Text style={[styles.profileRole, { color: C.accent }]}>{profile?.role === 'admin' ? 'Quản trị viên' : (profile?.role === 'manager' ? 'Quản lý' : 'Nhân viên')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  <View style={[styles.idBadge, { backgroundColor: C.bg, borderColor: C.border, borderWidth: 1 }]}>
                    <Text style={[styles.idBadgeText, { color: C.subText }]}>MÃ: {(profile?.employeeCode || profile?.id || 'N/A').toUpperCase()}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* Info Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>TÀI KHOẢN & BẢO MẬT</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
              {renderSettingItem(<UserCog size={20} color={C.text} />, 'Chỉnh sửa hồ sơ', 'Cập nhật thông tin cá nhân', undefined, () => setIsEditModalVisible(true))}
              {renderSettingItem(<Lock size={20} color={C.text} />, 'Đổi mật khẩu', 'Tăng cường bảo mật', undefined, () => setIsPasswordModalVisible(true))}
            </View>
          </View>

          {/* Contact Info Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>THÔNG TIN LIÊN HỆ</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
              {renderSettingItem(<Mail size={20} color={C.accent} />, 'Email', undefined, profile?.email || 'Chưa cập nhật')}
              {renderSettingItem(<Phone size={20} color={C.accent} />, 'Số điện thoại', undefined, profile?.phone || 'Chưa cập nhật')}
              {renderSettingItem(<IdCard size={20} color={C.accent} />, 'Mã nhân viên', undefined, profile?.employeeCode ? profile.employeeCode.toUpperCase() : 'Chưa cập nhật')}
            </View>
          </View>

          {/* Work Info Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>THÔNG TIN CÔNG VIỆC</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
              {renderSettingItem(
                <Banknote size={20} color="#52D6A0" />,
                'Phiếu lương của tôi',
                'Xem chi tiết phiếu lương hàng tháng từ kế toán',
                hasUnreadSalarySlip ? 'MỚI' : undefined,
                () => {
                  hapticFeedback.touch();
                  navigation.navigate('SalaryList');
                }
              )}
              {renderSettingItem(
                <FileSpreadsheet size={20} color="#FF986A" />,
                'Bảng công của tôi',
                'Xem chi tiết ngày công, nghỉ & tăng ca',
                hasUnreadSlip ? 'MỚI' : undefined,
                () => {
                  hapticFeedback.touch();
                  navigation.navigate('PayrollList');
                }
              )}
              {renderSettingItem(<Building2 size={20} color={C.accent} />, 'Phòng ban', undefined, profile?.department || profile?.departmentName || 'Chưa thiết lập')}
              {renderSettingItem(<Briefcase size={20} color={C.accent} />, 'Chức vụ', undefined, profile?.position || 'Chưa thiết lập')}
              {renderSettingItem(<Users size={20} color={C.accent} />, 'Đội nhóm', undefined, profile?.teamName || profile?.team?.name || 'Không có')}
              {profile?.hideAttendanceMode || !profile?.attendanceMode ? null : profile?.attendanceMode === 'EXEMPT' ? (
                <>
                  {renderSettingItem(<Clock size={20} color="#7C3AED" />, 'Giờ làm việc', 'Linh hoạt, không giới hạn khung giờ')}
                  {renderSettingItem(<Calendar size={20} color="#7C3AED" />, 'Ngày nghỉ linh hoạt', 'Tối đa 2 ngày/tháng (chạm để chọn)', undefined, () => setIsExemptDaysModalVisible(true))}
                </>
              ) : (
                <>
                  {renderSettingItem(<MapPin size={20} color={C.accent} />, 'Khu vực hoạt động', 'Rạch Giá - An Giang')}
                  {renderSettingItem(<Calendar size={20} color={C.accent} />, 'Lịch làm việc', 'Thứ 2 - Thứ 6')}
                  {renderSettingItem(<Clock size={20} color={C.accent} />, 'Giờ tiêu chuẩn', undefined, '08:00 - 17:30')}
                </>
              )}
            </View>
          </View>

          {/* Settings Section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: C.subText }]}>CÀI ĐẶT ỨNG DỤNG</Text>
            <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
              {renderSettingItem(<ShieldCheck size={20} color={C.text} />, 'Thiết bị & phiên đăng nhập', 'Xem và đăng xuất riêng từng phiên', undefined, () => setAccountSessionsVisible(true))}
              {renderSettingItem(<Bell size={20} color={C.text} />, 'Thông báo đẩy', undefined, 'Bật')}
              {renderSettingItem(<ShieldCheck size={20} color={C.text} />, 'Quyền riêng tư', 'Bảo vệ vị trí sau giờ làm')}
              {renderSettingItem(<Settings size={20} color={C.text} />, 'Phiên bản ứng dụng', undefined, Constants.expoConfig?.version || 'Không xác định')}
              <AppUpdateAction />
            </View>
          </View>

          {isDeveloper && <View style={styles.section}><Text style={[styles.sectionTitle, { color: C.subText }]}>DÀNH RIÊNG CHO IT</Text><View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>{renderSettingItem(<Settings size={20} color={C.accent} />, 'Phòng kỹ thuật', 'Thông số hệ thống · kiểm tra API, DB và JS', undefined, () => setDeveloperToolsVisible(true))}</View></View>}

          {/* Logout Section */}
          <View style={[styles.section, { marginTop: 12 }]}>
            <View style={[styles.sectionCard, { backgroundColor: C.surface, borderColor: C.border }]}>
              {renderSettingItem(<LogOut size={20} color={C.danger} />, 'Đăng xuất khỏi thiết bị', 'Dữ liệu chưa đồng bộ sẽ được giữ lại', undefined, handleLogout, true)}
            </View>
          </View>

          {/* Updates Debug Info */}
          {isDeveloper && <View style={{ alignItems: 'center', marginTop: 14, marginBottom: 20 }}>
            <Text style={{ fontSize: 11, color: C.subText, letterSpacing: 0.3 }}>
              OTA: {Updates.updateId ? Updates.updateId.substring(0, 8) : 'embedded'} | Runtime: {Updates.runtimeVersion || 'N/A'}
            </Text>
          </View>}
          
        </Animated.View>
      </ScrollView>

      {isDeveloper && developerToolsVisible && <DiagnosticModal visible={developerToolsVisible} onClose={() => setDeveloperToolsVisible(false)} />}
      <AccountSessionsSheet visible={accountSessionsVisible} onClose={() => setAccountSessionsVisible(false)} />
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

      {/* Password Change Bottom Sheet */}
      <Sheet
        visible={isPasswordModalVisible}
        onClose={() => setIsPasswordModalVisible(false)}
        title="Đổi mật khẩu"
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 12 }}>
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: C.text }]}>Mật khẩu hiện tại</Text>
            <TextInput
              style={[styles.input, { borderColor: C.borderStrong, backgroundColor: C.bg, color: C.text }]}
              placeholder="Nhập mật khẩu hiện tại"
              placeholderTextColor={C.subText}
              secureTextEntry
              value={currentPassword}
              onChangeText={setCurrentPassword}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: C.text }]}>Mật khẩu mới</Text>
            <TextInput
              style={[styles.input, { borderColor: C.borderStrong, backgroundColor: C.bg, color: C.text }]}
              placeholder="Nhập mật khẩu mới (tối thiểu 8 ký tự)"
              placeholderTextColor={C.subText}
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: C.text }]}>Nhập lại mật khẩu mới</Text>
            <TextInput
              style={[styles.input, { borderColor: C.borderStrong, backgroundColor: C.bg, color: C.text }]}
              placeholder="Nhập lại mật khẩu mới"
              placeholderTextColor={C.subText}
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
            />
          </View>
          <Button
            title="CẬP NHẬT MẬT KHẨU"
            onPress={handleChangePassword}
            loading={passwordLoading}
            variant="accent"
            style={{ marginTop: 12, marginBottom: 16 }}
          />
        </ScrollView>
      </Sheet>

      {/* Exempt Days Off Modal */}
      <ExemptDaysModal
        visible={isExemptDaysModalVisible}
        onClose={() => setIsExemptDaysModalVisible(false)}
        onSuccess={() => reloadProfile()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 30 },
  screenTitle: { fontSize: 28, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5, marginBottom: 20 },
  
  profileCard: { borderRadius: 26, padding: 20, marginBottom: 24, borderWidth: 1, elevation: 2, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  avatarBig: { width: 72, height: 72, borderRadius: 36, justifyContent: 'center', alignItems: 'center' },
  avatarTextBig: { fontSize: 28, fontWeight: '800' },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 23, lineHeight: 29, fontWeight: '700', marginBottom: 4 },
  profileRole: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  idBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  idBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, marginBottom: 10, marginLeft: 4 },
  sectionCard: { borderRadius: 26, overflow: 'hidden', borderWidth: 1 },
  
  settingItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, minHeight: 56, borderBottomWidth: 1 },
  settingItemLeft: { flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1 },
  iconBox: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  settingTitle: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  settingSubtitle: { fontSize: 12, fontWeight: '400' },
  settingItemRight: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8 },
  settingValue: { fontSize: 13, fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', paddingBottom: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  closeBtn: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, minHeight: 50 },
  saveBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 15, borderRadius: 14, marginTop: 12, minHeight: 52, gap: 8 },
  saveBtnText: { color: '#0E1119', fontSize: 15, fontWeight: '700', letterSpacing: 0.3 }
});






