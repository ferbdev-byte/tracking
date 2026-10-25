import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Users, UserCheck, AlertTriangle, Clock, RefreshCw } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthToken } from '../services/TokenStorage';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';
import FieldEmptyState from '../components/FieldEmptyState';
import FieldStatusBadge from '../components/FieldStatusBadge';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

interface EmployeeItem {
  id: string;
  name: string;
  username: string;
  fullName?: string;
  avatarUrl?: string;
  department?: string;
  team?: string;
  status: string;
  trackingStatus: string;
  trackingStatusLabel: string;
  isLocationStale: boolean;
  secondsSinceLastGps: number | null;
  lastSeen?: string;
  checkinCountToday?: number;
  lastCheckinTime?: string;
}

export default function ManagerDashboardScreen({ navigation }: any) {
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const token = await getAuthToken();
      if (!token) return;

      const [empRes, dashRes] = await Promise.all([
        axios.get(`${API_URL}/api/v1/admin/employees`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API_URL}/api/v1/admin/dashboard`, { headers: { Authorization: `Bearer ${token}` } })
      ]);

      setEmployees(empRes.data || []);
      setStats(dashRes.data || {});
    } catch (err: any) {
      if (err.response?.status === 403) setErrorMessage('Không có quyền truy cập dữ liệu quản lý.');
      else if (!err.response) setErrorMessage('Không thể kết nối đến máy chủ.');
      else setErrorMessage('Đã xảy ra sự cố khi tải dữ liệu đội ngũ.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const getStatusBadge = (trackingStatus: string, isStale: boolean): { label: string; status: 'success' | 'warning' | 'danger' | 'info' | 'neutral' } => {
    if (trackingStatus === 'LIVE') return { label: 'LIVE', status: 'success' };
    if (trackingStatus === 'RECENT') return { label: 'GẦN ĐÂY', status: 'info' };
    if (trackingStatus === 'STALE' || isStale) return { label: 'TÍN HIỆU CŨ', status: 'warning' };
    if (trackingStatus === 'OFFLINE') return { label: 'OFFLINE', status: 'danger' };
    return { label: 'CHƯA CA', status: 'neutral' };
  };

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Giám sát đội ngũ</Text>
        <AnimatedButton
          onPress={onRefresh}
          style={styles.refreshButton}
          accessibilityRole="button"
          accessibilityLabel="Làm mới dữ liệu giám sát"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <RefreshCw size={18} color={theme.colors.textPrimary} />
        </AnimatedButton>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
      >
        {errorMessage && (
          <View style={styles.errorBox}>
            <AlertTriangle size={18} color={theme.colors.danger} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        <View style={styles.metricGrid}>
          <View style={styles.metricCard}>
            <Users size={20} color={theme.colors.primary} style={{marginBottom: 6}} />
            <Text style={styles.metricValue}>{stats?.totalEmployees || employees.length}</Text>
            <Text style={styles.metricLabel}>Tổng nhân sự</Text>
          </View>

          <View style={styles.metricCard}>
            <UserCheck size={20} color={theme.colors.success} style={{marginBottom: 6}} />
            <Text style={styles.metricValue}>{stats?.checkedIn || stats?.working || 0}</Text>
            <Text style={styles.metricLabel}>Đã vào ca</Text>
          </View>

          <View style={styles.metricCard}>
            <Clock size={20} color={theme.colors.warning} style={{marginBottom: 6}} />
            <Text style={styles.metricValue}>{stats?.staleCount || stats?.idle || 0}</Text>
            <Text style={styles.metricLabel}>Tín hiệu cũ</Text>
          </View>

          <View style={styles.metricCard}>
            <Users size={20} color={theme.colors.textSecondary} style={{marginBottom: 6}} />
            <Text style={styles.metricValue}>{stats?.notCheckedIn || stats?.offline || 0}</Text>
            <Text style={styles.metricLabel}>Chưa vào ca</Text>
          </View>
        </View>

        <View style={styles.sectionHeaderWrap}>
          <Text style={styles.sectionHeader}>Danh sách nhân viên ({employees.length})</Text>
          {loading && <ActivityIndicator size="small" color={theme.colors.primary} />}
        </View>

        {employees.length === 0 && !loading && (
          <FieldEmptyState
            title="Chưa có nhân viên"
            description="Dữ liệu danh sách nhân sự hiện chưa có hoặc chưa được gán vào chi nhánh của bạn."
          />
        )}

        <View style={styles.employeeList}>
          {employees.map((emp) => {
            const badge = getStatusBadge(emp.trackingStatus, emp.isLocationStale);
            return (
              <View key={emp.id} style={styles.empCard}>
                <View style={styles.empHeader}>
                  <View style={[styles.avatar, { overflow: "hidden" }]}>
                    {emp.avatarUrl ? (
                      <Image 
                        key={emp.avatarUrl}
                        source={{ uri: emp.avatarUrl }} 
                        style={{ width: "100%", height: "100%" }} 
                      />
                    ) : (
                      <LinearGradient 
                        colors={[theme.colors.primary, '#C94F1C']}
                        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                        style={styles.avatar}
                      >
                        <Text style={styles.avatarText}>
                          {emp.fullName ? emp.fullName.charAt(0).toUpperCase() : emp.username.charAt(0).toUpperCase()}
                        </Text>
                      </LinearGradient>
                    )}
                  </View>
                  <View style={styles.empMeta}>
                    <Text style={styles.empName}>{emp.fullName || emp.name || emp.username}</Text>
                    <Text style={styles.empDept}>{emp.department || 'Chưa phân ban'} {emp.team ? `• ${emp.team}` : ''}</Text>
                  </View>
                  <FieldStatusBadge
                    status={badge.status}
                    label={badge.label}
                  />
                </View>

                <View style={styles.empFooter}>
                  <View style={styles.empDataCol}>
                    <Text style={styles.empDataVal}>{emp.checkinCountToday || 0}</Text>
                    <Text style={styles.empDataLabel}>Check-in hôm nay</Text>
                  </View>
                  <View style={styles.empDataCol}>
                    <Text style={styles.empDataVal}>{emp.lastCheckinTime || 'Chưa có'}</Text>
                    <Text style={styles.empDataLabel}>Gần nhất</Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1, borderBottomColor: theme.colors.border,
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: theme.colors.textPrimary },
  refreshButton: { 
    width: 40, height: 40, backgroundColor: theme.colors.background, 
    borderRadius: 20, borderWidth: 1, borderColor: theme.colors.borderStrong,
    justifyContent: 'center', alignItems: 'center'
  },
  
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 24 },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.dangerLight,
    padding: 14, borderRadius: 14, marginBottom: 16,
    borderWidth: 1, borderColor: 'rgba(220, 38, 38, 0.25)'
  },
  errorText: { fontSize: 13, color: theme.colors.danger, marginLeft: 10, fontWeight: '600', flex: 1 },

  metricGrid: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between',
    marginBottom: 20, gap: 10
  },
  metricCard: {
    width: '48%', backgroundColor: theme.colors.surface,
    padding: 16, borderRadius: 26,
    borderWidth: 1, borderColor: theme.colors.border,
    ...theme.shadows.card
  },
  metricValue: { fontSize: 24, fontWeight: '800', color: theme.colors.textPrimary, marginBottom: 2 },
  metricLabel: { fontSize: 12, fontWeight: '600', color: theme.colors.textSecondary },

  sectionHeaderWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 4 },
  sectionHeader: { fontSize: 14, fontWeight: '800', color: theme.colors.textPrimary },

  employeeList: { gap: 12 },
  empCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 26,
    borderWidth: 1, borderColor: theme.colors.border,
    padding: 16,
    ...theme.shadows.card
  },
  empHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  avatar: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: theme.colors.borderStrong },
  avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  empMeta: { flex: 1, marginLeft: 12 },
  empName: { fontSize: 15, fontWeight: '700', color: theme.colors.textPrimary, marginBottom: 2 },
  empDept: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '500' },

  empFooter: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 12 },
  empDataCol: { flex: 1 },
  empDataVal: { fontSize: 14, color: theme.colors.textPrimary, fontWeight: '700' },
  empDataLabel: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
});


