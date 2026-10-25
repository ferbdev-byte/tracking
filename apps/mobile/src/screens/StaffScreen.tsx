import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl, Image, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, Phone, User, Building2 } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import FieldHeader from '../components/FieldHeader';
import FieldEmptyState from '../components/FieldEmptyState';
import Skeleton from '../components/ui/Skeleton';
import AnimatedButton from '../components/AnimatedButton';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';

const getErrorMsg = (e: any, url: string) => {
  if (__DEV__) {
    console.warn(`API Error [${url}]:`, e.response?.data || e.message);
  }
  if (e.message === 'Network Error' || e.code === 'ECONNABORTED') {
    return 'Server đang khởi động, vui lòng đợi và thử lại sau ít phút.';
  }
  return 'Không thể tải dữ liệu, vui lòng thử lại sau.';
};

export default function StaffScreen({ navigation }: any) {
  const [users, setUsers] = useState<any[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async (isRetry = false) => {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/admin/employees`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      const data = response.data.data || [];
      setUsers(data);
      setFilteredUsers(data);
      setLoading(false);
      setRefreshing(false);
    } catch (e: any) {
      if (e.response?.status === 403) {
        Alert.alert('Không có quyền', 'Bạn không có quyền xem mục này');
        navigation.goBack();
        return;
      }
      if (!isRetry && (e.message === 'Network Error' || e.code === 'ECONNABORTED')) {
        setTimeout(() => fetchUsers(true), 2000);
        return;
      }
      setLoading(false);
      setRefreshing(false);
      Alert.alert('Lỗi', getErrorMsg(e, `${API_URL}/api/v1/admin/employees`));
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchUsers();
  };

  const handleSearch = (text: string) => {
    setSearch(text);
    if (!text.trim()) {
      setFilteredUsers(users);
      return;
    }
    const lowerText = text.toLowerCase();
    setFilteredUsers(users.filter(u => 
      (u.fullName && u.fullName.toLowerCase().includes(lowerText)) ||
      (u.employeeCode && u.employeeCode.toLowerCase().includes(lowerText)) ||
      (u.phone && u.phone.includes(lowerText))
    ));
  };

  const callPhone = (phone: string) => {
    if (!phone) return;
    hapticFeedback.action();
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Lỗi', 'Không thể thực hiện cuộc gọi');
    });
  };

  const getAvatarUrl = (url?: string) => {
    if (!url) return undefined;
    if (url.startsWith('http')) return url;
    return `${API_URL}${url.startsWith('/') ? url : '/' + url}`;
  };

  const renderItem = ({ item, index }: { item: any; index: number }) => (
    <Animated.View entering={FadeInDown.duration(250).delay(Math.min(index * 45, 300))}>
      <View style={styles.card}>
        <View style={styles.avatarContainer}>
          {item.avatarUrl ? (
            <Image source={{ uri: getAvatarUrl(item.avatarUrl) }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <User size={24} color={theme.colors.primary} />
            </View>
          )}
        </View>
        
        <View style={styles.infoContainer}>
          <Text style={styles.name}>{item.fullName || 'Chưa cập nhật'}</Text>
          <Text style={styles.code}>{item.employeeCode ? `Mã NV: ${item.employeeCode.toUpperCase()}` : 'Chưa có mã'}</Text>
          
          {item.role && (
            <View style={styles.roleContainer}>
              <Building2 size={12} color={theme.colors.textSecondary} />
              <Text style={styles.roleText}>{item.role === 'admin' ? 'Quản trị viên' : (item.role === 'manager' ? 'Quản lý' : 'Nhân viên')}</Text>
            </View>
          )}
        </View>

        {item.phone && (
          <TouchableOpacity
            style={styles.phoneButton}
            onPress={() => callPhone(item.phone)}
            accessibilityRole="button"
            accessibilityLabel={`Gọi điện thoại cho ${item.fullName || 'nhân viên'}`}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Phone size={20} color={theme.colors.primary} />
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FieldHeader
        title="Danh bạ nhân sự"
        onBack={() => {
          hapticFeedback.touch();
          navigation.goBack();
        }}
      />

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Search size={18} color={theme.colors.textSecondary} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={handleSearch}
            placeholder="Tìm theo tên, mã NV, SĐT..."
            placeholderTextColor={theme.colors.textSecondary}
          />
        </View>
      </View>

      {loading ? (
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          {[1, 2, 3, 4].map((key) => (
            <View key={key} style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
              <Skeleton width={44} height={44} variant="circle" />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width={140} height={16} />
                <Skeleton width={90} height={12} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <FieldEmptyState
              title="Không tìm thấy nhân viên"
              description="Hãy kiểm tra lại từ khóa tìm kiếm theo tên, mã nhân viên hoặc số điện thoại."
            />
          }
        />
      )}
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1A2030',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  searchIcon: { marginRight: 10 },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: theme.colors.textPrimary,
    paddingVertical: 10,
  },
  
  list: { padding: 16, paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 30 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A2030',
    padding: 16,
    borderRadius: 26,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    elevation: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  
  avatarContainer: { marginRight: 14 },
  avatar: { width: 50, height: 50, borderRadius: 25, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.2)' },
  avatarPlaceholder: {
    width: 50, height: 50, borderRadius: 25,
    backgroundColor: 'rgba(255, 130, 72, 0.18)',
    borderWidth: 1, borderColor: 'rgba(255, 130, 72, 0.3)',
    alignItems: 'center', justifyContent: 'center'
  },
  
  infoContainer: { flex: 1 },
  name: { fontSize: 16, fontWeight: '700', color: theme.colors.textPrimary, marginBottom: 3 },
  code: { fontSize: 13, color: theme.colors.textSecondary, marginBottom: 4, fontWeight: '500' },
  roleContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  roleText: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '600' },
  
  phoneButton: {
    width: 48, height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 130, 72, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.35)',
    alignItems: 'center', justifyContent: 'center',
    marginLeft: 8
  },
  
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
