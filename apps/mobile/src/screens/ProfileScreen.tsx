import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions } from '@react-navigation/native';
import { LogOut, User, MapPin, Calendar, Clock, ShieldCheck, ChevronRight, Bell, Settings } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';

export default function ProfileScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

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

          {/* Logout Section */}
          <View style={[styles.section, { marginTop: 12 }]}>
            <View style={[styles.sectionCard, { backgroundColor: C.surface }]}>
              {renderSettingItem(<LogOut size={20} color={C.danger} />, 'Đăng xuất khỏi thiết bị', 'Dữ liệu chưa đồng bộ sẽ được giữ lại', undefined, handleLogout, true)}
            </View>
          </View>
          
        </Animated.View>
      </ScrollView>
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
  settingValue: { fontSize: 14, fontWeight: '500' }
});
