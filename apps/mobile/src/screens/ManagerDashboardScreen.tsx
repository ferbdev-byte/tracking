import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Users, UserCheck, AlertTriangle, Clock, RefreshCw } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'react-native';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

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
      const token = await AsyncStorage.getItem('auth_token');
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

  const getStatusBadge = (trackingStatus: string, isStale: boolean) => {
    if (trackingStatus === 'LIVE') return { label: 'LIVE', bg: theme.colors.successLight, text: theme.colors.success };
    if (trackingStatus === 'RECENT') return { label: 'GẦN ĐÂY', bg: theme.colors.surfaceElevated, text: theme.colors.primary };
    if (trackingStatus === 'STALE' || isStale) return { label: 'TÍN HIỆU CŨ', bg: theme.colors.warningLight, text: theme.colors.warning };
    if (trackingStatus === 'OFFLINE') return { label: 'OFFLINE', bg: theme.colors.dangerLight, text: theme.colors.danger };
    return { label: 'CHƯA CA', bg: theme.colors.surfaceElevated, text: theme.colors.textSecondary };
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Giám sát đội ngũ</Text>
        <AnimatedButton onPress={onRefresh} style={styles.refreshButton}>
          <RefreshCw size={20} color={theme.colors.textPrimary} />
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
            <Users size={20} color={theme.colors.primary} style={{marginBottom: 8}} />
            <Text style={styles.metricValue}>{stats?.totalEmployees || employees.length}</Text>
            <Text style={styles.metricLabel}>Tổng nhân sự</Text>
          </View>

          <View style={styles.metricCard}>
            <UserCheck size={20} color={theme.colors.success} style={{marginBottom: 8}} />
            <Text style={styles.metricValue}>{stats?.checkedIn || stats?.working || 0}</Text>
            <Text style={styles.metricLabel}>Đã vào ca</Text>
          </View>

          <View style={styles.metricCard}>
            <Clock size={20} color={theme.colors.warning} style={{marginBottom: 8}} />
            <Text style={styles.metricValue}>{stats?.staleCount || stats?.idle || 0}</Text>
            <Text style={styles.metricLabel}>Tín hiệu cũ</Text>
          </View>

          <View style={styles.metricCard}>
            <Users size={20} color={theme.colors.textTertiary} style={{marginBottom: 8}} />
            <Text style={styles.metricValue}>{stats?.notCheckedIn || stats?.offline || 0}</Text>
            <Text style={styles.metricLabel}>Chưa vào ca</Text>
          </View>
        </View>

        <View style={styles.sectionHeaderWrap}>
          <Text style={styles.sectionHeader}>Danh sách nhân viên ({employees.length})</Text>
          {loading && <ActivityIndicator size="small" color={theme.colors.primary} />}
        </View>

        {employees.length === 0 && !loading && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Chưa có nhân viên nào.</Text>
          </View>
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
                        colors={[theme.colors.primary, theme.colors.primaryDark]}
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
                  <View style={[styles.badgeWrap, { backgroundColor: badge.bg, borderColor: badge.bg }]}>
                    <Text style={[styles.badgeLabel, { color: badge.text }]}>{badge.label}</Text>
                  </View>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.xl, paddingBottom: theme.spacing.md,
  },
  headerTitle: { ...theme.typography.h1, color: theme.colors.textPrimary },
  refreshButton: { 
    padding: 10, backgroundColor: theme.colors.surfaceElevated, 
    borderRadius: theme.radius.full, borderWidth: 1, borderColor: theme.colors.border 
  },
  
  scrollContent: { paddingHorizontal: theme.spacing.xl, paddingBottom: 100 },

  errorBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.dangerLight,
    padding: theme.spacing.lg, borderRadius: theme.radius.lg, marginBottom: theme.spacing.lg,
    borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)'
  },
  errorText: { ...theme.typography.body, color: theme.colors.danger, marginLeft: 12 },

  metricGrid: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between',
    marginBottom: theme.spacing.xxl,
  },
  metricCard: {
    width: '48%', backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg, borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
    ...theme.shadows.soft
  },
  metricValue: { ...theme.typography.h1, color: theme.colors.textPrimary, marginBottom: 2 },
  metricLabel: { ...theme.typography.caption, color: theme.colors.textSecondary },

  sectionHeaderWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing.lg },
  sectionHeader: { ...theme.typography.h3, color: theme.colors.textPrimary },

  emptyCard: { padding: theme.spacing.xl, alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.radius.xl, borderWidth: 1, borderColor: theme.colors.border },
  emptyText: { ...theme.typography.body, color: theme.colors.textTertiary },

  employeeList: { gap: theme.spacing.md },
  empCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    ...theme.shadows.soft
  },
  empHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: theme.spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { ...theme.typography.h2, color: theme.colors.textPrimary, fontSize: 18 },
  empMeta: { flex: 1, marginLeft: theme.spacing.md },
  empName: { ...theme.typography.h3, color: theme.colors.textPrimary },
  empDept: { ...theme.typography.caption, color: theme.colors.textSecondary },
  badgeWrap: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.full, borderWidth: 1 },
  badgeLabel: { ...theme.typography.caption, fontSize: 10, fontWeight: '700' },

  empFooter: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: theme.spacing.md },
  empDataCol: { flex: 1 },
  empDataVal: { ...theme.typography.bodyLg, color: theme.colors.textPrimary, fontWeight: '600' },
  empDataLabel: { ...theme.typography.caption, color: theme.colors.textSecondary },
});


