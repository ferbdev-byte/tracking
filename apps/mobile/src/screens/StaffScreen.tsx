import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl, Image, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Search, Phone, User, Building2 } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { theme } from '../theme';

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
      const token = await AsyncStorage.getItem('auth_token');
      // Admin route usually requires specific permissions, but 'users.view' is the common one for employees list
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
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Lỗi', 'Không thể thực hiện cuộc gọi');
    });
  };

  const getAvatarUrl = (url?: string) => {
    if (!url) return undefined;
    if (url.startsWith('http')) return url;
    return `${API_URL}${url.startsWith('/') ? url : '/' + url}`;
  };

  const renderItem = ({ item }: { item: any }) => (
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
        <Text style={styles.code}>{item.employeeCode ? `Mã NV: ${item.employeeCode}` : 'Chưa có mã'}</Text>
        
        {item.role && (
          <View style={styles.roleContainer}>
            <Building2 size={12} color={theme.colors.textSecondary} />
            <Text style={styles.roleText}>{item.role}</Text>
          </View>
        )}
      </View>

      {item.phone && (
        <TouchableOpacity style={styles.phoneButton} onPress={() => callPhone(item.phone)}>
          <Phone size={20} color={theme.colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Danh bạ nhân sự</Text>
        <View style={{ width: 34 }} />
      </View>

      <View style={styles.searchContainer}>
        <Search size={20} color={theme.colors.textSecondary} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={handleSearch}
          placeholder="Tìm theo tên, mã NV, SĐT..."
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={{ marginTop: 10, color: theme.colors.textSecondary }}>Đang kết nối server...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <User size={48} color={theme.colors.textTertiary} />
              <Text style={styles.emptyText}>Không tìm thấy nhân viên nào</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#fff',
  },
  backButton: { padding: 5 },
  title: { fontSize: 18, fontWeight: 'bold', color: theme.colors.textPrimary },
  
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  searchIcon: { marginRight: 10 },
  searchInput: {
    flex: 1,
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  
  list: { padding: 20 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  
  avatarContainer: { marginRight: 15 },
  avatar: { width: 50, height: 50, borderRadius: 25 },
  avatarPlaceholder: {
    width: 50, height: 50, borderRadius: 25,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center', justifyContent: 'center'
  },
  
  infoContainer: { flex: 1 },
  name: { fontSize: 16, fontWeight: 'bold', color: theme.colors.textPrimary, marginBottom: 2 },
  code: { fontSize: 14, color: theme.colors.textSecondary, marginBottom: 4 },
  roleContainer: { flexDirection: 'row', alignItems: 'center' },
  roleText: { fontSize: 12, color: theme.colors.textSecondary, marginLeft: 4, fontWeight: '500' },
  
  phoneButton: {
    width: 40, height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
    marginLeft: 10
  },
  
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 50 },
  emptyText: { marginTop: 10, color: theme.colors.textTertiary, fontSize: 16 }
});
